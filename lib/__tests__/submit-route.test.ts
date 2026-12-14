import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// /api/submit against a fake service-role client. Each test sets what
// get_identifier_trust and the other-reports count return, and reads what
// submit_report was asked to write.
const db = vi.hoisted(() => ({
  trust: null as null | { data: unknown; error: unknown },
  trustCalls: 0,
  otherCount: { count: 0 as number | null, error: null as unknown },
  /** Filters applied to the data_points (other reports) query. */
  otherFilters: [] as [string, unknown][],
  submitArgs: [] as Record<string, unknown>[],
  /** report_sources rows for the description's template in the last hour. */
  templateRows: [] as { source_hash: string }[],
  submitFails: false,
}));

function chain(result: unknown, filters?: [string, unknown][]) {
  const c: Record<string, unknown> = {};
  for (const m of ["select", "neq", "gte", "limit", "insert"]) c[m] = () => c;
  c.eq = (col: string, value: unknown) => {
    filters?.push([col, value]);
    return c;
  };
  c.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return c;
}

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({}),
  createAdminClient: () => ({
    from: (table: string) =>
      table === "data_points"
        ? chain(db.otherCount, db.otherFilters)
        : table === "report_sources"
          ? chain({ data: db.templateRows, error: null })
          : chain({ error: null }),
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === "submit_report") {
        db.submitArgs.push(args);
        return db.submitFails ? { data: null, error: { message: "boom" } } : { data: "report-1", error: null };
      }
      if (name === "get_identifier_trust") {
        db.trustCalls++;
        return db.trust ?? { data: [], error: null };
      }
      return { data: null, error: null };
    },
  }),
}));
const refreshLeaderboard = vi.hoisted(() => vi.fn());
vi.mock("@/lib/leaderboard-data", () => ({ refreshLeaderboard }));
// lib/check-page-cache runs for real; only Next's cache calls are faked.
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
  unstable_cache: (fn: () => Promise<unknown>) => fn,
}));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  checkRateLimit: async () => ({ allowed: true, count: 1, limit: 5 }),
}));

import { POST } from "@/app/api/submit/route";

const GOOD_DESCRIPTION =
  "Seller on Carousell said the phone was in stock, asked for a RM300 deposit by bank transfer, then stopped replying and blocked my number the next day.";

async function submit(body: Record<string, unknown>) {
  const req = new NextRequest("http://localhost/api/submit", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
    body: JSON.stringify({
      scamType: "ecommerce_scam",
      dataPoints: [{ type: "phone", value: "012-345 6789" }],
      description: GOOD_DESCRIPTION,
      ...body,
    }),
  });
  const res = await POST(req);
  return { status: res.status, body: await res.json() };
}

const trustRow = (total: number, distinct: number) => ({
  data: [
    {
      total_reports: total,
      distinct_sources: distinct,
      evidence_reports: 0,
      moderator_verified_reports: 0,
      disputed_reports: 0,
      first_reported: null,
      last_reported: null,
      heat_level: "LOW",
    },
  ],
  error: null,
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  db.trust = null;
  db.trustCalls = 0;
  db.otherCount = { count: 0, error: null };
  db.otherFilters = [];
  db.submitArgs = [];
  db.templateRows = [];
  db.submitFails = false;
  refreshLeaderboard.mockReset();
  revalidatePath.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/submit: what the thank-you may claim", () => {
  it("marks sources unknown when the trust lookup fails", async () => {
    db.trust = { data: null, error: { message: "boom" } };
    const { status, body } = await submit({});
    expect(status).toBe(200);
    expect(body.duplicateInfo.dataPoints[0]).toMatchObject({ sourcesKnown: false, sourceCount: 0 });
  });

  it("marks sources known when it works", async () => {
    db.trust = trustRow(2, 2);
    const { body } = await submit({});
    expect(body.duplicateInfo.dataPoints[0]).toMatchObject({ sourcesKnown: true, sourceCount: 2 });
  });

  it("counts only published (active) other reports for firstReport", async () => {
    await submit({});
    expect(db.otherFilters).toEqual(
      expect.arrayContaining([
        ["type", "phone"],
        ["normalized_value", "60123456789"],
        ["reports.status", "active"],
      ])
    );
  });

  it("sets firstReport only when the other-reports count is a definite zero", async () => {
    expect((await submit({})).body.duplicateInfo.dataPoints[0].firstReport).toBe(true);
    db.otherCount = { count: 1, error: null };
    expect((await submit({})).body.duplicateInfo.dataPoints[0].firstReport).toBe(false);
    db.otherCount = { count: null, error: { message: "boom" } };
    expect((await submit({})).body.duplicateInfo.dataPoints[0].firstReport).toBe(false);
  });
});

describe("POST /api/submit: heat counts separate reporters, never submissions", () => {
  it("one reporter with many reports stays LOW", async () => {
    db.trust = trustRow(40, 1);
    const { body } = await submit({});
    expect(body.duplicateInfo).toMatchObject({ heatLevel: "LOW", confidenceScore: 60 });
  });

  it("ten separate reporters is CRITICAL", async () => {
    db.trust = trustRow(10, 10);
    const { body } = await submit({});
    expect(body.duplicateInfo).toMatchObject({ heatLevel: "CRITICAL", confidenceScore: 100 });
  });
});

describe("POST /api/submit: status ignores the detail score", () => {
  it.each([
    ["an ordinary report", 0, "active"],
    ["a mass-posted template (held for review)", 5, "pending"],
  ])("gives %s the same status whatever amount and platform are added", async (_name, copies, expected) => {
    db.templateRows = Array.from({ length: copies }, (_, i) => ({ source_hash: `other-${i}` }));
    await submit({});
    await submit({ amountLost: 5000, platform: "WhatsApp" });
    await submit({ amountLost: 1, platform: "Shopee", dataPoints: [{ type: "phone", value: "012-345 6789" }] });
    expect(db.submitArgs.map((a) => a.p_status)).toEqual([expected, expected, expected]);
  });
});

describe("components/home/recent-reports-feed.tsx", () => {
  it("renders the snippet as text, never as HTML", () => {
    const src = readFileSync(
      fileURLToPath(new URL("../../components/home/recent-reports-feed.tsx", import.meta.url)),
      "utf8"
    );
    expect(src).toContain("{r.snippet}");
    expect(src).not.toMatch(/dangerouslySetInnerHTML|innerHTML/);
  });
});

describe("POST /api/submit: most-reported list refresh", () => {
  it("refreshes after an active report", async () => {
    const { body } = await submit({});
    expect(body.isPending).toBe(false);
    expect(refreshLeaderboard).toHaveBeenCalledTimes(1);
    expect(refreshLeaderboard).toHaveBeenCalledWith("report_submitted");
  });

  it("does not refresh after a pending report", async () => {
    db.templateRows = Array.from({ length: 5 }, (_, i) => ({ source_hash: `other-${i}` }));
    const { body } = await submit({});
    expect(body.isPending).toBe(true);
    expect(refreshLeaderboard).not.toHaveBeenCalled();
  });

  it("does not refresh when the report could not be saved", async () => {
    db.submitFails = true;
    const { status } = await submit({});
    expect(status).toBe(500);
    expect(refreshLeaderboard).not.toHaveBeenCalled();
  });
});

describe("POST /api/submit: check page refresh", () => {
  const revalidated = () => revalidatePath.mock.calls.map((c) => c[0]).sort();

  it("refreshes the page of each reported identifier and the /check indexes after an active report", async () => {
    const { body } = await submit({
      dataPoints: [
        { type: "phone", value: "012-345 6789" },
        { type: "email", value: "Scam+X@Example.com" },
        { type: "name", value: "Ali" },
      ],
    });
    expect(body.isPending).toBe(false);
    expect(revalidated()).toEqual([
      "/check",
      "/check/email",
      "/check/email/scam%2Bx%40example.com",
      "/check/phone",
      "/check/phone/60123456789",
    ]);
  });

  it("does not refresh after a pending report", async () => {
    db.templateRows = Array.from({ length: 5 }, (_, i) => ({ source_hash: `other-${i}` }));
    const { body } = await submit({});
    expect(body.isPending).toBe(true);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("does not refresh when the report could not be saved", async () => {
    db.submitFails = true;
    const { status } = await submit({});
    expect(status).toBe(500);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("still answers 200 for a saved report when the refresh fails", async () => {
    revalidatePath.mockImplementation(() => {
      throw new Error("static generation store missing");
    });
    const { status, body } = await submit({});
    expect(status).toBe(200);
    expect(body).toMatchObject({ success: true, reportId: "report-1", isPending: false });
    expect(revalidatePath).toHaveBeenCalled();
  });
});
