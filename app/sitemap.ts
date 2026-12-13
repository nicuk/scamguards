import { MetadataRoute } from "next";
import { SCAM_TYPES } from "@/lib/scam-data";
import { BLOG_POSTS } from "@/lib/blog-data";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { SITE_URL } from "@/lib/seo-config";
import { fetchIndexableCheckPages } from "@/lib/check-pages";
import { buildSitemap } from "@/lib/sitemap-entries";

// Static, regenerated at most hourly. The check-page list comes from the
// cookie-free read client, so nothing here forces per-request rendering.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const checkPages = await fetchIndexableCheckPages();
  return buildSitemap({
    siteUrl: SITE_URL,
    scamGuides: SCAM_TYPES,
    blogPosts: BLOG_POSTS,
    landingPages: LANDING_PAGES,
    // A failed read lists no check pages this hour rather than failing the
    // whole sitemap; the error is logged in fetchIndexableCheckPages.
    checkPages: checkPages ?? [],
  });
}
