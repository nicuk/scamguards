import { ImageResponse } from "next/og";
import { GenericOgImage, OG_SIZE } from "@/lib/og/generic-og-image";

export const runtime = "edge";
export const alt = "ScamGuards Malaysia - Community Scam Detection Platform";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function OGImage() {
  return new ImageResponse(<GenericOgImage />, { ...size });
}
