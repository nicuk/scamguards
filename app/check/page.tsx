import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { CHECK_TYPES } from "@/lib/utils/check-url";
import { SITE_URL, generateBreadcrumbSchema, generatePageGraphSchema } from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { indexPageRobots } from "@/lib/check-pages";
import {
  CheckIndexList,
  IndexDisclaimer,
  TYPE_INDEX_COPY,
  loadIndexableCheckPages,
} from "@/app/check/_components/check-index";

// At most 5 minutes old; moderator changes clear it at once
// (refreshAllCheckPages). Pinned by lib/__tests__/check-page-routes.test.ts.
export const revalidate = 300;

const TITLE = "Semak Nombor & Akaun Yang Dilaporkan (Reported Numbers) | ScamGuards";
const DESCRIPTION =
  "Indeks nombor telefon, akaun bank dan e-mel yang ada laporan aktif di ScamGuards, terkini dahulu. Index of phone numbers, bank accounts and emails with an active report, most recently reported first. User-submitted, not individually verified.";
const LATEST_COUNT = 30;

function robotsFor(pages: unknown[] | null): Pick<Metadata, "robots"> {
  const robots = indexPageRobots(pages?.length ?? 0, pages === null);
  return robots ? { robots } : {};
}

export async function generateMetadata(): Promise<Metadata> {
  const pages = await loadIndexableCheckPages();
  const url = `${SITE_URL}/check`;
  return {
    title: TITLE,
    description: DESCRIPTION,
    alternates: { canonical: url },
    // noindex only when genuinely empty; a failed read never sets it (the
    // page is kept short-lived instead, see loadIndexableCheckPages)
    ...robotsFor(pages),
    openGraph: { title: TITLE, description: DESCRIPTION, url, type: "website" },
  };
}

export default async function CheckHubPage() {
  const pages = await loadIndexableCheckPages();
  const all = pages ?? [];
  const url = `${SITE_URL}/check`;
  const graph = generatePageGraphSchema(url, TITLE, DESCRIPTION, [
    generateBreadcrumbSchema([
      { name: "Home", url: SITE_URL },
      { name: "Reported numbers and accounts", url },
    ]),
  ]);
  // The newest identifiers across all types, in one list
  const latest = all.slice(0, LATEST_COUNT);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }} />
      <div className="container mx-auto px-4 py-12 max-w-3xl">
        <nav className="mb-6 text-sm text-muted-foreground">
          <Link href="/" className="hover:text-primary">Home</Link>
          <span className="mx-2">/</span>
          <span className="text-foreground">Reported numbers</span>
        </nav>

        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">
          Nombor dan akaun yang dilaporkan{" "}
          <span className="block text-2xl md:text-3xl text-muted-foreground font-semibold mt-1" lang="en-MY">
            Reported numbers and accounts
          </span>
        </h1>
        <p className="text-lg text-muted-foreground mb-3" lang="ms-MY">
          Setiap nombor telefon, akaun bank dan e-mel yang dilaporkan di ScamGuards ada
          halaman sendiri. Cari nombor tertentu di halaman semak, atau lihat senarai di bawah.
        </p>
        <p className="text-muted-foreground mb-6">
          Every phone number, bank account and email reported on ScamGuards has its own page.
          Search for one, or browse by type below.
        </p>

        <Link
          href="/search"
          className="inline-flex items-center gap-2 h-11 px-5 mb-8 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90"
        >
          <Search className="h-4 w-4" />
          Semak nombor / Check a number
        </Link>

        <IndexDisclaimer />

        {pages === null && (
          <p className="mt-8 text-muted-foreground">
            The list could not be loaded just now. Please try again shortly, or use the search.
          </p>
        )}

        <section className="mt-10">
          <h2 className="text-xl font-bold mb-4">Ikut jenis / By type</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            {CHECK_TYPES.map((type) => {
              const count = all.filter((p) => p.type === type).length;
              const copy = TYPE_INDEX_COPY[type];
              return count > 0 ? (
                <Link
                  key={type}
                  href={`/check/${type}`}
                  className="flex flex-col gap-1 p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <span className="font-semibold">{copy.en}</span>
                  <span className="text-sm text-muted-foreground" lang="ms-MY">{copy.ms}</span>
                  <span className="text-sm text-muted-foreground">{count} listed</span>
                </Link>
              ) : (
                <div key={type} className="flex flex-col gap-1 p-4 rounded-lg border text-muted-foreground">
                  <span className="font-semibold">{copy.en}</span>
                  <span className="text-sm">None yet</span>
                </div>
              );
            })}
          </div>
        </section>

        {latest.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-bold mb-4">Laporan terkini / Most recently reported</h2>
            <CheckIndexList items={latest} />
          </section>
        )}

        <section className="mt-10">
          <h2 className="text-xl font-bold mb-4">Panduan / Guides</h2>
          <div className="space-y-3">
            {LANDING_PAGES.map((p) => (
              <Link
                key={p.slug}
                href={`/${p.slug}`}
                className="flex items-start gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1">
                  <p className="font-medium mb-1">{p.linkTitle}</p>
                  <p className="text-sm text-muted-foreground">{p.linkDescription}</p>
                </div>
                <ArrowRight className="h-4 w-4 mt-1 text-muted-foreground flex-shrink-0" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
