import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { paginateCheckIndex, type CheckIndexPage } from "@/lib/check-pages";
import { isCheckType, type CheckType } from "@/lib/utils/check-url";
import { SITE_URL, generateBreadcrumbSchema, generatePageGraphSchema } from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";
import {
  CheckIndexList,
  CheckIndexPageLinks,
  CheckIndexPager,
  IndexDisclaimer,
  TYPE_INDEX_COPY,
  loadIndexableCheckPages,
} from "@/app/check/_components/check-index";

const LANDING_FOR_TYPE: Record<CheckType, { href: string; label: string } | null> = {
  phone: { href: "/nombor-tidak-dikenali", label: "Siapa call saya? Semak nombor tidak dikenali" },
  account: { href: "/semak-akaun-bank-scammer", label: "Semak akaun bank scammer dan akaun keldai" },
  email: null,
};

/**
 * Resolve one index page. "missing" means the URL should 404 (unknown type,
 * page number out of range); a known type with no reports yet is page 1 with
 * no items, rendered but not indexed.
 */
async function resolve(
  type: string,
  pageNumber: number
): Promise<{ page: CheckIndexPage; readFailed: boolean } | "missing"> {
  if (!isCheckType(type) || !Number.isInteger(pageNumber) || pageNumber < 1) return "missing";
  const pages = await loadIndexableCheckPages();
  const all = paginateCheckIndex(pages ?? [], type);
  const page = all[pageNumber - 1];
  if (!page) return "missing";
  if (pageNumber > 1 && page.items.length === 0) return "missing";
  return { page, readFailed: pages === null };
}

export async function typeIndexMetadata(type: string, pageNumber: number): Promise<Metadata> {
  const resolved = await resolve(type, pageNumber);
  if (resolved === "missing") return { robots: { index: false, follow: false } };
  const { page } = resolved;
  const copy = TYPE_INDEX_COPY[page.type];
  const url = `${SITE_URL}${page.path}`;
  const title = pageNumber > 1 ? copy.title.replace(" | ", ` (page ${pageNumber}) | `) : copy.title;
  return {
    title,
    description: copy.description,
    alternates: { canonical: url },
    ...(page.items.length > 0 ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title, description: copy.description, url, type: "website" },
  };
}

export async function TypeIndexView({ type, pageNumber }: { type: string; pageNumber: number }) {
  const resolved = await resolve(type, pageNumber);
  if (resolved === "missing") notFound();
  const { page, readFailed } = resolved;
  const copy = TYPE_INDEX_COPY[page.type];
  const url = `${SITE_URL}${page.path}`;
  const landing = LANDING_FOR_TYPE[page.type];

  const graph = generatePageGraphSchema(url, copy.title, copy.description, [
    generateBreadcrumbSchema([
      { name: "Home", url: SITE_URL },
      { name: "Reported numbers and accounts", url: `${SITE_URL}/check` },
      { name: copy.en, url },
    ]),
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }} />
      <div className="container mx-auto px-4 py-12 max-w-3xl">
        <nav className="mb-6 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-primary">Home</Link>
          <span className="mx-2">/</span>
          <Link href="/check" className="hover:text-primary">Reported numbers</Link>
          <span className="mx-2">/</span>
          <span className="text-foreground">{copy.en}</span>
        </nav>

        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2">
          {copy.ms}
          <span className="block text-2xl md:text-3xl text-muted-foreground font-semibold mt-1" lang="en-MY">
            {copy.en}
            {page.totalPages > 1 ? ` (page ${page.pageNumber} of ${page.totalPages})` : ""}
          </span>
        </h1>
        <p className="text-muted-foreground mb-6">
          {page.items.length > 0
            ? "Newest report first. Each link opens the page for that identifier, with its reports, scam types and dates."
            : readFailed
            ? "The list could not be loaded just now. Please try again shortly, or use the search."
            : "Nothing reported of this type yet."}
        </p>

        <div className="flex flex-wrap gap-3 mb-8">
          <Link
            href="/search"
            className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90"
          >
            <Search className="h-4 w-4" />
            Semak / Check
          </Link>
          {landing && (
            <Link
              href={landing.href}
              className="inline-flex items-center h-11 px-5 rounded-lg border bg-background text-sm font-medium hover:bg-accent"
              lang="ms-MY"
            >
              {landing.label}
            </Link>
          )}
        </div>

        <IndexDisclaimer />

        {page.items.length > 0 && (
          <section className="mt-8">
            <CheckIndexList items={page.items} />
            <CheckIndexPager page={page} />
            <CheckIndexPageLinks page={page} />
          </section>
        )}
      </div>
    </>
  );
}
