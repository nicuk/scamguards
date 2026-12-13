import { revalidateTag, unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import {
  LEADERBOARD_CACHE_TAG,
  LEADERBOARD_LIMIT,
  LEADERBOARD_REVALIDATE_SECONDS,
  TEASER_LIMIT,
  WINDOW_DAYS,
  checkTypeToLeaderboardDataType,
  parseLeaderboardRows,
  parseScamTrends,
  type LeaderboardEntry,
  type LeaderboardFilters,
  type LeaderboardWindow,
  type ScamTrends,
} from "@/lib/leaderboard";

// Reads for the most-reported page, the home teaser and the admin
// candidates card.
//
// SERVER ONLY. get_most_reported, get_scam_trends and
// get_leaderboard_candidates are executable by service_role only (migration
// 013), so this module uses the service key (createAdminClient, which reads
// SUPABASE_SERVICE_ROLE_KEY, a variable without a public prefix, so Next
// never puts it in a browser bundle). Only server components and route
// handlers import this file; the client teaser receives plain rows as props.
// The client is cookie-free, so the pages stay static.
//
// Failures: a failed read throws inside the cached function, so a failure is
// never cached. During `next build` it is logged and the page renders its
// "could not be loaded" state (there is no earlier page to keep). At run
// time it is logged and thrown again, so an ISR rebuild fails and Next keeps
// serving the last good page instead of replacing it with an empty one.

async function readMostReported(days: number | null, dataType: string | null, limit: number) {
  const { data, error } = await createAdminClient().rpc("get_most_reported", {
    p_days: days,
    p_type: dataType,
    p_limit: limit,
  });
  if (error) throw new Error(`get_most_reported: ${error.message}`);
  return (data ?? []) as unknown[];
}

async function readScamTrends(days: number) {
  const { data, error } = await createAdminClient().rpc("get_scam_trends", { p_days: days });
  if (error) throw new Error(`get_scam_trends: ${error.message}`);
  return (data ?? []) as unknown[];
}

const cachedMostReported = unstable_cache(readMostReported, ["most-reported"], {
  revalidate: LEADERBOARD_REVALIDATE_SECONDS,
  tags: [LEADERBOARD_CACHE_TAG],
});

const cachedScamTrends = unstable_cache(readScamTrends, ["scam-trends"], {
  revalidate: LEADERBOARD_REVALIDATE_SECONDS,
  tags: [LEADERBOARD_CACHE_TAG],
});

export type Loaded<T> = { ok: true; value: T } | { ok: false };

/** True while `next build` prerenders pages (Next sets NEXT_PHASE then). */
function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * Log a failed read. In production outside the build, throw it again so ISR
 * keeps the stale page; at build time and in `next dev`, render the
 * fallback.
 */
function failed(what: string, error: unknown): { ok: false } {
  console.error(`${what} read failed:`, error instanceof Error ? error.message : error);
  if (process.env.NODE_ENV === "production" && !isBuildPhase()) {
    throw error instanceof Error ? error : new Error(`${what} read failed`);
  }
  return { ok: false };
}

export async function getMostReported(
  filters: LeaderboardFilters,
  limit = LEADERBOARD_LIMIT
): Promise<Loaded<LeaderboardEntry[]>> {
  try {
    const rows = await cachedMostReported(
      WINDOW_DAYS[filters.window],
      filters.type ? checkTypeToLeaderboardDataType(filters.type) : null,
      limit
    );
    return { ok: true, value: parseLeaderboardRows(rows) };
  } catch (error) {
    return failed("most-reported", error);
  }
}

export async function getScamTrends(days: number): Promise<Loaded<ScamTrends>> {
  try {
    const parsed = parseScamTrends(await cachedScamTrends(days));
    if (!parsed) throw new Error("get_scam_trends returned no usable rows");
    return { ok: true, value: parsed };
  } catch (error) {
    return failed("scam-trends", error);
  }
}

/**
 * Home teaser: the top entries of the last 7 days, else of the last 30
 * days, else null (the section hides itself; also when the read failed at
 * build time).
 */
export async function getTeaserEntries(): Promise<{
  window: Exclude<LeaderboardWindow, "all-time">;
  entries: LeaderboardEntry[];
} | null> {
  for (const window of ["7-days", "30-days"] as const) {
    const res = await getMostReported({ window, type: null }, TEASER_LIMIT);
    if (!res.ok) return null;
    if (res.value.length > 0) return { window, entries: res.value };
  }
  return null;
}

/**
 * Clear the cached list and trends after a moderator changes a report or a
 * dispute. The pages that read them rebuild on their next request. A
 * failure is logged, not thrown: the moderator's change has already been
 * saved, and the cache expires within the hour anyway.
 */
export function refreshLeaderboard(reason: string): void {
  try {
    revalidateTag(LEADERBOARD_CACHE_TAG);
  } catch (error) {
    console.error(`revalidateTag(${LEADERBOARD_CACHE_TAG}) after ${reason} failed:`, error);
  }
}

// ---------------------------------------------------------------------------
// Admin: identifiers waiting for a moderator (never cached)
// ---------------------------------------------------------------------------

export interface LeaderboardCandidate {
  type: string;
  normalized_value: string;
  distinct_sources: number;
  total_reports: number;
  evidence_reports: number;
  first_reported: string | null;
  last_reported: string | null;
  report_ids: string[];
}

export async function getLeaderboardCandidates(limit = 50): Promise<LeaderboardCandidate[]> {
  const { data, error } = await createAdminClient().rpc("get_leaderboard_candidates", {
    p_limit: limit,
  });
  if (error) throw new Error(`get_leaderboard_candidates: ${error.message}`);
  return (data ?? []) as LeaderboardCandidate[];
}
