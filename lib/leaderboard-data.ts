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
// Failures (checked with next build && next start on Next 14.2):
// - The rows live in Next's data cache (unstable_cache, one hour, tag
//   "most-reported"). When an entry is stale Next returns the old rows and
//   refreshes them in the background; a failed refresh is logged by Next and
//   the old rows stay. So the 300 s page rebuilds never see a failure while
//   cached rows exist, and a good page is never replaced by an error page.
// - A read only fails into a page when there are no cached rows at all: the
//   first request on an empty cache, or the first request after a moderator
//   change cleared the tag (refreshLeaderboard). Then there is no good page
//   to keep (the old one may show an identifier the moderator just took
//   off). The page renders its own "could not be loaded" state, logged, and
//   failed() cuts that page's lifetime to RETRY_AFTER_FAILURE_SECONDS so the
//   next request after that reads again.
// - Nothing here throws. On Next 14.2 an error thrown while rendering a
//   static (ISR) page is not shown through error.tsx: Next answers with its
//   bare "500: Internal Server Error" page. Never rethrow here.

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

/** How long a page that rendered "could not be loaded" is kept before it reads again. */
export const RETRY_AFTER_FAILURE_SECONDS = 60;

// Calling an unstable_cache function lowers the revalidate time of the page
// being rendered to the function's own (Next 14.2 keeps the smallest one).
// This one stores nothing useful; it only shortens the page's lifetime.
const shortenPageLifetime = unstable_cache(async () => true, ["most-reported-retry-after-failure"], {
  revalidate: RETRY_AFTER_FAILURE_SECONDS,
});

/** Log a failed read and keep the page that shows it short-lived. Never throws. */
async function failed(what: string, error: unknown): Promise<{ ok: false }> {
  console.error(`${what} read failed:`, error instanceof Error ? error.message : error);
  try {
    await shortenPageLifetime();
  } catch (markerError) {
    console.error("could not shorten the page lifetime after a failed read:", markerError);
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
 * days, else null. NEVER throws: on any failure it logs and returns null,
 * and the section hides itself, so a failed read can never take the home
 * page down (it is one small section of it).
 */
export async function getTeaserEntries(): Promise<{
  window: Exclude<LeaderboardWindow, "all-time">;
  entries: LeaderboardEntry[];
} | null> {
  try {
    for (const window of ["7-days", "30-days"] as const) {
      const res = await getMostReported({ window, type: null }, TEASER_LIMIT);
      if (!res.ok) return null;
      if (res.value.length > 0) return { window, entries: res.value };
    }
    return null;
  } catch (error) {
    console.error("most-reported teaser hidden, read failed:", error instanceof Error ? error.message : error);
    return null;
  }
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

export interface ListedIdentifier {
  type: string;
  normalized_value: string;
  listed_by: string;
  listed_at: string;
  note: string | null;
}

/** Every identifier a moderator listed, newest first (the dashboard's Unlist card). */
export async function getListedIdentifiers(): Promise<ListedIdentifier[]> {
  const { data, error } = await createAdminClient()
    .from("listed_identifiers")
    .select("type, normalized_value, listed_by, listed_at, note")
    .order("listed_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`listed_identifiers: ${error.message}`);
  return (data ?? []) as ListedIdentifier[];
}
