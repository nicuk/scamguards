import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLATFORMS, SCAM_TYPES } from "@/lib/constants";
import {
  DEFAULT_WINDOW,
  LEADERBOARD_BAR,
  LEADERBOARD_DESCRIPTION,
  LEADERBOARD_TITLE,
  TRENDS_PRIVACY_FLOOR,
  TRENDS_TOP_PLATFORMS,
  allLeaderboardFilters,
  buildLeaderboardJsonLd,
  describeChange,
  floorCount,
  formatReportDate,
  formatRinggit,
  leaderboardMeta,
  leaderboardPath,
  leaderboardSegments,
  meetsBar,
  parseLeaderboardRows,
  parseLeaderboardSegments,
  parseScamTrends,
  trendChange,
  type MostReportedRow,
} from "@/lib/leaderboard";

const MIGRATION = readFileSync(
  fileURLToPath(new URL("../../supabase/migrations/013_leaderboard.sql", import.meta.url)),
  "utf8"
);

/** The body of one CREATE FUNCTION in 013, between its $$ markers. */
function sqlFunction(name: string): string {
  const start = MIGRATION.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(start, `${name} in 013`).toBeGreaterThan(-1);
  const open = MIGRATION.indexOf("$$", start);
  const close = MIGRATION.indexOf("$$", open + 2);
  return MIGRATION.slice(open + 2, close);
}

// ---------------------------------------------------------------------------
// The bar: TypeScript and SQL must agree (the SQL boundaries themselves are
// tested in supabase/tests/leaderboard.sql)
// ---------------------------------------------------------------------------
describe("the bar", () => {
  it("pins the TypeScript side", () => {
    expect(LEADERBOARD_BAR).toEqual({ minSeparateReporters: 3, minBackedReports: 1 });
    expect(TRENDS_PRIVACY_FLOOR).toBe(3);
    expect(TRENDS_TOP_PLATFORMS).toBe(6);
  });

  it("matches the one bar block in get_most_reported", () => {
    const body = sqlFunction("get_most_reported");
    const blocks = body.match(/bar AS \(\s*SELECT (\d+) AS min_sources,\s*(\d+) AS min_backed_reports\s*\)/g);
    expect(blocks).toHaveLength(1);
    const [, sources, backed] = blocks![0].match(/SELECT (\d+) AS min_sources,\s*(\d+) AS min_backed_reports/)!;
    expect(Number(sources)).toBe(LEADERBOARD_BAR.minSeparateReporters);
    expect(Number(backed)).toBe(LEADERBOARD_BAR.minBackedReports);
  });

  it("matches the privacy block in get_scam_trends", () => {
    const body = sqlFunction("get_scam_trends");
    const m = body.match(/privacy AS \(\s*SELECT (\d+) AS min_reports,\s*(\d+) AS top_platforms\s*\)/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(TRENDS_PRIVACY_FLOOR);
    expect(Number(m![2])).toBe(TRENDS_TOP_PLATFORMS);
  });

  it("lists only the types a /check page renders", () => {
    const body = sqlFunction("get_most_reported");
    expect(body).toContain("dp.type IN ('phone', 'email', 'bank_account')");
  });

  it("keeps the SQL scam-type and platform lists equal to lib/constants", () => {
    const quoted = (s: string) => Array.from(s.matchAll(/'([^']+)'/g), (m) => m[1]);
    const scam = sqlFunction("public_scam_type");
    const scamList = quoted(scam.slice(scam.indexOf("IN ("), scam.indexOf(")", scam.indexOf("IN ("))));
    expect(scamList.sort()).toEqual(Object.keys(SCAM_TYPES).sort());

    const plat = sqlFunction("public_platform");
    const platList = quoted(plat.slice(plat.indexOf("ARRAY["), plat.indexOf("]", plat.indexOf("ARRAY["))));
    expect(platList).toEqual([...PLATFORMS]);
  });

  it.each([
    [{ distinctSources: 2, evidenceReports: 2, moderatorVerifiedReports: 0 }, false],
    [{ distinctSources: 3, evidenceReports: 1, moderatorVerifiedReports: 0 }, true],
    [{ distinctSources: 3, evidenceReports: 0, moderatorVerifiedReports: 0 }, false],
    [{ distinctSources: 3, evidenceReports: 0, moderatorVerifiedReports: 1 }, true],
    [{ distinctSources: 10, evidenceReports: 0, moderatorVerifiedReports: 0 }, false],
  ])("meetsBar(%o) -> %s", (counts, expected) => {
    expect(meetsBar(counts)).toBe(expected);
  });
});

// ---------------------------------------------------------------------------
// URL scheme
// ---------------------------------------------------------------------------
describe("leaderboard URLs", () => {
  it("parses every allowed view and nothing else", () => {
    expect(parseLeaderboardSegments(undefined)).toEqual({ window: "all-time", type: null });
    expect(parseLeaderboardSegments([])).toEqual({ window: "all-time", type: null });
    expect(parseLeaderboardSegments(["7-days"])).toEqual({ window: "7-days", type: null });
    expect(parseLeaderboardSegments(["phone"])).toEqual({ window: "all-time", type: "phone" });
    expect(parseLeaderboardSegments(["account", "30-days"])).toEqual({ window: "30-days", type: "account" });

    for (const bad of [
      ["all-time"], // the default window has no segment of its own
      ["phone", "all-time"],
      ["30-days", "phone"], // wrong order
      ["bank_account"], // the URL slug is "account"
      ["whatsapp"],
      ["name"],
      ["phone", "7-days", "x"],
      ["PHONE"],
      ["..", "7-days"],
      ["%2e%2e"],
      ["7-days", "7-days"],
      [""],
    ]) {
      expect(parseLeaderboardSegments(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("round-trips every static view through its path, one URL per view", () => {
    const all = allLeaderboardFilters();
    expect(all).toHaveLength(12);
    const paths = new Set(all.map(leaderboardPath));
    expect(paths.size).toBe(12);
    for (const f of all) {
      expect(parseLeaderboardSegments(leaderboardSegments(f))).toEqual(f);
    }
    expect(leaderboardPath({ window: DEFAULT_WINDOW, type: null })).toBe("/most-reported");
    expect(leaderboardPath({ window: "7-days", type: "email" })).toBe("/most-reported/email/7-days");
  });
});

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------
const row = (over: Partial<MostReportedRow> = {}): MostReportedRow => ({
  type: "phone",
  normalized_value: "60123456789",
  value: "60123456789",
  distinct_sources: 4,
  total_reports: 6,
  evidence_reports: 2,
  moderator_verified_reports: 0,
  first_reported: "2026-11-01T00:00:00Z",
  last_reported: "2026-12-01T10:00:00Z",
  top_scam_type: "job_scam",
  heat_level: "MEDIUM",
  ...over,
});

describe("parseLeaderboardRows", () => {
  afterEach(() => vi.restoreAllMocks());

  it("maps a row to a display entry linking to its check page", () => {
    const [e] = parseLeaderboardRows([row()]);
    expect(e).toMatchObject({
      rank: 1,
      checkType: "phone",
      canonical: "60123456789",
      display: "+60 12-345 6789",
      typeLabel: "Phone Number",
      path: "/check/phone/60123456789",
      distinctSources: 4,
      totalReports: 6,
      evidenceReports: 2,
      heatLevel: "MEDIUM",
      topScamType: "job_scam",
    });
  });

  it("maps bank_account to the account check page and keeps the database's order", () => {
    const out = parseLeaderboardRows([
      row({ type: "bank_account", normalized_value: "1234567890", distinct_sources: 9 }),
      row({ type: "email", normalized_value: "a@b.test", distinct_sources: 5 }),
    ]);
    expect(out.map((e) => [e.rank, e.path])).toEqual([
      [1, "/check/account/1234567890"],
      [2, "/check/email/a%40b.test"],
    ]);
  });

  it("shows an unknown or free-text scam type as other", () => {
    expect(parseLeaderboardRows([row({ top_scam_type: "Call 0123 now" })])[0].topScamType).toBe("other");
    expect(parseLeaderboardRows([row({ top_scam_type: null })])[0].topScamType).toBe("other");
  });

  it("recomputes heat from separate reporters, ignoring the row's own label", () => {
    expect(parseLeaderboardRows([row({ distinct_sources: 10, heat_level: "LOW" })])[0].heatLevel).toBe("CRITICAL");
  });

  it("drops (and logs) rows the page cannot show, never inventing any", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = parseLeaderboardRows([
      row({ type: "whatsapp" }),
      row({ type: "name", normalized_value: "ali" }),
      row({ normalized_value: "6012" }),
      row({ normalized_value: "<script>" }),
      row({ distinct_sources: 2 }),
      row({ evidence_reports: 0, moderator_verified_reports: 0 }),
      null,
      "junk",
      row({ normalized_value: "60111111111" }),
    ]);
    expect(out.map((e) => [e.rank, e.canonical])).toEqual([[1, "60111111111"]]);
    expect(err).toHaveBeenCalledTimes(1);
  });

  it("returns an empty list for anything that is not an array", () => {
    expect(parseLeaderboardRows(null)).toEqual([]);
    expect(parseLeaderboardRows({ rows: [] })).toEqual([]);
  });
});

describe("formatReportDate", () => {
  it("formats in Malaysian time", () => {
    // 20:30 UTC on 1 Dec is already 2 Dec in Kuala Lumpur
    expect(formatReportDate("2026-12-01T20:30:00Z")).toBe("2 Dec 2026");
    expect(formatReportDate(null)).toBe("");
    expect(formatReportDate("not a date")).toBe("");
  });
});

// ---------------------------------------------------------------------------
// SEO
// ---------------------------------------------------------------------------
describe("titles and JSON-LD", () => {
  it("keeps every title within 60 characters and every description within 160", () => {
    expect(LEADERBOARD_TITLE.toLowerCase().startsWith("senarai scammer")).toBe(true);
    for (const f of allLeaderboardFilters()) {
      const { title, description } = leaderboardMeta(f);
      expect(title.length, title).toBeLessThanOrEqual(60);
      expect(title.endsWith("| ScamGuards")).toBe(true);
      expect(description.length, description).toBeLessThanOrEqual(160);
    }
    expect(LEADERBOARD_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });

  it("builds an ItemList from exactly the rendered rows, with a breadcrumb", () => {
    const entries = parseLeaderboardRows([row(), row({ normalized_value: "60111111111" })]);
    const ld = buildLeaderboardJsonLd(entries, { window: "all-time", type: null }, "Most reported", "d");
    const graph = ld["@graph"] as Array<Record<string, unknown>>;
    const list = graph.find((n) => n["@type"] === "ItemList") as {
      numberOfItems: number;
      itemListElement: Array<{ position: number; url: string; name: string }>;
    };
    expect(list.numberOfItems).toBe(2);
    expect(list.itemListElement.map((i) => [i.position, i.url])).toEqual([
      [1, "https://scamguards.app/check/phone/60123456789"],
      [2, "https://scamguards.app/check/phone/60111111111"],
    ]);
    expect(graph.some((n) => n["@type"] === "BreadcrumbList")).toBe(true);
  });

  it("omits the ItemList when nothing is listed", () => {
    const ld = buildLeaderboardJsonLd([], { window: "7-days", type: "phone" }, "x", "d");
    const graph = ld["@graph"] as Array<Record<string, unknown>>;
    expect(graph.some((n) => n["@type"] === "ItemList")).toBe(false);
    expect((graph[0] as { url: string }).url).toBe("https://scamguards.app/most-reported/phone/7-days");
  });
});

// ---------------------------------------------------------------------------
// Trends
// ---------------------------------------------------------------------------
describe("trendChange", () => {
  it.each([
    [10, 5, { kind: "up", pct: 100 }],
    [5, 10, { kind: "down", pct: 50 }],
    [4, 4, { kind: "same" }],
    [3, 0, { kind: "new" }],
    [0, 0, { kind: "same" }],
    [0, 4, { kind: "down", pct: 100 }],
    [null, 4, { kind: "unknown" }],
    [4, null, { kind: "unknown" }],
    [1000, 999, { kind: "same" }], // rounds to 0%
  ])("%s vs %s", (cur, prev, expected) => {
    expect(trendChange(cur as number | null, prev as number | null)).toEqual(expected);
  });

  it("describes changes in words", () => {
    expect(describeChange({ kind: "up", pct: 25 })).toBe("up 25%");
    expect(describeChange({ kind: "down", pct: 10 })).toBe("down 10%");
    expect(describeChange({ kind: "unknown" })).toBe("");
  });
});

describe("privacy floor", () => {
  it.each([
    [0, 0],
    [1, null],
    [2, null],
    [3, 3],
    [17, 17],
    [null, null],
    ["4", 4],
    [-1, null],
    ["x", null],
  ])("floorCount(%s) -> %s", (v, expected) => {
    expect(floorCount(v)).toBe(expected);
  });
});

const trendRows = (over: Array<Record<string, unknown>> = []) => [
  { metric: "window_days", bucket: null, current_value: 30, previous_value: 30 },
  { metric: "reports", bucket: null, current_value: 11, previous_value: 9 },
  { metric: "sources", bucket: null, current_value: "8", previous_value: "9" },
  { metric: "amount_reports", bucket: null, current_value: 5, previous_value: 2 },
  { metric: "amount_total", bucket: null, current_value: "1500.00", previous_value: null },
  { metric: "amount_median", bucket: null, current_value: "300.00", previous_value: null },
  { metric: "scam_type", bucket: "job_scam", current_value: 5, previous_value: null },
  { metric: "scam_type", bucket: "macau_scam", current_value: 3, previous_value: 4 },
  { metric: "scam_type", bucket: "other", current_value: 3, previous_value: 4 },
  { metric: "platform", bucket: "Telegram", current_value: 5, previous_value: null },
  { metric: "platform", bucket: "Other", current_value: 5, previous_value: 7 },
  ...over,
];

describe("parseScamTrends", () => {
  it("maps the SQL rows (the same fixture as supabase/tests/leaderboard.sql)", () => {
    const t = parseScamTrends(trendRows())!;
    expect(t.windowDays).toBe(30);
    expect(t.reports).toEqual({ current: 11, previous: 9, change: { kind: "up", pct: 22 } });
    expect(t.sources.current).toBe(8);
    expect(t.amountTotal.current).toBe(1500);
    expect(t.amountTotal.previous).toBeNull();
    expect(t.amountMedian.current).toBe(300);
    expect(t.scamTypes.map((b) => [b.label, b.current, b.previous, b.change.kind])).toEqual([
      ["Job scam", 5, null, "unknown"],
      ["Phone scam", 3, 4, "down"],
      ["Other", 3, 4, "down"],
    ]);
    expect(t.platforms.map((b) => b.key)).toEqual(["Telegram", "Other"]);
  });

  it("applies the floor again: counts of 1-2 hidden, unknown buckets dropped, amounts from <3 reports hidden", () => {
    const t = parseScamTrends([
      ...trendRows().filter((r) => r.metric !== "amount_reports"),
      { metric: "amount_reports", bucket: null, current_value: 2, previous_value: 0 },
      { metric: "scam_type", bucket: "loan_scam", current_value: 2, previous_value: 1 },
      { metric: "scam_type", bucket: "Call 0123 now", current_value: 50, previous_value: 0 },
      { metric: "platform", bucket: "John Tan 0123456789", current_value: 9, previous_value: 0 },
    ])!;
    expect(t.scamTypes.find((b) => b.key === "loan_scam")).toBeUndefined();
    expect(t.scamTypes.some((b) => b.key === "Call 0123 now")).toBe(false);
    expect(t.platforms.some((b) => b.key.includes("John"))).toBe(false);
    expect(t.amountTotal.current).toBeNull();
    expect(t.amountMedian.current).toBeNull();
  });

  it("handles an empty site: zeros, no buckets", () => {
    const t = parseScamTrends([
      { metric: "window_days", bucket: null, current_value: 7, previous_value: 7 },
      { metric: "reports", bucket: null, current_value: 0, previous_value: 0 },
      { metric: "sources", bucket: null, current_value: 0, previous_value: 0 },
      { metric: "amount_reports", bucket: null, current_value: 0, previous_value: 0 },
      { metric: "amount_total", bucket: null, current_value: null, previous_value: null },
      { metric: "amount_median", bucket: null, current_value: null, previous_value: null },
    ])!;
    expect(t.reports).toEqual({ current: 0, previous: 0, change: { kind: "same" } });
    expect(t.scamTypes).toEqual([]);
    expect(t.amountTotal.current).toBeNull();
  });

  it("returns null for rows it cannot use", () => {
    expect(parseScamTrends(null)).toBeNull();
    expect(parseScamTrends([])).toBeNull();
    expect(parseScamTrends([{ metric: "reports", bucket: null, current_value: 1, previous_value: 1 }])).toBeNull();
  });

  it("formats ringgit", () => {
    expect(formatRinggit(1500)).toBe("RM1,500");
    expect(formatRinggit(1234567.89)).toBe("RM1,234,568");
    expect(formatRinggit(null)).toBe("");
  });
});
