import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { T } from "@/components/i18n/t";
import { BLOG_POSTS } from "@/lib/blog-data";
import { BM_BLOG_SLUGS } from "@/lib/internal-links";
import { LANDING_PAGES } from "@/lib/landing-pages";

// Plain links to every guide, so each one sits a single click from the
// homepage rather than only behind /blog.
export function GuidesSection() {
  const english = BLOG_POSTS.filter((p) => !BM_BLOG_SLUGS.has(p.slug));
  const malay = BLOG_POSTS.filter((p) => BM_BLOG_SLUGS.has(p.slug));

  return (
    <section className="py-20 bg-background border-t">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold mb-4"><T en="Scam Guides for Malaysians" ms="Panduan Scam untuk Rakyat Malaysia" /></h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            <T en="Step-by-step help to check a number, report a scammer, and act fast if you have already been scammed." ms="Bantuan langkah demi langkah untuk menyemak nombor, melaporkan scammer, dan bertindak cepat jika anda sudah kena scam." />
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-10 max-w-5xl mx-auto">
          <T
            en={
              <>
                <GuideList heading="English guides" lang="en-MY" posts={english} />
                <GuideList heading="Panduan Bahasa Melayu" lang="ms-MY" posts={malay} />
              </>
            }
            ms={
              <>
                <GuideList heading="Panduan Bahasa Melayu" lang="ms-MY" posts={malay} />
                <GuideList heading="Panduan bahasa Inggeris" lang="en-MY" posts={english} />
              </>
            }
          />
        </div>

        <div className="max-w-5xl mx-auto mt-10">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4">
            <T en="Check before you pay" ms="Semak sebelum bayar" />
          </h3>
          <ul className="grid gap-3 md:grid-cols-3">
            {LANDING_PAGES.map((p) => (
              <li key={p.slug}>
                <Link
                  href={`/${p.slug}`}
                  className="block h-full rounded-lg border p-4 text-sm font-medium hover:border-primary hover:text-primary transition-colors"
                >
                  {p.linkTitle}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="text-center mt-10">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <T en="All guides" ms="Semua panduan" />
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function GuideList({
  heading,
  lang,
  posts,
}: {
  heading: string;
  /** The language the posts are written in. */
  lang: "en-MY" | "ms-MY";
  posts: typeof BLOG_POSTS;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-4 flex items-center gap-2">
        <BookOpen className="h-4 w-4" />
        {heading}
      </h3>
      <ul className="divide-y border-y" lang={lang}>
        {posts.map((p) => (
          <li key={p.slug}>
            <Link
              href={`/blog/${p.slug}`}
              className="flex items-center gap-3 py-3 text-sm font-medium hover:text-primary transition-colors"
            >
              <span className="flex-1">{p.title}</span>
              <ArrowRight className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
