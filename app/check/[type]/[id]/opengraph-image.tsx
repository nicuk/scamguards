import { ImageResponse } from "next/og";
import { GenericOgImage, OG_SIZE } from "@/lib/og/generic-og-image";
import { CHECK_OG_ALT, CHECK_OG_CACHE_CONTROL, CheckOgImage, checkOgSubject } from "@/lib/og/check-og-image";

// The share preview for a check page. Node runtime: it reads the database
// the way the page does (lib/check-page-data.ts). Cached like the page
// (300 s); a failed read keeps it for 60 s and shows the generic image.
export const revalidate = 300;
export const alt = CHECK_OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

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
  return new ImageResponse(subject ? <CheckOgImage subject={subject} /> : <GenericOgImage />, {
    ...size,
    headers: { "cache-control": CHECK_OG_CACHE_CONTROL },
  });
}
