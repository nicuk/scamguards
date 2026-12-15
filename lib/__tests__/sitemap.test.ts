import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckPageSourceRow } from "@/lib/check-pages";
// vi.mock below is hoisted above these imports, so they see the fake client
import sitemap from "@/app/sitemap";
import { SITE_URL } from "@/lib/seo-config";
import { BLOG_POSTS } from "@/lib/blog-data";
import { SCAM_TYPES } from "@/lib/scam-data";
import { LANDING_PAGES } from "@/lib/landing-pages";

// The sitemap reads data_points through the cookie-free read client. Replace
// it with a fake PostgREST builder that serves `rows` in .range() pages, so
// these tests run app/sitemap.ts end to end: query -> rows -> entries.
let rows: (CheckPageSourceRow & { created_at?: string })[] = [];
let failWith: string | null = null;
const rangeCalls: [number, number][] = [];
const filters: unknown[][] = [];

vi.mock("@/lib/supabase/read", () => ({
  createReadClient: () => ({
    from: () => {
      const builder = {
        select: (...args: unknown[]) => (filters.push(["select", ...args]), builder),
        in: (...args: unknown[]) => (filters.push(["in", ...args]), builder),
        eq: (...args: unknown[]) => (filters.push(["eq", ...args]), builder),
        order: () => builder,
        range: async (from: number, to: number) => {
          rangeCalls.push([from, to]);
          if (failWith) return { data: null, error: { message: failWith } };
          return { data: rows.slice(from, to + 1), error: null };
        },
      };
      return builder;
    },
  }),
}));

// Upheld disputes are read with the service role (hidden reports keep the
// flag): a second fake serving `disputedRows`.
let disputedRows: { type: string; normalized_value: string }[] = [];
let disputeFailWith: string | null = null;
const disputeFilters: unknown[][] = [];
// Moderator removals (removed_identifiers), also read with the service role
let removedRows: { type: string; normalized_value: string }[] = [];
let removedFailWith: string | null = null;
const adminTables: string[] = [];

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      adminTables.push(table);
      const removals = table === "removed_identifiers";
      const builder = {
        select: (...args: unknown[]) => (removals || disputeFilters.push(["select", ...args]), builder),
        in: (...args: unknown[]) => (removals || disputeFilters.push(["in", ...args]), builder),
        eq: (...args: unknown[]) => (removals || disputeFilters.push(["eq", ...args]), builder),
        order: () => builder,
        range: async (from: number, to: number) => {
          const failure = removals ? removedFailWith : disputeFailWith;
          if (failure) return { data: null, error: { message: failure } };
          return { data: (removals ? removedRows : disputedRows).slice(from, to + 1), error: null };
        },
      };
      return builder;
    },
  }),
}));

// A failed read keeps the sitemap short-lived through an unstable_cache marker
const shortLivedCalls: string[] = [];
vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => Promise<unknown>) => async () => {
    shortLivedCalls.push("marker");
    return fn();
  },
  revalidatePath: vi.fn(),
}));

const STORY =
  "Seller on Facebook took a deposit for a phone, then blocked me the same day and never replied.";
const active = (created_at: string, description: string | null = STORY) => ({
  status: "active",
  created_at,
  description,
});

beforeEach(() => {
  rows = [];
  failWith = null;
  rangeCalls.length = 0;
  filters.length = 0;
  disputedRows = [];
  disputeFailWith = null;
  disputeFilters.length = 0;
  removedRows = [];
  removedFailWith = null;
  adminTables.length = 0;
  shortLivedCalls.length = 0;
});

function entry(map: Awaited<ReturnType<typeof sitemap>>, path: string) {
  return map.find((e) => e.url === `${SITE_URL}${path}`);
}

describe("app/sitemap.ts", () => {
  it("dates a check page by its latest active report, not by the build time", async () => {
    rows = [
      { type: "phone", normalized_value: "6020267949", reports: active("2026-06-01T03:00:00Z") },
      { type: "phone", normalized_value: "6020267949", reports: active("2026-09-10T12:30:00Z") },
      { type: "bank_account", normalized_value: "157091428184", reports: active("2026-04-04T00:00:00Z") },
    ];
    const map = await sitemap();
    const phone = entry(map, "/check/phone/6020267949");
    expect(phone?.lastModified).toEqual(new Date("2026-09-10T12:30:00Z"));
    expect(entry(map, "/check/account/157091428184")?.lastModified).toEqual(
      new Date("2026-04-04T00:00:00Z")
    );
  });

  it("asks only for identifiers with an active report", async () => {
    await sitemap();
    expect(filters).toContainEqual(["eq", "reports.status", "active"]);
    expect(filters).toContainEqual(["in", "type", ["phone", "email", "bank_account"]]);
    expect(String(filters.find((f) => f[0] === "select")?.[1])).toContain("reports!inner");
  });

  it("leaves out identifiers whose reports are not active", async () => {
    rows = [
      { type: "phone", normalized_value: "60111111111", reports: { status: "removed", created_at: "2026-01-01T00:00:00Z" } },
      { type: "phone", normalized_value: "60122222222", reports: active("2026-01-01T00:00:00Z") },
    ];
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).not.toContain(`${SITE_URL}/check/phone/60111111111`);
    expect(urls).toContain(`${SITE_URL}/check/phone/60122222222`);
  });

  it("lists only pages whose report tells a story, but dates the index by all of them", async () => {
    const LIST = "Reported scam number. Added 12 Oct 2024. Source: Scribd Malaysia Scammer Phone Numbers List.";
    rows = [
      { type: "phone", normalized_value: "60111111111", reports: active("2026-12-03T00:00:00Z", LIST) },
      { type: "phone", normalized_value: "60122222222", reports: active("2026-12-02T00:00:00Z", null) },
      { type: "phone", normalized_value: "60133333333", reports: active("2026-12-01T00:00:00Z", LIST) },
      { type: "phone", normalized_value: "60133333333", reports: active("2026-11-01T00:00:00Z") },
    ];
    const map = await sitemap();
    expect(entry(map, "/check/phone/60111111111")).toBeUndefined();
    expect(entry(map, "/check/phone/60122222222")).toBeUndefined();
    // one real report is enough, whichever row carries it
    expect(entry(map, "/check/phone/60133333333")?.lastModified).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(entry(map, "/check/phone")?.lastModified).toEqual(new Date("2026-12-03T00:00:00Z"));
    expect(String(filters.find((f) => f[0] === "select")?.[1])).toContain("description");
  });

  it("lists no check pages and no check index when there are none", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.startsWith(`${SITE_URL}/check`))).toBe(false);
  });

  it("lists the check index pages that have entries, dated by their newest report", async () => {
    rows = [
      { type: "phone", normalized_value: "60123456789", reports: active("2026-12-01T00:00:00Z") },
      { type: "bank_account", normalized_value: "1234567890", reports: active("2026-11-01T00:00:00Z") },
    ];
    const map = await sitemap();
    expect(entry(map, "/check")?.lastModified).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(entry(map, "/check/phone")?.lastModified).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(entry(map, "/check/account")?.lastModified).toEqual(new Date("2026-11-01T00:00:00Z"));
    expect(entry(map, "/check/email")).toBeUndefined();
  });

  it("reads past Supabase's 1000-row response cap", async () => {
    rows = Array.from({ length: 2500 }, (_, i) => ({
      type: "phone",
      normalized_value: `601${String(i).padStart(8, "0")}`,
      reports: active("2026-01-01T00:00:00Z"),
    }));
    const map = await sitemap();
    expect(map.filter((e) => e.url.includes("/check/phone/6")).length).toBe(2500);
    expect(rangeCalls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("still serves the rest of the sitemap when the check-page read fails", async () => {
    failWith = "boom";
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const map = await sitemap();
    expect(entry(map, "/blog")).toBeDefined();
    expect(map.some((e) => e.url.includes("/check/"))).toBe(false);
    expect(errors).toHaveBeenCalled();
    // and that version is kept for a minute, not the hour
    expect(shortLivedCalls.length).toBe(1);
    errors.mockRestore();
  });

  it("is not kept short-lived after a good read", async () => {
    rows = [{ type: "phone", normalized_value: "60123456789", reports: active("2026-12-01T00:00:00Z") }];
    await sitemap();
    expect(shortLivedCalls.length).toBe(0);
  });

  it("leaves out identifiers with an upheld dispute on any report, read with the service role", async () => {
    rows = [
      { type: "phone", normalized_value: "60111111111", reports: active("2026-12-01T00:00:00Z") },
      { type: "phone", normalized_value: "60122222222", reports: active("2026-12-01T00:00:00Z") },
      { type: "bank_account", normalized_value: "1234567890", reports: active("2026-12-01T00:00:00Z") },
    ];
    disputedRows = [
      { type: "phone", normalized_value: "60111111111" },
      { type: "bank_account", normalized_value: "1234567890" },
    ];
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).not.toContain(`${SITE_URL}/check/phone/60111111111`);
    expect(urls).not.toContain(`${SITE_URL}/check/account/1234567890`);
    expect(urls).not.toContain(`${SITE_URL}/check/account`); // its index is now empty
    expect(urls).toContain(`${SITE_URL}/check/phone/60122222222`);
    expect(disputeFilters).toContainEqual(["eq", "reports.is_disputed", true]);
    // no status filter: a hidden or removed report keeps its flag
    expect(disputeFilters.some((f) => f[1] === "reports.status")).toBe(false);
  });

  it("lists no check page when the upheld-dispute list cannot be read", async () => {
    rows = [{ type: "phone", normalized_value: "60122222222", reports: active("2026-12-01T00:00:00Z") }];
    disputeFailWith = "no service key";
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const map = await sitemap();
    expect(map.some((e) => e.url.includes("/check"))).toBe(false);
    expect(entry(map, "/blog")).toBeDefined();
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
  });

  it("leaves out identifiers a moderator removed from the most-reported list", async () => {
    rows = [
      { type: "phone", normalized_value: "60111111111", reports: active("2026-12-01T00:00:00Z") },
      { type: "phone", normalized_value: "60122222222", reports: active("2026-12-01T00:00:00Z") },
      { type: "email", normalized_value: "scam@example.com", reports: active("2026-12-01T00:00:00Z") },
    ];
    removedRows = [
      { type: "phone", normalized_value: "60111111111" },
      { type: "email", normalized_value: "scam@example.com" },
    ];
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).not.toContain(`${SITE_URL}/check/phone/60111111111`);
    expect(urls).not.toContain(`${SITE_URL}/check/email/scam%40example.com`);
    expect(urls).not.toContain(`${SITE_URL}/check/email`); // its index is now empty
    expect(urls).toContain(`${SITE_URL}/check/phone/60122222222`);
    expect(adminTables).toContain("removed_identifiers");
  });

  it("lists no check page when the removal list cannot be read", async () => {
    rows = [{ type: "phone", normalized_value: "60122222222", reports: active("2026-12-01T00:00:00Z") }];
    removedFailWith = "permission denied";
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const map = await sitemap();
    expect(map.some((e) => e.url.includes("/check"))).toBe(false);
    expect(entry(map, "/blog")).toBeDefined();
    expect(errors).toHaveBeenCalled();
    expect(shortLivedCalls.length).toBe(1);
    errors.mockRestore();
  });

  it("gives lastmod only where the date is real", async () => {
    const map = await sitemap();
    for (const path of ["", "/search", "/submit", "/most-reported", "/how-it-works", "/dispute", "/about", "/contact", "/privacy"]) {
      expect(entry(map, path)?.lastModified, path || "/").toBeUndefined();
    }
    for (const post of BLOG_POSTS) {
      expect(entry(map, `/blog/${post.slug}`)?.lastModified).toEqual(new Date(post.updatedAt));
    }
    for (const guide of SCAM_TYPES) {
      expect(entry(map, `/scams/${guide.slug}`)?.lastModified).toEqual(new Date(guide.updatedAt));
    }
  });

  it("lists every landing page, guide and post once, and nothing that redirects or is noindex", async () => {
    rows = [{ type: "phone", normalized_value: "60123456789", reports: active("2026-12-01T00:00:00Z") }];
    const urls = (await sitemap()).map((e) => e.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const page of LANDING_PAGES) expect(urls).toContain(`${SITE_URL}/${page.slug}`);
    for (const guide of SCAM_TYPES) expect(urls).toContain(`${SITE_URL}/scams/${guide.slug}`);
    for (const url of urls) {
      expect(url.startsWith(`${SITE_URL}`)).toBe(true);
      expect(url).not.toMatch(/\/$/); // trailing slash would redirect
      expect(url).not.toMatch(/\/(results|admin|api|donate\/thank-you)(\/|$)/);
      expect(url).not.toMatch(/\/most-reported\/./); // filtered views canonicalise away
    }
  });
});
