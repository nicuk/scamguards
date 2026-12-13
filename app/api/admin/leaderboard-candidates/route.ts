import { NextResponse } from "next/server";
import { getAdminEmail, notAuthorized } from "@/lib/admin-session";
import { getLeaderboardCandidates } from "@/lib/leaderboard-data";

export const dynamic = "force-dynamic";

/**
 * Identifiers with enough separate reporters for the most-reported list but
 * no moderator-verified report yet (get_leaderboard_candidates, migration
 * 013). A moderator opens their reports and verifies the ones that hold up;
 * only then does the identifier appear on the public list.
 */
export async function GET() {
  try {
    if (!(await getAdminEmail())) return notAuthorized();
    const candidates = await getLeaderboardCandidates(50);
    return NextResponse.json({ candidates });
  } catch (error) {
    console.error("Admin leaderboard candidates API error:", error);
    return NextResponse.json({ error: "Could not load the candidates" }, { status: 500 });
  }
}
