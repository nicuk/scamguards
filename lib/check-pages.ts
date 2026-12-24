import { createReadClient } from "@/lib/supabase/read";
import { createAdminClient } from "@/lib/supabase/server";
import { hasOwnStory } from "@/lib/report-origin";
import {
  buildCheckPath,
  checkTypeToDataType,
  isCheckType,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";

/**
 * Which /check pages exist and should be indexed, and when each last changed.
 *
 * One rule, shared by the sitemap (app/sitemap.ts) and the crawlable index
 * pages (app/check/...): a check page is listed when its identifier has at
 * least one ACTIVE report (the rule the check page itself uses to render;
 * anything else is a 404), no report naming it has an upheld dispute (the
 * leaderboard's rule: any report, any status; such a page is noindex), and a
 * moderator has not taken it off the most-reported list (removed_identifiers;
 * such a page is noindex too). Its
 * last-modified date is the newest active report's created_at, so the
 * sitemap's lastmod only moves when a new report actually changes the page.
 * Only the CHECK_PAGE_LIMIT most recently reported identifiers are listed.
 *
 * The sitemap is stricter than the index pages: it lists only pages with
 * `substantial` set (an active report that tells a story of its own,
 * lib/report-origin.ts). The rest keep their page, stay linked from the
 * index and may be indexed; the sitemap just does not put them forward until
 * a real report arrives.
 */

/** Most check pages listed in the sitemap and the index pages (newest first). */
export const CHECK_PAGE_LIMIT = 5000;

const DATA_TYPE_TO_CHECK_TYPE: Record<string, CheckType> = {
  phone: "phone",
  email: "email",
  bank_account: "account",
};

interface ReportRef {
  status: string | null;
  created_at: string | null;
  description?: string | null;
}

/** One data_points row with its report embedded, as PostgREST returns it. */
export interface CheckPageSourceRow {
  type: string;
  normalized_value: string;
  reports: ReportRef | ReportRef[] | null;
}

export interface IndexableCheckPage {
  type: CheckType;
  canonical: string;
  /** Site-relative path, e.g. /check/phone/60123456789 */
  path: string;
  /** created_at of the newest active report naming this identifier */
  lastModified: Date;
  /** An active report tells a story of its own, so the sitemap lists it. */
  substantial: boolean;
}

/** "phone:60123456789", the key used for upheld-dispute and removal exclusions. */
export function checkPageKey(type: CheckType, canonical: string): string {
  return `${type}:${canonical}`;
}

function toCheckType(dataType: string): CheckType | null {
  return Object.prototype.hasOwnProperty.call(DATA_TYPE_TO_CHECK_TYPE, dataType)
    ? DATA_TYPE_TO_CHECK_TYPE[dataType]
    : null;
}

/**
 * Turn data_points rows into one entry per identifier with an active report.
 * Skips rows whose report is not active, whose identifier would not render
 * (invalid) or would redirect (not already canonical), and rows without a
 * usable date. Newest first, at most `limit` entries.
 */
export function collectCheckPages(
  rows: CheckPageSourceRow[],
  limit: number = CHECK_PAGE_LIMIT,
  excluded: ReadonlySet<string> = new Set()
): IndexableCheckPage[] {
  const byKey = new Map<string, IndexableCheckPage>();

  for (const row of rows) {
    const type = toCheckType(row.type);
    if (!type) continue;
    const value = row.normalized_value;
    // Only an already-canonical value passes (digits only, or a lower-case
    // email with no space or %), so no listed URL can 308 on its own page.
    // check-pages.test.ts pins that for the inputs that would redirect.
    if (!isValidCanonicalIdentifier(type, value)) continue;
    // An upheld dispute on any of its reports, or removed by a moderator:
    // noindex, so not listed
    if (excluded.has(checkPageKey(type, value))) continue;

    const reports = Array.isArray(row.reports)
      ? row.reports
      : row.reports
      ? [row.reports]
      : [];

    let newest: number | null = null;
    let substantial = false;
    for (const report of reports) {
      if (!report || report.status !== "active" || !report.created_at) continue;
      const time = Date.parse(report.created_at);
      if (Number.isNaN(time)) continue;
      if (hasOwnStory(report.description)) substantial = true;
      if (newest === null || time > newest) newest = time;
    }
    if (newest === null) continue;

    const key = checkPageKey(type, value);
    const existing = byKey.get(key);
    if (existing) {
      existing.substantial = existing.substantial || substantial;
      if (newest > existing.lastModified.getTime()) {
        existing.lastModified = new Date(newest);
      }
      continue;
    }
    byKey.set(key, {
      type,
      canonical: value,
      path: buildCheckPath(type, value),
      lastModified: new Date(newest),
      substantial,
    });
  }

  return Array.from(byKey.values())
    .sort(
      (a, b) =>
        b.lastModified.getTime() - a.lastModified.getTime() ||
        a.path.localeCompare(b.path)
    )
    .slice(0, Math.max(0, limit));
}

// --- Crawlable index pages (/check/<type>, /check/<type>/halaman/<n>) ---

/** Links per index page. Small enough to stay a light page on a phone. */
export const CHECK_INDEX_PAGE_SIZE = 500;

export function checkIndexPath(type: CheckType, pageNumber: number): string {
  return pageNumber <= 1 ? `/check/${type}` : `/check/${type}/halaman/${pageNumber}`;
}

export interface CheckIndexPage {
  type: CheckType;
  pageNumber: number;
  totalPages: number;
  path: string;
  items: IndexableCheckPage[];
  /** Newest report among the items; the page changes when this does. */
  lastModified: Date | null;
}

/**
 * Split one type's check pages (newest first) into index pages. Always
 * returns at least page 1, empty when there are no pages of that type.
 */
export function paginateCheckIndex(
  pages: IndexableCheckPage[],
  type: CheckType,
  pageSize: number = CHECK_INDEX_PAGE_SIZE
): CheckIndexPage[] {
  const ofType = pages.filter((p) => p.type === type);
  const totalPages = Math.max(1, Math.ceil(ofType.length / pageSize));
  const out: CheckIndexPage[] = [];
  for (let n = 1; n <= totalPages; n++) {
    const items = ofType.slice((n - 1) * pageSize, n * pageSize);
    out.push({
      type,
      pageNumber: n,
      totalPages,
      path: checkIndexPath(type, n),
      items,
      lastModified: items.length > 0 ? items[0].lastModified : null,
    });
  }
  return out;
}

/**
 * Which index page a /check/<type>[/halaman/<n>] URL shows. "missing" means a
 * 404: an unknown type, a bad page number, or a page past the last one. When
 * the list could not be read (pages === null) the requested page renders as
 * a short-lived "could not be loaded" page instead, so a failed read is never
 * cached as a 404.
 */
export function resolveTypeIndex(
  pages: IndexableCheckPage[] | null,
  type: string,
  pageNumber: number
): { page: CheckIndexPage; readFailed: boolean } | "missing" {
  if (!isCheckType(type) || !Number.isInteger(pageNumber) || pageNumber < 1) return "missing";
  if (pages === null) {
    return {
      readFailed: true,
      page: {
        type,
        pageNumber,
        totalPages: pageNumber,
        path: checkIndexPath(type, pageNumber),
        items: [],
        lastModified: null,
      },
    };
  }
  const page = paginateCheckIndex(pages, type)[pageNumber - 1];
  if (!page) return "missing";
  if (pageNumber > 1 && page.items.length === 0) return "missing";
  return { page, readFailed: false };
}

/**
 * Robots for an index page: noindex only when the list was read and is
 * genuinely empty. A failed read never produces noindex (the page is kept
 * short-lived instead, and the next read fixes it).
 */
export function indexPageRobots(
  itemCount: number,
  readFailed: boolean
): { index: false; follow: true } | undefined {
  return !readFailed && itemCount === 0 ? { index: false, follow: true } : undefined;
}

// --- Upheld disputes (service role: hidden reports keep their flag) ---

const DISPUTE_TYPES = Object.keys(DATA_TYPE_TO_CHECK_TYPE);

/**
 * Every identifier with an upheld dispute on any of its reports, any status,
 * as checkPageKey()s. Reports that are not active are invisible to the anon
 * key, so this reads with the service role (server only; the key has no
 * public prefix). Throws when it cannot read.
 */
export async function fetchUpheldDisputeKeys(): Promise<Set<string>> {
  const supabase = createAdminClient();
  const keys = new Set<string>();
  for (let request = 0; request < MAX_REQUESTS; request++) {
    const from = request * ROWS_PER_REQUEST;
    const { data, error } = await supabase
      .from("data_points")
      .select("type, normalized_value, reports!inner(is_disputed)")
      .in("type", DISPUTE_TYPES)
      .eq("reports.is_disputed", true)
      .order("id", { ascending: true })
      .range(from, from + ROWS_PER_REQUEST - 1);
    if (error) throw new Error(`upheld-dispute read failed: ${error.message}`);
    const page = (data ?? []) as Array<{ type: string; normalized_value: string }>;
    for (const row of page) {
      const type = toCheckType(row.type);
      if (type) keys.add(checkPageKey(type, row.normalized_value));
    }
    if (page.length < ROWS_PER_REQUEST) return keys;
  }
  throw new Error("upheld-dispute read did not finish within its request budget");
}

/** Whether any report naming this identifier has an upheld dispute. Throws when it cannot read. */
export async function hasUpheldDispute(type: CheckType, canonical: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from("data_points")
    .select("id, reports!inner(is_disputed)")
    .eq("type", checkTypeToDataType(type))
    .eq("normalized_value", canonical)
    .eq("reports.is_disputed", true)
    .limit(1);
  if (error) throw new Error(`upheld-dispute read failed: ${error.message}`);
  return (data ?? []).length > 0;
}

// --- Moderator removals (service role: removed_identifiers, migration 014) ---

/**
 * Every identifier a moderator took off the most-reported list, as
 * checkPageKey()s. Treated like an upheld dispute: not listed in the index
 * or the sitemap, and its own page is noindex. The table is readable by the
 * service role only. Throws when it cannot read.
 */
export async function fetchRemovedIdentifierKeys(): Promise<Set<string>> {
  const supabase = createAdminClient();
  const keys = new Set<string>();
  for (let request = 0; request < MAX_REQUESTS; request++) {
    const from = request * ROWS_PER_REQUEST;
    const { data, error } = await supabase
      .from("removed_identifiers")
      .select("type, normalized_value")
      .order("type", { ascending: true })
      .order("normalized_value", { ascending: true })
      .range(from, from + ROWS_PER_REQUEST - 1);
    if (error) throw new Error(`removed-identifier read failed: ${error.message}`);
    const page = (data ?? []) as Array<{ type: string; normalized_value: string }>;
    for (const row of page) {
      const type = toCheckType(row.type);
      if (type) keys.add(checkPageKey(type, row.normalized_value));
    }
    if (page.length < ROWS_PER_REQUEST) return keys;
  }
  throw new Error("removed-identifier read did not finish within its request budget");
}

/** Whether a moderator took this identifier off the most-reported list. Throws when it cannot read. */
export async function isRemovedIdentifier(type: CheckType, canonical: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from("removed_identifiers")
    .select("type")
    .eq("type", checkTypeToDataType(type))
    .eq("normalized_value", canonical)
    .limit(1);
  if (error) throw new Error(`removed-identifier read failed: ${error.message}`);
  return (data ?? []).length > 0;
}

/**
 * Identifiers that must not be listed: an upheld dispute on any report, or
 * removed by a moderator. Throws when either list cannot be read.
 */
export async function fetchExcludedCheckPageKeys(): Promise<Set<string>> {
  const [disputed, removed] = await Promise.all([
    fetchUpheldDisputeKeys(),
    fetchRemovedIdentifierKeys(),
  ]);
  removed.forEach((key) => disputed.add(key));
  return disputed;
}

// Supabase caps one response at 1000 rows by default, so a single
// .limit(5000) silently returned 1000 rows at most. Read in pages instead.
const ROWS_PER_REQUEST = 1000;
// Several rows can name one identifier, so allow more rows than pages.
const MAX_REQUESTS = 20;

/**
 * Read every indexable check page, newest report first. Uses the cookie-free
 * read client so the sitemap and index pages can be statically generated and
 * revalidated (a cookie read would make them render on every request).
 * Leaves out identifiers with an upheld dispute or removed by a moderator.
 * Returns null when the first read, the dispute read or the removal read
 * fails (logged), so callers can tell "no pages" from "could not read".
 * With `scamType` (a reports.scam_type key), only identifiers with an active
 * report of that type.
 */
export async function fetchIndexableCheckPages(
  limit: number = CHECK_PAGE_LIMIT,
  scamType?: string
): Promise<IndexableCheckPage[] | null> {
  try {
    // Without the dispute and removal lists nothing can be listed safely:
    // fail the read
    const excluded = await fetchExcludedCheckPageKeys();
    const supabase = createReadClient();
    const rows: CheckPageSourceRow[] = [];

    for (let request = 0; request < MAX_REQUESTS; request++) {
      const from = request * ROWS_PER_REQUEST;
      let query = supabase
        .from("data_points")
        .select("type, normalized_value, created_at, reports!inner(status, created_at, description)")
        .in("type", Object.keys(DATA_TYPE_TO_CHECK_TYPE))
        .eq("reports.status", "active");
      if (scamType) query = query.eq("reports.scam_type", scamType);
      const { data, error } = await query
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, from + ROWS_PER_REQUEST - 1);

      if (error) {
        console.error("[check-pages] data_points read failed:", error.message);
        if (request === 0) return null;
        break;
      }
      const page = (data ?? []) as unknown as CheckPageSourceRow[];
      rows.push(...page);
      if (page.length < ROWS_PER_REQUEST) break;
      if (collectCheckPages(rows, limit, excluded).length >= limit) break;
    }

    return collectCheckPages(rows, limit, excluded);
  } catch (err) {
    console.error("[check-pages] could not read check pages:", err);
    return null;
  }
}
