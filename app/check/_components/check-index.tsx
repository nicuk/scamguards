import { cache } from "react";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  CHECK_PAGE_LIMIT,
  checkIndexPath,
  fetchIndexableCheckPages,
  type CheckIndexPage,
  type IndexableCheckPage,
} from "@/lib/check-pages";
import { formatMonthYear, identifierHeadline } from "@/lib/check-page-seo";
import { keepCheckPageShortLived } from "@/lib/check-page-cache";
import type { CheckType } from "@/lib/utils/check-url";

/**
 * One read per render, shared by generateMetadata and the page. A failed read
 * (null) keeps the page short-lived, so the next request reads again instead
 * of serving "could not be loaded" for the whole revalidate window.
 */
export const loadIndexableCheckPages = cache(async () => {
  const pages = await fetchIndexableCheckPages();
  if (pages === null) await keepCheckPageShortLived("a failed check index read");
  return pages;
});

export const TYPE_INDEX_COPY: Record<
  CheckType,
  { en: string; ms: string; title: string; description: string }
> = {
  phone: {
    en: "Reported phone numbers",
    ms: "Nombor telefon yang dilaporkan",
    title: "Reported Phone Numbers (Nombor Dilaporkan) | ScamGuards",
    description:
      "Nombor telefon yang ada laporan aktif di ScamGuards, terkini dahulu. Phone numbers with an active report, most recently reported first. Not individually verified.",
  },
  account: {
    en: "Reported bank accounts",
    ms: "Akaun bank yang dilaporkan",
    title: "Reported Bank Accounts (Akaun Bank Dilaporkan) | ScamGuards",
    description:
      "Akaun bank yang ada laporan aktif di ScamGuards, terkini dahulu. Bank accounts with an active report, most recently reported first. Not individually verified.",
  },
  email: {
    en: "Reported email addresses",
    ms: "Alamat e-mel yang dilaporkan",
    title: "Reported Email Addresses (E-mel Dilaporkan) | ScamGuards",
    description:
      "Alamat e-mel yang ada laporan aktif di ScamGuards, terkini dahulu. Email addresses with an active report, most recently reported first. Not individually verified.",
  },
};

const CHECK_PAGE_LIMIT_TEXT = CHECK_PAGE_LIMIT.toLocaleString("en-MY");

export function IndexDisclaimer() {
  return (
    <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
      <T
        ms={
          <p lang="ms-MY">
            Senarai ini memaut ke halaman semakan yang ada sekurang-kurangnya satu laporan
            aktif, sehingga {CHECK_PAGE_LIMIT_TEXT} yang terkini dilaporkan. Halaman yang
            pertikaiannya diterima moderator, atau yang dikeluarkan moderator daripada senarai
            paling banyak dilaporkan, tidak disenaraikan. Laporan dihantar oleh
            pengguna atau disalin daripada senarai awam dan amaran yang diterbitkan, dan tidak disahkan satu per satu; ia bukan senarai scammer yang disahkan. Rasa laporan itu salah?{" "}
            <Link href="/dispute" className="underline hover:text-primary">
              Hantar pertikaian
            </Link>
            .
          </p>
        }
        en={
          <p>
            This index links to check pages with at least one active report, up to the{" "}
            {CHECK_PAGE_LIMIT_TEXT} most recently reported. Pages where a moderator upheld a
            dispute, or that a moderator took off the most-reported list, are not listed. Reports are user-submitted or copied from public lists and published warnings, and not individually
            verified; this is not a list of confirmed scammers. Think a report is wrong?{" "}
            <Link href="/dispute" className="underline hover:text-primary">
              File a dispute
            </Link>
            .
          </p>
        }
      />
    </div>
  );
}

export function CheckIndexList({ items }: { items: IndexableCheckPage[] }) {
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((item) => (
        <li key={item.path}>
          <Link
            href={item.path}
            className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-muted/50 transition-colors"
          >
            <span className="font-medium break-all">
              {identifierHeadline(item.type, item.canonical)}
            </span>
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              <T
                en={`Last report ${formatMonthYear(item.lastModified.toISOString(), "en")}`}
                ms={`Laporan terakhir ${formatMonthYear(item.lastModified.toISOString(), "ms")}`}
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function CheckIndexPager({ page }: { page: CheckIndexPage }) {
  if (page.totalPages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Halaman / Pages">
      {page.pageNumber > 1 ? (
        <Link
          href={checkIndexPath(page.type, page.pageNumber - 1)}
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> <T en="Newer" ms="Lebih baru" />
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">
        <T
          en={`Page ${page.pageNumber} of ${page.totalPages}`}
          ms={`Halaman ${page.pageNumber} daripada ${page.totalPages}`}
        />
      </span>
      {page.pageNumber < page.totalPages ? (
        <Link
          href={checkIndexPath(page.type, page.pageNumber + 1)}
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          <T en="Older" ms="Lebih lama" /> <ArrowRight className="h-4 w-4" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Every page number, so the deepest index page is still one click away. */
export function CheckIndexPageLinks({ page }: { page: CheckIndexPage }) {
  if (page.totalPages <= 1) return null;
  return (
    <p className="mt-4 flex flex-wrap gap-2 text-sm">
      {Array.from({ length: page.totalPages }, (_, i) => i + 1).map((n) =>
        n === page.pageNumber ? (
          <span key={n} className="px-2 py-1 rounded bg-muted font-semibold">
            {n}
          </span>
        ) : (
          <Link
            key={n}
            href={checkIndexPath(page.type, n)}
            className="px-2 py-1 rounded border hover:bg-muted/50"
          >
            {n}
          </Link>
        )
      )}
    </p>
  );
}
