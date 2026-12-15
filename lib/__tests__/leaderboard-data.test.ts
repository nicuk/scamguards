import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RETRY_AFTER_FAILURE_SECONDS,
  getMostReported,
  getScamTrends,
  getHomeTopEntries,
  getLeaderboardCount,
  refreshLeaderboard,
} from "@/lib/leaderboard-data";
import { LEADERBOARD_CACHE_TAG, LEADERBOARD_REVALIDATE_SECONDS } from "@/lib/leaderboard";

// vi.mock is hoisted above the imports. No Next.js runtime and no database here: the cache is a pass-through and
// the service-role client returns whatever the test sets.
const rpc = vi.fn();
const revalidateTag = vi.fn();
// Every unstable_cache function, by key, with its options and its calls.
type CacheEntry = { revalidate?: number; tags?: string[]; calls: number; throws?: boolean };
const cached = vi.hoisted(() => new Map<string, CacheEntry>());
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => unknown, keyParts: string[], opts: { revalidate?: number; tags?: string[] }) => {
    const entry: CacheEntry = { ...opts, calls: 0 };
    cached.set(keyParts.join(","), entry);
    return (...args: unknown[]) => {
      entry.calls++;
      if (entry.throws) throw new Error("incremental cache unavailable");
      return fn(...args);
    };
  },
  revalidateTag: (tag: string) => revalidateTag(tag),
}));
const retryMarker = () => cached.get("most-reported-retry-after-failure")!;
// from(): the batched story read (withStories); finds no stories unless a test says so.
const storyRead = vi.fn(async (): Promise<{ data: unknown; error: { message: string } | null }> => ({ data: [], error: null }));
const storyQuery: Record<string, unknown> = {};
for (const m of ["select", "eq", "in", "or", "order"]) storyQuery[m] = () => storyQuery;
storyQuery.limit = () => storyRead();
// The agreed-names read (migration 015) has its own mock, so rpc above sees
// only the list's reads; it finds no names unless a test says so.
const nameRpc = vi.fn(async (_name: string, _args: unknown): Promise<{ data: unknown; error: { code?: string; message: string } | null }> => ({ data: [], error: null }));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    rpc: (name: string, args: unknown) => (name === "get_reported_name_candidates" ? nameRpc(name, args) : rpc(name, args)),
    from: () => storyQuery,
  }),
}));


const VIEW = { window: "all-time", type: null } as const;

describe("a failed read", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    rpc.mockReset();
  });

  it("never throws at run time (Next 14.2 would answer a bare 500): it logs and renders could-not-load", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "");
    await expect(getMostReported(VIEW)).resolves.toEqual({ ok: false });
    await expect(getScamTrends(30)).resolves.toEqual({ ok: false });
    expect(console.error).toHaveBeenCalledWith("most-reported read failed:", "get_public_leaderboard: boom");
    expect(console.error).toHaveBeenCalledWith("scam-trends read failed:", "get_scam_trends: boom");
    rpc.mockRejectedValue(new Error("network down"));
    await expect(getMostReported(VIEW)).resolves.toEqual({ ok: false });
  });

  it("the same during next build and in next dev", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await expect(getMostReported(VIEW)).resolves.toEqual({ ok: false });
    vi.stubEnv("NODE_ENV", "development");
    await expect(getScamTrends(30)).resolves.toEqual({ ok: false });
  });

  it("keeps a could-not-load page short-lived, and only that page", async () => {
    expect(RETRY_AFTER_FAILURE_SECONDS).toBe(60);
    expect(retryMarker().revalidate).toBe(RETRY_AFTER_FAILURE_SECONDS);
    const before = retryMarker().calls;
    await getMostReported(VIEW);
    await getScamTrends(30);
    expect(retryMarker().calls).toBe(before + 2);
    rpc.mockResolvedValue({ data: [{ type: "phone", normalized_value: "60123456789", value: null, distinct_sources: 1, total_reports: 1, evidence_reports: 0, first_reported: null, last_reported: null, top_scam_type: "job_scam", scam_types: ["job_scam"], heat_level: "LOW" }], error: null });
    await expect(getMostReported(VIEW)).resolves.toMatchObject({ ok: true, value: [{ canonical: "60123456789" }] });
    expect(retryMarker().calls).toBe(before + 2);
  });

  it("does not trust an empty cached list: reads once more past the cache and keeps the page short-lived", async () => {
    const before = retryMarker().calls;
    const cachedBefore = cached.get("most-reported")!.calls;
    // cached empty (say, at build time); the database has a row now
    rpc.mockResolvedValueOnce({ data: [], error: null }).mockResolvedValueOnce({
      data: [{ type: "phone", normalized_value: "60123456789", value: null, distinct_sources: 1, total_reports: 1, evidence_reports: 0, first_reported: null, last_reported: null, top_scam_type: "job_scam", scam_types: ["job_scam"], heat_level: "LOW" }],
      error: null,
    });
    await expect(getMostReported(VIEW)).resolves.toMatchObject({ ok: true, value: [{ canonical: "60123456789" }] });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(cached.get("most-reported")!.calls).toBe(cachedBefore + 1);
    expect(retryMarker().calls).toBe(before + 1);
    expect(console.error).not.toHaveBeenCalled();
    // still empty: an honest empty list, short-lived, nothing logged as an error
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(getMostReported(VIEW)).resolves.toEqual({ ok: true, value: [] });
    expect(retryMarker().calls).toBe(before + 2);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("does not keep a story-less list cached after a failed story read: retries the stories past the cache, short-lived", async () => {
    const before = retryMarker().calls;
    const row = { type: "phone", normalized_value: "60123456789", value: null, distinct_sources: 1, total_reports: 1, evidence_reports: 0, first_reported: null, last_reported: null, top_scam_type: "job_scam", scam_types: ["job_scam"], heat_level: "LOW" };
    rpc.mockResolvedValue({ data: [row], error: null });
    storyRead
      .mockResolvedValueOnce({ data: null, error: { message: "story boom" } })
      .mockResolvedValueOnce({
        data: [{ description: "Asked me to pay a release fee for a parcel that never existed.", created_at: "2026-12-01T00:00:00Z", status: "active", is_disputed: false, data_points: [{ type: "phone", normalized_value: "60123456789" }] }],
        error: null,
      });
    const res = await getMostReported(VIEW);
    expect(res).toMatchObject({ ok: true, value: [{ canonical: "60123456789", story: { reportedAt: "2026-12-01T00:00:00Z" } }] });
    expect(storyRead).toHaveBeenCalledTimes(2);
    expect(retryMarker().calls).toBe(before + 1);
    expect(console.error).toHaveBeenCalledWith(
      "most-reported stories read failed, showing the list without them:",
      "story boom"
    );
    // the retry fails too: still the list, without stories, still short-lived
    storyRead.mockResolvedValue({ data: null, error: { message: "still down" } });
    const again = await getMostReported(VIEW);
    expect(again).toMatchObject({ ok: true, value: [{ canonical: "60123456789", story: null }] });
    expect(retryMarker().calls).toBe(before + 2);
    storyRead.mockReset();
    storyRead.mockResolvedValue({ data: [], error: null });
  });

  it("gives the count the public list shows for one identifier, or null off the list or on a failed read", async () => {
    const row = { type: "phone", normalized_value: "60123456789", value: null, distinct_sources: 4, total_reports: 9, evidence_reports: 0, first_reported: null, last_reported: null, top_scam_type: "job_scam", scam_types: ["job_scam"], heat_level: "LOW" };
    rpc.mockResolvedValue({ data: [row], error: null });
    await expect(getLeaderboardCount("phone", "60123456789")).resolves.toBe(4);
    expect(rpc).toHaveBeenLastCalledWith("get_public_leaderboard", { p_days: null, p_type: "phone", p_limit: 50 });
    await expect(getLeaderboardCount("phone", "60199999999")).resolves.toBeNull();
    await expect(getLeaderboardCount("account", "60123456789")).resolves.toBeNull();
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(getLeaderboardCount("phone", "60123456789")).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledWith(
      "leaderboard count read failed, using the check page's count:",
      "get_public_leaderboard: boom"
    );
  });

  it("still returns could-not-load when shortening the page lifetime fails", async () => {
    retryMarker().throws = true;
    try {
      await expect(getMostReported(VIEW)).resolves.toEqual({ ok: false });
      expect(console.error).toHaveBeenCalledWith(
        "could not shorten the page lifetime after a failed read:",
        expect.any(Error)
      );
    } finally {
      retryMarker().throws = false;
    }
  });

  it("caches the rows for 300 s, the page's own revalidate, under the tag a moderator change clears", () => {
    expect(LEADERBOARD_REVALIDATE_SECONDS).toBe(300);
    const page = readFileSync(fileURLToPath(new URL("../../app/most-reported/[[...filters]]/page.tsx", import.meta.url)), "utf8");
    expect(page).toMatch(new RegExp(`export const revalidate = ${LEADERBOARD_REVALIDATE_SECONDS};`));
    for (const key of ["most-reported", "scam-trends"]) {
      expect(cached.get(key), key).toMatchObject({ revalidate: LEADERBOARD_REVALIDATE_SECONDS, tags: [LEADERBOARD_CACHE_TAG] });
    }
    expect(retryMarker().tags).toBeUndefined();
  });

  it("never takes the home page down: the Top 10 hides itself (null) and logs, at run time too", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "");
    await expect(getHomeTopEntries()).resolves.toBeNull();
    expect(console.error).toHaveBeenCalledWith("most-reported read failed:", "get_public_leaderboard: boom");
    rpc.mockRejectedValue(new Error("network down"));
    await expect(getHomeTopEntries()).resolves.toBeNull();
    // a parse that blows up on a malformed row is caught as well
    rpc.mockResolvedValue({ data: [null], error: null });
    await expect(getHomeTopEntries()).resolves.toBeNull();
  });

  it("the Top 10 reads the all-time list, 10 rows, with every scam type; hides when empty", async () => {
    const entry = (n: number) => ({
      type: "phone", normalized_value: `601234567${String(n).padStart(2, "0")}`, value: null,
      distinct_sources: 20 - n, total_reports: 25, evidence_reports: 0, first_reported: null,
      last_reported: null, top_scam_type: "job_scam", scam_types: ["job_scam", "love_scam"], heat_level: "HIGH",
    });
    rpc.mockResolvedValue({ data: Array.from({ length: 10 }, (_, i) => entry(i)), error: null });
    const top = await getHomeTopEntries();
    expect(rpc).toHaveBeenCalledWith("get_public_leaderboard", { p_days: null, p_type: null, p_limit: 10 });
    expect(top).toHaveLength(10);
    expect(top![0]).toMatchObject({ rank: 1, canonical: "60123456700", scamTypes: ["job_scam", "love_scam"] });
    expect(top![9].rank).toBe(10);
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(getHomeTopEntries()).resolves.toBeNull();
  });

  it("calls the service-role-only functions with the clamped arguments", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(getMostReported({ window: "7-days", type: "account" }, 5)).resolves.toEqual({ ok: true, value: [] });
    expect(rpc).toHaveBeenCalledWith("get_public_leaderboard", { p_days: 7, p_type: "bank_account", p_limit: 5 });
  });
});

describe("refreshLeaderboard", () => {
  afterEach(() => {
    revalidateTag.mockReset();
    vi.restoreAllMocks();
  });

  it("clears the cache tag the reads are stored under", () => {
    refreshLeaderboard("test");
    expect(revalidateTag).toHaveBeenCalledWith(LEADERBOARD_CACHE_TAG);
    expect(LEADERBOARD_CACHE_TAG).toBe("most-reported");
  });

  it("logs instead of throwing when the cache cannot be cleared", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    revalidateTag.mockImplementation(() => {
      throw new Error("no cache");
    });
    expect(() => refreshLeaderboard("test")).not.toThrow();
    expect(err).toHaveBeenCalledTimes(1);
  });

  it("is called by every moderator action that can change the list", () => {
    const src = (p: string) =>
      readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), "utf8");
    const reports = src("app/api/admin/reports/route.ts");
    const disputes = src("app/api/admin/disputes/route.ts");
    // PATCH (verify, unverify, set_status, clear_disputed) and DELETE
    expect(reports.match(/refreshLeaderboard\(/g)).toHaveLength(2);
    // uphold / reject
    expect(disputes.match(/refreshLeaderboard\(/g)).toHaveLength(1);
    // list / unlist an identifier
    // remove / restore an identifier
    const board = src("app/api/admin/leaderboard/route.ts");
    expect(board.match(/refreshLeaderboard\(/g)).toHaveLength(1);
    expect(board.match(/getAdminEmail\(\)/g)).toHaveLength(2); // GET and POST
  });

  it("keeps the page reachable after the tag is cleared", () => {
    // On Next 14.2, dynamicParams = false plus revalidateTag turned every
    // /most-reported view into a 404 until the next deploy (seen with
    // next build && next start). Unknown filters 404 through notFound().
    const page = readFileSync(
      fileURLToPath(new URL("../../app/most-reported/[[...filters]]/page.tsx", import.meta.url)),
      "utf8"
    );
    expect(page).not.toMatch(/export const dynamicParams\s*=\s*false/);
    expect(page).toContain("notFound()");
  });
});

describe("agreed names on the list (migration 015)", () => {
  const row = { type: "phone", normalized_value: "60123456789", value: null, distinct_sources: 3, total_reports: 3, evidence_reports: 0, first_reported: null, last_reported: null, top_scam_type: "job_scam", scam_types: ["job_scam"], heat_level: "MEDIUM" };
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: [row], error: null });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rpc.mockReset();
    nameRpc.mockReset();
    nameRpc.mockResolvedValue({ data: [], error: null });
  });

  it("reads the names for the whole list in one call and adds the agreed one to each row", async () => {
    nameRpc.mockResolvedValue({
      data: [
        {
          type: "phone",
          normalized_value: "60123456789",
          candidates: [
            { name_type: "name", name_value: "AHMAD FAIZAL", source_no: 1, reported_at: "2026-12-01T00:00:00Z" },
            { name_type: "name", name_value: "ahmad faizal", source_no: 2, reported_at: "2026-12-02T00:00:00Z" },
          ],
        },
      ],
      error: null,
    });
    const res = await getMostReported(VIEW);
    expect(res).toMatchObject({ ok: true, value: [{ canonical: "60123456789", agreedName: { display: "Ahmad Faizal", sources: 2 } }] });
    expect(nameRpc).toHaveBeenCalledTimes(1);
    expect(nameRpc).toHaveBeenCalledWith("get_reported_name_candidates", { p_types: ["phone"], p_values: ["60123456789"] });
  });

  it("before 015 is applied the list is unchanged, without names, and nothing is cut short", async () => {
    const marker = cached.get("most-reported-retry-after-failure")!.calls;
    nameRpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function" } });
    const res = await getMostReported(VIEW);
    expect(res).toMatchObject({ ok: true, value: [{ canonical: "60123456789", distinctSources: 3, agreedName: null }] });
    expect(cached.get("most-reported-retry-after-failure")!.calls).toBe(marker);
    nameRpc.mockRejectedValue(new Error("network down"));
    await expect(getMostReported(VIEW)).resolves.toMatchObject({ ok: true, value: [{ agreedName: null }] });
  });
});
