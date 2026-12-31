import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { guideMetadata } from "@/components/guides/guide-metadata";
import { BLOG_POSTS } from "@/lib/blog-data";
import { POST_TRANSLATIONS } from "@/lib/page-language";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { getBlogsForScam, getLandingLinksForBlog } from "@/lib/internal-links";
import { SCAM_TYPES } from "@/lib/scam-data";
import { GUIDE_PAIRS, MALAY_GUIDES, malaySourceLabel } from "@/lib/scam-data-ms";

const linksIn = (text: string) => Array.from(text.matchAll(/\]\(([^)\s]+)\)/g)).map((m) => m[1]);
const outside = (text: string) => linksIn(text).filter((l) => l.startsWith("http")).sort();
const inside = (text: string) => linksIn(text).filter((l) => l.startsWith("/"));

/** Every number with 2+ digits, a decimal or a thousands separator, link addresses left out. */
const figures = (text: string) =>
  Array.from(text.replace(/\]\([^)]*\)/g, "]").matchAll(/\d[\d,]*(?:\.\d+)?/g))
    .map((m) => m[0].replace(/,$/, ""))
    .filter((n) => n.length > 1);

describe("Malay guides", () => {
  it("cover every English guide, in the same order", () => {
    expect(MALAY_GUIDES.map((g) => g.slug)).toEqual(SCAM_TYPES.map((s) => s.slug));
  });

  it.each(GUIDE_PAIRS.map((g) => [g.en.slug, g] as const))("%s has every part of the English guide", (_slug, { en, ms }) => {
    for (const part of ["howItWorks", "redFlags", "whatToDo", "faqs"] as const) {
      expect(ms[part].length, part).toBe(en[part].length);
    }
    expect(ms.sections?.length ?? 0).toBe(en.sections?.length ?? 0);
    expect(Boolean(ms.realExample)).toBe(Boolean(en.realExample));
    expect(Boolean(ms.stats)).toBe(Boolean(en.stats));
    if (ms.realExample) expect(ms.realExample).toContain("Pengasas ScamGuards");
    expect(ms.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it.each(GUIDE_PAIRS.map((g) => [g.en.slug, g] as const))("%s states the English figures and links", (_slug, { en, ms }) => {
    const sourced = (g: typeof en | typeof ms) =>
      [g.tldr, g.stats ?? "", ...(g.sections ?? []).map((s) => s.content)].join("\n");
    const malay = new Set(figures(sourced(ms)));
    for (const n of figures(sourced(en))) expect(malay.has(n), n).toBe(true);
    expect(outside(sourced(ms))).toEqual(outside(sourced(en)));
  });

  it("have a Malay name for every source", () => {
    for (const { en } of GUIDE_PAIRS) {
      for (const source of en.sources ?? []) expect(malaySourceLabel(source).length).toBeGreaterThan(0);
    }
  });

  it("point search engines at each other, English as the default", () => {
    for (const { en } of GUIDE_PAIRS) {
      const english = guideMetadata(en.slug, "en").alternates;
      const malay = guideMetadata(en.slug, "ms").alternates;
      expect(english?.canonical).toBe(`https://scamguards.app/scams/${en.slug}`);
      expect(malay?.canonical).toBe(`https://scamguards.app/ms/scams/${en.slug}`);
      expect(malay?.languages).toEqual(english?.languages);
      expect(english?.languages).toEqual({
        "en-MY": english?.canonical,
        "ms-MY": malay?.canonical,
        "x-default": english?.canonical,
      });
    }
  });

  it("have their own share picture, like the English ones", () => {
    for (const dir of ["app/scams/[slug]", "app/ms/scams/[slug]"]) {
      expect(existsSync(join(__dirname, "../..", dir, "opengraph-image.tsx")), dir).toBe(true);
    }
  });
});

describe("links from Malay text", () => {
  const malayText: [string, string][] = [
    ...MALAY_GUIDES.map((g): [string, string] => [`guide ${g.slug}`, JSON.stringify(g)]),
    ...BLOG_POSTS.filter((p) => p.language === "ms").map((p): [string, string] => [`post ${p.slug}`, JSON.stringify(p.sections)]),
    ...LANDING_PAGES.map((p): [string, string] => [`landing ${p.slug}`, JSON.stringify(p.ms)]),
  ];

  it.each(malayText)("%s goes to pages that exist, guides in Malay", (_name, text) => {
    const known = new Set([
      "/search",
      "/submit",
      "/dispute",
      "/check",
      "/check/phone",
      "/check/account",
      "/check/email",
      "/most-reported",
      "/ms/scams",
      ...MALAY_GUIDES.map((g) => `/ms/scams/${g.slug}`),
      ...BLOG_POSTS.map((p) => `/blog/${p.slug}`),
      ...LANDING_PAGES.map((p) => `/${p.slug}`),
    ]);
    for (const href of inside(text)) expect(known.has(href), href).toBe(true);
  });

  it("lead with posts in the reader's language, and swap in a translation where there is one", () => {
    for (const { en } of GUIDE_PAIRS) {
      const malay = getBlogsForScam(en.slug, "ms");
      const english = getBlogsForScam(en.slug, "en");
      const swapped = english.map((p) => POST_TRANSLATIONS[p.slug] ?? p.slug);
      expect(malay.map((p) => p.slug).sort()).toEqual(Array.from(new Set(swapped)).sort());
      if (malay.some((p) => p.language === "ms")) expect(malay[0].language).toBe("ms");
      if (english.some((p) => p.language !== "ms")) expect(english[0].language).not.toBe("ms");
    }
    for (const post of BLOG_POSTS) {
      const guides = getLandingLinksForBlog(post.slug).filter((l) => l.href.includes("/scams/"));
      for (const g of guides) expect(g.href.startsWith("/ms/"), `${post.slug} ${g.href}`).toBe(post.language === "ms");
    }
  });
});
