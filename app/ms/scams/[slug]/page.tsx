import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideView } from "@/components/guides/guide-view";
import { guideMetadata } from "@/components/guides/guide-metadata";
import { getScamBySlug, getAllScamSlugs } from "@/lib/scam-data";

// Some guides list reported sellers, so every guide is at most 5 minutes
// old; moderator changes clear it at once (refreshAllCheckPages).
export const revalidate = 300;

export function generateStaticParams() {
  return getAllScamSlugs().map((slug) => ({ slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  return guideMetadata(params.slug, "ms");
}

export default function MalayGuidePage({ params }: { params: { slug: string } }) {
  const scam = getScamBySlug(params.slug);
  if (!scam) notFound();
  return <GuideView scam={scam} lang="ms" />;
}
