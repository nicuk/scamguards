import { MetadataRoute } from "next";
import { SCAM_TYPES } from "@/lib/scam-data";
import { MALAY_GUIDES } from "@/lib/scam-data-ms";
import { BLOG_POSTS } from "@/lib/blog-data";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { SITE_URL } from "@/lib/seo-config";
import { fetchIndexableCheckPages } from "@/lib/check-pages";
import { buildSitemap } from "@/lib/sitemap-entries";
import { keepCheckPageShortLived } from "@/lib/check-page-cache";

// Static, regenerated at most hourly, and at once after a moderator change
// (refreshAllCheckPages). The check-page reads use no cookies, so nothing
// here forces per-request rendering.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const checkPages = await fetchIndexableCheckPages();
  // A failed read (logged) lists no check pages; keep that version for a
  // minute only, so the next request reads again
  if (checkPages === null) await keepCheckPageShortLived("a failed sitemap read");
  return buildSitemap({
    siteUrl: SITE_URL,
    scamGuides: SCAM_TYPES,
    malayGuides: MALAY_GUIDES,
    blogPosts: BLOG_POSTS,
    landingPages: LANDING_PAGES,
    checkPages: checkPages ?? [],
  });
}
