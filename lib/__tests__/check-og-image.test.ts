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
const listCount = vi.fn(async (_t: string, _c: string): Promise<number | null> => null);
vi.mock("@/lib/leaderboard-data", () => ({ getLeaderboardCount: (t: string, c: string) => listCount(t, c) }));
vi.mock("@/lib/check-page-data", async () => {
  const actual = await vi.importActual<typeof import("@/lib/check-page-data")>("@/lib/check-page-data");
  return { ...actual, loadCheckAggregate: vi.fn() };
});

import {
  CHECK_OG_CACHE_CONTROL,
  CheckOgImage,
  HEADLINE_MAX_WIDTH,
  HEADLINE_MIN,
  REPORTED_AS_LABEL,
  checkOgSubject,
  fitTypeChips,
  layoutHeadline,
  textWidth,
} from "@/lib/og/check-og-image";
import { IdentifierText } from "@/components/leaderboard/identifier-text";
import { renderToStaticMarkup } from "react-dom/server";
import { formatIdentifierDisplay } from "@/lib/utils/check-url";
import { GenericOgImage } from "@/lib/og/generic-og-image";
import { loadCheckAggregate, type CheckAggregate } from "@/lib/check-page-data";
import CheckOgImageRoute, { GENERIC_OG_PATH, GENERIC_REDIRECT_CACHE_CONTROL } from "@/app/check/[type]/[id]/opengraph-image";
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
  related: [],
  removedByModerator: false,
  agreedName: null,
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
      name: null,
    });
    expect(load).toHaveBeenCalledWith("phone", "60123456789");
    const email = await checkOgSubject("email", "seller%40shop.my", vi.fn(async () => aggregate()));
    expect(email?.headline).toBe("seller@shop.my");
  });

  it("uses the count the public list shows, the check page's own only when it is not on the list", async () => {
    const load = vi.fn(async () => aggregate({ distinctSources: 3 }));
    const onList = vi.fn(async () => 2);
    await expect(checkOgSubject("phone", "60123456789", load, onList)).resolves.toMatchObject({ distinctSources: 2 });
    expect(onList).toHaveBeenCalledWith("phone", "60123456789");
    await expect(checkOgSubject("phone", "60123456789", load, async () => null)).resolves.toMatchObject({ distinctSources: 3 });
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
  const fits = (l: { lines: string[]; fontSize: number }) =>
    l.lines.every((line) => textWidth(line, l.fontSize) <= HEADLINE_MAX_WIDTH);

  it("phones and short identifiers: one line, large", () => {
    const phone = layoutHeadline("phone", "012-345 6789");
    expect(phone).toEqual({ lines: ["012-345 6789"], fontSize: 104 });
    const email = layoutHeadline("email", "seller.deals@shopmail.example");
    expect(email.lines).toEqual(["seller.deals@shopmail.example"]);
    expect(email.fontSize).toBeGreaterThanOrEqual(64);
    expect(fits(email)).toBe(true);
  });

  it("long emails break only before the @, local part first, and each line fits", () => {
    for (const value of [
      "a.very.long.address.for.layout.testing@some-long-domain-name.example",
      "firstname.middlename.lastname.work@company-mail.com.my",
      "x@a-really-really-long-subdomain.of-a-very-long-domain-name.example.com.my",
    ]) {
      const l = layoutHeadline("email", value);
      expect(l.lines, value).toHaveLength(2);
      expect(l.lines[1].startsWith("@")).toBe(true);
      expect(l.lines[0]).not.toContain("@");
      expect(l.fontSize).toBeGreaterThanOrEqual(HEADLINE_MIN);
      expect(fits(l), value).toBe(true);
      if (!l.lines.join("").includes("…")) expect(l.lines.join("")).toBe(value);
    }
  });

  it("only a local part too long for the line even at the smallest size is cut, in its middle", () => {
    const local = "this.is.an.extremely.long.local.part.that.never.ends.at.all.and.keeps.going";
    const l = layoutHeadline("email", local + "@tiny.my");
    expect(l.fontSize).toBe(HEADLINE_MIN);
    expect(l.lines[1]).toBe("@tiny.my");
    expect(l.lines[0]).toMatch(/^this\.is\..+….+going$/);
    expect(fits(l)).toBe(true);
  });

  it("bank accounts stay in groups of four: one line when it fits, never broken inside a group", () => {
    for (const digits of ["1234567890", "12345678901234567890", "123456789012345678"]) {
      const display = formatIdentifierDisplay("account", digits);
      const l = layoutHeadline("account", display);
      expect(fits(l)).toBe(true);
      expect(l.lines.join(" ")).toBe(display);
      for (const line of l.lines) expect(line).toMatch(/^\d{1,4}( \d{1,4})*$/);
    }
    // a narrow column forces two lines: split between groups
    const many = layoutHeadline("account", "1234 5678 9012 3456 7890 1234 5678 9012 3456 7890 1234");
    expect(many.lines.length).toBe(2);
    expect(many.lines.join(" ")).toBe("1234 5678 9012 3456 7890 1234 5678 9012 3456 7890 1234");
    expect(fits(many)).toBe(true);
  });

  it("labels the scam types and keeps the chips on one row", () => {
    expect(REPORTED_AS_LABEL).toBe("Reported as · Dilaporkan sebagai");
    expect(read("lib/og/check-og-image.tsx")).toContain("{REPORTED_AS_LABEL}");
    expect(fitTypeChips(["Job scam", "Love scam"])).toEqual({ shown: ["Job scam", "Love scam"], more: 0 });
    const many = fitTypeChips(["Investment scam", "Online shopping scam", "Collectibles scam", "Precious metals scam", "Job scam"]);
    expect(many.shown.length).toBeGreaterThanOrEqual(1);
    expect(many.shown.length + many.more).toBe(5);
    expect(fitTypeChips(["Job scam", "Love scam", "Loan scam", "Phishing"])).toEqual({ shown: ["Job scam", "Love scam", "Loan scam"], more: 1 });
  });

  it("in the lists an email may wrap only before its @", () => {
    expect(renderToStaticMarkup(IdentifierText({ type: "email", value: "seller.deals@shopmail.example" }))).toBe(
      "seller.deals<wbr/>@shopmail.example"
    );
    expect(renderToStaticMarkup(IdentifierText({ type: "phone", value: "+60 12-345 6789" }))).toBe("+60 12-345 6789");
    expect(renderToStaticMarkup(IdentifierText({ type: "email", value: "no-at-sign" }))).toBe("no-at-sign");
    for (const f of ["components/home/most-reported-top10-view.tsx", "components/leaderboard/leaderboard-list.tsx"]) {
      expect(read(f)).toContain("<IdentifierText type={e.checkType} value={e.display} />");
    }
  });

  it("always carries the not-verified line, in both languages", () => {
    const src = read("lib/og/check-og-image.tsx");
    expect(src).toContain("NOT_VERIFIED_LINE.en");
    expect(src).toContain("NOT_VERIFIED_LINE.ms");
    expect(read("lib/share.ts")).toContain('en: "Reported by the public, not verified"');
  });

  it("the routes send everything without a card to the generic image, which shows no identifier", () => {
    for (const f of ["app/check/[type]/[id]/opengraph-image.tsx"]) {
      const src = read(f);
      expect(src).toMatch(/if \(!subject\) \{[\s\S]*status: 307/);
      expect(src).toContain("new ImageResponse(<CheckOgImage subject={subject} />");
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
  ])("%s: a redirect to the site's generic image, nothing drawn per id", async (_why, type, id, agg) => {
    loadMock.mockResolvedValue(agg() as CheckAggregate | null);
    for (const route of [CheckOgImageRoute, CheckTwitterImageRoute]) {
      const out = (await route({ params: { type, id } })) as unknown as Response;
      expect(out).toBeInstanceOf(Response);
      expect(out.status).toBe(307);
      expect(out.headers.get("location")).toBe(GENERIC_OG_PATH);
      expect(out.headers.get("cache-control")).toBe(GENERIC_REDIRECT_CACHE_CONTROL);
      expect(out.body).toBeNull();
    }
    expect(GENERIC_OG_PATH).toBe("/opengraph-image");
    expect(GENERIC_REDIRECT_CACHE_CONTROL).toMatch(/s-maxage=60\b/);
    // Next 14.2: unstable_noStore() in an ISR route at request time is a bare 500 (checked on next start)
    expect(read("app/check/[type]/[id]/opengraph-image.tsx")).not.toMatch(/noStore\(|unstable_noStore|cookies\(|headers\(\)/);
  });

  it("a read that throws: the same redirect, its entry kept 60 s instead of 300 s, not an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    loadMock.mockRejectedValue(new Error("db down"));
    keepShort.mockClear();
    const out = (await CheckOgImageRoute({ params: { type: "phone", id: "60123456789" } })) as unknown as Response;
    expect(out.status).toBe(307);
    expect(keepShort).toHaveBeenCalledTimes(1);
  });

  it("a card carries the list's count", async () => {
    loadMock.mockResolvedValue(aggregate({ distinctSources: 3 }));
    listCount.mockResolvedValueOnce(2);
    const out = await draw(CheckOgImageRoute, "phone", "60123456789");
    expect(out.element.type).toBe(CheckOgImage);
    expect(out.element.props.subject).toMatchObject({ distinctSources: 2 });
  });
});
