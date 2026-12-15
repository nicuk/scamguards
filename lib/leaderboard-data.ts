import { revalidateTag, unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import {
  LEADERBOARD_CACHE_TAG,
  HOME_TOP_LIMIT,
  LEADERBOARD_LIMIT,
  LEADERBOARD_REVALIDATE_SECONDS,
  WINDOW_DAYS,
  checkTypeToLeaderboardDataType,
  parseLeaderboardRows,
  parseScamTrends,
  type LeaderboardEntry,
  type LeaderboardFilters,
  type LeaderboardWindow,
  type MostReportedRow,
  type ScamTrends,
} from "@/lib/leaderboard";
import type { CheckType } from "@/lib/utils/check-url";
import {
  STORY_FOLLOW_UP_ROWS,
  STORY_ROW_LIMIT,
  pickStories,
  storyKey,
  type Story,
  type StoryKey,
} from "@/lib/leaderboard-stories";
import { readAgreedNames, type IdentifierKey } from "@/lib/agreed-names-data";
import { nameKey } from "@/lib/agreed-names";

// Reads for the most-reported page, the home page's Top 10 and the admin
// leaderboard cards.
//
// SERVER ONLY. get_public_leaderboard, get_public_leaderboard_admin
// (migration 014) and get_scam_trends (013) are executable by service_role
// only, so this module uses the service key (createAdminClient, which reads
// SUPABASE_SERVICE_ROLE_KEY, a variable without a public prefix, so Next
// never puts it in a browser bundle). Only server components and route
// handlers import this file; the client teaser receives plain rows as props.
// The client is cookie-free, so the pages stay static.
//
// Failures (checked with next build && next start on Next 14.2):
// - The rows live in Next's data cache (unstable_cache,
//   LEADERBOARD_REVALIDATE_SECONDS = 300 s, tag "most-reported"). When an entry is stale Next returns the old rows and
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
// - An EMPTY list is not trusted from the cache: it may have been cached on
//   a database that had no rows yet (at build time, or before a migration),
//   and with a bar of one report it should fill quickly. So an empty cached
//   list is read once more past the cache, and the page is kept short-lived
//   (RETRY_AFTER_FAILURE_SECONDS) while it stays empty. Cheap: at most one
//   extra read per view per minute, and only while that view is empty.
// - Nothing here throws. On Next 14.2 an error thrown while rendering a
//   static (ISR) page is not shown through error.tsx: Next answers with its
//   bare "500: Internal Server Error" page. Never rethrow here.

async function readMostReported(days: number | null, dataType: string | null, limit: number) {
  const client = createAdminClient();
  const { data, error } = await client.rpc("get_public_leaderboard", {
    p_days: days,
    p_type: dataType,
    p_limit: limit,
  });
  if (error) throw new Error(`get_public_leaderboard: ${error.message}`);
  const rows = (data ?? []) as unknown[];
  return withAgreedNames(client, await withStories(client, rows));
}

/**
 * Add each row's agreed name (lib/agreed-names.ts, migration 015), or null.
 * One read for the whole list, inside the cached read, so the cached rows
 * hold only the shown spelling and counts, never the names behind them.
 * Before 015 is applied, or on any failure, every row gets null (logged by
 * readAgreedNames): a name never takes the list down. Never throws.
 */
export async function withAgreedNames(client: Pick<ReturnType<typeof createAdminClient>, "rpc">, rows: unknown[]): Promise<unknown[]> {
  const keys: IdentifierKey[] = [];
  for (const r of rows) {
    const row = r as Partial<MostReportedRow> | null;
    if (row && typeof row.type === "string" && typeof row.normalized_value === "string") {
      keys.push({ type: row.type, normalized_value: row.normalized_value });
    }
  }
  const names = await readAgreedNames(keys, client);
  return rows.map((r) => {
    const row = r as Partial<MostReportedRow>;
    return { ...row, agreed_name: names.get(nameKey(String(row.type), String(row.normalized_value))) ?? null };
  });
}

type StoryClient = Pick<ReturnType<typeof createAdminClient>, "from">;

/** A value quoted for a PostgREST logic filter (or=...), where , . : ( ) are syntax. */
function pgrstQuote(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

/**
 * The exact (type, value) pairs as one PostgREST filter on data_points, so a
 * phone's value never matches an account that happens to share its digits.
 */
export function storyPairFilter(keys: StoryKey[]): string {
  return keys
    .map((k) => `and(type.eq.${pgrstQuote(k.type)},normalized_value.eq.${pgrstQuote(k.normalized_value)})`)
    .join(",");
}

async function readStoryRows(client: StoryClient, keys: StoryKey[], limit: number): Promise<unknown[]> {
  const { data, error } = await client
    .from("reports")
    .select("description, created_at, status, is_disputed, data_points!inner(type, normalized_value)")
    .eq("status", "active")
    .eq("is_disputed", false)
    .or(storyPairFilter(keys), { referencedTable: "data_points" })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? data : [];
}

/**
 * Add each row's story (lib/leaderboard-stories.ts). One read for the whole
 * list, newest first, capped at STORY_ROW_LIMIT rows. When the cap is hit, a
 * heavily reported identifier may have crowded the others out, so each
 * identifier still without a story gets its own small read
 * (STORY_FOLLOW_UP_ROWS), in parallel. Only the masked snippet and a date are
 * added, so the cached rows never hold a description.
 *
 * A failed read is logged and the rows come back without stories, marked
 * story_read_failed, so getMostReported can retry past the cache and keep
 * the page short-lived instead of caching a story-less list for 300 s. A
 * story never takes the list down.
 */
export async function withStories(client: StoryClient, rows: unknown[]): Promise<unknown[]> {
  const keys: StoryKey[] = [];
  for (const r of rows) {
    const row = r as Partial<MostReportedRow> | null;
    if (row && typeof row.type === "string" && typeof row.normalized_value === "string") {
      keys.push({ type: row.type, normalized_value: row.normalized_value });
    }
  }
  if (keys.length === 0) return rows;
  let stories: Map<string, Story>;
  try {
    const first = await readStoryRows(client, keys, STORY_ROW_LIMIT);
    stories = pickStories(first, keys);
    if (first.length >= STORY_ROW_LIMIT) {
      const starved = keys.filter((k) => !stories.has(storyKey(k.type, k.normalized_value)));
      const more = await Promise.all(starved.map((k) => readStoryRows(client, [k], STORY_FOLLOW_UP_ROWS)));
      stories = pickStories([...first, ...more.flat()], keys);
    }
  } catch (error) {
    console.error("most-reported stories read failed, showing the list without them:", error instanceof Error ? error.message : error);
    return rows.map((r) => ({ ...(r as object), story: null, story_read_failed: true }));
  }
  return rows.map((r) => {
    const row = r as Partial<MostReportedRow>;
    const story = stories.get(storyKey(String(row.type), String(row.normalized_value))) ?? null;
    return { ...row, story };
  });
}

const storiesFailed = (rows: unknown[]) =>
  rows.some((r) => (r as Partial<MostReportedRow> | null)?.story_read_failed === true);

const withoutFailureMark = (rows: unknown[]) =>
  rows.map((r) => {
    const { story_read_failed: _drop, ...rest } = r as MostReportedRow;
    return rest;
  });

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

async function keepPageShortLived(after: string): Promise<void> {
  try {
    await shortenPageLifetime();
  } catch (markerError) {
    console.error(`could not shorten the page lifetime after ${after}:`, markerError);
  }
}

/** Log a failed read and keep the page that shows it short-lived. Never throws. */
async function failed(what: string, error: unknown): Promise<{ ok: false }> {
  console.error(`${what} read failed:`, error instanceof Error ? error.message : error);
  await keepPageShortLived("a failed read");
  return { ok: false };
}

export async function getMostReported(
  filters: LeaderboardFilters,
  limit = LEADERBOARD_LIMIT
): Promise<Loaded<LeaderboardEntry[]>> {
  try {
    const args = [
      WINDOW_DAYS[filters.window],
      filters.type ? checkTypeToLeaderboardDataType(filters.type) : null,
      limit,
    ] as const;
    let rows = await cachedMostReported(...args);
    if (rows.length === 0) {
      // possibly cached before the database had rows: see the header
      await keepPageShortLived("an empty list");
      rows = await readMostReported(...args);
    }
    if (storiesFailed(rows)) {
      // the cached rows were stored after a failed story read: try the
      // stories again past the cache, and keep this page short-lived
      await keepPageShortLived("a failed story read");
      rows = await withStories(createAdminClient(), withoutFailureMark(rows));
    }
    return { ok: true, value: parseLeaderboardRows(rows) };
  } catch (error) {
    return failed("most-reported", error);
  }
}

/**
 * The "separate reporters" count the public list shows for one identifier
 * (migration 014's counting), from the same cached read as the list
 * filtered to its type, or null when it is not on the list or the read
 * fails (logged). The share text and the share card use it, so a shared
 * count matches the list. Never throws.
 */
export async function getLeaderboardCount(type: CheckType, canonical: string): Promise<number | null> {
  try {
    const rows = await cachedMostReported(null, checkTypeToLeaderboardDataType(type), LEADERBOARD_LIMIT);
    const hit = parseLeaderboardRows(rows).find((e) => e.checkType === type && e.canonical === canonical);
    return hit && hit.distinctSources > 0 ? hit.distinctSources : null;
  } catch (error) {
    console.error("leaderboard count read failed, using the check page's count:", error instanceof Error ? error.message : error);
    return null;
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
 * The home page's "Top 10 most reported": the all-time list (traffic is
 * low, so a weekly list would be mostly empty), or null when it is empty.
 * NEVER throws: on any failure it logs and returns null, and the section
 * hides itself, so a failed read can never take the home page down.
 */
export async function getHomeTopEntries(): Promise<LeaderboardEntry[] | null> {
  try {
    const res = await getMostReported({ window: "all-time", type: null }, HOME_TOP_LIMIT);
    if (!res.ok || res.value.length === 0) return null;
    return res.value;
  } catch (error) {
    console.error("home top 10 hidden, read failed:", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Clear the cached list and trends after a moderator changes a report or a
 * dispute. The pages that read them rebuild on their next request. A
 * failure is logged, not thrown: the moderator's change has already been
 * saved, and the cache expires within LEADERBOARD_REVALIDATE_SECONDS anyway.
 */
export function refreshLeaderboard(reason: string): void {
  try {
    revalidateTag(LEADERBOARD_CACHE_TAG);
  } catch (error) {
    console.error(`revalidateTag(${LEADERBOARD_CACHE_TAG}) after ${reason} failed:`, error);
  }
}

// ---------------------------------------------------------------------------
// Admin: what is on the list, what a disputed flag holds back, what a
// moderator removed (never cached)
// ---------------------------------------------------------------------------

export interface DisputedReport {
  id: string;
  status: string;
  /** False: the flag has no upheld dispute behind it (probably stale). */
  upheld_dispute_on_record: boolean;
}

/** get_public_leaderboard_admin (migration 014) */
export interface LeaderboardAdminRow {
  state: "public" | "disputed";
  type: string;
  normalized_value: string;
  distinct_sources: number;
  total_reports: number;
  evidence_reports: number;
  first_reported: string | null;
  last_reported: string | null;
  scam_types: string[] | null;
  report_ids: string[];
  disputed_reports: DisputedReport[] | null;
}

export async function getLeaderboardAdmin(limit = 100): Promise<LeaderboardAdminRow[]> {
  const { data, error } = await createAdminClient().rpc("get_public_leaderboard_admin", {
    p_limit: limit,
  });
  if (error) throw new Error(`get_public_leaderboard_admin: ${error.message}`);
  return (data ?? []) as LeaderboardAdminRow[];
}

export interface RemovedIdentifier {
  type: string;
  normalized_value: string;
  removed_by: string;
  removed_at: string;
  note: string | null;
}

/** Every identifier a moderator removed, newest first (the Restore card). */
export async function getRemovedIdentifiers(): Promise<RemovedIdentifier[]> {
  const { data, error } = await createAdminClient()
    .from("removed_identifiers")
    .select("type, normalized_value, removed_by, removed_at, note")
    .order("removed_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`removed_identifiers: ${error.message}`);
  return (data ?? []) as RemovedIdentifier[];
}
