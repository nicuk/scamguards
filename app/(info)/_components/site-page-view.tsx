import type { Metadata } from "next";
import Link from "next/link";
import { renderContent } from "@/app/blog/_components/article-content";
import { jsonLdScript } from "@/lib/json-ld";
import { SITE_URL, generateBreadcrumbSchema, generatePageGraphSchema, SHARE_IMAGES } from "@/lib/seo-config";
import { SITE_PAGES, getSitePage, type SitePage, type SitePageLocale } from "@/lib/site-pages";

export function sitePageMetadata(slug: SitePage["slug"]): Metadata {
  const page = getSitePage(slug);
  const url = `${SITE_URL}/${slug}`;
  return {
    title: page.metaTitle,
    description: page.metaDescription,
    alternates: { canonical: url },
    openGraph: {
      images: SHARE_IMAGES,
      title: page.metaTitle,
      description: page.metaDescription,
      url,
      type: "website",
      locale: "en_MY",
      alternateLocale: "ms_MY",
    },
  };
}

function LocaleBlock({ locale, lang }: { locale: SitePageLocale; lang: "en-MY" | "ms-MY" }) {
  const first = lang === "en-MY";
  const Title = first ? "h1" : "h2";
  const Heading = first ? "h2" : "h3";
  return (
    <section id={first ? "english" : "bahasa-melayu"} lang={lang} className="scroll-mt-24">
      <Title
        className={`${first ? "text-3xl md:text-4xl" : "text-2xl md:text-3xl"} font-bold mb-4 leading-tight`}
      >
        {locale.h1}
      </Title>
      <p className="text-lg text-muted-foreground mb-8">{locale.intro}</p>
      <div className="space-y-8">
        {locale.sections.map((section) => (
          <div key={section.heading} id={section.id} className="scroll-mt-24">
            <Heading className="text-xl font-bold mb-3">{section.heading}</Heading>
            <div>{renderContent(section.content)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** /about, /contact or /privacy: English first, the same text in Malay below. */
export function SitePageView({ slug }: { slug: SitePage["slug"] }) {
  const page = getSitePage(slug);
  const url = `${SITE_URL}/${slug}`;
  const graph = generatePageGraphSchema(url, page.metaTitle, page.metaDescription, [
    generateBreadcrumbSchema([
      { name: "Home", url: SITE_URL },
      { name: page.en.h1, url },
    ]),
  ]);
  const webPage = graph["@graph"][0] as Record<string, unknown>;
  webPage["@type"] = page.schemaType;
  webPage.inLanguage = ["en-MY", "ms-MY"];
  webPage.dateModified = page.updatedAt;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }} />
      <article className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto">
          <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
            <Link href="/" className="hover:text-primary">
              Home
            </Link>
            <span>/</span>
            <span className="text-foreground">{page.en.h1}</span>
          </nav>
          <p className="text-sm text-muted-foreground mb-4">
            <a href="#bahasa-melayu" lang="ms-MY" className="font-semibold text-primary hover:underline">
              Baca dalam Bahasa Melayu
            </a>
            {" · "}Updated{" "}
            <time dateTime={page.updatedAt}>
              {new Date(page.updatedAt).toLocaleDateString("en-MY", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </time>
          </p>
          <LocaleBlock locale={page.en} lang="en-MY" />
          <div className="mt-12 border-t pt-10">
            <LocaleBlock locale={page.ms} lang="ms-MY" />
          </div>
          <nav
            className="mt-12 border-t pt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm"
            aria-label="About this site"
          >
            {SITE_PAGES.filter((p) => p.slug !== slug).map((p) => (
              <Link key={p.slug} href={`/${p.slug}`} className="text-primary hover:underline">
                {p.en.h1}
              </Link>
            ))}
            <Link href="/disclaimer" className="text-primary hover:underline">
              Legal disclaimer
            </Link>
          </nav>
        </div>
      </article>
    </>
  );
}
