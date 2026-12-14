import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminEmail, notAuthorized } from "@/lib/admin-session";
import {
  REMOVE_ALREADY_REMOVED_SQLSTATE,
  REMOVE_REFUSED_SQLSTATE,
  parseLeaderboardAction,
  type LeaderboardChange,
} from "@/lib/moderation";
import { getHiddenNames, getNamedIdentifiers, isMissingFunction, readAgreedNames } from "@/lib/agreed-names-data";
import { nameKey } from "@/lib/agreed-names";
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
 *
 * POST { action: "hide_name" | "restore_name", ... }: hide the name shown
 * for one identifier (migration 015), keeping the identifier on the list,
 * or show it again. Audited the same way. Before 015 is applied: 503.
 *
 * GET also gives each listed row's agreed name (agreed_name, or null), every
 * identifier that shows a name now, listed or not (namedIdentifiers), and
 * the hidden names (hiddenNames); both null before 015 is applied.
 */
const RPC: Record<LeaderboardChange["action"], string> = {
  remove_identifier: "admin_remove_identifier",
  restore_identifier: "admin_restore_identifier",
  hide_name: "admin_hide_reported_name",
  restore_name: "admin_restore_reported_name",
};

function rpcArgs(change: LeaderboardChange, email: string): Record<string, unknown> {
  const base = { p_type: change.type, p_normalized_value: change.normalizedValue, p_admin: email };
  return change.action === "remove_identifier" || change.action === "hide_name" ? { ...base, p_note: change.note } : base;
}

const isNameAction = (a: LeaderboardChange["action"]) => a === "hide_name" || a === "restore_name";

export async function GET() {
  try {
    if (!(await getAdminEmail())) return notAuthorized();
    const [rows, removed, hiddenNames, namedIdentifiers] = await Promise.all([
      getLeaderboardAdmin(100),
      getRemovedIdentifiers(),
      getHiddenNames(),
      getNamedIdentifiers(),
    ]);
    const onList = rows.filter((r) => r.state === "public");
    // never throws: no names before 015, or when the read fails (logged)
    const names = await readAgreedNames(onList.map((r) => ({ type: r.type, normalized_value: r.normalized_value })));
    return NextResponse.json({
      onList: onList.map((r) => ({ ...r, agreed_name: names.get(nameKey(r.type, r.normalized_value)) ?? null })),
      heldByDispute: rows.filter((r) => r.state === "disputed"),
      removed,
      hiddenNames,
      namedIdentifiers,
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

    const { data: result, error } = await createAdminClient().rpc(RPC[change.action], rpcArgs(change, email));
    const names = isNameAction(change.action);

    if (error && names && isMissingFunction(error)) {
      console.error(`${change.action}: migration 015 is not applied:`, error.message);
      return NextResponse.json({ error: "Hiding names needs database migration 015 applied first." }, { status: 503 });
    }
    if (error?.code === REMOVE_ALREADY_REMOVED_SQLSTATE) {
      return NextResponse.json({ error: names ? "This name is already hidden." : "This is already removed." }, { status: 409 });
    }
    if (error?.code === REMOVE_REFUSED_SQLSTATE) {
      return NextResponse.json(
        {
          error: names
            ? "This name cannot be hidden: no report names this identifier, or the list cannot show this type or value."
            : "This cannot be removed: no report names it, or the list cannot show this type or value.",
        },
        { status: 422 }
      );
    }
    if (error) {
      console.error(`${change.action} error:`, error);
      return NextResponse.json({ error: "Could not save the decision" }, { status: 500 });
    }
    if (!result) {
      return NextResponse.json({ error: names ? "This name was not hidden." : "This was not removed." }, { status: 404 });
    }

    refreshLeaderboard(change.action);
    // A removed identifier is also left out of the /check index and sitemap,
    // and its own page turns noindex (lib/check-pages.ts); a hidden name
    // leaves its check page and share card. Never throws.
    refreshAllCheckPages(change.action);

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Admin leaderboard API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
