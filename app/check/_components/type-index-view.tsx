import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { notFound } from "next/navigation";
import { Search } from "lucide-react";
import { indexPageRobots, resolveTypeIndex, type CheckIndexPage } from "@/lib/check-pages";
import type { CheckType } from "@/lib/utils/check-url";
import { SITE_URL, generateBreadcrumbSchema, generatePageGraphSchema, SHARE_IMAGES } from "@/lib/seo-config";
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

/** See resolveTypeIndex: a failed read renders, short-lived, instead of a 404. */
async function resolve(
  type: string,
  pageNumber: number
): Promise<{ page: CheckIndexPage; readFailed: boolean } | "missing"> {
  return resolveTypeIndex(await loadIndexableCheckPages(), type, pageNumber);
}

export async function typeIndexMetadata(type: string, pageNumber: number): Promise<Metadata> {
  const resolved = await resolve(type, pageNumber);
  if (resolved === "missing") return { robots: { index: false, follow: false } };
  const { page, readFailed } = resolved;
  const robots = indexPageRobots(page.items.length, readFailed);
  const copy = TYPE_INDEX_COPY[page.type];
  const url = `${SITE_URL}${page.path}`;
  const title = pageNumber > 1 ? copy.title.replace(" | ", ` (page ${pageNumber}) | `) : copy.title;
  return {
    title,
    description: copy.description,
    alternates: { canonical: url },
    ...(robots ? { robots } : {}),
    openGraph: { images: SHARE_IMAGES, title, description: copy.description, url, type: "website" },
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
          <Link href="/" className="hover:text-primary"><T en="Home" ms="Utama" /></Link>
          <span className="mx-2">/</span>
          <Link href="/check" className="hover:text-primary"><T en="Reported numbers" ms="Nombor yang dilaporkan" /></Link>
          <span className="mx-2">/</span>
          <span className="text-foreground"><T en={copy.en} ms={copy.ms} /></span>
        </nav>

        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2">
          {copy.ms}
          <span className="block text-2xl md:text-3xl text-muted-foreground font-semibold mt-1" lang="en-MY">
            {copy.en}
            {page.totalPages > 1 && !readFailed ? ` (page ${page.pageNumber} of ${page.totalPages})` : ""}
          </span>
        </h1>
        <p className="text-muted-foreground mb-6">
          {page.items.length > 0
            ? <T en="Newest report first. Each link opens the page for that identifier, with its reports, scam types and dates." ms="Laporan terbaru dahulu. Setiap pautan membuka halaman sendiri dengan laporan, jenis scam dan tarikhnya." />
            : readFailed
            ? <T en="The list could not be loaded just now. Please try again shortly, or use the search." ms="Senarai tidak dapat dimuatkan sekarang. Cuba lagi sebentar lagi, atau gunakan semakan." />
            : <T en="Nothing reported of this type yet." ms="Belum ada laporan untuk jenis ini." />}
        </p>

        <div className="flex flex-wrap gap-3 mb-8">
          <Link
            href="/search"
            className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90"
          >
            <Search className="h-4 w-4" />
            <T en="Check" ms="Semak" />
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
