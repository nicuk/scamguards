import { ImageResponse } from "next/og";
import { OG_SIZE } from "@/lib/og/generic-og-image";
import { CHECK_OG_ALT, CHECK_OG_CACHE_CONTROL, CheckOgImage, checkOgSubject } from "@/lib/og/check-og-image";

// The share preview for a check page. Node runtime: it reads the database
// the way the page does (lib/check-page-data.ts). A card is cached like the
// page (300 s, ISR).
export const revalidate = 300;
export const alt = CHECK_OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

/** The site's one generic share image (app/opengraph-image.tsx). */
export const GENERIC_OG_PATH = "/opengraph-image";

/** A redirect is tiny and cheap to re-check: let a CDN keep it a minute at most. */
export const GENERIC_REDIRECT_CACHE_CONTROL = "public, max-age=0, s-maxage=60";

// Like the page: no image is built ahead of time, each is rendered on its
// first request and then cached (ISR), not rendered per request.
export function generateStaticParams(): { type: string; id: string }[] {
  return [];
}

export default async function CheckOgImageRoute({
  params,
}: {
  params: { type: string; id: string } | Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;
  const subject = await checkOgSubject(type, id);
  if (!subject) {
    // Not found, noindex (upheld dispute, moderator removal) or a failed
    // read: no card with the identifier. Send the scraper to the site's one
    // generic image instead of drawing a copy of it per id. The redirect is
    // still stored as this id's ISR entry (a few bytes, no image): Next 14.2
    // cannot opt one answer of an ISR route out of the cache, and
    // calling Next's no-store helper here throws DYNAMIC_SERVER_USAGE, a bare 500.
    // After a failed read checkOgSubject has cut the entry's life to 60 s.
    return new Response(null, {
      status: 307,
      headers: { location: GENERIC_OG_PATH, "cache-control": GENERIC_REDIRECT_CACHE_CONTROL },
    });
  }
  return new ImageResponse(<CheckOgImage subject={subject} />, {
    ...size,
    headers: { "cache-control": CHECK_OG_CACHE_CONTROL },
  });
}
