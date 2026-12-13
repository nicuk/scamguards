import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLATFORMS, SCAM_TYPES } from "@/lib/constants";
import { EMAIL_PATTERN, MAX_EMAIL_LENGTH } from "@/lib/utils/validation";
import { REMOVE_ALREADY_REMOVED_SQLSTATE, REMOVE_REFUSED_SQLSTATE } from "@/lib/moderation";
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
  formatReportDate,
  formatRinggit,
  hasNamedTrend,
  leaderboardMeta,
  leaderboardPath,
  leaderboardSegments,
  mayNameBucket,
  meetsBar,
  parseLeaderboardRows,
  parseLeaderboardSegments,
  parseScamTrends,
  trendChange,
  type MostReportedRow,
} from "@/lib/leaderboard";
import { HEAT_THRESHOLDS } from "@/lib/trust";

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), "utf8");
/** 013: the list the deployed site read before 014, and the trends. */
const M013 = read("supabase/migrations/013_leaderboard.sql");
/** 014: the automatic list the site reads now. Additive only. */
const M014 = read("supabase/migrations/014_public_top10.sql");

/** The body of one CREATE FUNCTION, between its $$ markers (014 first, then 013). */
function sqlFunction(name: string, from: "013" | "014" | "any" = "any"): string {
  const sources = from === "013" ? [M013] : from === "014" ? [M014] : [M014, M013];
  for (const src of sources) {
    const start = src.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    if (start === -1) continue;
    const open = src.indexOf("$$", start);
    const close = src.indexOf("$$", open + 2);
    return src.slice(open + 2, close);
  }
  throw new Error(`${name} not found in ${from}`);
}

/** 014 without its comments: what actually runs. */
const M014_CODE = M014.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");

const NEW_FUNCTIONS = [
  "public_leaderboard_bar",
  "leaderboard_value_ok",
  "public_leaderboard_counts",
  "get_public_leaderboard",
  "get_public_leaderboard_admin",
  "admin_remove_identifier",
  "admin_restore_identifier",
];

// ---------------------------------------------------------------------------
// The bar: TypeScript and SQL must agree (the SQL boundaries themselves are
// tested in supabase/tests/public_top10.sql)
// ---------------------------------------------------------------------------
describe("the bar", () => {
  it("pins the TypeScript side", () => {
    expect(LEADERBOARD_BAR).toEqual({ minSeparateReporters: 1, requiresModeratorListing: false });
    expect(TRENDS_PRIVACY_FLOOR).toBe(3);
    expect(TRENDS_TOP_PLATFORMS).toBe(6);
  });

  it("matches public_leaderboard_bar(), the one place the SQL bar lives", () => {
    const body = sqlFunction("public_leaderboard_bar", "014");
    const m = body.match(/^\s*SELECT (\d+) AS min_sources, (TRUE|FALSE) AS requires_listing;\s*$/);
    expect(m, body).not.toBeNull();
    expect(Number(m![1])).toBe(LEADERBOARD_BAR.minSeparateReporters);
    expect(m![2] === "TRUE").toBe(LEADERBOARD_BAR.requiresModeratorListing);
    // no other copy anywhere in 014
    expect(M014_CODE.match(/\d+ AS min_sources/g)).toHaveLength(1);
    expect(M014_CODE).not.toMatch(/min_backed_reports|min_verified_reports|evidence_reports\s*>=/);
    // the list, the dashboard view and the removal all read it; true fails closed
    for (const fn of ["get_public_leaderboard", "get_public_leaderboard_admin"]) {
      const b = sqlFunction(fn, "014");
      expect(b, fn).toContain("public.public_leaderboard_bar()");
      expect(b, fn).toContain("AND NOT b.requires_listing");
      expect(b, fn).toContain("c.removed_at IS NULL");
    }
    expect(sqlFunction("get_public_leaderboard", "014")).toContain("c.disputed_report_ids IS NULL");
    expect(sqlFunction("admin_remove_identifier", "014")).toContain("public.public_leaderboard_bar()");
  });

  it("014 is additive: it redefines, drops or re-grants nothing 013 made", () => {
    expect(M014_CODE).not.toMatch(/\bDROP\b/i);
    for (const old of [
      "leaderboard_bar",
      "leaderboard_identifier_counts",
      "get_most_reported",
      "get_leaderboard_candidates",
      "admin_list_identifier",
      "admin_unlist_identifier",
      "unlist_on_upheld_dispute",
      "get_scam_trends",
      "get_identifier_trust",
    ]) {
      expect(M014_CODE, old).not.toMatch(new RegExp(`FUNCTION public\\.${old}\\(`));
    }
    expect(M014_CODE).not.toMatch(/ON public\.listed_identifiers|TRIGGER/);
    // and the new code reads only 014's names
    const data = read("lib/leaderboard-data.ts");
    expect(data).toContain('rpc("get_public_leaderboard"');
    expect(data).toContain('rpc("get_public_leaderboard_admin"');
    expect(data).not.toMatch(/rpc\("(get_most_reported|get_leaderboard_candidates)"/);
  });

  it("never lets a verified report decide the list", () => {
    for (const fn of ["public_leaderboard_counts", "get_public_leaderboard", "get_public_leaderboard_admin", "admin_remove_identifier"]) {
      expect(sqlFunction(fn, "014"), fn).not.toMatch(/verified/);
    }
  });

  it("uses the SQLSTATEs the leaderboard route maps", () => {
    const fn = sqlFunction("admin_remove_identifier", "014");
    expect(fn).toContain(`ERRCODE = '${REMOVE_REFUSED_SQLSTATE}'`);
    expect(fn).toContain(`ERRCODE = '${REMOVE_ALREADY_REMOVED_SQLSTATE}'`);
    // and writes its own audit row, in the same transaction
    expect(fn).toContain("INSERT INTO public.audit_logs");
    expect(sqlFunction("admin_restore_identifier", "014")).toContain("INSERT INTO public.audit_logs");
  });

  it("filters values in SQL with the same pattern and rules as the TypeScript validator", () => {
    const body = sqlFunction("leaderboard_value_ok", "014");
    const m = body.match(/WHEN 'email' THEN p_value ~ '([^']+)'\s+AND length\(p_value\) <= (\d+)\s+AND p_value = lower\(p_value\)/);
    expect(m, "email clause in leaderboard_value_ok").not.toBeNull();
    expect(m![1]).toBe(EMAIL_PATTERN);
    expect(Number(m![2])).toBe(MAX_EMAIL_LENGTH);
    expect(body).toContain("WHEN 'phone' THEN p_value ~ '^60[0-9]{8,11}$'");
    expect(body).toContain("WHEN 'bank_account' THEN p_value ~ '^[0-9]{6,20}$'");
    expect(sqlFunction("public_leaderboard_counts", "014")).toContain("public.leaderboard_value_ok(dp.type, dp.normalized_value)");
    // 013's inline copy (still read by the deployed site until it is retired) agrees
    const old = sqlFunction("leaderboard_identifier_counts", "013");
    expect(old).toContain(`c.normalized_value ~ '${EMAIL_PATTERN}'`);
  });

  it("ignores unsourced reports and keeps upheld disputes across every report status", () => {
    const body = sqlFunction("public_leaderboard_counts", "014");
    expect(body).toContain("k.has_source");
    expect(body).not.toContain("'unsourced'");
    const start = body.indexOf("upheld AS (");
    expect(start).toBeGreaterThan(-1);
    const upheld = body.slice(start, body.indexOf("GROUP BY", start));
    expect(upheld).toContain("JOIN public.reports r ON r.id = dp.report_id");
    expect(upheld).toContain("r.is_disputed");
    expect(upheld).not.toMatch(/status/);
  });

  it("lets only service_role execute the new functions", () => {
    for (const fn of NEW_FUNCTIONS) {
      expect(M014_CODE).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`));
      expect(M014_CODE).toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO service_role;`));
      expect(M014_CODE).not.toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO [^;]*\\b(anon|authenticated)\\b`));
    }
    expect(M014_CODE).not.toMatch(/SECURITY DEFINER/);
    expect(M014_CODE).toContain("REVOKE ALL ON public.removed_identifiers FROM PUBLIC, anon, authenticated, service_role;");
    expect(M014_CODE).toContain("GRANT SELECT, INSERT, DELETE ON public.removed_identifiers TO service_role;");
  });

  it("matches the privacy block in get_scam_trends (unchanged since 013)", () => {
    const body = sqlFunction("get_scam_trends", "013");
    const m = body.match(/privacy AS \(\s*SELECT (\d+) AS min_reports,\s*(\d+) AS top_platforms\s*\)/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(TRENDS_PRIVACY_FLOOR);
    expect(Number(m![2])).toBe(TRENDS_TOP_PLATFORMS);
  });

  it("lists only the types a /check page renders", () => {
    expect(sqlFunction("public_leaderboard_counts", "014")).toContain("dp.type IN ('phone', 'email', 'bank_account')");
  });

  it("keeps the SQL scam-type and platform lists equal to lib/constants", () => {
    const quoted = (s: string) => Array.from(s.matchAll(/'([^']+)'/g), (m) => m[1]);
    const scam = sqlFunction("public_scam_type", "013");
    const scamList = quoted(scam.slice(scam.indexOf("IN ("), scam.indexOf(")", scam.indexOf("IN ("))));
    expect(scamList.sort()).toEqual(Object.keys(SCAM_TYPES).sort());

    const plat = sqlFunction("public_platform", "013");
    const platList = quoted(plat.slice(plat.indexOf("ARRAY["), plat.indexOf("]", plat.indexOf("ARRAY["))));
    expect(platList).toEqual([...PLATFORMS]);
  });

  it.each([
    [{ distinctSources: 0 }, false],
    [{ distinctSources: 1 }, true],
    [{ distinctSources: 2 }, true],
    [{ distinctSources: 3 }, true],
    [{ distinctSources: 10 }, true],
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
  first_reported: "2026-11-01T00:00:00Z",
  last_reported: "2026-12-01T10:00:00Z",
  top_scam_type: "job_scam",
  scam_types: ["job_scam", "love_scam"],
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
      scamTypes: ["job_scam", "love_scam"],
    });
    expect(e).not.toHaveProperty("moderatorVerifiedReports");
    expect(e).not.toHaveProperty("listedAt");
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

  it("keeps every reported scam type, folding unknown ones into one other, never empty", () => {
    const types = (over: Partial<MostReportedRow>) => parseLeaderboardRows([row(over)])[0].scamTypes;
    expect(types({ scam_types: ["love_scam", "<b>x</b>", "job_scam", "Call 0123", "other"] })).toEqual([
      "love_scam",
      "other",
      "job_scam",
    ]);
    // a row from 013's get_most_reported (no scam_types) still shows its top type
    expect(types({ scam_types: null })).toEqual(["job_scam"]);
    expect(types({ scam_types: [] as string[], top_scam_type: null })).toEqual(["other"]);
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
      row({ distinct_sources: 0 }),
      row({ distinct_sources: 0, evidence_reports: 3 }),
      row({ distinct_sources: null }),
      row({ type: "email", normalized_value: "</script><script>alert(1)</script>@x.co" }),
      row({ type: "email", normalized_value: "Seller@x.test" }),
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
  it("leads the main page with Senarai Scammer; filtered titles stay within 60, descriptions within 160", () => {
    // The owner chose the long Malay-first title for "senarai scammer"
    expect(LEADERBOARD_TITLE).toBe("Senarai Scammer Malaysia: Nombor, Akaun Bank & Emel Paling Banyak Dilaporkan");
    expect(LEADERBOARD_TITLE.length).toBeLessThanOrEqual(80);
    for (const f of allLeaderboardFilters()) {
      const { title, description } = leaderboardMeta(f);
      if (title !== LEADERBOARD_TITLE) {
        expect(title.length, title).toBeLessThanOrEqual(60);
        expect(title.endsWith("| ScamGuards")).toBe(true);
      }
      expect(description.length, description).toBeLessThanOrEqual(160);
    }
    expect(LEADERBOARD_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });

  it("never says or implies that a moderator checked or confirmed each entry", () => {
    const publicText = [
      LEADERBOARD_TITLE,
      LEADERBOARD_DESCRIPTION,
      ...allLeaderboardFilters().flatMap((f) => Object.values(leaderboardMeta(f))),
      read("app/most-reported/[[...filters]]/page.tsx"),
      read("components/leaderboard/leaderboard-list.tsx"),
      read("components/home/most-reported-top10-view.tsx"),
    ].join("\n");
    expect(publicText).not.toMatch(/confirmed by a moderator|checked by a moderator|disahkan oleh moderator|disemak oleh moderator|moderator has (checked|confirmed)|before confirming/i);
    // and it says how entries get there
    expect(read("app/most-reported/[[...filters]]/page.tsx")).toMatch(/automatically/);
    expect(read("app/most-reported/[[...filters]]/page.tsx")).toMatch(/not individually verified/);
    expect(read("components/home/most-reported-top10-view.tsx")).toMatch(/appear automatically/);
    expect(LEADERBOARD_DESCRIPTION).toMatch(/not verified/i);
  });

  it("says plainly that one user report is enough, because the bar is 1, and claims no 'N+ reporters'", () => {
    // The copy is written for a bar of 1: if the bar changes, this fails
    // until every sentence below has been reviewed.
    expect(LEADERBOARD_BAR.minSeparateReporters).toBe(1);
    const page = read("app/most-reported/[[...filters]]/page.tsx");
    const top10 = read("components/home/most-reported-top10-view.tsx");
    const dashboard = read("app/admin/dashboard/page.tsx");
    expect(page).toMatch(/single user report/);
    expect(page).toMatch(/satu laporan pengguna sahaja/);
    expect(top10).toMatch(/single user report/);
    expect(top10).toMatch(/satu laporan pengguna sahaja/);
    expect(top10).toContain('"1 reporter"');
    expect(top10).toContain('"1 pelapor"');
    expect(LEADERBOARD_DESCRIPTION).toMatch(/one user report/);
    const metas = allLeaderboardFilters().map((f) => leaderboardMeta(f).description);
    for (const d of metas) expect(d.length, d).toBeLessThanOrEqual(160);
    const claims = /\b\d+\+ (separate )?(reporters|pelapor)|at least [2-9]\d* (separate )?reporters|sekurang-kurangnya [2-9]|\b(2|3|two|three) or more (separate )?reporters|we do not lower the bar|grows slowly|meet the bar/i;
    for (const [name, text] of [["page", page], ["top10", top10], ["dashboard", dashboard], ["description", LEADERBOARD_DESCRIPTION], ...metas.map((d) => ["meta", d])]) {
      expect(text, name).not.toMatch(claims);
    }
  });

  it("keeps the leaderboard bar apart from the heat thresholds (MEDIUM still starts at 3)", () => {
    expect(HEAT_THRESHOLDS.MEDIUM).toBe(3);
    expect(parseLeaderboardRows([row({ distinct_sources: 2 })])[0].heatLevel).toBe("LOW");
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
    [3, 0, true],
    [3, 3, true],
    [17, 4, true],
    [2, 0, false], // too few now
    [0, 3, false], // nothing now
    [3, 1, false], // the 1 before would be total minus the other buckets
    [5, 2, false],
  ])("mayNameBucket(%s, %s) -> %s", (cur, prev, expected) => {
    expect(mayNameBucket(cur, prev)).toBe(expected);
  });
});

const trendRows = (over: Array<Record<string, unknown>> = []) => [
  { metric: "window_days", bucket: null, current_value: 30, previous_value: 30 },
  { metric: "reports", bucket: null, current_value: 14, previous_value: 12 },
  { metric: "amount_reports", bucket: null, current_value: 5, previous_value: 4 },
  { metric: "amount_total", bucket: null, current_value: "1500.00", previous_value: "220.00" },
  { metric: "amount_median", bucket: null, current_value: "300.00", previous_value: "50.00" },
  { metric: "scam_type", bucket: "job_scam", current_value: 5, previous_value: 3 },
  { metric: "scam_type", bucket: "macau_scam", current_value: 3, previous_value: 4 },
  { metric: "scam_type", bucket: "other", current_value: 6, previous_value: 5 },
  { metric: "platform", bucket: "Other", current_value: 5, previous_value: 7 },
  { metric: "platform", bucket: "Telegram", current_value: 5, previous_value: 3 },
  ...over,
];

describe("parseScamTrends", () => {
  it("maps the SQL rows (the same fixture as supabase/tests/leaderboard.sql)", () => {
    const t = parseScamTrends(trendRows())!;
    expect(t.windowDays).toBe(30);
    expect(t.reports).toEqual({ current: 14, previous: 12, change: { kind: "up", pct: 17 } });
    expect("sources" in t).toBe(false);
    expect(t.amountTotal.current).toBe(1500);
    expect(t.amountTotal.previous).toBe(220);
    expect(t.amountMedian.current).toBe(300);
    expect(t.scamTypes.map((b) => [b.label, b.current, b.previous, b.change.kind])).toEqual([
      ["Job scam", 5, 3, "up"],
      ["Phone scam", 3, 4, "down"],
      ["Other", 6, 5, "up"],
    ]);
    expect(t.platforms.map((b) => b.key)).toEqual(["Telegram", "Other"]);
    // every number shown is exact and the buckets add up to the total
    const sum = (k: "current" | "previous") => t.scamTypes.reduce((n, b) => n + b[k], 0);
    expect([sum("current"), sum("previous")]).toEqual([14, 12]);
  });

  it("applies the floor again: buckets it does not allow and unknown buckets fold into Other, amounts from <3 reports hidden", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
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
    // folded, not dropped: Other = 6 + 2 + 50 now, 5 + 1 + 0 before
    expect(t.scamTypes.find((b) => b.key === "other")).toMatchObject({ current: 58, previous: 6 });
    expect(t.platforms.find((b) => b.key === "Other")).toMatchObject({ current: 14, previous: 7 });
    expect(t.amountTotal.current).toBeNull();
    expect(t.amountMedian.current).toBeNull();
    expect(err).toHaveBeenCalledTimes(1);
    err.mockRestore();
  });

  it("folds the reviewer's 3-now / 1-before bucket so 9 - 4 - 4 cannot reveal it", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const t = parseScamTrends([
      { metric: "window_days", bucket: null, current_value: 30, previous_value: 30 },
      { metric: "reports", bucket: null, current_value: 12, previous_value: 9 },
      { metric: "amount_reports", bucket: null, current_value: 0, previous_value: 0 },
      { metric: "scam_type", bucket: "job_scam", current_value: 4, previous_value: 4 },
      { metric: "scam_type", bucket: "love_scam", current_value: 5, previous_value: 4 },
      { metric: "scam_type", bucket: "loan_scam", current_value: 3, previous_value: 1 },
    ])!;
    expect(t.scamTypes.map((b) => [b.key, b.current, b.previous])).toEqual([
      ["love_scam", 5, 4],
      ["job_scam", 4, 4],
      ["other", 3, 1],
    ]);
    err.mockRestore();
  });

  it("hides the section unless it names a scam type or platform (hasNamedTrend)", () => {
    // the full fixture names job_scam, macau_scam and Telegram
    expect(hasNamedTrend(parseScamTrends(trendRows())!)).toBe(true);
    // the owner's preview: 2 reports, everything folded into Other
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const tiny = parseScamTrends([
      { metric: "window_days", bucket: null, current_value: 30, previous_value: 30 },
      { metric: "reports", bucket: null, current_value: 2, previous_value: 8 },
      { metric: "amount_reports", bucket: null, current_value: 1, previous_value: 0 },
      { metric: "scam_type", bucket: "other", current_value: 2, previous_value: 8 },
      { metric: "platform", bucket: "Other", current_value: 2, previous_value: 8 },
    ])!;
    expect(hasNamedTrend(tiny)).toBe(false);
    // enough reports in total, but every bucket folded by the floor
    const folded = parseScamTrends([
      { metric: "window_days", bucket: null, current_value: 30, previous_value: 30 },
      { metric: "reports", bucket: null, current_value: 6, previous_value: 2 },
      { metric: "amount_reports", bucket: null, current_value: 0, previous_value: 0 },
      { metric: "scam_type", bucket: "job_scam", current_value: 2, previous_value: 1 },
      { metric: "scam_type", bucket: "love_scam", current_value: 4, previous_value: 1 },
    ])!;
    expect(folded.scamTypes.map((b) => b.key)).toEqual(["other"]);
    expect(hasNamedTrend(folded)).toBe(false);
    // one named platform is enough to show it
    expect(hasNamedTrend({ ...folded, platforms: [{ key: "Telegram", label: "Telegram", current: 3, previous: 0, change: { kind: "new" } }] })).toBe(true);
    err.mockRestore();
    // and the component returns nothing in that case, and colours no change
    const src = read("components/leaderboard/trends-section.tsx");
    expect(src).toContain("if (trends.ok && !hasNamedTrend(trends.value)) return null;");
    expect(src).not.toMatch(/text-(green|red|orange)-/);
  });

  it("handles an empty site: zeros, no buckets", () => {
    const t = parseScamTrends([
      { metric: "window_days", bucket: null, current_value: 7, previous_value: 7 },
      { metric: "reports", bucket: null, current_value: 0, previous_value: 0 },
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
