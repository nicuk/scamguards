import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  NO_TEMPLATE_HISTORY,
  scoreCredibility,
  templateHash,
  type TemplateCounts,
} from "@/lib/utils/credibility";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/rate-limit";
import {
  checkEvidenceFile,
  parseAmountLost,
  sanitizeCountry,
  sanitizeDataPoints,
  sanitizeDescription,
  sanitizePlatform,
} from "@/lib/submission";
import {
  EMPTY_TRUST,
  confidenceFor,
  fetchIdentifierTrust,
  heatLevelFor,
  strongestTrust,
  type IdentifierTrust,
} from "@/lib/trust";
import { SCAM_TYPES } from "@/lib/constants";

export const dynamic = "force-dynamic";

/** Per IP, per hour. Mirrors the in-memory middleware limit, but durable. */
const SUBMIT_LIMIT = 5;
const HOUR = 3600;

type AdminClient = ReturnType<typeof createAdminClient>;

// reporter_hash is a browser fingerprint generated on the client: forgeable,
// and shared by everyone with the same phone model. It is stored only because
// the reputation/moderation triggers from 003 read it; nothing here gives it
// any weight.
function isValidReporterHash(hash: unknown): hash is string {
  return typeof hash === "string" && /^rh_[0-9a-f]{32}$/.test(hash);
}

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

/**
 * How often this description's template appeared in the last hour, from this
 * source and from everyone. A failed lookup is logged and scored as no history,
 * so a database blip never blocks a report.
 */
async function recentTemplateCounts(
  admin: AdminClient,
  template: string | null,
  sourceHash: string
): Promise<TemplateCounts> {
  if (!template) return NO_TEMPLATE_HISTORY;

  const since = new Date(Date.now() - HOUR * 1000).toISOString();
  const { data, error } = await admin
    .from("report_sources")
    .select("source_hash")
    .eq("template_hash", template)
    .gte("created_at", since)
    .limit(1000);

  if (error) {
    console.error("Template history lookup failed, scoring without it:", error);
    return NO_TEMPLATE_HISTORY;
  }

  const rows = (data || []) as { source_hash: string }[];
  return {
    sameSourceLastHour: rows.filter((r) => r.source_hash === sourceHash).length,
    allSourcesLastHour: rows.length,
  };
}

async function trustFor(
  admin: AdminClient,
  dataPoints: { type: string; normalizedValue: string }[]
): Promise<IdentifierTrust[]> {
  const results = await Promise.all(
    dataPoints.map((dp) => fetchIdentifierTrust(admin, dp.type, dp.normalizedValue))
  );
  return results.map((t) => t ?? EMPTY_TRUST);
}

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();

    // The source of a report is the salted hash of the client IP. Requests
    // with no IP header all hash "unknown" and so count as ONE source: dropping
    // the header must never be a way to mint new sources.
    const sourceHash = hashIdentifier(getClientIp(request));

    const contentType = request.headers.get("content-type") || "";

    let rawScamType: unknown;
    let rawPlatform: unknown;
    let rawCountry: unknown;
    let rawDescription: unknown;
    let rawAmount: unknown;
    let rawDataPoints: unknown;
    let rawReporterHash: unknown;
    let evidenceFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      rawScamType = formData.get("scamType");
      rawPlatform = formData.get("platform");
      rawCountry = formData.get("country");
      rawDescription = formData.get("description");
      rawAmount = formData.get("amountLost");
      rawReporterHash = formData.get("reporterHash");
      try {
        rawDataPoints = JSON.parse((formData.get("dataPoints") as string) || "[]");
      } catch {
        return badRequest("Invalid data points");
      }
      const file = formData.get("evidence");
      if (file && typeof file !== "string" && file.size > 0) {
        evidenceFile = file;
      }
    } else {
      let body: Record<string, unknown>;
      try {
        body = await request.json();
      } catch {
        return badRequest("Invalid request body");
      }
      if (!body || typeof body !== "object") {
        return badRequest("Invalid request body");
      }
      rawScamType = body.scamType;
      rawPlatform = body.platform;
      rawCountry = body.country;
      rawDescription = body.description;
      rawAmount = body.amountLost;
      rawDataPoints = body.dataPoints;
      rawReporterHash = body.reporterHash;
    }

    // Validation
    if (
      typeof rawScamType !== "string" ||
      !Object.prototype.hasOwnProperty.call(SCAM_TYPES, rawScamType)
    ) {
      return badRequest("Invalid scam type");
    }
    const scamType = rawScamType;

    const dataPointsCheck = sanitizeDataPoints(rawDataPoints);
    if (!dataPointsCheck.ok) return badRequest(dataPointsCheck.error);
    const dataPoints = dataPointsCheck.value;

    const descriptionCheck = sanitizeDescription(rawDescription);
    if (!descriptionCheck.ok) return badRequest(descriptionCheck.error);
    const description = descriptionCheck.value;

    const platform = sanitizePlatform(rawPlatform);
    const country = sanitizeCountry(rawCountry);
    const amountLost = parseAmountLost(rawAmount);
    const reporterHash = isValidReporterHash(rawReporterHash) ? rawReporterHash : null;

    let evidenceBytes: Uint8Array | null = null;
    let evidenceMeta: { contentType: string; extension: string } | null = null;
    if (evidenceFile) {
      const evidenceCheck = checkEvidenceFile({
        type: evidenceFile.type,
        name: evidenceFile.name,
        size: evidenceFile.size,
        head: new Uint8Array(await evidenceFile.slice(0, 16).arrayBuffer()),
      });
      if (!evidenceCheck.ok) return badRequest(evidenceCheck.error);
      evidenceMeta = evidenceCheck.value;
      evidenceBytes = new Uint8Array(await evidenceFile.arrayBuffer());
    }

    // Rate limit only once the payload is known to be well-formed, so a typo
    // does not burn someone's quota. Fails open (see lib/rate-limit.ts).
    const rateCheck = await checkRateLimit(
      sourceHash,
      "ip_hash",
      "report_submit",
      SUBMIT_LIMIT,
      HOUR
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Too many reports from here. Please try again later." },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfter ?? HOUR) },
        }
      );
    }

    // Upload evidence. A failed upload does not fail the report.
    let evidenceUrl: string | null = null;
    if (evidenceBytes && evidenceMeta) {
      const fileName = `${Date.now()}-${randomUUID()}.${evidenceMeta.extension}`;
      const { error: uploadError } = await admin.storage
        .from("evidence")
        .upload(fileName, evidenceBytes, {
          cacheControl: "3600",
          contentType: evidenceMeta.contentType,
          upsert: false,
        });

      if (uploadError) {
        console.error("Evidence upload error:", uploadError);
      } else {
        evidenceUrl = admin.storage.from("evidence").getPublicUrl(fileName).data.publicUrl;
      }
    }

    const template = templateHash(description);
    const [templateCounts, trustBefore] = await Promise.all([
      recentTemplateCounts(admin, template, sourceHash),
      trustFor(admin, dataPoints),
    ]);

    const credibility = scoreCredibility(
      description,
      dataPoints.length,
      scamType,
      templateCounts
    );

    // Low credibility → held for moderation, not immediately visible
    const reportStatus = credibility.level === "low" ? "pending" : "active";

    // is_verified means a moderator checked the report. Only the admin
    // dashboard sets it; a new submission is never verified.
    const { data: report, error: reportError } = await admin
      .from("reports")
      .insert({
        scam_type: scamType,
        platform,
        country,
        description,
        evidence_url: evidenceUrl,
        amount_lost: amountLost,
        currency: amountLost ? "MYR" : null,
        is_verified: false,
        is_disputed: false,
        status: reportStatus,
        reporter_hash: reporterHash,
      })
      .select("id")
      .single();

    if (reportError || !report) {
      console.error("Report insert error:", reportError);
      return NextResponse.json(
        { error: "Failed to create report" },
        { status: 500 }
      );
    }

    const { error: sourceError } = await admin.from("report_sources").insert({
      report_id: report.id,
      source_hash: sourceHash,
      template_hash: template,
    });
    if (sourceError) {
      // The report still counts, through the legacy fallback in
      // get_identifier_trust, but as its own source. Worth an alert.
      console.error("report_sources insert error:", { reportId: report.id, sourceError });
    }

    const dataPointResults = await Promise.all(
      dataPoints.map((dp) =>
        admin.from("data_points").insert({
          report_id: report.id,
          type: dp.type,
          value: dp.value,
          normalized_value: dp.normalizedValue,
        })
      )
    );
    dataPointResults.forEach(({ error }, i) => {
      if (error) {
        console.error("Data point insert error:", { type: dataPoints[i].type, error });
      }
    });

    // Separate sources before this report, and after it (a pending report is
    // not counted until a moderator makes it active). A repeat from the same
    // source leaves the count where it was.
    const trustAfter =
      reportStatus === "active" ? await trustFor(admin, dataPoints) : trustBefore;
    const before = strongestTrust(trustBefore);
    const after = strongestTrust(trustAfter);

    const hasExistingReports = before.totalReports > 0;
    const heatLevel = heatLevelFor(after.distinctSources);
    const confidenceScore = confidenceFor(after.distinctSources);

    await admin
      .from("audit_logs")
      .insert({
        action: "submit",
        ip_hash: sourceHash,
        metadata: {
          scam_type: scamType,
          country,
          data_point_count: dataPoints.length,
          has_evidence: !!evidenceUrl,
          has_existing_reports: hasExistingReports,
          prior_reports: before.totalReports,
          prior_sources: before.distinctSources,
          credibility_score: credibility.score,
          credibility_level: credibility.level,
          credibility_flags: credibility.flags,
          has_reporter_hash: !!reporterHash,
        },
      })
      .then(({ error }) => {
        if (error) console.error("Submit audit log error:", error);
      });

    // Keep materialized view warm for other consumers (non-blocking)
    admin.rpc("refresh_platform_stats").then(({ error }) => {
      if (error) console.log("Materialized view refresh skipped:", error.message);
    });

    let message = "Thank you for being the first to report this scammer.";
    if (before.distinctSources >= 2) {
      message = `This scammer has already been reported by ${before.distinctSources} separate reporters. Your report adds to the evidence.`;
    } else if (hasExistingReports) {
      message = "This scammer has been reported before. Your report adds to the evidence.";
    }

    return NextResponse.json({
      success: true,
      reportId: report.id,
      hasEvidence: !!evidenceUrl,
      isPending: reportStatus === "pending",
      duplicateInfo: {
        hasExistingReports,
        totalPreviousReports: before.totalReports,
        previousSources: before.distinctSources,
        confidenceScore,
        heatLevel,
        message,
        dataPoints: dataPoints.map((dp, i) => ({
          value: dp.value,
          reportCount: trustAfter[i].totalReports,
          sourceCount: trustAfter[i].distinctSources,
          isNew: trustBefore[i].totalReports === 0,
        })),
      },
    });
  } catch (error) {
    console.error("Submit API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
