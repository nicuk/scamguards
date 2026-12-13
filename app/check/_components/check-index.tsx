import { cache } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import {
  checkIndexPath,
  fetchIndexableCheckPages,
  type CheckIndexPage,
  type IndexableCheckPage,
} from "@/lib/check-pages";
import { formatMonthYear, identifierHeadline } from "@/lib/check-page-seo";
import type { CheckType } from "@/lib/utils/check-url";

/** One read per render, shared by generateMetadata and the page. */
export const loadIndexableCheckPages = cache(() => fetchIndexableCheckPages());

export const TYPE_INDEX_COPY: Record<
  CheckType,
  { en: string; ms: string; title: string; description: string }
> = {
  phone: {
    en: "Reported phone numbers",
    ms: "Nombor telefon yang dilaporkan",
    title: "Reported Phone Numbers (Nombor Telefon Dilaporkan) | ScamGuards",
    description:
      "Semua nombor telefon yang ada laporan aktif di ScamGuards, terkini dahulu. Every phone number with an active report, newest first. User-submitted, not individually verified.",
  },
  account: {
    en: "Reported bank accounts",
    ms: "Akaun bank yang dilaporkan",
    title: "Reported Bank Accounts (Akaun Bank Dilaporkan) | ScamGuards",
    description:
      "Semua akaun bank yang ada laporan aktif di ScamGuards, terkini dahulu. Every bank account with an active report, newest first. User-submitted, not individually verified.",
  },
  email: {
    en: "Reported email addresses",
    ms: "Alamat e-mel yang dilaporkan",
    title: "Reported Email Addresses (E-mel Dilaporkan) | ScamGuards",
    description:
      "Semua alamat e-mel yang ada laporan aktif di ScamGuards, terkini dahulu. Every email address with an active report, newest first. User-submitted, not individually verified.",
  },
};

export function IndexDisclaimer() {
  return (
    <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground space-y-2">
      <p lang="ms-MY">
        Senarai ini memaut ke setiap halaman semakan yang ada sekurang-kurangnya satu
        laporan aktif. Laporan dihantar oleh pengguna dan tidak disahkan satu per satu;
        ia bukan senarai scammer yang disahkan.
      </p>
      <p>
        This index links to every check page with at least one active report. Reports
        are user-submitted and not individually verified; this is not a list of
        confirmed scammers. Think a report is wrong?{" "}
        <Link href="/dispute" className="underline hover:text-primary">
          File a dispute
        </Link>
        .
      </p>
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
              Last report {formatMonthYear(item.lastModified.toISOString(), "en")}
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
    <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pages">
      {page.pageNumber > 1 ? (
        <Link
          href={checkIndexPath(page.type, page.pageNumber - 1)}
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" /> Newer
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">
        Page {page.pageNumber} of {page.totalPages}
      </span>
      {page.pageNumber < page.totalPages ? (
        <Link
          href={checkIndexPath(page.type, page.pageNumber + 1)}
          className="inline-flex items-center gap-1 text-primary hover:underline"
        >
          Older <ArrowRight className="h-4 w-4" />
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
