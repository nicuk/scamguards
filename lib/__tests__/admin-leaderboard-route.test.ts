import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// POST /api/admin/leaderboard against a fake service-role client. A remove or
// restore also changes the /check index, the sitemap and the identifier's own
// robots (lib/check-pages.ts), so the check pages must be refreshed with the
// list.
const state = vi.hoisted(() => ({
  admin: "mod@example.com" as string | null,
  rpc: { data: true as unknown, error: null as null | { code?: string; message: string } },
  rpcCalls: [] as string[],
}));

vi.mock("@/lib/admin-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-session")>()),
  getAdminEmail: async () => state.admin,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({}),
  createAdminClient: () => ({
    rpc: async (name: string) => {
      state.rpcCalls.push(name);
      return state.rpc;
    },
  }),
}));
const refreshLeaderboard = vi.hoisted(() => vi.fn());
vi.mock("@/lib/leaderboard-data", () => ({
  refreshLeaderboard,
  getLeaderboardAdmin: async () => [],
  getRemovedIdentifiers: async () => [],
}));
// lib/check-page-cache runs for real; only Next's cache calls are faked.
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
  unstable_cache: (fn: () => Promise<unknown>) => fn,
}));

import { POST } from "@/app/api/admin/leaderboard/route";

async function post(body: Record<string, unknown>) {
  const res = await POST(
    new NextRequest("http://localhost/api/admin/leaderboard", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "phone", normalized_value: "60123456789", ...body }),
    })
  );
  return res.status;
}

const clearedCheckPages = () =>
  revalidatePath.mock.calls.some((c) => c[0] === "/check" && c[1] === "layout") &&
  revalidatePath.mock.calls.some((c) => c[0] === "/sitemap.xml");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  state.admin = "mod@example.com";
  state.rpc = { data: true, error: null };
  state.rpcCalls = [];
  refreshLeaderboard.mockReset();
  revalidatePath.mockReset();
});

describe("POST /api/admin/leaderboard: check page refresh", () => {
  it.each(["remove_identifier", "restore_identifier"])(
    "clears every /check page and the sitemap after a successful %s",
    async (action) => {
      expect(await post({ action })).toBe(200);
      expect(state.rpcCalls).toEqual([action === "remove_identifier" ? "admin_remove_identifier" : "admin_restore_identifier"]);
      expect(refreshLeaderboard).toHaveBeenCalledWith(action);
      expect(clearedCheckPages()).toBe(true);
    }
  );

  it.each([
    ["already removed", { data: null, error: { code: "P0002", message: "x" } }],
    ["a database error", { data: null, error: { message: "boom" } }],
    ["nothing changed", { data: null, error: null }],
  ])("refreshes nothing after %s", async (_name, rpc) => {
    state.rpc = rpc;
    expect(await post({ action: "remove_identifier" })).not.toBe(200);
    expect(refreshLeaderboard).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("refreshes nothing for a request that is not from a moderator", async () => {
    state.admin = null;
    expect(await post({ action: "remove_identifier" })).toBe(403);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("still answers 200 when the refresh fails: the decision is saved", async () => {
    revalidatePath.mockImplementation(() => {
      throw new Error("static generation store missing");
    });
    expect(await post({ action: "remove_identifier" })).toBe(200);
  });
});
