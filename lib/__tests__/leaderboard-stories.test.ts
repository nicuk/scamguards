import { afterEach, describe, expect, it, vi } from "vitest";
import { STORY_FOLLOW_UP_ROWS, STORY_ROW_LIMIT, pickStories, storyKey } from "@/lib/leaderboard-stories";
import { STORY_MAX_CHARS, parseStory, relativeDay } from "@/lib/leaderboard-story";
import { parseLeaderboardRows, type MostReportedRow } from "@/lib/leaderboard";

vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => unknown) => fn,
  revalidateTag: () => {},
}));
vi.mock("@/lib/supabase/server", () => ({ createAdminClient: () => ({}) }));

const PHONE = { type: "phone", normalized_value: "60123456789" };
const BANK = { type: "bank_account", normalized_value: "1234567890" };

const report = (over: Record<string, unknown> = {}) => ({
  description: "They offered a part-time job liking videos, then asked me to pay a deposit to unlock my earnings.",
  created_at: "2026-12-10T10:00:00Z",
  status: "active",
  is_disputed: false,
  data_points: [PHONE],
  ...over,
});

describe("pickStories", () => {
  it("takes the newest active, undisputed report with a usable snippet", () => {
    const stories = pickStories(
      [
        report({ description: "Older story about a fake parcel fee that I paid twice before I noticed.", created_at: "2026-12-01T00:00:00Z" }),
        report({ description: "Newest: a fake courier asked for a customs fee by bank transfer, then vanished.", created_at: "2026-12-12T00:00:00Z" }),
        report({ description: "Disputed one that must never show, even though it is the newest of them all.", created_at: "2026-12-13T00:00:00Z", is_disputed: true }),
        report({ description: "A pending report that must never show, even though it is very new indeed.", created_at: "2026-12-13T01:00:00Z", status: "pending" }),
      ],
      [PHONE]
    );
    expect(stories.get(storyKey(PHONE.type, PHONE.normalized_value))).toEqual({
      text: "Newest: a fake courier asked for a customs fee by bank transfer, then vanished.",
      reportedAt: "2026-12-12T00:00:00Z",
    });
  });

  it("says where a copied entry came from, never that a reporter wrote it", () => {
    const text = "Police said a woman was called from this number by someone posing as an MCMC officer, and lost her savings.";
    const [copied, own] = [`${text} Source: DayakDaily.`, text].map((description) =>
      pickStories([report({ description })], [PHONE]).get(storyKey(PHONE.type, PHONE.normalized_value))
    );
    expect(copied?.copiedFrom).toBe("DayakDaily");
    expect(own).toBeDefined();
    expect(own).not.toHaveProperty("copiedFrom");
    // the label survives the cached round trip
    expect(parseStory(JSON.parse(JSON.stringify(copied)))?.copiedFrom).toBe("DayakDaily");
  });

  it("masks what the recent-reports strip masks: numbers, emails, links, names", () => {
    const stories = pickStories(
      [report({ description: "The seller told me to call 012-345 6789 or write to ali.scam@gmail.com, pay first on www.fake-shop.com, then stopped replying." })],
      [PHONE]
    );
    const text = stories.get(storyKey(PHONE.type, PHONE.normalized_value))?.text ?? "";
    expect(text).not.toMatch(/345 ?6789|ali\.scam|fake-shop/);
    expect(text).toContain("012-XXX-789");
    expect(text).toContain("al***@gmail.com");
    // a description that is mostly names gives no story at all
    expect(pickStories([report({ description: "Ahmad Bin Ali Siti Aminah Binti Abu Tan Ah Kow" })], [PHONE]).size).toBe(0);
  });

  it("falls back to an older report when the newest has no usable snippet, and gives none when no report has one", () => {
    const stories = pickStories(
      [
        report({ description: "0123456789 0123456789", created_at: "2026-12-12T00:00:00Z" }),
        report({ description: "They said I won a lucky draw and asked for a processing fee first.", created_at: "2026-12-02T00:00:00Z" }),
        report({ description: "", data_points: [BANK] }),
        report({ description: null, data_points: [BANK], created_at: "2026-12-11T00:00:00Z" }),
        report({ description: "SITI AMINAH ALI BAKAR MOHD", data_points: [BANK], created_at: "2026-12-09T00:00:00Z" }),
      ],
      [PHONE, BANK]
    );
    expect(stories.get(storyKey(PHONE.type, PHONE.normalized_value))?.reportedAt).toBe("2026-12-02T00:00:00Z");
    expect(stories.has(storyKey(BANK.type, BANK.normalized_value))).toBe(false);
  });

  it("matches type and value together, ignores identifiers nobody asked for, and survives junk rows", () => {
    const stories = pickStories(
      [
        null,
        "junk",
        report({ data_points: [{ type: "bank_account", normalized_value: "60123456789" }] }),
        report({ data_points: [{ type: "phone", normalized_value: "60999999999" }] }),
        report({ created_at: "not a date" }),
        report({ data_points: "x" }),
      ],
      [PHONE]
    );
    expect(stories.size).toBe(0);
    expect(pickStories(null, [PHONE]).size).toBe(0);
  });

  it("never returns more than the snippet: no description, id or reporter field", () => {
    const stories = pickStories([report({ id: "r1", reporter_hash: "rh", description: "x ".repeat(5) + "a long description ".repeat(30) })], [PHONE]);
    const story = stories.get(storyKey(PHONE.type, PHONE.normalized_value))!;
    expect(Object.keys(story).sort()).toEqual(["reportedAt", "text"]);
    expect(Array.from(story.text).length).toBeLessThanOrEqual(STORY_MAX_CHARS);
  });
});

describe("parseStory and the rows", () => {
  it("accepts only a short string and a real date", () => {
    expect(parseStory({ text: "ok story", reportedAt: "2026-12-01T00:00:00Z" })).toEqual({ text: "ok story", reportedAt: "2026-12-01T00:00:00Z" });
    for (const bad of [null, "x", { text: "" }, { text: "x".repeat(STORY_MAX_CHARS + 1), reportedAt: "2026-12-01T00:00:00Z" }, { text: "x", reportedAt: "no" }, { text: 5, reportedAt: "2026-12-01T00:00:00Z" }]) {
      expect(parseStory(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("carries a story onto the entry, and a row without one gets null", () => {
    const row = (over: Partial<MostReportedRow>): Partial<MostReportedRow> => ({
      type: "phone", normalized_value: "60123456789", value: null, distinct_sources: 1, total_reports: 1,
      evidence_reports: 0, first_reported: null, last_reported: null, top_scam_type: "job_scam",
      scam_types: ["job_scam"], heat_level: "LOW", ...over,
    });
    const [a, b] = parseLeaderboardRows([
      row({ story: { text: "A short masked story.", reportedAt: "2026-12-01T00:00:00Z" } }),
      row({ normalized_value: "60111111111", story: { text: "<b>".repeat(100), reportedAt: "x" } as never }),
    ]);
    expect(a.story).toEqual({ text: "A short masked story.", reportedAt: "2026-12-01T00:00:00Z" });
    expect(b.story).toBeNull();
  });
});

describe("relativeDay", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  it.each([
    ["2026-12-14T08:00:00Z", "today", "hari ini"],
    ["2026-12-13T08:00:00Z", "yesterday", "semalam"],
    ["2026-12-11T12:00:00Z", "3 days ago", "3 hari lalu"],
    ["2026-11-20T12:00:00Z", "3 weeks ago", "3 minggu lalu"],
    ["2026-08-01T12:00:00Z", "4 months ago", "4 bulan lalu"],
    ["2025-01-01T12:00:00Z", "over a year ago", "lebih setahun lalu"],
    ["2026-12-20T12:00:00Z", "today", "hari ini"],
  ])("%s", (iso, en, ms) => {
    expect(relativeDay(iso, now, "en")).toBe(en);
    expect(relativeDay(iso, now, "ms")).toBe(ms);
  });
});

describe("withStories (the batched read inside the cached list read)", () => {
  afterEach(() => vi.restoreAllMocks());

  type Result = { data: unknown; error: { message: string } | null } | Error;
  /** A query builder that records its calls; each query (from) gets its own call list. */
  function fakeClient(result: Result | ((orFilter: string, limit: number) => Result)) {
    const calls: Array<[string, unknown[]]> = [];
    const queries: Array<Array<[string, unknown[]]>> = [];
    const from = vi.fn(() => {
      const mine: Array<[string, unknown[]]> = [];
      queries.push(mine);
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "or", "order"]) {
        q[m] = (...args: unknown[]) => {
          calls.push([m, args]);
          mine.push([m, args]);
          return q;
        };
      }
      q.limit = (...args: unknown[]) => {
        calls.push(["limit", args]);
        mine.push(["limit", args]);
        const orFilter = String(mine.find(([m]) => m === "or")?.[1][0] ?? "");
        const r = typeof result === "function" ? result(orFilter, Number(args[0])) : result;
        return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
      };
      return q;
    });
    return { client: { from } as never, from, calls, queries };
  }

  const rows = [
    { type: "phone", normalized_value: "60123456789", distinct_sources: 2 },
    { type: "bank_account", normalized_value: "1234567890", distinct_sources: 1 },
  ];

  it("reads every row's story in ONE query: active, undisputed, newest first, capped", async () => {
    const { withStories } = await import("@/lib/leaderboard-data");
    const { client, from, calls } = fakeClient({ data: [report()], error: null });
    const out = (await withStories(client, rows)) as Array<Record<string, unknown>>;
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("reports");
    expect(calls).toContainEqual(["eq", ["status", "active"]]);
    expect(calls).toContainEqual(["eq", ["is_disputed", false]]);
    expect(calls).toContainEqual(["order", ["created_at", { ascending: false }]]);
    expect(calls).toContainEqual(["limit", [STORY_ROW_LIMIT]]);
    // exact (type, value) pairs on the joined data point, not type IN x value IN
    expect(calls).toContainEqual([
      "or",
      [
        'and(type.eq."phone",normalized_value.eq."60123456789"),and(type.eq."bank_account",normalized_value.eq."1234567890")',
        { referencedTable: "data_points" },
      ],
    ]);
    expect(calls.some(([m]) => m === "in")).toBe(false);
    const select = calls.find(([m]) => m === "select")![1][0] as string;
    expect(select).not.toMatch(/\b(reporter_hash|reporter|ip|ip_hash|contact_email|email)\b|\*/);
    expect(out[0].story).toMatchObject({ reportedAt: "2026-12-10T10:00:00Z" });
    expect(out[1].story).toBeNull();
  });

  it("quotes values, so a dot, comma or bracket in an email cannot change the filter", async () => {
    const { storyPairFilter } = await import("@/lib/leaderboard-data");
    expect(storyPairFilter([{ type: "email", normalized_value: 'a.b,c(d)"e\\@x.my' }])).toBe(
      'and(type.eq."email",normalized_value.eq."a.b,c(d)\\"e\\\\@x.my")'
    );
  });

  it("one heavily reported identifier cannot starve the others: a capped read is followed up per missing identifier", async () => {
    const { withStories } = await import("@/lib/leaderboard-data");
    const heavy = Array.from({ length: STORY_ROW_LIMIT }, (_, i) =>
      report({ created_at: new Date(Date.parse("2026-12-12T00:00:00Z") - i * 60000).toISOString() })
    );
    const bankRow = report({
      description: "Seller asked for a deposit by transfer and stopped replying after I paid it.",
      created_at: "2026-10-01T00:00:00Z",
      data_points: [BANK],
    });
    const { client, queries } = fakeClient((orFilter, limit) => {
      if (limit === STORY_ROW_LIMIT) return { data: heavy, error: null };
      return { data: orFilter.includes("1234567890") ? [bankRow] : [], error: null };
    });
    const out = (await withStories(client, rows)) as Array<Record<string, unknown>>;
    expect(out[0].story).toMatchObject({ reportedAt: "2026-12-12T00:00:00.000Z" });
    expect(out[1].story).toMatchObject({ reportedAt: "2026-10-01T00:00:00Z" });
    // one follow-up, only for the identifier left without a story, small
    expect(queries).toHaveLength(2);
    expect(queries[1]).toContainEqual(["limit", [STORY_FOLLOW_UP_ROWS]]);
    expect(String(queries[1].find(([m]) => m === "or")![1][0])).toBe(
      'and(type.eq."bank_account",normalized_value.eq."1234567890")'
    );
  });

  it("no follow-up when the read was not capped: a missing story means there is none", async () => {
    const { withStories } = await import("@/lib/leaderboard-data");
    const { client, queries } = fakeClient({ data: [report()], error: null });
    await withStories(client, rows);
    expect(queries).toHaveLength(1);
  });

  it("a failed story read never breaks the list: logged, rows come back without stories, marked for a retry", async () => {
    const { withStories } = await import("@/lib/leaderboard-data");
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const result of [{ data: null, error: { message: "boom" } }, new Error("network down")]) {
      const { client } = fakeClient(result);
      await expect(withStories(client, rows)).resolves.toEqual(
        rows.map((r) => ({ ...r, story: null, story_read_failed: true }))
      );
    }
    expect(err).toHaveBeenCalledTimes(2);
    expect(String(err.mock.calls[0][0])).toMatch(/stories read failed/);
  });

  it("skips the read for an empty list", async () => {
    const { withStories } = await import("@/lib/leaderboard-data");
    const { client, from } = fakeClient({ data: [], error: null });
    await expect(withStories(client, [])).resolves.toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });
});
