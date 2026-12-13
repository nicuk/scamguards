import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DISPUTE_SOURCE_CAPPED, disputeMatchCandidates, validateDispute } from "@/lib/dispute";
import { ipBucket } from "@/lib/ip";
import { checkRateLimit, getClientIp, hashIdentifier } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Per network, per hour. */
const DISPUTE_LIMIT = 3;
const HOUR = 3600;

/**
 * A dispute is a pending record for a moderator. Filing one never changes a
 * report: only a moderator upholding it (/api/admin/disputes) sets
 * reports.is_disputed. Otherwise anyone, including the person reported,
 * could hide a report's weight with one anonymous request.
 */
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
    const { disputedInfo, reason, contactEmail } = check.value;

    // Own key prefixes: the rate-limit key and the stored dispute source are
    // never equal to each other or to a report source hash.
    const bucket = ipBucket(getClientIp(request));
    const rateCheck = await checkRateLimit(
      hashIdentifier(`dispute:${bucket}`),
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

    // file_dispute (migration 011, service role only) attaches one pending
    // dispute to every report with an exactly matching identifier, or stores
    // one unmatched dispute (short text is never matched), in one
    // transaction, with the filer's network hash in dispute_sources. It
    // stores nothing and returns DISPUTE_SOURCE_CAPPED when this network
    // already has 10 pending dispute rows from the last 24 hours.
    const admin = createAdminClient();
    const { data: attached, error } = await admin.rpc("file_dispute", {
      p_disputed_info: disputedInfo,
      p_candidates: disputeMatchCandidates(disputedInfo),
      p_reason: reason,
      p_contact_email: contactEmail,
      p_source_hash: hashIdentifier(`dispute-source:${bucket}`),
    });
    if (error || typeof attached !== "number") {
      console.error("file_dispute error:", error ?? { attached });
      return NextResponse.json({ error: "Could not record the dispute" }, { status: 500 });
    }
    if (attached === DISPUTE_SOURCE_CAPPED) {
      // 10+ pending dispute rows from this network in the last 24 hours;
      // nothing was stored.
      return NextResponse.json(
        { error: "Too many disputes from here are waiting for review. Please try again later." },
        { status: 429, headers: { "Retry-After": String(24 * HOUR) } }
      );
    }

    const { error: logError } = await admin.from("audit_logs").insert({
      action: "dispute",
      metadata: { matched_reports: attached },
    });
    if (logError) console.error("Dispute audit log error:", logError);

    return NextResponse.json({
      success: true,
      message: "Dispute submitted. A moderator will review it.",
    });
  } catch (error) {
    console.error("Dispute API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
