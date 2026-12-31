import Link from "next/link";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import {
  AlertTriangle,
  CheckCircle,
  XCircle,
  Search,
  FileText,
  ArrowRight,
  ShieldAlert,
  Eye,
  Lightbulb,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Language } from "@/lib/i18n";
import { GUIDE_PAIRS, malayGuideFor, malaySourceLabel } from "@/lib/scam-data-ms";
import type { ScamType } from "@/lib/scam-data";
import { getBlogsForScam, getCheckLinksForScam } from "@/lib/internal-links";
import { localizedPath } from "@/lib/page-language";
import { SITE_URL, generatePageGraphSchema, generateFAQSchema, generateBreadcrumbSchema } from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";
import { renderContent } from "@/app/blog/_components/article-content";
import { ReportedByType } from "@/components/reported-by-type";

const COPY = {
  en: {
    home: "Home",
    types: "Scam Types",
    heading: (title: string) => `${title} in Malaysia`,
    howTo: (title: string) => `How to protect yourself from ${title} in Malaysia`,
    otherVersion: "Baca dalam Bahasa Melayu",
    checkTitle: "Dealing with someone suspicious?",
    checkText: "Check their phone number, email, or bank account instantly.",
    checkButton: "Check Now (Free)",
    howItWorks: "How This Scam Works",
    redFlags: "Red Flags to Watch",
    whatToDo: "What to Do",
    realExample: "Real Example",
    faqs: "Frequently Asked Questions",
    checkLinks: "Check Before You Pay",
    sources: "Sources & Official Resources",
    search: "Check Someone Now",
    report: "Report a Scammer",
    related: "Related Guides",
    others: "Other Scam Types",
  },
  ms: {
    home: "Utama",
    types: "Jenis Scam",
    heading: (title: string) => `${title} di Malaysia`,
    howTo: (title: string) => `Cara melindungi diri daripada ${title} di Malaysia`,
    otherVersion: "Read this guide in English",
    checkTitle: "Berurusan dengan orang yang mencurigakan?",
    checkText: "Semak nombor telefon, e-mel atau akaun bank mereka dahulu.",
    checkButton: "Semak Sekarang (Percuma)",
    howItWorks: "Bagaimana Scam Ini Berlaku",
    redFlags: "Tanda Amaran",
    whatToDo: "Apa Perlu Dibuat",
    realExample: "Kisah Sebenar",
    faqs: "Soalan Lazim",
    checkLinks: "Semak Sebelum Bayar",
    sources: "Sumber dan Laman Rasmi",
    search: "Semak Sekarang",
    report: "Lapor Scammer",
    related: "Panduan Berkaitan",
    others: "Jenis Scam Lain",
  },
};

/** One scam guide, in English at /scams/<slug> or in Malay at /ms/scams/<slug>. */
export function GuideView({ scam, lang }: { scam: ScamType; lang: Language }) {
  const copy = COPY[lang];
  const malay = lang === "ms";
  const malayGuide = malayGuideFor(scam);
  const guide = malay ? malayGuide : scam;
  const inLanguage = malay ? "ms-MY" : "en-MY";
  const path = localizedPath(`/scams/${scam.slug}`, lang);
  const otherPath = localizedPath(path, malay ? "en" : "ms");
  const indexPath = localizedPath("/scams", lang);

  const relatedBlogs = getBlogsForScam(scam.slug, lang);
  const checkLinks = getCheckLinksForScam(scam.slug, lang);
  const faqSchema = generateFAQSchema(guide.faqs);
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: copy.home, url: SITE_URL },
    { name: copy.types, url: `${SITE_URL}${indexPath}` },
    { name: guide.title, url: `${SITE_URL}${path}` },
  ]);

  const howToSchema = {
    "@type": "HowTo",
    name: copy.howTo(guide.title),
    description: guide.metaDescription,
    step: guide.whatToDo.map((step, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      text: step,
    })),
  };

  const pageGraph = generatePageGraphSchema(
    `${SITE_URL}${path}`,
    guide.metaTitle,
    guide.metaDescription,
    [faqSchema, breadcrumbSchema, howToSchema],
    ["h1", ".tldr"]
  );
  const webPage = pageGraph["@graph"][0] as Record<string, unknown>;
  webPage.dateModified = guide.updatedAt;
  webPage.inLanguage = inLanguage;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(pageGraph) }}
      />

      <div className="container mx-auto px-4 py-12" lang={inLanguage} data-page-lang={inLanguage}>
        <div className="max-w-3xl mx-auto">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
            <Link href="/" className="hover:text-primary">{copy.home}</Link>
            <span>/</span>
            <Link href={indexPath} className="hover:text-primary">{copy.types}</Link>
            <span>/</span>
            <span className="text-foreground">{guide.title}</span>
          </nav>

          {/* Hero + TLDR (GEO: definitive answer block for AI engines) */}
          <div className="mb-8">
            <div className="text-5xl mb-4">{scam.heroEmoji}</div>
            <h1 className="text-3xl md:text-4xl font-bold mb-4">{guide.h1 ?? copy.heading(guide.title)}</h1>
            <p className="tldr text-lg font-medium leading-relaxed mb-4">{guide.tldr}</p>
            {guide.stats && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-destructive/10 text-destructive text-sm font-medium">
                <AlertTriangle className="h-4 w-4" />
                {guide.stats}
              </div>
            )}
            <p className="mt-4">
              <Link
                href={otherPath}
                hrefLang={malay ? "en-MY" : "ms-MY"}
                lang={malay ? "en-MY" : "ms-MY"}
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                {copy.otherVersion}: {malay ? scam.title : malayGuide.title}
                <ArrowRight className="h-4 w-4 flex-shrink-0" />
              </Link>
            </p>
          </div>

          <SponsoredProjectsSection placement="inline" className="mb-10" />

          {/* Full description */}
          <div className="mb-12">
            <p className="text-muted-foreground leading-relaxed">{guide.what}</p>
          </div>

          {/* Quick check CTA */}
          <Card className="mb-12 border-primary/20 bg-primary/5">
            <CardContent className="flex flex-col sm:flex-row items-center gap-4 py-6">
              <div className="flex-1">
                <p className="font-semibold mb-1">{copy.checkTitle}</p>
                <p className="text-sm text-muted-foreground">
                  {copy.checkText}
                </p>
              </div>
              <Link
                href="/search"
                className="inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-all whitespace-nowrap"
              >
                <Search className="h-4 w-4" />
                {copy.checkButton}
              </Link>
            </CardContent>
          </Card>

          {guide.sections?.map((section) => (
            <section key={section.heading} className="mb-12">
              <h2 className="text-2xl font-bold mb-4">{section.heading}</h2>
              {renderContent(section.content)}
            </section>
          ))}

          {scam.reportedType && <ReportedByType scamType={scam.reportedType} lang={lang} />}

          {/* How this scam works */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
              <Eye className="h-6 w-6 text-muted-foreground" />
              {copy.howItWorks}
            </h2>
            <ol className="space-y-4">
              {guide.howItWorks.map((step, i) => (
                <li key={i} className="flex gap-4">
                  <span className="flex-shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center font-bold text-sm">
                    {i + 1}
                  </span>
                  <p className="text-muted-foreground pt-1">{step}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Red flags */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
              <AlertTriangle className="h-6 w-6 text-destructive" />
              {copy.redFlags}
            </h2>
            <Card className="border-destructive/20 bg-destructive/5">
              <CardContent className="py-6">
                <ul className="space-y-3">
                  {guide.redFlags.map((flag, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <XCircle className="h-5 w-5 text-destructive mt-0.5 flex-shrink-0" />
                      <span>{flag}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>

          {/* What to do */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
              <Lightbulb className="h-6 w-6 text-success" />
              {copy.whatToDo}
            </h2>
            <Card className="border-success/20 bg-success/5">
              <CardContent className="py-6">
                <ul className="space-y-3">
                  {guide.whatToDo.map((step, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <CheckCircle className="h-5 w-5 text-success mt-0.5 flex-shrink-0" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>

          {/* Real example: only where a sourced one exists */}
          {guide.realExample && (
          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-warning" />
              {copy.realExample}
            </h2>
            <Card>
              <CardContent className="py-6">
                <p className="text-muted-foreground leading-relaxed italic">
                  &quot;{guide.realExample}&quot;
                </p>
              </CardContent>
            </Card>
          </section>
          )}

          {/* FAQ */}
          <section className="mb-12">
            <h2 className="text-2xl font-bold mb-6">
              {copy.faqs}
            </h2>
            <div className="space-y-4">
              {guide.faqs.map((faq, i) => (
                <Card key={i}>
                  <CardHeader>
                    <CardTitle className="text-lg">{faq.question}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground">{faq.answer}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          {/* Check before you pay: landing pages and reported-identifier indexes */}
          <section className="mb-12">
            <h2 className="text-xl font-bold mb-4">{copy.checkLinks}</h2>
            <div className="space-y-3">
              {checkLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-start gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-1">
                    <p className="font-medium mb-1">{link.title}</p>
                    <p className="text-sm text-muted-foreground">{link.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 mt-1 text-muted-foreground flex-shrink-0" />
                </Link>
              ))}
            </div>
          </section>

          {/* Sources (GEO: external citations for AI engines) */}
          {scam.sources.length > 0 && (
            <section className="mb-12">
              <h2 className="text-lg font-bold mb-3">{copy.sources}</h2>
              <ul className="space-y-2">
                {scam.sources.map((source, i) => (
                  <li key={i}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-primary hover:underline"
                    >
                      {malay ? malaySourceLabel(source) : source.label} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* CTAs */}
          <div className="grid sm:grid-cols-2 gap-4 mb-12">
            <Link
              href="/search"
              className="flex items-center justify-center gap-2 h-12 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-all"
            >
              <Search className="h-5 w-5" />
              {copy.search}
            </Link>
            <Link
              href="/submit"
              className="flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-input bg-background font-semibold hover:bg-accent hover:text-accent-foreground transition-all"
            >
              <FileText className="h-5 w-5" />
              {copy.report}
            </Link>
          </div>

          {/* Related blog guides */}
          {relatedBlogs.length > 0 && (
            <section className="mb-12">
              <h2 className="text-xl font-bold mb-4">{copy.related}</h2>
              <div className="space-y-3">
                {relatedBlogs.map((p) => (
                  <Link
                    key={p.slug}
                    href={`/blog/${p.slug}`}
                    className="block p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                  >
                    <h3 className="font-medium mb-1">{p.title}</h3>
                    <p className="text-sm text-muted-foreground">{p.excerpt}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Other scam types */}
          <section>
            <h2 className="text-xl font-bold mb-4">{copy.others}</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {GUIDE_PAIRS.filter((g) => g.en.slug !== scam.slug).map((g) => (
                <Link
                  key={g.en.slug}
                  href={`${indexPath}/${g.en.slug}`}
                  className="flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <span className="text-2xl">{g.en.heroEmoji}</span>
                  <span className="font-medium text-sm">{g[lang].title}</span>
                  <ArrowRight className="h-4 w-4 ml-auto text-muted-foreground" />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
