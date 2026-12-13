import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMostReported, getScamTrends, refreshLeaderboard } from "@/lib/leaderboard-data";
import { LEADERBOARD_CACHE_TAG } from "@/lib/leaderboard";

// vi.mock is hoisted above the imports. No Next.js runtime and no database here: the cache is a pass-through and
// the service-role client returns whatever the test sets.
const rpc = vi.fn();
const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({
  unstable_cache: (fn: unknown) => fn,
  revalidateTag: (tag: string) => revalidateTag(tag),
}));
vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({ rpc }),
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

  it("is thrown again at run time, so ISR keeps the last good page", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "");
    await expect(getMostReported(VIEW)).rejects.toThrow(/get_most_reported: boom/);
    await expect(getScamTrends(30)).rejects.toThrow(/get_scam_trends: boom/);
  });

  it("renders the could-not-load state during next build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await expect(getMostReported(VIEW)).resolves.toEqual({ ok: false });
    await expect(getScamTrends(30)).resolves.toEqual({ ok: false });
  });

  it("renders the could-not-load state in next dev", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await expect(getMostReported(VIEW)).resolves.toEqual({ ok: false });
  });

  it("calls the service-role-only functions with the clamped arguments", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(getMostReported({ window: "7-days", type: "account" }, 5)).resolves.toEqual({ ok: true, value: [] });
    expect(rpc).toHaveBeenCalledWith("get_most_reported", { p_days: 7, p_type: "bank_account", p_limit: 5 });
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
  });
});
