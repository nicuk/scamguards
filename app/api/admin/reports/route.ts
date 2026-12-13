import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { isReportId, parseModerationRequest } from "@/lib/moderation";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const dynamic = "force-dynamic";

/**
 * The signed-in user's email if it is on the ADMIN_EMAILS list, else null.
 * Every handler here calls this before touching data; the writes then use
 * the service role, so moderation never depends on database policies for
 * the signed-in (authenticated) role.
 */
async function adminEmail(): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user?.email || !ADMIN_EMAILS.includes(user.email.toLowerCase())) {
    return null;
  }
  return user.email;
}

function notAuthorized() {
  return NextResponse.json({ error: "Not authorized" }, { status: 403 });
}

export async function GET() {
  try {
    // Verify caller is an authenticated admin
    if (!(await adminEmail())) return notAuthorized();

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
      ]),
    ]);

    const [totalResult, verifiedResult, searchResult] = statsResult;

    return NextResponse.json({
      reports: reportsResult.data || [],
      stats: {
        totalReports: totalResult.count || 0,
        verifiedReports: verifiedResult.count || 0,
        totalSearches: searchResult.count || 0,
        pendingModeration: (totalResult.count || 0) - (verifiedResult.count || 0),
      },
    });
  } catch (error) {
    console.error("Admin reports API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Verify, unverify or change the status of one report.
 * Body: { id, action: "verify" | "unverify" | "set_status", status? }
 */
export async function PATCH(request: NextRequest) {
  try {
    const email = await adminEmail();
    if (!email) return notAuthorized();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    const parsed = parseModerationRequest(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const change = parsed.value;

    const adminClient = createAdminClient();

    const { data: before, error: readError } = await adminClient
      .from("reports")
      .select("id, is_verified, status")
      .eq("id", change.id)
      .maybeSingle();
    if (readError) {
      console.error("Moderation read error:", readError);
      return NextResponse.json({ error: "Could not load the report" }, { status: 500 });
    }
    if (!before) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    const { data: after, error: updateError } = await adminClient
      .from("reports")
      .update(change.update)
      .eq("id", change.id)
      .select("id, is_verified, status")
      .maybeSingle();
    if (updateError || !after) {
      console.error("Moderation update error:", updateError ?? "no row updated");
      return NextResponse.json({ error: "Could not update the report" }, { status: 500 });
    }

    // Real audit_logs columns only (action, metadata).
    const { error: logError } = await adminClient.from("audit_logs").insert({
      action: change.auditAction,
      metadata: {
        report_id: change.id,
        admin: email,
        before: { is_verified: before.is_verified, status: before.status },
        after: { is_verified: after.is_verified, status: after.status },
      },
    });
    if (logError) console.error("Moderation audit log error:", logError);

    return NextResponse.json({ report: after });
  } catch (error) {
    console.error("Admin moderation API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Delete one report: DELETE /api/admin/reports?id=<uuid>
 * Its data points and disputes go first, as the dashboard did before (the
 * foreign keys in 001 cascade, but the live database is not assumed to).
 */
export async function DELETE(request: NextRequest) {
  try {
    const email = await adminEmail();
    if (!email) return notAuthorized();

    const id = request.nextUrl.searchParams.get("id");
    if (!isReportId(id)) {
      return NextResponse.json({ error: "Invalid report id" }, { status: 400 });
    }

    const adminClient = createAdminClient();

    const { data: report, error: readError } = await adminClient
      .from("reports")
      .select("id, scam_type, status, is_verified, evidence_url, created_at")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      console.error("Delete read error:", readError);
      return NextResponse.json({ error: "Could not load the report" }, { status: 500 });
    }
    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }

    for (const table of ["data_points", "disputes"] as const) {
      const { error } = await adminClient.from(table).delete().eq("report_id", id);
      if (error) {
        console.error(`Delete ${table} error:`, error);
        return NextResponse.json({ error: "Could not delete the report" }, { status: 500 });
      }
    }
    const { error: deleteError } = await adminClient.from("reports").delete().eq("id", id);
    if (deleteError) {
      console.error("Delete report error:", deleteError);
      return NextResponse.json({ error: "Could not delete the report" }, { status: 500 });
    }

    // Real audit_logs columns only (action, metadata); the old dashboard
    // wrote entity_type / entity_id / details, which do not exist.
    const { error: logError } = await adminClient.from("audit_logs").insert({
      action: "admin_delete",
      metadata: { report_id: id, admin: email, report },
    });
    if (logError) console.error("Delete audit log error:", logError);

    return NextResponse.json({ deleted: id });
  } catch (error) {
    console.error("Admin delete API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
