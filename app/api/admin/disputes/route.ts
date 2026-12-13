import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminEmail, notAuthorized } from "@/lib/admin-session";
import { parseDisputeAction } from "@/lib/moderation";
import { refreshLeaderboard } from "@/lib/leaderboard-data";
import { refreshAllCheckPages } from "@/lib/check-page-cache";

export const dynamic = "force-dynamic";

/** Pending disputes, oldest first, each with the report it is attached to. */
export async function GET() {
  try {
    if (!(await getAdminEmail())) return notAuthorized();

    const { data, error } = await createAdminClient()
      .from("disputes")
      .select(`
        id,
        created_at,
        status,
        reason,
        contact_email,
        disputed_info,
        report_id,
        reports (
          id,
          scam_type,
          status,
          is_verified,
          is_disputed,
          description,
          data_points ( type, value )
        )
      `)
      .eq("status", "pending")
      .order("created_at", { ascending: true })
      .limit(200);

    if (error) {
      console.error("Admin disputes read error:", error);
      return NextResponse.json({ error: "Could not load disputes" }, { status: 500 });
    }
    return NextResponse.json({ disputes: data || [] });
  } catch (error) {
    console.error("Admin disputes API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Decide a dispute. Body: { disputeId, action: "uphold_dispute" |
 * "reject_dispute" }. admin_resolve_dispute (migration 011) records the
 * decision and sets or clears the report's is_disputed in one transaction:
 * upheld -> true; rejected -> false unless another upheld dispute remains.
 */
export async function PATCH(request: NextRequest) {
  try {
    const email = await getAdminEmail();
    if (!email) return notAuthorized();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    const parsed = parseDisputeAction(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const decision = parsed.value;

    const adminClient = createAdminClient();
    const { data: result, error } = await adminClient.rpc("admin_resolve_dispute", {
      p_dispute_id: decision.disputeId,
      p_uphold: decision.uphold,
      p_admin: email,
    });
    if (error) {
      console.error("admin_resolve_dispute error:", error);
      return NextResponse.json({ error: "Could not record the decision" }, { status: 500 });
    }
    if (!result) {
      return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
    }

    const { error: logError } = await adminClient.from("audit_logs").insert({
      action: decision.auditAction,
      metadata: { admin: email, ...(result as Record<string, unknown>) },
    });
    if (logError) console.error("Dispute decision audit log error:", logError);

    // an upheld dispute takes an identifier off the most-reported list, a
    // rejected one can put it back
    refreshLeaderboard(decision.auditAction);
    refreshAllCheckPages(decision.auditAction);

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Admin dispute decision API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
