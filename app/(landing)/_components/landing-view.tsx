import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText, Search } from "lucide-react";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import { renderContent } from "@/app/blog/_components/article-content";
import {
  getLandingPage,
  type LandingLocale,
  type LandingPage,
  type LandingTable,
} from "@/lib/landing-pages";
import { NewestReported } from "@/components/reported-by-type";
import { AccountCheckForm } from "@/components/search/account-check-form";
import { getRelatedLinksForLanding, type InternalLink } from "@/lib/internal-links";
import { DateText } from "@/components/i18n/date-text";
import { T } from "@/components/i18n/t";
import {
  SITE_URL,
  generateBreadcrumbSchema,
  generateFAQSchema,
  generatePageGraphSchema,
  SHARE_IMAGES,
} from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";

function mustGet(slug: string): LandingPage {
  const page = getLandingPage(slug);
  // Static data: a typo fails `next build`, never a visitor.
  if (!page) throw new Error(`Unknown landing page "${slug}"`);
  return page;
}

export function landingMetadata(slug: string): Metadata {
  const page = mustGet(slug);
  const url = `${SITE_URL}/${page.slug}`;
  return {
    title: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords,
    alternates: { canonical: url },
    openGraph: {
      images: SHARE_IMAGES,
      title: page.metaTitle,
      description: page.metaDescription,
      url,
      type: "article",
      locale: "ms_MY",
      alternateLocale: "en_MY",
      modifiedTime: page.updatedAt,
    },
  };
}

function ComparisonTable({ table }: { table: LandingTable }) {
  return (
    <div
      className="mt-6 overflow-x-auto rounded-lg border"
      role="region"
      aria-label={table.caption}
      tabIndex={0}
    >
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="caption-bottom p-3 text-xs text-muted-foreground">{table.caption}</caption>
        <thead className="bg-muted/50">
          <tr>
            {table.columns.map((column, i) =>
              column ? (
                <th key={column} scope="col" className="px-2.5 py-3 font-semibold">{column}</th>
              ) : (
                <td key={i} className="px-2.5 py-3" />
              )
            )}
          </tr>
        </thead>
        <tbody>
          {table.rows.map(([label, ...cells]) => (
            <tr key={label} className="border-t align-top">
              <th scope="row" className="px-2.5 py-3 font-semibold">{label}</th>
              {cells.map((cell, i) => (
                <td key={i} className="px-2.5 py-3 text-muted-foreground">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LocaleBlock({
  locale,
  lang,
  id,
  headingLevel,
  afterIntro,
}: {
  locale: LandingLocale;
  lang: "ms-MY" | "en-MY";
  id: string;
  headingLevel: "h1" | "h2";
  afterIntro?: ReactNode;
}) {
  const Heading = headingLevel;
  const faqTitle = lang === "ms-MY" ? "Soalan lazim" : "Frequently asked questions";
  return (
    <section id={id} lang={lang} className="scroll-mt-24">
      <Heading
        className={
          headingLevel === "h1"
            ? "text-3xl md:text-4xl font-bold mb-4 leading-tight"
            : "text-2xl md:text-3xl font-bold mb-4 leading-tight"
        }
      >
        {locale.h1}
      </Heading>
      <p className="tldr text-lg text-muted-foreground mb-8">{locale.intro}</p>
      {afterIntro}
      <div className="space-y-10">
        {locale.sections.map((section) => (
          <div key={section.heading}>
            {headingLevel === "h1" ? (
              <h2 className="text-2xl font-bold mb-4">{section.heading}</h2>
            ) : (
              <h3 className="text-xl font-bold mb-4">{section.heading}</h3>
            )}
            <div>{renderContent(section.content)}</div>
            {section.table && <ComparisonTable table={section.table} />}
          </div>
        ))}
        <div>
          {headingLevel === "h1" ? (
            <h2 className="text-2xl font-bold mb-4">{faqTitle}</h2>
          ) : (
            <h3 className="text-xl font-bold mb-4">{faqTitle}</h3>
          )}
          <div className="space-y-4">
            {locale.faqs.map((faq) => (
              <div key={faq.question} className="rounded-lg border p-4">
                <p className="font-semibold mb-2">{faq.question}</p>
                <p className="text-muted-foreground">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function RelatedLinks({ links }: { links: InternalLink[] }) {
  return (
    <div className="space-y-3">
      {links.map((link) => (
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
  );
}

/**
 * A bilingual landing page: Bahasa Melayu first (the searches these pages
 * answer are mostly in Malay), then the same content in English.
 */
export function LandingView({ slug }: { slug: string }) {
  const page = mustGet(slug);
  const url = `${SITE_URL}/${page.slug}`;

  const graph = generatePageGraphSchema(
    url,
    page.metaTitle,
    page.metaDescription,
    [
      generateBreadcrumbSchema([
        { name: "Home", url: SITE_URL },
        { name: page.ms.h1, url },
      ]),
      generateFAQSchema([...page.ms.faqs, ...page.en.faqs]),
    ],
    ["h1", ".tldr"]
  );
  // The page is bilingual, so say so instead of the default single language
  const webPage = graph["@graph"][0] as Record<string, unknown>;
  webPage.inLanguage = ["ms-MY", "en-MY"];
  webPage.dateModified = page.updatedAt;

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }}
      />
      <article className="container mx-auto px-4 py-12" data-page-lang="ms-MY">
        <div className="max-w-2xl mx-auto">
          <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
            <Link href="/" className="hover:text-primary"><T en="Home" ms="Utama" /></Link>
            <span>/</span>
            <span className="text-foreground truncate">{page.linkTitle}</span>
          </nav>

          <p className="text-sm text-muted-foreground mb-4">
            <a href="#english" className="font-semibold text-primary hover:underline">
              Read in English
            </a>
            {" · "}
            <T en="Updated" ms="Dikemas kini" /> <DateText iso={page.updatedAt} />
          </p>

          <LocaleBlock
            locale={page.ms}
            lang="ms-MY"
            id="bahasa-melayu"
            headingLevel="h1"
            afterIntro={page.checkForm === "account" && <AccountCheckForm />}
          />

          <div className="my-10 grid sm:grid-cols-2 gap-4">
            <Link
              href="/search"
              className="flex items-center justify-center gap-2 h-12 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-all"
            >
              <Search className="h-5 w-5" />
              <T en="Check Now" ms="Semak Sekarang" />
            </Link>
            <Link
              href="/submit"
              className="flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-input bg-background font-semibold hover:bg-accent hover:text-accent-foreground transition-all"
            >
              <FileText className="h-5 w-5" />
              <T en="Report a Scammer" ms="Lapor Scammer" />
            </Link>
          </div>

          {page.reportedList && <NewestReported type={page.reportedList} />}

          <SponsoredProjectsSection placement="inline" className="mb-10" />

          <div className="border-t pt-10">
            <LocaleBlock locale={page.en} lang="en-MY" id="english" headingLevel="h2" />
          </div>

          <section className="mt-12 pt-8 border-t">
            <h2 className="text-lg font-bold mb-3">{page.outsideHosts ? <T en="Sources" ms="Sumber" /> : <T en="Official sources" ms="Sumber rasmi" />}</h2>
            <ul className="space-y-2">
              {page.sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline"
                  >
                    {source.label} ↗
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section className="mt-12 pt-8 border-t">
            <h2 className="text-xl font-bold mb-4"><T en="Related guides" ms="Panduan berkaitan" /></h2>
            <T
              en={<RelatedLinks links={getRelatedLinksForLanding(page.slug, "en")} />}
              ms={<RelatedLinks links={getRelatedLinksForLanding(page.slug, "ms")} />}
            />
          </section>
        </div>
      </article>
    </>
  );
}
