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
  rpcArgs: [] as unknown[],
  hidden: { data: [] as unknown[] | null, error: null as null | { code?: string; message: string } },
  candidates: { data: [] as unknown[] | null, error: null as null | { code?: string; message: string } },
  named: { data: [] as unknown[] | null, error: null as null | { code?: string; message: string } },
  namedArgs: [] as unknown[],
}));

vi.mock("@/lib/admin-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-session")>()),
  getAdminEmail: async () => state.admin,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({}),
  createAdminClient: () => ({
    rpc: async (name: string, args: unknown) => {
      if (name === "get_reported_name_candidates") return state.candidates;
      if (name === "get_named_identifier_candidates") {
        state.namedArgs.push(args);
        return state.named;
      }
      state.rpcCalls.push(name);
      state.rpcArgs.push(args);
      return state.rpc;
    },
    from: () => {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "order"]) q[m] = () => q;
      q.limit = async () => state.hidden;
      return q;
    },
  }),
}));
const refreshLeaderboard = vi.hoisted(() => vi.fn());
vi.mock("@/lib/leaderboard-data", () => ({
  refreshLeaderboard,
  getLeaderboardAdmin: async () => [
    { state: "public", type: "phone", normalized_value: "60123456789", distinct_sources: 2, total_reports: 2, evidence_reports: 0, first_reported: null, last_reported: null, scam_types: [], report_ids: [], disputed_reports: null },
  ],
  getRemovedIdentifiers: async () => [],
}));
// lib/check-page-cache runs for real; only Next's cache calls are faked.
const revalidatePath = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
  unstable_cache: (fn: () => Promise<unknown>) => fn,
}));

import { GET, POST } from "@/app/api/admin/leaderboard/route";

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
  state.rpcArgs = [];
  state.hidden = { data: [], error: null };
  state.candidates = { data: [], error: null };
  state.named = { data: [], error: null };
  state.namedArgs = [];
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

describe("hiding the name shown for an identifier (migration 015)", () => {
  it.each([
    ["hide_name", "admin_hide_reported_name", { p_type: "phone", p_normalized_value: "60123456789", p_admin: "mod@example.com", p_note: "real person" }],
    ["restore_name", "admin_restore_reported_name", { p_type: "phone", p_normalized_value: "60123456789", p_admin: "mod@example.com" }],
  ])("%s calls %s (audited there) and clears the list and the check pages", async (action, fn, args) => {
    expect(await post({ action, note: " real person " })).toBe(200);
    expect(state.rpcCalls).toEqual([fn]);
    expect(state.rpcArgs).toEqual([args]);
    expect(refreshLeaderboard).toHaveBeenCalledWith(action);
    expect(clearedCheckPages()).toBe(true);
  });

  it("answers 503 before 015 is applied, 409 when already hidden, 422 when refused, 404 when not hidden", async () => {
    state.rpc = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    expect(await post({ action: "hide_name" })).toBe(503);
    state.rpc = { data: null, error: { code: "SG409", message: "already hidden" } };
    expect(await post({ action: "hide_name" })).toBe(409);
    state.rpc = { data: null, error: { code: "SG422", message: "no report" } };
    expect(await post({ action: "hide_name" })).toBe(422);
    state.rpc = { data: null, error: null };
    expect(await post({ action: "restore_name" })).toBe(404);
    expect(refreshLeaderboard).not.toHaveBeenCalled();
  });

  it("refuses an unknown action and anyone who is not a moderator", async () => {
    expect(await post({ action: "rename" })).toBe(400);
    state.admin = null;
    expect(await post({ action: "hide_name" })).toBe(403);
    expect(state.rpcCalls).toEqual([]);
  });

  const twoSources = (name: string) => [
    { name_type: "name", name_value: name, source_no: 1, reported_at: "2026-12-01T00:00:00Z" },
    { name_type: "name", name_value: name, source_no: 2, reported_at: "2026-12-02T00:00:00Z" },
  ];

  it("GET gives each listed row its agreed name, every identifier that shows a name, and the hidden names; before 015, null and no name", async () => {
    state.candidates = { data: [{ type: "phone", normalized_value: "60123456789", candidates: twoSources("Ahmad Faizal") }], error: null };
    state.named = {
      data: [
        // not on the list's top 100, still shows a name: listed for the moderator
        { type: "bank_account", normalized_value: "5550002222", candidates: twoSources("Kumar Selvam") },
        { type: "phone", normalized_value: "60123456789", candidates: twoSources("Ahmad Faizal") },
        // candidates that do not agree: not listed
        { type: "email", normalized_value: "x@y.my", candidates: [twoSources("Lim Mei Ling")[0]] },
      ],
      error: null,
    };
    state.hidden = { data: [{ type: "email", normalized_value: "a@b.my", hidden_by: "m", hidden_at: "2026-12-01T00:00:00Z", note: null }], error: null };
    let body = await (await GET()).json();
    expect(body.onList[0].agreed_name).toMatchObject({ display: "Ahmad Faizal", sources: 2 });
    expect(body.hiddenNames).toHaveLength(1);
    expect(body.namedIdentifiers).toEqual([
      { type: "bank_account", normalized_value: "5550002222", agreed_name: { kind: "person", display: "Kumar Selvam", sources: 2, otherNames: 0 } },
      { type: "phone", normalized_value: "60123456789", agreed_name: { kind: "person", display: "Ahmad Faizal", sources: 2, otherNames: 0 } },
    ]);
    expect(state.namedArgs).toEqual([{ p_limit: 500 }]);

    state.candidates = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    state.named = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    state.hidden = { data: null, error: { code: "PGRST205", message: "Could not find the table" } };
    const res = await GET();
    expect(res.status).toBe(200);
    body = await res.json();
    expect(body.onList[0].agreed_name).toBeNull();
    expect(body.hiddenNames).toBeNull();
    expect(body.namedIdentifiers).toBeNull();
  });

  it("GET fails loudly (500, logged) when listing the named identifiers fails for another reason", async () => {
    state.named = { data: null, error: { code: "57014", message: "statement timeout" } };
    const res = await GET();
    expect(res.status).toBe(500);
    expect(console.error).toHaveBeenCalled();
  });

  it("a name can be hidden for an identifier off the list: the dashboard's lookup posts the canonical value", async () => {
    expect(await post({ action: "hide_name", type: "email", normalized_value: "seller@x.my", note: "real person" })).toBe(200);
    expect(state.rpcCalls).toEqual(["admin_hide_reported_name"]);
    expect(state.rpcArgs).toEqual([{ p_type: "email", p_normalized_value: "seller@x.my", p_admin: "mod@example.com", p_note: "real person" }]);
  });
});
