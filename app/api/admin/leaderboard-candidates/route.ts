import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminEmail, notAuthorized } from "@/lib/admin-session";
import {
  LIST_ALREADY_LISTED_SQLSTATE,
  LIST_NOT_CANDIDATE_SQLSTATE,
  parseListingAction,
} from "@/lib/moderation";
import {
  getLeaderboardCandidates,
  getListedIdentifiers,
  refreshLeaderboard,
} from "@/lib/leaderboard-data";

export const dynamic = "force-dynamic";

/**
 * The moderator's side of the most-reported list (migration 013).
 *
 * GET: candidates (enough separate reporters, no upheld dispute, not listed
 * yet) and the identifiers already listed.
 *
 * POST { action: "list_identifier" | "unlist_identifier", type,
 * normalized_value, note? }: a moderator confirms or withdraws one
 * identifier. The database refuses to list anything that is not a candidate
 * at that moment. Every decision writes an audit row with the admin, the
 * identifier and the counts it was decided on, then clears the list cache.
 */
export async function GET() {
  try {
    if (!(await getAdminEmail())) return notAuthorized();
    const [candidates, listed] = await Promise.all([
      getLeaderboardCandidates(50),
      getListedIdentifiers(),
    ]);
    return NextResponse.json({ candidates, listed });
  } catch (error) {
    console.error("Admin leaderboard candidates API error:", error);
    return NextResponse.json({ error: "Could not load the candidates" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const email = await getAdminEmail();
    if (!email) return notAuthorized();

    const parsed = parseListingAction(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const change = parsed.value;

    const adminClient = createAdminClient();
    const { data: result, error } =
      change.action === "list_identifier"
        ? await adminClient.rpc("admin_list_identifier", {
            p_type: change.type,
            p_normalized_value: change.normalizedValue,
            p_admin: email,
            p_note: change.note,
          })
        : await adminClient.rpc("admin_unlist_identifier", {
            p_type: change.type,
            p_normalized_value: change.normalizedValue,
            p_admin: email,
          });

    if (error?.code === LIST_NOT_CANDIDATE_SQLSTATE) {
      return NextResponse.json(
        {
          error:
            "This is not a candidate any more (too few separate reporters now, an upheld dispute, or a value the list cannot show). Nothing was listed.",
        },
        { status: 409 }
      );
    }
    if (error?.code === LIST_ALREADY_LISTED_SQLSTATE) {
      return NextResponse.json({ error: "This is already listed." }, { status: 409 });
    }
    if (error) {
      console.error(`${change.action} error:`, error);
      return NextResponse.json({ error: "Could not save the decision" }, { status: 500 });
    }
    if (!result) {
      return NextResponse.json({ error: "This is not listed." }, { status: 404 });
    }

    const { error: logError } = await adminClient.from("audit_logs").insert({
      action: change.auditAction,
      metadata: { admin: email, ...(result as Record<string, unknown>) },
    });
    if (logError) console.error("Listing audit log error:", logError);

    refreshLeaderboard(change.auditAction);

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Admin listing API error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
