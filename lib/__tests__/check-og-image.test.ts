import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const keepShort = vi.fn(async (_reason: string) => {});
vi.mock("@/lib/check-page-cache", () => ({ keepCheckPageShortLived: (r: string) => keepShort(r) }));
// next/og stands in as a recorder: the route test reads what it was asked to draw.
vi.mock("next/og", () => ({
  ImageResponse: class {
    constructor(public element: unknown, public init: Record<string, unknown>) {}
  },
}));
vi.mock("@/lib/check-page-data", async () => {
  const actual = await vi.importActual<typeof import("@/lib/check-page-data")>("@/lib/check-page-data");
  return { ...actual, loadCheckAggregate: vi.fn() };
});

import { CHECK_OG_CACHE_CONTROL, CheckOgImage, checkOgSubject, fitHeadline, headlineFontSize } from "@/lib/og/check-og-image";
import { GenericOgImage } from "@/lib/og/generic-og-image";
import { loadCheckAggregate, type CheckAggregate } from "@/lib/check-page-data";
import CheckOgImageRoute from "@/app/check/[type]/[id]/opengraph-image";
import CheckTwitterImageRoute from "@/app/check/[type]/[id]/twitter-image";

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), "utf8");

const aggregate = (over: Partial<CheckAggregate> = {}): CheckAggregate => ({
  totalReports: 4,
  distinctSources: 3,
  sourcesKnown: true,
  evidenceCount: 1,
  moderatorVerifiedCount: 0,
  disputedCount: 0,
  disputeUpheld: false,
  removedByModerator: false,
  heatLevel: "MEDIUM",
  scamTypes: ["job_scam"],
  earliest: "2026-11-01T00:00:00Z",
  latest: "2026-12-01T00:00:00Z",
  reports: [
    { id: "r1", scam_type: "job_scam", description: "secret text", platform: null, created_at: "2026-12-01T00:00:00Z", evidence_url: null, is_verified: false, is_disputed: false, status: "active" },
    { id: "r2", scam_type: "love_scam", description: null, platform: null, created_at: "2026-11-01T00:00:00Z", evidence_url: null, is_verified: false, is_disputed: false, status: "active" },
    { id: "r3", scam_type: "Free text 0123", description: null, platform: null, created_at: "2026-11-01T00:00:00Z", evidence_url: null, is_verified: false, is_disputed: false, status: "active" },
  ],
  ...over,
});

describe("checkOgSubject: who gets a card with the identifier", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    keepShort.mockClear();
  });

  it("an indexable check page gets its card: headline as the page shows it, count, known scam types only", async () => {
    const load = vi.fn(async () => aggregate());
    await expect(checkOgSubject("phone", "60123456789", load)).resolves.toEqual({
      type: "phone",
      headline: "012-345 6789",
      distinctSources: 3,
      scamTypes: ["job_scam", "love_scam"],
    });
    expect(load).toHaveBeenCalledWith("phone", "60123456789");
    const email = await checkOgSubject("email", "seller%40shop.my", vi.fn(async () => aggregate()));
    expect(email?.headline).toBe("seller@shop.my");
  });

  it.each([
    ["an upheld dispute", { disputeUpheld: true }],
    ["a moderator removal", { removedByModerator: true }],
  ])("%s: generic image (null), no identifier", async (_why, over) => {
    await expect(checkOgSubject("phone", "60123456789", vi.fn(async () => aggregate(over)))).resolves.toBeNull();
  });

  it("not found, an impossible type or value: generic image, and the database is not even read", async () => {
    await expect(checkOgSubject("phone", "60123456789", vi.fn(async () => null))).resolves.toBeNull();
    const load = vi.fn(async () => aggregate());
    for (const [t, id] of [["whatsapp", "60123456789"], ["phone", "abc"], ["email", "nope"], ["account", "12"]]) {
      await expect(checkOgSubject(t, id, load)).resolves.toBeNull();
    }
    expect(load).not.toHaveBeenCalled();
  });

  it("a failed read: generic image, logged, kept short-lived, never throws", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      checkOgSubject("phone", "60123456789", vi.fn(async () => {
        throw new Error("db down");
      }))
    ).resolves.toBeNull();
    expect(err).toHaveBeenCalledWith("check share image: read failed, serving the generic image:", "db down");
    expect(keepShort).toHaveBeenCalledTimes(1);
  });
});

describe("the card", () => {
  it("sizes the identifier to fit and cuts only absurdly long emails in the middle", () => {
    expect(headlineFontSize("012-345 6789")).toBe(112);
    expect(headlineFontSize("x".repeat(30))).toBe(64);
    expect(fitHeadline("short@x.co")).toBe("short@x.co");
    const long = "a".repeat(100) + "@example.com";
    const cut = fitHeadline(long);
    expect(Array.from(cut).length).toBe(71);
    expect(cut.endsWith("example.com")).toBe(true);
    expect(cut).toContain("…");
  });

  it("always carries the not-verified line, in both languages", () => {
    const src = read("lib/og/check-og-image.tsx");
    expect(src).toContain("NOT_VERIFIED_LINE.en");
    expect(src).toContain("NOT_VERIFIED_LINE.ms");
    expect(read("lib/share.ts")).toContain('en: "Reported by the public, not verified"');
  });

  it("the routes fall back to the generic image, which shows no identifier", () => {
    for (const f of ["app/check/[type]/[id]/opengraph-image.tsx"]) {
      const src = read(f);
      expect(src).toContain("subject ? <CheckOgImage subject={subject} /> : <GenericOgImage />");
      expect(src).toContain("export const revalidate = 300;");
      expect(src).not.toMatch(/runtime = "edge"/);
    }
    const twitter = read("app/check/[type]/[id]/twitter-image.tsx");
    expect(twitter).toContain('import CheckOgImageRoute from "./opengraph-image";');
    expect(twitter).toContain("export const revalidate = 300;");
    const generic = read("lib/og/generic-og-image.tsx");
    expect(generic).not.toMatch(/props|subject|params|\{[a-z]+\.[a-z]+\}/);
  });
});

describe("the /check/[type]/[id]/opengraph-image route", () => {
  const loadMock = vi.mocked(loadCheckAggregate);
  type Drawn = { element: { type: unknown; props: Record<string, unknown> }; init: Record<string, unknown> };
  const draw = async (route: typeof CheckOgImageRoute, type: string, id: string) =>
    (await route({ params: { type, id } })) as unknown as Drawn;
  afterEach(() => loadMock.mockReset());

  it("draws the card for an indexable identifier, 1200x630, cached like the page", async () => {
    loadMock.mockResolvedValue(aggregate());
    const out = await draw(CheckOgImageRoute, "phone", "60123456789");
    expect(out.element.type).toBe(CheckOgImage);
    expect(out.element.props.subject).toMatchObject({ headline: "012-345 6789", distinctSources: 3 });
    expect(out.init).toMatchObject({ width: 1200, height: 630, headers: { "cache-control": CHECK_OG_CACHE_CONTROL } });
    expect(CHECK_OG_CACHE_CONTROL).not.toMatch(/immutable|31536000/);
  });

  it.each([
    ["upheld dispute", "phone", "60123456789", () => aggregate({ disputeUpheld: true })],
    ["moderator removal", "account", "1234567890", () => aggregate({ removedByModerator: true })],
    ["not found", "email", "a%40b.co", () => null],
    ["invalid type", "whatsapp", "60123456789", () => aggregate()],
  ])("%s: the generic image, with no identifier in it", async (_why, type, id, agg) => {
    loadMock.mockResolvedValue(agg() as CheckAggregate | null);
    for (const route of [CheckOgImageRoute, CheckTwitterImageRoute]) {
      const out = await draw(route, type, id);
      expect(out.element.type).toBe(GenericOgImage);
      expect(out.element.props).toEqual({});
    }
  });

  it("a read that throws: the generic image, not an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    loadMock.mockRejectedValue(new Error("db down"));
    const out = await draw(CheckOgImageRoute, "phone", "60123456789");
    expect(out.element.type).toBe(GenericOgImage);
  });
});
