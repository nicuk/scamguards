import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminEmail, notAuthorized } from "@/lib/admin-session";
import {
  REMOVE_ALREADY_REMOVED_SQLSTATE,
  REMOVE_REFUSED_SQLSTATE,
  parseLeaderboardAction,
} from "@/lib/moderation";
import {
  getLeaderboardAdmin,
  getRemovedIdentifiers,
  refreshLeaderboard,
} from "@/lib/leaderboard-data";
import { refreshAllCheckPages } from "@/lib/check-page-cache";

export const dynamic = "force-dynamic";

/**
 * The moderator's side of the automatic most-reported list (migration 014).
 *
 * GET: what is on the public list now, what a disputed flag is holding back
 * (with each disputed report, so a stale flag can be cleared), and what a
 * moderator removed.
 *
 * POST { action: "remove_identifier" | "restore_identifier", type,
 * normalized_value, note? }: take one identifier off the list (it stays off
 * however many reports arrive) or put it back. The database function writes
 * the audit row in the same transaction (the admin, the identifier and the
 * counts at that moment); this route then clears the list cache.
 */
export async function GET() {
  try {
    if (!(await getAdminEmail())) return notAuthorized();
    const [rows, removed] = await Promise.all([getLeaderboardAdmin(100), getRemovedIdentifiers()]);
    return NextResponse.json({
      onList: rows.filter((r) => r.state === "public"),
      heldByDispute: rows.filter((r) => r.state === "disputed"),
      removed,
    });
  } catch (error) {
    console.error("Admin leaderboard API error:", error);
    return NextResponse.json({ error: "Could not load the leaderboard" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const email = await getAdminEmail();
    if (!email) return notAuthorized();

    const parsed = parseLeaderboardAction(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const change = parsed.value;

    const adminClient = createAdminClient();
    const { data: result, error } =
      change.action === "remove_identifier"
        ? await adminClient.rpc("admin_remove_identifier", {
            p_type: change.type,
            p_normalized_value: change.normalizedValue,
            p_admin: email,
            p_note: change.note,
          })
        : await adminClient.rpc("admin_restore_identifier", {
            p_type: change.type,
            p_normalized_value: change.normalizedValue,
            p_admin: email,
          });

    if (error?.code === REMOVE_ALREADY_REMOVED_SQLSTATE) {
      return NextResponse.json({ error: "This is already removed." }, { status: 409 });
    }
    if (error?.code === REMOVE_REFUSED_SQLSTATE) {
      return NextResponse.json(
        { error: "This cannot be removed: no report names it, or the list cannot show this type or value." },
        { status: 422 }
      );
    }
    if (error) {
      console.error(`${change.action} error:`, error);
      return NextResponse.json({ error: "Could not save the decision" }, { status: 500 });
    }
    if (!result) {
      return NextResponse.json({ error: "This was not removed." }, { status: 404 });
    }

    refreshLeaderboard(change.action);
    // A removed identifier is also left out of the /check index and sitemap,
    // and its own page turns noindex (lib/check-pages.ts). Never throws.
    refreshAllCheckPages(change.action);

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Admin leaderboard API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
