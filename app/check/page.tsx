import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { ArrowRight, Search } from "lucide-react";
import { CHECK_TYPES } from "@/lib/utils/check-url";
import { SITE_URL, generateBreadcrumbSchema, generatePageGraphSchema, SHARE_IMAGES } from "@/lib/seo-config";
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

const TITLE = "Reported Numbers (Nombor & Akaun Dilaporkan) | ScamGuards";
const DESCRIPTION =
  "Nombor telefon, akaun bank dan e-mel yang dilaporkan di ScamGuards. Reported phone numbers, bank accounts and emails, newest first. Not individually verified.";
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
    openGraph: { images: SHARE_IMAGES, title: TITLE, description: DESCRIPTION, url, type: "website" },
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
          <Link href="/" className="hover:text-primary"><T en="Home" ms="Utama" /></Link>
          <span className="mx-2">/</span>
          <span className="text-foreground"><T en="Reported numbers" ms="Nombor yang dilaporkan" /></span>
        </nav>

        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">
          Nombor dan akaun yang dilaporkan{" "}
          <span className="block text-2xl md:text-3xl text-muted-foreground font-semibold mt-1" lang="en-MY">
            Reported numbers and accounts
          </span>
        </h1>
        <T
          ms={
            <p className="text-lg text-muted-foreground mb-6" lang="ms-MY">
              Setiap nombor telefon, akaun bank dan e-mel yang dilaporkan di ScamGuards ada
              halaman sendiri. Cari nombor tertentu di halaman semak, atau lihat senarai di bawah.
            </p>
          }
          en={
            <p className="text-muted-foreground mb-6">
              Every phone number, bank account and email reported on ScamGuards has its own page.
              Search for one, or browse by type below.
            </p>
          }
        />

        <Link
          href="/search"
          className="inline-flex items-center gap-2 h-11 px-5 mb-8 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90"
        >
          <Search className="h-4 w-4" />
          <T en="Check a number" ms="Semak nombor" />
        </Link>

        <IndexDisclaimer />

        {pages === null && (
          <p className="mt-8 text-muted-foreground">
            <T en="The list could not be loaded just now. Please try again shortly, or use the search." ms="Senarai tidak dapat dimuatkan sekarang. Cuba lagi sebentar lagi, atau gunakan semakan." />
          </p>
        )}

        <section className="mt-10">
          <h2 className="text-xl font-bold mb-4"><T en="By type" ms="Ikut jenis" /></h2>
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
                  <span className="font-semibold"><T en={copy.en} ms={copy.ms} /></span>
                  <span className="text-sm text-muted-foreground">{count} <T en="listed" ms="disenaraikan" /></span>
                </Link>
              ) : (
                <div key={type} className="flex flex-col gap-1 p-4 rounded-lg border text-muted-foreground">
                  <span className="font-semibold"><T en={copy.en} ms={copy.ms} /></span>
                  <span className="text-sm"><T en="None yet" ms="Belum ada" /></span>
                </div>
              );
            })}
          </div>
        </section>

        {latest.length > 0 && (
          <section className="mt-10">
            <h2 className="text-xl font-bold mb-4"><T en="Most recently reported" ms="Laporan terkini" /></h2>
            <CheckIndexList items={latest} />
          </section>
        )}

        <section className="mt-10">
          <h2 className="text-xl font-bold mb-4"><T en="Guides" ms="Panduan" /></h2>
          <div className="space-y-3">
            {LANDING_PAGES.map((p) => (
              <Link
                key={p.slug}
                href={`/${p.slug}`}
                className="flex items-start gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors"
              >
                <div className="flex-1">
                  <p className="font-medium mb-1">{p.linkTitle}</p>
                  <p className="text-sm text-muted-foreground"><T en={p.linkDescription} ms={p.linkDescriptionMs} /></p>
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
