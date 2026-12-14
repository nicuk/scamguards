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
import { ipBucket } from "@/lib/ip";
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
import { scoreReportDetail } from "@/lib/report-detail";
import { refreshLeaderboard } from "@/lib/leaderboard-data";
import { refreshCheckPagesFor } from "@/lib/check-page-cache";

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

/** Trust per data point; null where the lookup failed (logged in fetchIdentifierTrust). */
async function trustFor(
  admin: AdminClient,
  dataPoints: { type: string; normalizedValue: string }[]
): Promise<(IdentifierTrust | null)[]> {
  return Promise.all(
    dataPoints.map((dp) => fetchIdentifierTrust(admin, dp.type, dp.normalizedValue))
  );
}

const orEmpty = (trusts: (IdentifierTrust | null)[]) => trusts.map((t) => t ?? EMPTY_TRUST);

/**
 * Whether any OTHER published (active) report names this detail: true /
 * false, or null when the lookup failed (logged). Only a definite false lets
 * the thank-you say "the first published report". Reports under review or
 * removed are deliberately not counted, so the answer reveals nothing about
 * them.
 */
async function otherReportsExist(
  admin: AdminClient,
  dp: { type: string; normalizedValue: string },
  reportId: string
): Promise<boolean | null> {
  const { count, error } = await admin
    .from("data_points")
    .select("id, reports!inner(status)", { count: "exact", head: true })
    .eq("type", dp.type)
    .eq("normalized_value", dp.normalizedValue)
    .neq("report_id", reportId)
    .eq("reports.status", "active");
  if (error || typeof count !== "number") {
    console.error("Other-reports lookup failed:", { type: dp.type, error });
    return null;
  }
  return count > 0;
}

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();

    // The source of a report is the salted hash of the client's network
    // bucket (IPv4 address, or IPv6 /64; lib/ip.ts). Requests with no usable
    // IP header all land in one "unknown" bucket and so count as ONE source:
    // dropping the header must never be a way to mint new sources.
    //
    // The "source:" and "submit:" prefixes keep the source hash and the rate
    // limit key different, so the source hash is stored only in
    // report_sources, never in rate_limits (or anywhere else).
    const bucket = ipBucket(getClientIp(request));
    const sourceHash = hashIdentifier(`source:${bucket}`);
    const rateLimitKey = hashIdentifier(`submit:${bucket}`);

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
      rateLimitKey,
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

    const template = templateHash(description);
    const [templateCounts, trustBeforeRaw] = await Promise.all([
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

    // Upload evidence first: the report row stores its URL. If the upload
    // fails nothing is saved (the reporter attached evidence and would
    // otherwise get a "recorded" answer for a report without it); if the
    // report then fails, the upload is removed again.
    let evidenceUrl: string | null = null;
    let evidencePath: string | null = null;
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
        return NextResponse.json(
          { error: "Your screenshot could not be uploaded, so nothing was saved. Please try again." },
          { status: 502 }
        );
      }
      evidencePath = fileName;
      evidenceUrl = admin.storage.from("evidence").getPublicUrl(fileName).data.publicUrl;
    }

    // One transaction: the report, its report_sources row and every data
    // point are written together or not at all (submit_report, migration
    // 011; service role only). is_verified is always false there: only a
    // moderator sets it, through /api/admin/reports.
    const { data: reportId, error: reportError } = await admin.rpc("submit_report", {
      p_scam_type: scamType,
      p_platform: platform,
      p_country: country,
      p_description: description,
      p_evidence_url: evidenceUrl,
      p_amount_lost: amountLost,
      p_currency: amountLost ? "MYR" : null,
      p_status: reportStatus,
      p_reporter_hash: reporterHash,
      p_source_hash: sourceHash,
      p_template_hash: template,
      p_data_points: dataPoints.map((dp) => ({
        type: dp.type,
        value: dp.value,
        normalized_value: dp.normalizedValue,
      })),
    });

    if (reportError || typeof reportId !== "string") {
      console.error("submit_report error:", reportError ?? { reportId });
      if (evidencePath) {
        const { error: removeError } = await admin.storage.from("evidence").remove([evidencePath]);
        if (removeError) {
          console.error("Could not remove evidence of a failed report:", { evidencePath, removeError });
        }
      }
      return NextResponse.json(
        { error: "Failed to create report" },
        { status: 500 }
      );
    }

    // The public most-reported list counts active reports from one reporter
    // up, so a new active report should show there promptly. A pending one
    // is not counted until a moderator makes it active (that path refreshes
    // too). Never throws.
    //
    // The same goes for the /check page of each phone, email or bank account
    // it names, and the /check index: without this a number opened before
    // its first report keeps its cached 404 for up to 5 minutes, and the
    // thank-you screen's share link points at it. Never throws either.
    if (reportStatus === "active") {
      refreshLeaderboard("report_submitted");
      refreshCheckPagesFor(
        dataPoints.map((dp) => ({ type: dp.type, value: dp.value, normalized_value: dp.normalizedValue })),
        "report_submitted"
      );
    }

    // Separate sources before this report, and after it (a pending report is
    // not counted until a moderator makes it active). A repeat from the same
    // source leaves the count where it was.
    const [trustAfterRaw, othersExist] = await Promise.all([
      reportStatus === "active" ? trustFor(admin, dataPoints) : Promise.resolve(trustBeforeRaw),
      Promise.all(dataPoints.map((dp) => otherReportsExist(admin, dp, reportId))),
    ]);
    const trustBefore = orEmpty(trustBeforeRaw);
    const trustAfter = orEmpty(trustAfterRaw);
    const before = strongestTrust(trustBefore);
    const after = strongestTrust(trustAfter);

    const hasExistingReports = before.totalReports > 0;
    const heatLevel = heatLevelFor(after.distinctSources);
    const confidenceScore = confidenceFor(after.distinctSources);

    // How complete the report is (lib/report-detail.ts), recorded for
    // measurement only. Status above was decided without it, and nothing
    // ranks or trusts a report by it.
    const detail = scoreReportDetail({
      scamType,
      platform,
      description,
      amountLost,
      hasEvidence: !!evidenceUrl,
      dataPoints,
    });

    await admin
      .from("audit_logs")
      .insert({
        action: "submit",
        metadata: {
          report_id: reportId,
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
          detail_score: detail.score,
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
      reportId,
      hasEvidence: !!evidenceUrl,
      isPending: reportStatus === "pending",
      duplicateInfo: {
        hasExistingReports,
        totalPreviousReports: before.totalReports,
        previousSources: before.distinctSources,
        confidenceScore,
        heatLevel,
        message,
        // Per detail sent. sourceCount is separate reporters from
        // get_identifier_trust; sourcesKnown is false when that lookup
        // failed, and then sourceCount (0) must not be shown to anyone.
        dataPoints: dataPoints.map((dp, i) => ({
          type: dp.type,
          value: dp.value,
          normalizedValue: dp.normalizedValue,
          reportCount: trustAfter[i].totalReports,
          sourceCount: trustAfter[i].distinctSources,
          sourcesKnown: trustAfterRaw[i] !== null && trustBeforeRaw[i] !== null,
          isNew: trustBefore[i].totalReports === 0,
          // True only when a lookup confirmed no other published report.
          firstReport: othersExist[i] === false,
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
