import type { Metadata } from "next";
import type { Language } from "@/lib/i18n";
import { localizedPath } from "@/lib/page-language";
import { getScamBySlug } from "@/lib/scam-data";
import { malayGuideFor } from "@/lib/scam-data-ms";
import { SITE_URL } from "@/lib/seo-config";

/** Points search engines at both versions of a page that exists in English and Malay. */
export function languageAlternates(englishPath: string, lang: Language): Metadata["alternates"] {
  const en = `${SITE_URL}${englishPath}`;
  const ms = `${SITE_URL}${localizedPath(englishPath, "ms")}`;
  return {
    canonical: lang === "ms" ? ms : en,
    languages: { "en-MY": en, "ms-MY": ms, "x-default": en },
  };
}

export function guideMetadata(slug: string, lang: Language): Metadata {
  const scam = getScamBySlug(slug);
  if (!scam) return {};
  const guide = lang === "ms" ? malayGuideFor(scam) : scam;
  const path = `/scams/${scam.slug}`;
  // The share picture comes from the opengraph-image file beside each page
  return {
    title: guide.metaTitle,
    description: guide.metaDescription,
    keywords: guide.keywords,
    alternates: languageAlternates(path, lang),
    openGraph: {
      title: guide.metaTitle,
      description: guide.metaDescription,
      url: `${SITE_URL}${localizedPath(path, lang)}`,
      type: "article",
      locale: lang === "ms" ? "ms_MY" : "en_MY",
      alternateLocale: lang === "ms" ? "en_MY" : "ms_MY",
    },
  };
}
