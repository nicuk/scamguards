import type { MetadataRoute } from "next";
import {
  CHECK_INDEX_PAGE_SIZE,
  paginateCheckIndex,
  type IndexableCheckPage,
} from "@/lib/check-pages";
import { CHECK_TYPES } from "@/lib/utils/check-url";

/**
 * The sitemap, as a pure function of the site's content, so it can be tested.
 *
 * lastmod is only given where the date is real: a blog post's updatedAt, a
 * guide's or landing page's updatedAt, and a check page's newest active
 * report. Pages with no tracked date (home, search, submit and the like) get
 * no lastmod at all, because stamping them with the build time every hour
 * teaches Google to ignore lastmod across the whole sitemap.
 *
 * A check page is listed only when a report on it tells a story of its own
 * (IndexableCheckPage.substantial); the index pages link to all of them.
 *
 * Only canonical, indexable URLs are listed: no redirects (every check URL
 * is already canonical, see collectCheckPages), no noindex pages (the donate
 * thank-you page, /results and the filtered /most-reported views are left
 * out), no empty index pages.
 */

interface Dated {
  slug: string;
  updatedAt: string;
}

export interface SitemapInput {
  siteUrl: string;
  scamGuides: Dated[];
  /** The Malay versions, at /ms/scams/<slug>. */
  malayGuides: Dated[];
  blogPosts: Dated[];
  landingPages: Dated[];
  /** Newest first, already filtered to identifiers with an active report. */
  checkPages: IndexableCheckPage[];
  indexPageSize?: number;
}

function toDate(value: string): Date | undefined {
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : new Date(time);
}

function newest(dates: (Date | null | undefined)[]): Date | undefined {
  let best: Date | undefined;
  for (const d of dates) {
    if (d && (!best || d.getTime() > best.getTime())) best = d;
  }
  return best;
}

function withDate(
  entry: MetadataRoute.Sitemap[number],
  lastModified: Date | undefined
): MetadataRoute.Sitemap[number] {
  return lastModified ? { ...entry, lastModified } : entry;
}

export function buildSitemap(input: SitemapInput): MetadataRoute.Sitemap {
  const { siteUrl, scamGuides, malayGuides, blogPosts, landingPages, checkPages } = input;
  const pageSize = input.indexPageSize ?? CHECK_INDEX_PAGE_SIZE;

  const fixed: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/search`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/submit`, changeFrequency: "monthly", priority: 0.8 },
    // The filtered views are noindex, so only the main list is here
    { url: `${siteUrl}/most-reported`, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/how-it-works`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/about`, changeFrequency: "yearly", priority: 0.5 },
    { url: `${siteUrl}/contact`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${siteUrl}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/donate`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${siteUrl}/disclaimer`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${siteUrl}/dispute`, changeFrequency: "yearly", priority: 0.5 },
  ];

  const guides = scamGuides.map((g) => ({ ...g, date: toDate(g.updatedAt) }));
  const guidesMs = malayGuides.map((g) => ({ ...g, date: toDate(g.updatedAt) }));
  const posts = blogPosts.map((p) => ({ ...p, date: toDate(p.updatedAt) }));

  const contentIndexes: MetadataRoute.Sitemap = [
    withDate(
      { url: `${siteUrl}/scams`, changeFrequency: "monthly", priority: 0.8 },
      newest(guides.map((g) => g.date))
    ),
    withDate(
      { url: `${siteUrl}/ms/scams`, changeFrequency: "monthly", priority: 0.8 },
      newest(guidesMs.map((g) => g.date))
    ),
    withDate(
      { url: `${siteUrl}/blog`, changeFrequency: "weekly", priority: 0.7 },
      newest(posts.map((p) => p.date))
    ),
  ];

  const guidePages: MetadataRoute.Sitemap = [
    ...guides.map((g) => ({ path: `/scams/${g.slug}`, date: g.date })),
    ...guidesMs.map((g) => ({ path: `/ms/scams/${g.slug}`, date: g.date })),
  ].map(({ path, date }) =>
    withDate({ url: `${siteUrl}${path}`, changeFrequency: "monthly", priority: 0.8 }, date)
  );

  const blogPages: MetadataRoute.Sitemap = posts.map((p) =>
    withDate(
      { url: `${siteUrl}/blog/${p.slug}`, changeFrequency: "monthly", priority: 0.7 },
      p.date
    )
  );

  const landing: MetadataRoute.Sitemap = landingPages.map((p) =>
    withDate(
      { url: `${siteUrl}/${p.slug}`, changeFrequency: "monthly", priority: 0.8 },
      toDate(p.updatedAt)
    )
  );

  // Index pages listing the check pages, so every one is reachable by links
  // and not only through this file. Empty types are left out (they would be
  // thin pages), and so is /check itself when there is nothing to list.
  const indexPages: MetadataRoute.Sitemap = [];
  for (const type of CHECK_TYPES) {
    for (const page of paginateCheckIndex(checkPages, type, pageSize)) {
      if (page.items.length === 0) continue;
      indexPages.push(
        withDate(
          { url: `${siteUrl}${page.path}`, changeFrequency: "daily", priority: 0.6 },
          page.lastModified ?? undefined
        )
      );
    }
  }
  if (checkPages.length > 0) {
    indexPages.unshift(
      withDate(
        { url: `${siteUrl}/check`, changeFrequency: "daily", priority: 0.6 },
        newest(checkPages.map((p) => p.lastModified))
      )
    );
  }

  // Only pages that say something of their own (lib/report-origin.ts)
  const checks: MetadataRoute.Sitemap = checkPages.filter((p) => p.substantial).map((p) => ({
    url: `${siteUrl}${p.path}`,
    lastModified: p.lastModified,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  return [
    ...fixed,
    ...contentIndexes,
    ...landing,
    ...guidePages,
    ...blogPages,
    ...indexPages,
    ...checks,
  ];
}
