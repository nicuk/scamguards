import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { exactMatchCandidates, validateDispute } from "@/lib/dispute";
import { ipBucket } from "@/lib/ip";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/rate-limit";
import { containsPattern } from "@/lib/search";

export const dynamic = "force-dynamic";

/** Per network, per hour. */
const DISPUTE_LIMIT = 3;
const HOUR = 3600;
/** Data points an exact match may flag (one identifier reported many times). */
const MAX_EXACT_MATCHES = 50;
/** Data points a partial match may flag, used only when nothing matches exactly. */
const MAX_PARTIAL_MATCHES = 5;

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const check = validateDispute(body);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    const { disputedInfo, reason, contactEmail, normalized } = check.value;

    // Own key prefix, so this limit is separate from report submission and
    // the key is never the report source hash. Fails open (lib/rate-limit.ts).
    const rateCheck = await checkRateLimit(
      hashIdentifier(`dispute:${ipBucket(getClientIp(request))}`),
      "ip_hash",
      "dispute",
      DISPUTE_LIMIT,
      HOUR
    );
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: "Too many disputes from here. Please try again later." },
        { status: 429, headers: { "Retry-After": String(rateCheck.retryAfter ?? HOUR) } }
      );
    }

    // All reads and writes use the service role: after migration 012 the
    // public (anon) key cannot insert disputes or update reports.
    const admin = createAdminClient();

    // Exact normalized match first; a bounded partial match only if that
    // finds nothing.
    let match: "exact" | "partial" | "none" = "none";
    let reportIds: string[] = [];

    const exact = await admin
      .from("data_points")
      .select("report_id")
      .in("normalized_value", exactMatchCandidates(disputedInfo))
      .limit(MAX_EXACT_MATCHES);
    if (exact.error) {
      console.error("Dispute exact match error:", exact.error);
      return NextResponse.json({ error: "Could not record the dispute" }, { status: 500 });
    }
    reportIds = Array.from(new Set((exact.data || []).map((p) => p.report_id as string)));
    if (reportIds.length > 0) match = "exact";

    if (reportIds.length === 0) {
      const partial = await admin
        .from("data_points")
        .select("report_id")
        .ilike("normalized_value", containsPattern(normalized))
        .limit(MAX_PARTIAL_MATCHES);
      if (partial.error) {
        console.error("Dispute partial match error:", partial.error);
        return NextResponse.json({ error: "Could not record the dispute" }, { status: 500 });
      }
      reportIds = Array.from(new Set((partial.data || []).map((p) => p.report_id as string)));
      if (reportIds.length > 0) match = "partial";
    }

    // One dispute per matched report, or a single dispute with no report
    // (report_id NULL, migration 011) for a moderator to look into. The
    // on_dispute_created trigger marks matched reports as disputed.
    const base = {
      reason,
      contact_email: contactEmail,
      disputed_info: disputedInfo,
      status: "pending",
    };
    const rows =
      reportIds.length > 0
        ? reportIds.map((reportId) => ({ ...base, report_id: reportId }))
        : [{ ...base, report_id: null }];

    const { error: insertError } = await admin.from("disputes").insert(rows);
    if (insertError) {
      console.error("Dispute insert error:", insertError);
      return NextResponse.json({ error: "Could not record the dispute" }, { status: 500 });
    }

    if (reportIds.length > 0) {
      // Belt and braces next to the trigger; the dispute itself is recorded.
      const { error: flagError } = await admin
        .from("reports")
        .update({ is_disputed: true })
        .in("id", reportIds);
      if (flagError) console.error("Dispute flag update error:", flagError);
    }

    const { error: logError } = await admin.from("audit_logs").insert({
      action: "dispute",
      metadata: { match, matched_reports: reportIds.length },
    });
    if (logError) console.error("Dispute audit log error:", logError);

    return NextResponse.json({
      success: true,
      message: "Dispute submitted successfully",
    });
  } catch (error) {
    console.error("Dispute API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
