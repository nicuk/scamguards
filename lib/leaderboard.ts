/**
 * The public "most reported" list and the scam trends beside it.
 *
 * Pure helpers only (no database, no Next.js): parsing the RPC rows, the
 * page's URL scheme, display formatting and JSON-LD. The reads live in
 * lib/leaderboard-data.ts.
 *
 * THE BAR is decided in SQL (public.public_leaderboard_bar in
 * supabase/migrations/014_public_top10.sql) and mirrored here.
 * lib/__tests__/leaderboard.test.ts reads the migration and fails if the two
 * disagree; supabase/tests/public_top10.sql tests the SQL side at its
 * boundaries. Change one, change both.
 *
 * The list is automatic: an identifier appears once enough separate
 * reporters name it, unless a moderator upheld a dispute about it or
 * removed it. Nobody checks each entry first, and the public copy says so.
 */

import { PLATFORMS, SCAM_TYPES } from "@/lib/constants";
import {
  buildCheckPath,
  checkTypeLabel,
  formatIdentifierDisplay,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";
import { heatLevelFor, type HeatLevel } from "@/lib/trust";
import { parseStory, type Story } from "@/lib/leaderboard-story";
import { parseAgreedName, type AgreedName } from "@/lib/agreed-names";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import {
  SITE_URL,
  generateBreadcrumbSchema,
  generatePageGraphSchema,
} from "@/lib/seo-config";

// ---------------------------------------------------------------------------
// The bar and the privacy floor (mirrors of the SQL; see header)
// ---------------------------------------------------------------------------

export const LEADERBOARD_BAR = {
  /** Separate reporters (distinct sources) among the counted reports. */
  /**
   * 1 (the owner's decision): one user report from a known source is enough,
   * so an entry can rest on a single report. The public copy says so in
   * words, not from this number; lib/__tests__/leaderboard.test.ts pins the
   * two together, so changing the bar fails until the copy is reviewed.
   */
  minSeparateReporters: 1,
  /**
   * No moderator step before an entry appears (the owner's decision; a
   * moderator can remove one afterwards). If this is ever set to true the
   * list shows nothing: there is no listing step to satisfy any more.
   */
  requiresModeratorListing: false,
} as const;

/**
 * A scam type or platform is named in the trends only with at least this
 * many reports now, and none or at least this many before; the rest are
 * folded into "Other".
 */
export const TRENDS_PRIVACY_FLOOR = 3;
/** Platforms named in the trends; the rest are "Other". */
export const TRENDS_TOP_PLATFORMS = 6;

/** Rows on the full page, and in the home page's Top 10. */
export const LEADERBOARD_LIMIT = 50;
export const HOME_TOP_LIMIT = 10;

/**
 * How long the list and trend data stay cached, in seconds: the same 300 as
 * the /most-reported page's own revalidate, so with a bar of one report a
 * new report shows up within about five minutes. The admin routes also
 * clear it (LEADERBOARD_CACHE_TAG) whenever a moderator changes a report, a
 * dispute or a removal, so moderator decisions show on the next rebuild.
 */
export const LEADERBOARD_REVALIDATE_SECONDS = 300;
export const LEADERBOARD_CACHE_TAG = "most-reported";

// ---------------------------------------------------------------------------
// Windows, types and the URL scheme
// ---------------------------------------------------------------------------

export type LeaderboardWindow = "all-time" | "30-days" | "7-days";

export const LEADERBOARD_WINDOWS: LeaderboardWindow[] = ["7-days", "30-days", "all-time"];

/** The unfiltered page (/most-reported) shows this window. */
export const DEFAULT_WINDOW: LeaderboardWindow = "all-time";

export const WINDOW_DAYS: Record<LeaderboardWindow, number | null> = {
  "7-days": 7,
  "30-days": 30,
  "all-time": null,
};

export const WINDOW_LABELS: Record<LeaderboardWindow, { en: string; ms: string }> = {
  "7-days": { en: "Last 7 days", ms: "7 hari lepas" },
  "30-days": { en: "Last 30 days", ms: "30 hari lepas" },
  "all-time": { en: "All time", ms: "Sepanjang masa" },
};

/** Identifier types that can be listed: the ones a /check page renders. */
export const LEADERBOARD_TYPES: CheckType[] = ["phone", "account", "email"];

/** data_points.type for each listable check type, and back. */
const DATA_TYPE_BY_CHECK_TYPE: Record<CheckType, string> = {
  phone: "phone",
  account: "bank_account",
  email: "email",
};

export function dataTypeToCheckType(dataType: string): CheckType | null {
  for (const t of LEADERBOARD_TYPES) {
    if (DATA_TYPE_BY_CHECK_TYPE[t] === dataType) return t;
  }
  return null;
}

export function checkTypeToLeaderboardDataType(type: CheckType): string {
  return DATA_TYPE_BY_CHECK_TYPE[type];
}

export const TYPE_FILTER_LABELS: Record<CheckType, string> = {
  phone: "Phone numbers",
  account: "Bank accounts",
  email: "Emails",
};

export const TYPE_FILTER_LABELS_MS: Record<CheckType, string> = {
  phone: "Nombor telefon",
  account: "Akaun bank",
  email: "E-mel",
};

export interface LeaderboardFilters {
  window: LeaderboardWindow;
  type: CheckType | null;
}

/**
 * Path segments after /most-reported: [], [window], [type] or [type, window].
 * The default window has no segment of its own, so every view has exactly
 * one URL. Anything else is null (the route answers 404).
 */
export function parseLeaderboardSegments(
  segments: string[] | undefined | null
): LeaderboardFilters | null {
  const s = segments ?? [];
  if (s.length > 2) return null;

  const isWindow = (v: string): v is LeaderboardWindow =>
    (LEADERBOARD_WINDOWS as string[]).includes(v) && v !== DEFAULT_WINDOW;
  const isType = (v: string): v is CheckType => (LEADERBOARD_TYPES as string[]).includes(v);

  if (s.length === 0) return { window: DEFAULT_WINDOW, type: null };
  if (s.length === 1) {
    if (isWindow(s[0])) return { window: s[0], type: null };
    if (isType(s[0])) return { window: DEFAULT_WINDOW, type: s[0] };
    return null;
  }
  if (isType(s[0]) && isWindow(s[1])) return { window: s[1], type: s[0] };
  return null;
}

export function leaderboardSegments(filters: LeaderboardFilters): string[] {
  const out: string[] = [];
  if (filters.type) out.push(filters.type);
  if (filters.window !== DEFAULT_WINDOW) out.push(filters.window);
  return out;
}

export function leaderboardPath(filters: LeaderboardFilters): string {
  const segs = leaderboardSegments(filters);
  return segs.length ? `/most-reported/${segs.join("/")}` : "/most-reported";
}

/** Every view, for generateStaticParams. */
export function allLeaderboardFilters(): LeaderboardFilters[] {
  const out: LeaderboardFilters[] = [];
  for (const type of [null, ...LEADERBOARD_TYPES]) {
    for (const window of LEADERBOARD_WINDOWS) out.push({ window, type });
  }
  return out;
}

export function isDefaultView(filters: LeaderboardFilters): boolean {
  return filters.window === DEFAULT_WINDOW && filters.type === null;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

/** Row shape returned by the get_public_leaderboard RPC (migration 014). */
export interface MostReportedRow {
  type: string;
  normalized_value: string;
  value: string | null;
  distinct_sources: number | null;
  total_reports: number | null;
  evidence_reports: number | null;
  first_reported: string | null;
  last_reported: string | null;
  top_scam_type: string | null;
  /** Every scam type reported for it, most reported first. */
  scam_types: string[] | null;
  heat_level: string | null;
  /** Added by lib/leaderboard-data.ts after the read: a masked excerpt, or null. */
  story?: Story | null;
  /** Set by withStories when the story read failed (lib/leaderboard-data.ts). */
  story_read_failed?: boolean;
  /** Added by withAgreedNames (lib/leaderboard-data.ts): the agreed name, or null. */
  agreed_name?: AgreedName | null;
}

export interface LeaderboardEntry {
  rank: number;
  checkType: CheckType;
  canonical: string;
  display: string;
  typeLabel: string;
  path: string;
  distinctSources: number;
  totalReports: number;
  evidenceReports: number;
  firstReported: string | null;
  lastReported: string | null;
  topScamType: string;
  /** Known scam types reported for it, most reported first (never empty). */
  scamTypes: string[];
  heatLevel: HeatLevel;
  /** One masked excerpt from its newest usable report (lib/leaderboard-stories.ts), or null. */
  story: Story | null;
  /**
   * The name at least two separate reporters gave for it (lib/agreed-names.ts),
   * or null. Always shown with its qualifier: it may be fake or stolen.
   */
  agreedName: AgreedName | null;
}

function count(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** True when the row meets the bar (the SQL already applied it). */
export function meetsBar(e: { distinctSources: number }): boolean {
  const needsListing: boolean = LEADERBOARD_BAR.requiresModeratorListing;
  return !needsListing && e.distinctSources >= LEADERBOARD_BAR.minSeparateReporters;
}

/** Known scam types from the row, most reported first, never empty. */
function scamTypesOf(raw: Partial<MostReportedRow>, top: string): string[] {
  const list = Array.isArray(raw.scam_types) ? raw.scam_types : [];
  const out: string[] = [];
  for (const t of list) {
    const key = typeof t === "string" && KNOWN_SCAM_TYPES.has(t) ? t : "other";
    if (!out.includes(key)) out.push(key);
  }
  return out.length > 0 ? out : [top];
}

/**
 * Map RPC rows to entries, keeping the database's order. A row whose type
 * has no /check page, whose value that page would reject, or whose counts
 * miss the bar is dropped and logged rather than shown: the SQL should never
 * send one, so a drop means the two sides disagree.
 */
export function parseLeaderboardRows(data: unknown): LeaderboardEntry[] {
  if (!Array.isArray(data)) return [];
  const out: LeaderboardEntry[] = [];
  const dropped: string[] = [];

  for (const raw of data as Partial<MostReportedRow>[]) {
    if (!raw || typeof raw !== "object") continue;
    const checkType = typeof raw.type === "string" ? dataTypeToCheckType(raw.type) : null;
    const canonical = typeof raw.normalized_value === "string" ? raw.normalized_value : "";
    if (!checkType || !isValidCanonicalIdentifier(checkType, canonical)) {
      dropped.push(`${String(raw.type)}: invalid identifier`);
      continue;
    }
    const entry = {
      distinctSources: count(raw.distinct_sources),
      totalReports: count(raw.total_reports),
      evidenceReports: count(raw.evidence_reports),
    };
    if (!meetsBar(entry)) {
      dropped.push(`${checkType}: below the bar`);
      continue;
    }
    const topScamType =
      typeof raw.top_scam_type === "string" && KNOWN_SCAM_TYPES.has(raw.top_scam_type)
        ? raw.top_scam_type
        : "other";
    out.push({
      rank: out.length + 1,
      checkType,
      canonical,
      display: formatIdentifierDisplay(checkType, canonical),
      typeLabel: checkTypeLabel(checkType),
      path: buildCheckPath(checkType, canonical),
      ...entry,
      firstReported: typeof raw.first_reported === "string" ? raw.first_reported : null,
      lastReported: typeof raw.last_reported === "string" ? raw.last_reported : null,
      topScamType,
      scamTypes: scamTypesOf(raw, topScamType),
      heatLevel: heatLevelFor(entry.distinctSources),
      story: parseStory(raw.story),
      agreedName: parseAgreedName(raw.agreed_name),
    });
  }

  if (dropped.length > 0) {
    console.error("get_public_leaderboard: dropped rows the page cannot show:", dropped);
  }
  return out;
}

/** "13 Dec 2026", in Malaysian time, the same on server and browser. */
export function formatReportDate(iso: string | null, lang: "en" | "ms" = "en"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "ms" ? "ms-MY" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kuala_Lumpur",
  }).format(d);
}

export { scamTypeShortLabel };

// ---------------------------------------------------------------------------
// SEO
// ---------------------------------------------------------------------------

// Malay first, for the search "senarai scammer" (the owner's choice), and
// short enough (under 60 characters) for results to show whole, so no suffix.
export const LEADERBOARD_TITLE = "Senarai Scammer Malaysia: Nombor & Akaun Bank Dilaporkan";
export const LEADERBOARD_DESCRIPTION =
  "Senarai nombor, akaun bank & emel yang dilaporkan pengguna. Numbers, accounts & emails reported on ScamGuards; one user report can list one. Not verified.";

/** Title and description for one view. The unfiltered page uses the constants. */
export function leaderboardMeta(filters: LeaderboardFilters): { title: string; description: string } {
  if (isDefaultView(filters)) {
    return { title: LEADERBOARD_TITLE, description: LEADERBOARD_DESCRIPTION };
  }
  const what = filters.type ? TYPE_FILTER_LABELS[filters.type] : "Numbers & Accounts";
  const when = WINDOW_LABELS[filters.window].en;
  return {
    title: `Most Reported ${what}, ${when} | ScamGuards`,
    description: `${what} reported on ScamGuards (${when.toLowerCase()}), by separate sources. One user report can list one. Not verified, not legal proof.`,
  };
}

/** WebPage + BreadcrumbList + ItemList of the rows actually rendered. */
export function buildLeaderboardJsonLd(
  entries: LeaderboardEntry[],
  filters: LeaderboardFilters,
  name: string,
  description: string
) {
  const pageUrl = `${SITE_URL}${leaderboardPath(filters)}`;
  const crumbs = [
    { name: "Home", url: SITE_URL },
    { name: "Most Reported", url: `${SITE_URL}/most-reported` },
  ];
  if (!isDefaultView(filters)) crumbs.push({ name, url: pageUrl });

  const extras: Record<string, unknown>[] = [generateBreadcrumbSchema(crumbs)];
  if (entries.length > 0) {
    extras.push({
      "@type": "ItemList",
      name,
      numberOfItems: entries.length,
      itemListOrder: "https://schema.org/ItemListOrderDescending",
      itemListElement: entries.map((e) => ({
        "@type": "ListItem",
        position: e.rank,
        name: `${e.typeLabel} ${e.display}`,
        url: `${SITE_URL}${e.path}`,
      })),
    });
  }
  return generatePageGraphSchema(pageUrl, name, description, extras);
}

// ---------------------------------------------------------------------------
// Trends
// ---------------------------------------------------------------------------

export type TrendChange =
  | { kind: "new" }
  | { kind: "up"; pct: number }
  | { kind: "down"; pct: number }
  | { kind: "same" }
  | { kind: "unknown" };

/**
 * Change against the previous window. "unknown" when a side is not shown
 * (an amount from fewer than 3 reports); "new" when there was nothing before.
 */
export function trendChange(current: number | null, previous: number | null): TrendChange {
  if (current === null || previous === null) return { kind: "unknown" };
  if (previous === 0) return current === 0 ? { kind: "same" } : { kind: "new" };
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { kind: "same" };
  return pct > 0 ? { kind: "up", pct } : { kind: "down", pct: -pct };
}

/**
 * Whether a scam type or platform may be named: at least the floor now, and
 * none or at least the floor before (the same rule as get_scam_trends). A
 * named bucket then never hides a 1 or 2 that the total minus the other
 * buckets would give away.
 */
export function mayNameBucket(current: number, previous: number): boolean {
  return (
    current >= TRENDS_PRIVACY_FLOOR && (previous === 0 || previous >= TRENDS_PRIVACY_FLOOR)
  );
}

export interface TrendBucket {
  key: string;
  label: string;
  current: number;
  previous: number;
  change: TrendChange;
}

/**
 * True when the trends name at least one scam type or platform. Otherwise
 * every bucket folded into "Other" (or there were too few reports to name
 * any), and the section shows nothing worth reading, so the page leaves it
 * out. The folding rule itself is unchanged: this only decides whether to
 * render what it already allows.
 */
export function hasNamedTrend(t: ScamTrends): boolean {
  return t.scamTypes.some((b) => b.key !== "other") || t.platforms.some((b) => b.key !== "Other");
}

export interface ScamTrends {
  windowDays: number;
  reports: { current: number; previous: number; change: TrendChange };
  amountReports: { current: number; previous: number };
  amountTotal: { current: number | null; previous: number | null; change: TrendChange };
  amountMedian: { current: number | null; previous: number | null };
  scamTypes: TrendBucket[];
  platforms: TrendBucket[];
}

interface TrendRow {
  metric: string;
  bucket: string | null;
  current_value: number | string | null;
  previous_value: number | string | null;
}

const KNOWN_SCAM_TYPES = new Set(Object.keys(SCAM_TYPES));
const KNOWN_PLATFORMS = new Set<string>(PLATFORMS);

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function bucketOrder(a: TrendBucket, b: TrendBucket, otherKey: string): number {
  if (a.key === otherKey && b.key !== otherKey) return 1;
  if (b.key === otherKey && a.key !== otherKey) return -1;
  return b.current - a.current || a.label.localeCompare(b.label);
}

/**
 * Map get_scam_trends rows. The SQL already applies the floor; it is applied
 * again here, so a named bucket the rule does not allow, an unknown bucket
 * name, or an amount from fewer than 3 reports never reaches the page even
 * if the SQL changed: such a bucket is folded into "Other" (so the buckets
 * still add up) and logged. Null when the rows are not usable at all.
 */
export function parseScamTrends(data: unknown): ScamTrends | null {
  if (!Array.isArray(data)) return null;
  const rows = data as TrendRow[];
  const single = (metric: string) => rows.find((r) => r && r.metric === metric && !r.bucket);

  const windowDays = num(single("window_days")?.current_value);
  const reports = single("reports");
  if (!windowDays || !reports) return null;

  const total = (metric: string) => {
    const r = single(metric);
    const current = Math.max(0, num(r?.current_value) ?? 0);
    const previous = Math.max(0, num(r?.previous_value) ?? 0);
    return { current, previous };
  };
  const reportsT = total("reports");
  const amountReports = total("amount_reports");

  const amount = (metric: string) => {
    const r = single(metric);
    return {
      current: amountReports.current >= TRENDS_PRIVACY_FLOOR ? num(r?.current_value) : null,
      previous: amountReports.previous >= TRENDS_PRIVACY_FLOOR ? num(r?.previous_value) : null,
    };
  };
  const amountTotal = amount("amount_total");
  const amountMedian = amount("amount_median");

  const folded: string[] = [];
  const buckets = (
    metric: string,
    known: Set<string>,
    label: (k: string) => string,
    otherKey: string
  ): TrendBucket[] => {
    const other = { current: 0, previous: 0 };
    const named: TrendBucket[] = [];
    for (const r of rows) {
      if (!r || r.metric !== metric || typeof r.bucket !== "string") continue;
      const current = Math.max(0, num(r.current_value) ?? 0);
      const previous = Math.max(0, num(r.previous_value) ?? 0);
      if (r.bucket === otherKey || !known.has(r.bucket) || !mayNameBucket(current, previous)) {
        if (r.bucket !== otherKey) folded.push(`${metric}:${r.bucket}`);
        other.current += current;
        other.previous += previous;
        continue;
      }
      named.push({ key: r.bucket, label: label(r.bucket), current, previous, change: trendChange(current, previous) });
    }
    if (other.current > 0 || other.previous > 0) {
      named.push({
        key: otherKey,
        label: "Other",
        ...other,
        change: trendChange(other.current, other.previous),
      });
    }
    return named.sort((a, b) => bucketOrder(a, b, otherKey));
  };

  const scamTypes = buckets(
    "scam_type",
    KNOWN_SCAM_TYPES,
    (k) => scamTypeShortLabel(k, "en"),
    "other"
  );
  const platforms = buckets("platform", KNOWN_PLATFORMS, (k) => k, "Other");
  if (folded.length > 0) {
    console.error("get_scam_trends: folded buckets the floor does not allow to be named:", folded);
  }

  return {
    windowDays,
    reports: { ...reportsT, change: trendChange(reportsT.current, reportsT.previous) },
    amountReports,
    amountTotal: { ...amountTotal, change: trendChange(amountTotal.current, amountTotal.previous) },
    amountMedian,
    scamTypes,
    platforms,
  };
}

/** "RM1,234" (no sen); the amounts are self-reported. */
export function formatRinggit(n: number | null): string {
  if (n === null) return "";
  return `RM${Math.round(n).toLocaleString("en-MY")}`;
}

/** "up 25%", "down 10%", "new", "no change", "" */
export function describeChange(c: TrendChange, lang: "en" | "ms" = "en"): string {
  const ms = lang === "ms";
  switch (c.kind) {
    case "up":
      return `${ms ? "naik" : "up"} ${c.pct}%`;
    case "down":
      return `${ms ? "turun" : "down"} ${c.pct}%`;
    case "new":
      return ms ? "baru" : "new";
    case "same":
      return ms ? "tiada perubahan" : "no change";
    default:
      return "";
  }
}
