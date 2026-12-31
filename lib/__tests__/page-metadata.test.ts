import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// React's cache() exists only in the server build Next uses
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: (fn: unknown) => fn,
}));

import robots from "@/app/robots";
import { TYPE_INDEX_COPY } from "@/app/check/_components/check-index";
import { BLOG_POSTS } from "@/lib/blog-data";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { SCAM_TYPES } from "@/lib/scam-data";
import { MALAY_GUIDES } from "@/lib/scam-data-ms";
import { GUIDES_INDEX_COPY } from "@/components/guides/guides-index-view";
import { PAGE_SEO } from "@/lib/seo-config";

const ROOT = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function filesUnder(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]
  );
}

describe("titles and descriptions fit in a search result", () => {
  const pages = [
    ...BLOG_POSTS.map((p) => [`blog/${p.slug}`, p.metaTitle, p.metaDescription] as const),
    ...SCAM_TYPES.map((s) => [`scams/${s.slug}`, s.metaTitle, s.metaDescription] as const),
    ...MALAY_GUIDES.map((g) => [`ms/scams/${g.slug}`, g.metaTitle, g.metaDescription] as const),
    ...Object.entries(GUIDES_INDEX_COPY).map(([k, c]) => [`guide list ${k}`, c.title, c.description] as const),
    ...LANDING_PAGES.map((l) => [l.slug, l.metaTitle, l.metaDescription] as const),
    ...Object.entries(PAGE_SEO).map(([k, p]) => [k, p.title, p.description] as const),
  ];
  it.each(pages)("%s", (_page, title, description) => {
    expect(title.length, title).toBeLessThanOrEqual(60);
    expect(description.length, description).toBeLessThanOrEqual(165);
  });
  it("index pages", () => {
    for (const copy of Object.values(TYPE_INDEX_COPY)) expect(copy.title.length, copy.title).toBeLessThanOrEqual(60);
  });
});

describe("share images", () => {
  it("every page that sets openGraph names an image or has its own image file", () => {
    const files = filesUnder("app");
    const missing = files
      .filter((file) => file.endsWith(".tsx") && /openGraph: \{/.test(read(file)))
      .filter((file) => !/images: SHARE_IMAGES/.test(read(file)))
      .filter((file) => !files.includes(`${path.posix.dirname(file)}/opengraph-image.tsx`));
    expect(missing).toEqual([]);
  });
});

describe("robots.txt", () => {
  it("keeps the private paths out of every group, AI crawlers included", () => {
    const { rules } = robots();
    const groups = Array.isArray(rules) ? rules : [rules];
    for (const group of groups) expect(group.disallow).toEqual(["/api/", "/admin/", "/results/"]);
    expect(groups.flatMap((g) => g.userAgent)).toEqual(expect.arrayContaining(["*", "GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot"]));
  });
});

describe("filtered most-reported views", () => {
  it("are noindex, and the main list is not", async () => {
    const { generateMetadata } = await import("@/app/most-reported/[[...filters]]/page");
    const { allLeaderboardFilters, isDefaultView, leaderboardSegments } = await import("@/lib/leaderboard");
    for (const filters of allLeaderboardFilters()) {
      const meta = await generateMetadata({ params: Promise.resolve({ filters: leaderboardSegments(filters) }) });
      expect(meta.robots).toEqual(isDefaultView(filters) ? undefined : { index: false, follow: true });
      const own = `https://scamguards.app${["/most-reported", ...leaderboardSegments(filters)].join("/")}`;
      expect(meta.alternates?.canonical).toBe(own);
    }
  });
});
