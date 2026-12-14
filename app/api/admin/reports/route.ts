import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminEmail, notAuthorized } from "@/lib/admin-session";
import {
  DELETE_DISPUTED_MESSAGE,
  DELETE_DISPUTED_SQLSTATE,
  isReportId,
  parseReportAction,
} from "@/lib/moderation";
import { evidenceBucketPrefix, evidenceObjectPath } from "@/lib/submission";
import { refreshLeaderboard } from "@/lib/leaderboard-data";
import { refreshAllCheckPages } from "@/lib/check-page-cache";

export const dynamic = "force-dynamic";

// Every handler checks getAdminEmail() (confirmed email on ADMIN_EMAILS,
// from the session cookie) first, then reads and writes with the service
// role, so moderation never depends on database policies for the
// signed-in (authenticated) role.

export async function GET() {
  try {
    if (!(await getAdminEmail())) return notAuthorized();

    const adminClient = createAdminClient();

    const [reportsResult, statsResult] = await Promise.all([
      adminClient
        .from("reports")
        .select(`
          id,
          scam_type,
          platform,
          description,
          status,
          is_verified,
          is_disputed,
          created_at,
          evidence_url,
          amount_lost,
          currency,
          data_points (
            id,
            type,
            value
          )
        `)
        .order("created_at", { ascending: false })
        .limit(500),

      Promise.all([
        adminClient.from("reports").select("*", { count: "exact", head: true }),
        adminClient.from("reports").select("*", { count: "exact", head: true }).eq("is_verified", true),
        adminClient.from("audit_logs").select("*", { count: "exact", head: true }).eq("action", "search"),
        adminClient
          .from("reports")
          .select("*", { count: "exact", head: true })
          .in("status", ["pending", "under_review"]),
      ]),
    ]);

    const [totalResult, verifiedResult, searchResult, pendingResult] = statsResult;

    return NextResponse.json({
      reports: reportsResult.data || [],
      stats: {
        totalReports: totalResult.count || 0,
        verifiedReports: verifiedResult.count || 0,
        totalSearches: searchResult.count || 0,
        // Held for a moderator: status pending or under_review
        pendingModeration: pendingResult.count || 0,
      },
    });
  } catch (error) {
    console.error("Admin reports API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Verify, unverify, change the status of, or clear the disputed flag of one
 * report. Body: { id, action: "verify" | "unverify" | "set_status" |
 * "clear_disputed", status? } (rules in lib/moderation.ts).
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
    const parsed = parseReportAction(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const change = parsed.value;

    const adminClient = createAdminClient();
    const columns = "id, is_verified, status, is_disputed";

    const { data: before, error: readError } = await adminClient
      .from("reports")
      .select(columns)
      .eq("id", change.id)
      .maybeSingle();
    if (readError) {
      console.error("Moderation read error:", readError);
      return NextResponse.json({ error: "Could not load the report" }, { status: 500 });
    }
    if (!before) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    // clear_disputed goes through admin_clear_disputed (migration 011), which
    // also rejects the report's upheld disputes in the same transaction, so
    // the flag and the dispute records cannot disagree.
    const { data: after, error: updateError } =
      change.action === "clear_disputed"
        ? await adminClient.rpc("admin_clear_disputed", { p_report_id: change.id, p_admin: email })
        : await adminClient
            .from("reports")
            .update(change.update)
            .eq("id", change.id)
            .select(columns)
            .maybeSingle();
    if (updateError || !after) {
      console.error("Moderation update error:", updateError ?? "no row updated");
      return NextResponse.json({ error: "Could not update the report" }, { status: 500 });
    }

    // Real audit_logs columns only (action, metadata).
    const { error: logError } = await adminClient.from("audit_logs").insert({
      action: change.auditAction,
      metadata: { report_id: change.id, admin: email, before, after },
    });
    if (logError) console.error("Moderation audit log error:", logError);

    // verify / unverify / set_status / clear_disputed can all change the
    // most-reported list
    refreshLeaderboard(change.auditAction);
    refreshAllCheckPages(change.auditAction);

    return NextResponse.json({ report: after });
  } catch (error) {
    console.error("Admin moderation API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Delete one report: DELETE /api/admin/reports?id=<uuid>
 * admin_delete_report (migration 011) deletes the report and its data
 * points in one transaction and keeps its disputes (report_id NULL). The
 * evidence file is then removed from storage, best effort.
 */
export async function DELETE(request: NextRequest) {
  try {
    const email = await getAdminEmail();
    if (!email) return notAuthorized();

    const id = request.nextUrl.searchParams.get("id");
    if (!isReportId(id)) {
      return NextResponse.json({ error: "Invalid report id" }, { status: 400 });
    }

    const adminClient = createAdminClient();
    const { data: deleted, error } = await adminClient.rpc("admin_delete_report", {
      p_report_id: id,
    });
    if (error?.code === DELETE_DISPUTED_SQLSTATE) {
      return NextResponse.json({ error: DELETE_DISPUTED_MESSAGE }, { status: 409 });
    }
    if (error) {
      console.error("admin_delete_report error:", error);
      return NextResponse.json({ error: "Could not delete the report" }, { status: 500 });
    }
    if (!deleted) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    const report = deleted as { evidence_url?: string | null };
    let evidenceRemoved: boolean | null = null;
    if (report.evidence_url) {
      // This project's public URL for the bucket, built the way /api/submit
      // built the stored URL, so only our own objects can match.
      const path = evidenceObjectPath(report.evidence_url, evidenceBucketPrefix(adminClient));
      if (!path) {
        console.error("Deleted report's evidence URL is not a plain object in this project's evidence bucket; nothing removed:", {
          id,
          evidence_url: report.evidence_url,
        });
        evidenceRemoved = false;
      } else {
        const { error: removeError } = await adminClient.storage.from("evidence").remove([path]);
        evidenceRemoved = !removeError;
        if (removeError) {
          console.error("Could not remove a deleted report's evidence:", { id, path, removeError });
        }
      }
    }

    // Real audit_logs columns only (action, metadata).
    const { error: logError } = await adminClient.from("audit_logs").insert({
      action: "admin_delete",
      metadata: { report_id: id, admin: email, report: deleted, evidence_removed: evidenceRemoved },
    });
    if (logError) console.error("Delete audit log error:", logError);

    refreshLeaderboard("admin_delete");
    refreshAllCheckPages("admin_delete");

    return NextResponse.json({ deleted: id, evidenceRemoved });
  } catch (error) {
    console.error("Admin delete API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
