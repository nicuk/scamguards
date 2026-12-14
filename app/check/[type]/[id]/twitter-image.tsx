import CheckOgImageRoute from "./opengraph-image";
import { OG_SIZE } from "@/lib/og/generic-og-image";
import { CHECK_OG_ALT } from "@/lib/og/check-og-image";

// The same card as the Open Graph image, so X/Twitter matches WhatsApp and
// Facebook (otherwise the site-wide app/twitter-image.tsx would apply).
export const revalidate = 300;
export const alt = CHECK_OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

// Like the page: no image is built ahead of time, each is rendered on its
// first request and then cached (ISR), not rendered per request.
export function generateStaticParams(): { type: string; id: string }[] {
  return [];
}

export default CheckOgImageRoute;
