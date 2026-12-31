import { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ArrowRight, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { T } from "@/components/i18n/t";
import { BLOG_POSTS, readingTimeLabel, type BlogPost } from "@/lib/blog-data";
import { postsInLanguageOrder } from "@/lib/internal-links";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import { SITE_URL, generatePageGraphSchema, generateBreadcrumbSchema, generateItemListSchema, SHARE_IMAGES } from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";

export const metadata: Metadata = {
  title: "Scam Prevention Guides for Malaysia | ScamGuards",
  description:
    "Practical guides to protect yourself from scams in Malaysia. Learn how to spot fake sellers, what to do if scammed, and rules to stay safe online.",
  keywords: [
    "scam prevention malaysia",
    "how to avoid scams",
    "scam tips malaysia",
    "cara elak penipuan",
  ],
  alternates: {
    canonical: `${SITE_URL}/blog`,
  },
  openGraph: {
    images: SHARE_IMAGES,
    title: "Scam Prevention Blog | ScamGuards Malaysia",
    description:
      "Practical guides to protect yourself from scams in Malaysia.",
    url: `${SITE_URL}/blog`,
    type: "website",
  },
};

function BlogJsonLd() {
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Blog", url: `${SITE_URL}/blog` },
  ]);
  const itemListSchema = generateItemListSchema(
    BLOG_POSTS.map((post, i) => ({
      name: post.title,
      url: `${SITE_URL}/blog/${post.slug}`,
      position: i + 1,
    }))
  );
  const pageGraph = generatePageGraphSchema(
    `${SITE_URL}/blog`,
    "Scam Prevention Guides",
    "Practical guides to protect yourself from scams in Malaysia.",
    [breadcrumbSchema, itemListSchema]
  );
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScript(pageGraph) }}
    />
  );
}

export default function BlogIndexPage() {
  return (
    <>
    <BlogJsonLd />
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <BookOpen className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold mb-4">
            <T en="Scam Prevention Guides" ms="Panduan Elak Scam" />
          </h1>
          <p className="text-muted-foreground text-lg max-w-xl mx-auto">
            <T en="Practical, no-nonsense guides to help Malaysians stay safe from fraud." ms="Panduan praktikal untuk membantu rakyat Malaysia selamat daripada penipuan." />
          </p>
        </div>

        <SponsoredProjectsSection placement="inline" className="mb-10" />

        <T
          en={<PostList posts={postsInLanguageOrder(BLOG_POSTS, "en")} />}
          ms={<PostList posts={postsInLanguageOrder(BLOG_POSTS, "ms")} />}
        />
      </div>
    </div>
    </>
  );
}

function PostList({ posts }: { posts: BlogPost[] }) {
  return (
    <div className="space-y-6">
      {posts.map((post) => (
        // block: an inline <a> ignores the list's vertical spacing, which
        // left every card touching the next with no gap
        <Link key={post.slug} href={`/blog/${post.slug}`} className="block" lang={post.language === "ms" ? "ms-MY" : "en-MY"}>
          <Card className="hover:bg-muted/50 transition-colors cursor-pointer">
            <CardContent className="py-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                <Clock className="h-4 w-4" />
                <span>{readingTimeLabel(post)}</span>
                <span className="mx-1">&middot;</span>
                <time dateTime={post.publishedAt}>
                  {new Date(post.publishedAt).toLocaleDateString(post.language === "ms" ? "ms-MY" : "en-MY", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </time>
              </div>
              <h2 className="font-semibold text-xl mb-2">{post.title}</h2>
              <p className="text-muted-foreground mb-3">{post.excerpt}</p>
              <span className="inline-flex items-center gap-1 text-primary font-medium text-sm">
                {post.language === "ms" ? "Baca lagi" : "Read more"} <ArrowRight className="h-4 w-4" />
              </span>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}
