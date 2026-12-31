import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Shield } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { languageAlternates } from "@/components/guides/guide-metadata";
import type { Language } from "@/lib/i18n";
import { localizedPath } from "@/lib/page-language";
import { GUIDE_PAIRS } from "@/lib/scam-data-ms";
import { SITE_URL, generatePageGraphSchema, generateBreadcrumbSchema, generateItemListSchema, SHARE_IMAGES } from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";

export const GUIDES_INDEX_COPY = {
  en: {
    title: "Common Scams in Malaysia - Know the Types | ScamGuards",
    description:
      "How common scams in Malaysia work: Macau, love, trading card, investment, e-commerce, gold, loan (scam pinjaman) and Telegram job scams.",
    keywords: [
      "scams in malaysia",
      "types of scams",
      "common scams malaysia",
      "jenis penipuan malaysia",
      "scam pinjaman",
      "telegram job scam malaysia",
    ],
    shareTitle: "Common Scams in Malaysia | ScamGuards",
    shareDescription: "Learn about the most common scams targeting Malaysians and how to protect yourself.",
    home: "Home",
    crumb: "Scam Types",
    h1: "Common Scams in Malaysia",
    intro:
      "Know the scam before it knows you. Learn how each type works, the red flags, and what to do if you encounter one.",
  },
  ms: {
    title: "Jenis Scam di Malaysia dan Cara Kenalinya | ScamGuards",
    description:
      "Bagaimana scam biasa di Malaysia berlaku: Macau scam, love scam, scam pinjaman, pelaburan, beli online, emas, kad dan kerja Telegram.",
    keywords: [
      "jenis scam",
      "jenis penipuan malaysia",
      "jenis scam di malaysia",
      "contoh scam",
      "scam pinjaman",
      "scam kerja telegram",
    ],
    shareTitle: "Jenis Scam di Malaysia | ScamGuards",
    shareDescription: "Kenali scam yang biasa menyasarkan rakyat Malaysia dan cara melindungi diri anda.",
    home: "Utama",
    crumb: "Jenis Scam",
    h1: "Jenis Scam di Malaysia",
    intro:
      "Kenali scam sebelum anda terkena. Ketahui bagaimana setiap jenis berlaku, tanda amarannya, dan apa perlu dibuat.",
  },
};

export function guidesIndexMetadata(lang: Language): Metadata {
  const copy = GUIDES_INDEX_COPY[lang];
  return {
    title: copy.title,
    description: copy.description,
    keywords: copy.keywords,
    alternates: languageAlternates("/scams", lang),
    openGraph: {
      images: SHARE_IMAGES,
      title: copy.shareTitle,
      description: copy.shareDescription,
      url: `${SITE_URL}${localizedPath("/scams", lang)}`,
      type: "website",
      locale: lang === "ms" ? "ms_MY" : "en_MY",
    },
  };
}

/** The list of scam guides, in English at /scams or in Malay at /ms/scams. */
export function GuidesIndexView({ lang }: { lang: Language }) {
  const copy = GUIDES_INDEX_COPY[lang];
  const path = localizedPath("/scams", lang);
  const inLanguage = lang === "ms" ? "ms-MY" : "en-MY";

  const pageGraph = generatePageGraphSchema(`${SITE_URL}${path}`, copy.h1, copy.shareDescription, [
    generateBreadcrumbSchema([
      { name: copy.home, url: SITE_URL },
      { name: copy.crumb, url: `${SITE_URL}${path}` },
    ]),
    generateItemListSchema(
      GUIDE_PAIRS.map((g, i) => ({
        name: g[lang].title,
        url: `${SITE_URL}${path}/${g.en.slug}`,
        position: i + 1,
      }))
    ),
  ]);
  (pageGraph["@graph"][0] as Record<string, unknown>).inLanguage = inLanguage;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(pageGraph) }} />
      <div className="container mx-auto px-4 py-12" lang={inLanguage} data-page-lang={inLanguage}>
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-12">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
              <Shield className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-3xl md:text-4xl font-bold mb-4">{copy.h1}</h1>
            <p className="text-muted-foreground text-lg max-w-xl mx-auto">{copy.intro}</p>
          </div>

          <div className="space-y-4">
            {GUIDE_PAIRS.map((g) => (
              // block: an inline <a> ignores the list's vertical spacing
              <Link key={g.en.slug} href={`${path}/${g.en.slug}`} className="block">
                <Card className="hover:bg-muted/50 transition-colors cursor-pointer">
                  <CardContent className="flex items-center gap-4 py-5">
                    <span className="text-4xl">{g.en.heroEmoji}</span>
                    <div className="flex-1 min-w-0">
                      <h2 className="font-semibold text-lg">{g[lang].title}</h2>
                      <p className="text-sm text-muted-foreground line-clamp-2">{g[lang].metaDescription}</p>
                    </div>
                    <ArrowRight className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
