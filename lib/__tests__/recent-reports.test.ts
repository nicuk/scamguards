import { afterEach, describe, expect, it, vi } from "vitest";
import { RECENT_REPORT_KEYS, toRecentReportItem, type RecentReportRow } from "@/lib/recent-reports";

// The route reads through the anon server client; here it returns whatever
// the test sets, and records the query.
const query = vi.hoisted(() => ({
  result: { data: null as unknown, error: null as unknown },
  selected: "",
  filters: [] as [string, unknown][],
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const chain = {
      select(cols: string) {
        query.selected = cols;
        return chain;
      },
      eq(col: string, value: unknown) {
        query.filters.push([col, value]);
        return chain;
      },
      order: () => chain,
      limit: async () => query.result,
    };
    return { from: () => chain };
  },
}));

import { GET } from "@/app/api/recent-reports/route";

const SECRET_DESCRIPTION =
  "Seller on Carousell asked me to pay a deposit for a phone into Maybank 5641 2345 6789 0 and then blocked me. He used 012-345 6789, email siti.aminah@gmail.com, see https://evil.example/x";
const NAME_HEAVY =
  "My name is Siti Aminah, I live at Jalan Ampang. Scammer called 012-345 6789 and I paid RM 800.";

const row = (over: Partial<RecentReportRow> = {}): RecentReportRow => ({
  id: "r1",
  scam_type: "parcel_scam",
  created_at: "2026-12-01T00:00:00Z",
  status: "active",
  is_disputed: false,
  description: SECRET_DESCRIPTION,
  data_points: [{ type: "phone", value: "0123456789" }],
  ...over,
});

describe("toRecentReportItem", () => {
  it("returns exactly the public keys, with a masked snippet", () => {
    const item = toRecentReportItem(row());
    expect(Object.keys(item).sort()).toEqual([...RECENT_REPORT_KEYS].sort());
    expect(item.maskedValue).toBe("012-XXX-789");
    expect(item.snippet).toBeTruthy();
    expect(item.snippet).not.toMatch(/6789|5641|siti\.aminah|evil\.example|https?:/);
    expect(Array.from(item.snippet!).length).toBeLessThanOrEqual(90);
    expect(JSON.stringify(item)).not.toContain(SECRET_DESCRIPTION);
    expect(JSON.stringify(item)).not.toContain("6789 0 and then blocked me");
  });

  it("gives no snippet when the text is mostly personal details", () => {
    expect(toRecentReportItem(row({ description: NAME_HEAVY })).snippet).toBeNull();
  });

  it("gives no snippet for a disputed or non-active report", () => {
    expect(toRecentReportItem(row({ is_disputed: true })).snippet).toBeNull();
    expect(toRecentReportItem(row({ status: "pending" })).snippet).toBeNull();
    expect(toRecentReportItem(row({ status: "removed" })).snippet).toBeNull();
    expect(toRecentReportItem(row({ status: undefined })).snippet).toBeNull();
  });

  it("copes with no description and no data points", () => {
    const item = toRecentReportItem(row({ description: null, data_points: [] }));
    expect(item).toMatchObject({ snippet: null, maskedValue: null, dataPointType: null });
  });
});

describe("GET /api/recent-reports", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    query.result = { data: null, error: null };
    query.filters = [];
  });

  it("asks only for active, undisputed reports", async () => {
    query.result = { data: [], error: null };
    await GET();
    expect(query.filters).toEqual(
      expect.arrayContaining([
        ["status", "active"],
        ["is_disputed", false],
      ])
    );
  });

  it("never returns the raw description", async () => {
    query.result = {
      data: [row(), row({ id: "r2", is_disputed: true }), row({ id: "r3", description: "x".repeat(6000) })],
      error: null,
    };
    const res = await GET();
    const body = await res.json();
    const text = JSON.stringify(body);

    expect(body.reports).toHaveLength(3);
    for (const r of body.reports) {
      expect(Object.keys(r).sort()).toEqual([...RECENT_REPORT_KEYS].sort());
      expect(r).not.toHaveProperty("description");
    }
    expect(text).not.toContain("description");
    expect(text).not.toContain("Siti Aminah, I live at Jalan Ampang. Scammer called");
    expect(text).not.toMatch(/345 6789|5641 2345|siti\.aminah@|evil\.example/);
    expect(text).not.toContain("x".repeat(100));
    expect(body.reports[1].snippet).toBeNull();
    expect(query.selected).toContain("is_disputed");
  });

  it("answers an empty list when the query fails, and logs it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    query.result = { data: null, error: { message: "boom" } };
    const res = await GET();
    expect(await res.json()).toEqual({ reports: [] });
    expect(log).toHaveBeenCalled();
  });
});
