import { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, ArrowLeft, ArrowRight, Search, FileText } from "lucide-react";
import { BLOG_POSTS, getBlogBySlug, getAllBlogSlugs, readingTimeLabel } from "@/lib/blog-data";
import { getLandingLinksForBlog, getScamsForBlog, postsInLanguageOrder } from "@/lib/internal-links";
import { localizedPath } from "@/lib/page-language";
import { GUIDE_PAIRS } from "@/lib/scam-data-ms";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import { StepFlow } from "@/components/blog/step-flow";
import { ArticleFigures } from "@/components/blog/article-figures";
import {
  SITE_URL,
  generatePageGraphSchema,
  generateArticleSchema,
  generateBreadcrumbSchema,
  generateFAQSchema,
} from "@/lib/seo-config";
import { BLOG_ANSWERS } from "@/lib/blog-answers";
import { jsonLdScript } from "@/lib/json-ld";
import { renderContent } from "@/app/blog/_components/article-content";

export function generateStaticParams() {
  return getAllBlogSlugs().map((slug) => ({ slug }));
}

export function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Metadata {
  const post = getBlogBySlug(params.slug);
  if (!post) return {};

  const translation = post.translationSlug
    ? getBlogBySlug(post.translationSlug)
    : undefined;
  const url = (slug: string) => `${SITE_URL}/blog/${slug}`;
  const english = post.language === "ms" ? translation : post;
  const malay = post.language === "ms" ? post : translation;

  return {
    title: post.metaTitle,
    description: post.metaDescription,
    keywords: post.keywords,
    alternates: {
      canonical: url(post.slug),
      // Only for a genuine translated pair, so each version points search
      // engines at its counterpart instead of competing with it
      ...(translation && english && malay
        ? {
            languages: {
              "en-MY": url(english.slug),
              "ms-MY": url(malay.slug),
              "x-default": url(english.slug),
            },
          }
        : {}),
    },
    openGraph: {
      title: post.metaTitle,
      description: post.metaDescription,
      url: `${SITE_URL}/blog/${post.slug}`,
      type: "article",
      locale: post.language === "ms" ? "ms_MY" : "en_MY",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
    },
  };
}

export default function BlogPostPage({
  params,
}: {
  params: { slug: string };
}) {
  const post = getBlogBySlug(params.slug);
  if (!post) notFound();

  const postUrl = `${SITE_URL}/blog/${post.slug}`;
  const { answer, faqs, sources } = BLOG_ANSWERS[post.slug];
  const malay = post.language === "ms";
  const tr = (en: string, ms: string) => (malay ? ms : en);
  const relatedScams = getScamsForBlog(post.slug);
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Blog", url: `${SITE_URL}/blog` },
    { name: post.title, url: postUrl },
  ]);
  const articleSchema = generateArticleSchema({
    title: post.title,
    description: post.metaDescription,
    url: postUrl,
    publishedAt: post.publishedAt,
    updatedAt: post.updatedAt,
    ...(post.language ? { inLanguage: post.language === "ms" ? "ms-MY" : "en-MY" } : {}),
  });
  const translation = post.translationSlug
    ? getBlogBySlug(post.translationSlug)
    : undefined;
  const pageGraph = generatePageGraphSchema(
    postUrl,
    post.title,
    post.metaDescription,
    [breadcrumbSchema, articleSchema, generateFAQSchema(faqs)]
  );
  // The default is English, so say when the page is in Malay
  if (malay) (pageGraph["@graph"][0] as Record<string, unknown>).inLanguage = "ms-MY";

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(pageGraph) }}
      />

      <article
        className="container mx-auto px-4 py-12"
        lang={malay ? "ms-MY" : undefined}
        data-page-lang={malay ? "ms-MY" : "en-MY"}
      >
        <div className="max-w-2xl mx-auto">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-8">
            <Link href="/" className="hover:text-primary">{tr("Home", "Utama")}</Link>
            <span>/</span>
            <Link href="/blog" className="hover:text-primary">Blog</Link>
            <span>/</span>
            <span className="text-foreground truncate">{post.title}</span>
          </nav>

          {/* Header */}
          <header className="mb-10">
            <div className="flex items-center gap-3 text-sm text-muted-foreground mb-4">
              <Clock className="h-4 w-4" />
              <span>{readingTimeLabel(post)}</span>
              <span>&middot;</span>
              <time dateTime={post.updatedAt}>
                {tr("Updated", "Dikemas kini")}{" "}
                {new Date(post.updatedAt).toLocaleDateString(malay ? "ms-MY" : "en-MY", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </time>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold mb-4 leading-tight">
              {post.title}
            </h1>
            <p className="text-lg text-muted-foreground">{post.excerpt}</p>
            {translation && (
              <Link
                href={`/blog/${translation.slug}`}
                hrefLang={translation.language === "ms" ? "ms-MY" : "en-MY"}
                lang={translation.language === "ms" ? "ms-MY" : "en-MY"}
                className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                {translation.language === "ms"
                  ? "Baca dalam Bahasa Melayu"
                  : "Read this guide in English"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </header>

          {answer && (
            <div className="mb-10 rounded-xl border-l-4 border-primary bg-primary/5 p-5">
              <p className="mb-1 text-sm font-semibold text-primary">
                {malay ? "Jawapan ringkas" : "Quick answer"}
              </p>
              <p className="text-lg leading-relaxed">{answer}</p>
            </div>
          )}

          {/* Near the top, under the answer: every reader sees it, including the
              majority who never scroll far into a long guide */}
          <SponsoredProjectsSection placement="inline" className="mb-10" />

          {/* Content */}
          <div className="space-y-10">
            {post.sections.map((section, i) => (
              <section key={i}>
                <h2 className="text-2xl font-bold mb-4">{section.heading}</h2>
                <div className="max-w-none">{renderContent(section.content)}</div>
                {section.steps && (
                  <StepFlow steps={section.steps} label={section.stepsLabel} />
                )}
                {section.figures && <ArticleFigures figures={section.figures} />}
              </section>
            ))}
          </div>

          <section className="mt-12 pt-8 border-t">
            <h2 className="text-2xl font-bold mb-6">
              {malay ? "Soalan lazim" : "Frequently asked questions"}
            </h2>
            <div className="space-y-6">
              {faqs.map((faq) => (
                <div key={faq.question}>
                  <h3 className="font-semibold mb-1">{faq.question}</h3>
                  <p className="text-muted-foreground">{faq.answer}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-12 pt-8 border-t">
            <h2 className="text-xl font-bold mb-4">
              {malay ? "Laman rasmi" : "Official websites"}
            </h2>
            <ul className="space-y-1">
              {sources.map((source) => (
                <li key={source.url}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center text-primary underline underline-offset-4 hover:no-underline"
                  >
                    {source.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>

          {/* CTAs */}
          <div className="mt-12 pt-8 border-t">
            <h3 className="text-xl font-bold mb-4">{tr("Take Action", "Bertindak Sekarang")}</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <Link
                href="/search"
                className="flex items-center justify-center gap-2 h-12 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-all"
              >
                <Search className="h-5 w-5" />
                {tr("Check Someone Now", "Semak Sekarang")}
              </Link>
              <Link
                href="/submit"
                className="flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-input bg-background font-semibold hover:bg-accent hover:text-accent-foreground transition-all"
              >
                <FileText className="h-5 w-5" />
                {tr("Report a Scammer", "Lapor Scammer")}
              </Link>
            </div>
          </div>

          {/* Check tools: the landing pages and the reported-number index */}
          <div className="mt-12 pt-8 border-t">
            <h3 className="text-xl font-bold mb-4">{tr("Check a Number or Account", "Semak Nombor atau Akaun")}</h3>
            <div className="space-y-3">
              {getLandingLinksForBlog(post.slug).map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-start gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-1">
                    <h4 className="font-medium mb-1">{link.title}</h4>
                    <p className="text-sm text-muted-foreground">{link.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 mt-1 text-muted-foreground flex-shrink-0" />
                </Link>
              ))}
            </div>
          </div>

          {/* Scam type guides */}
          <div className="mt-12 pt-8 border-t">
            <h3 className="text-xl font-bold mb-4">{tr("Scam Type Guides", "Panduan Jenis Scam")}</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {GUIDE_PAIRS.filter(
                (g) => relatedScams.length === 0 || relatedScams.some((s) => s.slug === g.en.slug)
              ).map((g) => (
                <Link
                  key={g.en.slug}
                  href={localizedPath(`/scams/${g.en.slug}`, malay ? "ms" : "en")}
                  className="flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <span className="text-2xl">{g.en.heroEmoji}</span>
                  <span className="font-medium text-sm">
                    {malay ? g.ms.title : `${g.en.title} in Malaysia`}
                  </span>
                  <ArrowRight className="h-4 w-4 ml-auto text-muted-foreground" />
                </Link>
              ))}
            </div>
          </div>

          {/* Other posts */}
          <div className="mt-12 pt-8 border-t">
            <h3 className="text-xl font-bold mb-4">{tr("More Guides", "Panduan Lain")}</h3>
            <div className="space-y-3">
              {postsInLanguageOrder(
                BLOG_POSTS.filter((p) => p.slug !== post.slug),
                malay ? "ms" : "en"
              ).map((p) => (
                <Link
                  key={p.slug}
                  href={`/blog/${p.slug}`}
                  className="block p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <h4 className="font-medium mb-1">{p.title}</h4>
                  <p className="text-sm text-muted-foreground">{p.excerpt}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </article>
    </>
  );
}
