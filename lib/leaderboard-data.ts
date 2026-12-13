import { unstable_cache } from "next/cache";
import { createReadClient } from "@/lib/supabase/read";
import {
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

// Reads for the most-reported page and the home teaser. Cookie-free (anon
// key, createReadClient) and cached, so neither page leaves static rendering.
//
// SERVER-SAFE, CLIENT-UNSAFE: imported only by server components.
//
// A failed read throws inside the cached function, so a failure is never
// cached, and is caught and logged outside it: the page then shows its
// "could not load" state, never invented rows.

async function readMostReported(days: number | null, dataType: string | null, limit: number) {
  const supabase = createReadClient();
  const { data, error } = await supabase.rpc("get_most_reported", {
    p_days: days,
    p_type: dataType,
    p_limit: limit,
  });
  if (error) throw new Error(`get_most_reported: ${error.message}`);
  return (data ?? []) as unknown[];
}

async function readScamTrends(days: number) {
  const supabase = createReadClient();
  const { data, error } = await supabase.rpc("get_scam_trends", { p_days: days });
  if (error) throw new Error(`get_scam_trends: ${error.message}`);
  return (data ?? []) as unknown[];
}

const cachedMostReported = unstable_cache(readMostReported, ["most-reported"], {
  revalidate: LEADERBOARD_REVALIDATE_SECONDS,
  tags: ["most-reported"],
});

const cachedScamTrends = unstable_cache(readScamTrends, ["scam-trends"], {
  revalidate: LEADERBOARD_REVALIDATE_SECONDS,
  tags: ["most-reported"],
});

export type Loaded<T> = { ok: true; value: T } | { ok: false };

function logFailure(what: string, error: unknown) {
  console.error(`${what} read failed:`, error instanceof Error ? error.message : error);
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
    logFailure("most-reported", error);
    return { ok: false };
  }
}

export async function getScamTrends(days: number): Promise<Loaded<ScamTrends>> {
  try {
    const parsed = parseScamTrends(await cachedScamTrends(days));
    if (!parsed) throw new Error("get_scam_trends returned no usable rows");
    return { ok: true, value: parsed };
  } catch (error) {
    logFailure("scam-trends", error);
    return { ok: false };
  }
}

/**
 * Home teaser: the top entries of the last 7 days, else the last 30 days,
 * else null (the section hides itself).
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
