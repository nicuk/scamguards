import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckReportRow } from "@/lib/check-page-data";

let dataPointsResult: { data: unknown[] | null; error: { message: string } | null } = {
  data: [],
  error: null,
};
let trust: Record<string, number> | null = null;
let upheld: boolean | Error = false;

vi.mock("@/lib/supabase/read", () => ({
  createReadClient: () => ({
    from: () => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        then: (resolve: (v: unknown) => unknown) => resolve(dataPointsResult),
      };
      return builder;
    },
  }),
}));

vi.mock("@/lib/trust", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/trust")>()),
  fetchIdentifierTrust: async () => trust,
}));

let removed: boolean | Error = false;

vi.mock("@/lib/check-pages", () => ({
  hasUpheldDispute: async () => {
    if (upheld instanceof Error) throw upheld;
    return upheld;
  },
  isRemovedIdentifier: async () => {
    if (removed instanceof Error) throw removed;
    return removed;
  },
}));

// The agreed name (migration 015); getAgreedName itself never throws.
const NAME = { kind: "person" as const, display: "Ahmad Faizal", sources: 2, otherNames: 0 };
let agreed: typeof NAME | null = null;
vi.mock("@/lib/agreed-names-data", () => ({ getAgreedName: async () => agreed }));

const RELATED = [{ type: "account" as const, canonical: "157091428184" }];
const relatedCalls: unknown[][] = [];
vi.mock("@/lib/check-page-related", () => ({
  fetchRelatedIdentifiers: async (...args: unknown[]) => {
    relatedCalls.push(args);
    return RELATED;
  },
}));

import { activeReportsFrom, checkPageRobots, loadCheckAggregate } from "@/lib/check-page-data";

function report(id: string, created_at: string, extra: Partial<CheckReportRow> = {}): CheckReportRow {
  return {
    id,
    scam_type: "job_scam",
    description: null,
    platform: null,
    created_at,
    evidence_url: null,
    is_verified: false,
    is_disputed: false,
    status: "active",
    ...extra,
  };
}

beforeEach(() => {
  dataPointsResult = { data: [], error: null };
  trust = null;
  upheld = false;
  removed = false;
  agreed = null;
});

describe("activeReportsFrom", () => {
  it("keeps active reports only, each once, newest first", () => {
    const rows = [
      { reports: report("a", "2026-01-01T00:00:00Z") },
      { reports: [report("b", "2026-03-01T00:00:00Z"), report("a", "2026-01-01T00:00:00Z")] },
      { reports: report("c", "2026-05-01T00:00:00Z", { status: "removed" }) },
      { reports: report("d", "2026-06-01T00:00:00Z", { status: "under_review" }) },
      { reports: null },
    ];
    expect(activeReportsFrom(rows).map((r) => r.id)).toEqual(["b", "a"]);
  });
});

describe("loadCheckAggregate", () => {
  it("throws when the database cannot be read, so the failure is never cached as a 404", async () => {
    dataPointsResult = { data: null, error: { message: "timeout" } };
    await expect(loadCheckAggregate("phone", "60123456789")).rejects.toThrow(/timeout/);
  });

  it("returns null (a real 404) only after a good read with no active report", async () => {
    dataPointsResult = {
      data: [{ reports: report("x", "2026-01-01T00:00:00Z", { status: "removed" }) }],
      error: null,
    };
    await expect(loadCheckAggregate("phone", "60123456789")).resolves.toBeNull();
  });

  it("marks an upheld dispute on a report the anon key cannot see", async () => {
    dataPointsResult = { data: [{ reports: report("a", "2026-01-01T00:00:00Z") }], error: null };
    upheld = true;
    const aggregate = await loadCheckAggregate("phone", "60123456789");
    expect(aggregate?.disputeUpheld).toBe(true);
    expect(aggregate?.disputedCount).toBe(0);
  });

  it("marks an upheld dispute on an active report without a second read", async () => {
    dataPointsResult = {
      data: [{ reports: report("a", "2026-01-01T00:00:00Z", { is_disputed: true }) }],
      error: null,
    };
    upheld = new Error("must not be called");
    const aggregate = await loadCheckAggregate("phone", "60123456789");
    expect(aggregate?.disputeUpheld).toBe(true);
  });

  it("throws when the upheld-dispute read fails, rather than guess", async () => {
    dataPointsResult = { data: [{ reports: report("a", "2026-01-01T00:00:00Z") }], error: null };
    upheld = new Error("upheld-dispute read failed: no key");
    await expect(loadCheckAggregate("phone", "60123456789")).rejects.toThrow(/upheld-dispute/);
  });

  it("is clean when nothing is disputed", async () => {
    dataPointsResult = {
      data: [{ reports: report("a", "2026-01-01T00:00:00Z") }, { reports: report("b", "2026-02-01T00:00:00Z") }],
      error: null,
    };
    const aggregate = await loadCheckAggregate("phone", "60123456789");
    expect(aggregate?.disputeUpheld).toBe(false);
    expect(aggregate?.earliest).toBe("2026-01-01T00:00:00Z");
    expect(aggregate?.latest).toBe("2026-02-01T00:00:00Z");
    expect(aggregate?.sourcesKnown).toBe(false);
    expect(aggregate?.removedByModerator).toBe(false);
    expect(checkPageRobots(aggregate!)).toBeUndefined();
  });

  it("carries the agreed name, and drops it after an upheld dispute or a moderator removal", async () => {
    dataPointsResult = { data: [{ reports: report("a", "2026-01-01T00:00:00Z") }], error: null };
    agreed = NAME;
    expect((await loadCheckAggregate("phone", "60123456789"))?.agreedName).toEqual(NAME);
    upheld = true;
    expect((await loadCheckAggregate("phone", "60123456789"))?.agreedName).toBeNull();
    upheld = false;
    removed = true;
    expect((await loadCheckAggregate("phone", "60123456789"))?.agreedName).toBeNull();
    removed = false;
    agreed = null;
    expect((await loadCheckAggregate("phone", "60123456789"))?.agreedName).toBeNull();
  });

  it("keeps a page a moderator removed from the list, with its reports, but noindex, follow", async () => {
    dataPointsResult = { data: [{ reports: report("a", "2026-01-01T00:00:00Z") }], error: null };
    removed = true;
    const aggregate = await loadCheckAggregate("phone", "60123456789");
    expect(aggregate?.reports.map((r) => r.id)).toEqual(["a"]);
    expect(aggregate?.removedByModerator).toBe(true);
    expect(aggregate?.disputeUpheld).toBe(false);
    expect(checkPageRobots(aggregate!)).toEqual({ index: false, follow: true });
  });

  it("throws when the removal read fails, rather than guess", async () => {
    dataPointsResult = { data: [{ reports: report("a", "2026-01-01T00:00:00Z") }], error: null };
    removed = new Error("removed-identifier read failed: no key");
    await expect(loadCheckAggregate("phone", "60123456789")).rejects.toThrow(/removed-identifier/);
  });
});

describe("checkPageRobots", () => {
  it.each([
    [false, false, undefined],
    [true, false, { index: false, follow: true }],
    [false, true, { index: false, follow: true }],
    [true, true, { index: false, follow: true }],
  ])("disputeUpheld %s, removedByModerator %s", (disputeUpheld, removedByModerator, expected) => {
    expect(checkPageRobots({ disputeUpheld, removedByModerator })).toEqual(expected);
  });
});

describe("related identifiers", () => {
  const rows = () => ({
    data: [
      { reports: report("a", "2026-01-01T00:00:00Z") },
      { reports: report("b", "2026-01-02T00:00:00Z", { status: "removed" }) },
    ],
    error: null,
  });

  it("come from the page's active reports only", async () => {
    relatedCalls.length = 0;
    dataPointsResult = rows();
    expect((await loadCheckAggregate("phone", "60123456789"))?.related).toEqual(RELATED);
    expect(relatedCalls).toEqual([[{ type: "phone", canonical: "60123456789" }, ["a"]]]);
  });

  it("are not shown on a page with an upheld dispute, or one a moderator removed", async () => {
    dataPointsResult = rows();
    upheld = true;
    expect((await loadCheckAggregate("phone", "60123456789"))?.related).toEqual([]);
    upheld = false;
    removed = true;
    expect((await loadCheckAggregate("phone", "60123456789"))?.related).toEqual([]);
  });
});
