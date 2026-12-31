import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { notFound } from "next/navigation";
import { FileText, ListOrdered, Search } from "lucide-react";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import { FOCUS_RING, LeaderboardList } from "@/components/leaderboard/leaderboard-list";
import { TrendsSection } from "@/components/leaderboard/trends-section";
import { SITE_NAME, SITE_URL, SHARE_IMAGES } from "@/lib/seo-config";
import {
  LEADERBOARD_TYPES,
  LEADERBOARD_WINDOWS,
  TYPE_FILTER_LABELS,
  TYPE_FILTER_LABELS_MS,
  WINDOW_DAYS,
  WINDOW_LABELS,
  allLeaderboardFilters,
  buildLeaderboardJsonLd,
  isDefaultView,
  leaderboardMeta,
  leaderboardPath,
  leaderboardSegments,
  parseLeaderboardSegments,
  type LeaderboardFilters,
} from "@/lib/leaderboard";
import { getMostReported, getScamTrends } from "@/lib/leaderboard-data";
import { jsonLdScript } from "@/lib/json-ld";

// Every view is a static page. The page itself is rebuilt at most every 5
// minutes: the sponsor board on it caches for 300 s (lib/sponsors.ts), and
// Next uses the shortest cache on a page, so this says 300 to match what the
// build actually does. The list and trend data underneath are cached for the
// same 300 s (LEADERBOARD_REVALIDATE_SECONDS; an empty list is re-read and
// kept for 60 s, see lib/leaderboard-data.ts) and cleared whenever a moderator
// changes a report, a dispute or a removal (refreshLeaderboard in the admin
// routes).
export const revalidate = 300;
// NOT dynamicParams = false: on Next 14.2 a revalidateTag on such a route
// turns every view into a 404 until the next deploy (reproduced with
// next build && next start). Unknown filter segments still 404 through
// notFound() in resolve().
//
// A failed read never throws (lib/leaderboard-data.ts explains why and
// how): while cached rows exist the page keeps rendering them, and when
// there are none this page shows its own "could not be loaded" notice and
// is kept for only RETRY_AFTER_FAILURE_SECONDS.

interface Params {
  filters?: string[];
}

export function generateStaticParams(): Params[] {
  return allLeaderboardFilters().map((f) => ({ filters: leaderboardSegments(f) }));
}

function resolve(params: Params): LeaderboardFilters {
  const filters = parseLeaderboardSegments(params.filters);
  if (!filters) notFound();
  return filters;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const filters = parseLeaderboardSegments((await params).filters);
  if (!filters) return { title: `Not Found | ${SITE_NAME}`, robots: { index: false, follow: false } };

  const { title, description } = leaderboardMeta(filters);
  // Filtered views are for visitors; search engines get the one list page.
  // noindex, not a canonical to the main list: Google treated that canonical as
  // a hint and indexed filtered views anyway. Each names itself as canonical,
  // so the two signals do not contradict each other.
  const url = `${SITE_URL}${leaderboardPath(filters)}`;
  return {
    title,
    description,
    keywords: [
      "senarai scammer",
      "senarai scammer malaysia",
      "most reported scammer malaysia",
      "scammer list malaysia",
      "senarai nombor scammer",
    ],
    alternates: { canonical: url },
    ...(isDefaultView(filters) ? {} : { robots: { index: false, follow: true } }),
    openGraph: { images: SHARE_IMAGES, title, description, url, type: "website", siteName: SITE_NAME },
    twitter: { card: "summary_large_image", title, description },
  };
}

function FilterLink({
  filters,
  current,
  children,
}: {
  filters: LeaderboardFilters;
  current: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={leaderboardPath(filters)}
      aria-current={current ? "page" : undefined}
      className={`inline-flex h-9 items-center rounded-full border px-3 text-sm font-medium transition-colors ${
        current
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-background hover:bg-accent"
      } ${FOCUS_RING}`}
    >
      {children}
    </Link>
  );
}

export default async function MostReportedPage({ params }: { params: Promise<Params> }) {
  const filters = resolve(await params);
  const windowDays = WINDOW_DAYS[filters.window];
  const trendDays = windowDays ?? 30;

  const [list, trends] = await Promise.all([getMostReported(filters), getScamTrends(trendDays)]);
  const entries = list.ok ? list.value : [];

  const { title, description } = leaderboardMeta(filters);
  const windowText = WINDOW_LABELS[filters.window].en.toLowerCase();
  const typeText = filters.type ? TYPE_FILTER_LABELS[filters.type].toLowerCase() : null;
  const typeTextMs = filters.type ? TYPE_FILTER_LABELS_MS[filters.type].toLowerCase() : null;
  const windowTextMs = WINDOW_LABELS[filters.window].ms.toLowerCase();
  const jsonLd = buildLeaderboardJsonLd(entries, filters, title.replace(/ \| ScamGuards$/, ""), description);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }} />

      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-muted-foreground">
        <Link href="/" className={`hover:text-primary ${FOCUS_RING}`}>
          <T en="Home" ms="Utama" />
        </Link>
        <span className="mx-2" aria-hidden="true">/</span>
        <span className="text-foreground"><T en="Most Reported" ms="Paling Banyak Dilaporkan" /></span>
      </nav>

      <header className="mb-8">
        <p className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-primary">
          <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
          <span lang="ms-MY">Senarai scammer dilaporkan pengguna</span>
        </p>
        <h1 className="mt-4 text-3xl font-bold tracking-tight md:text-4xl">
          Senarai Scammer Malaysia:{" "}
          <T
            en="Most Reported Numbers, Accounts and Emails"
            ms="Nombor, Akaun dan E-mel Paling Banyak Dilaporkan"
          />
        </h1>
        <T
          en={
            <p className="mt-3 text-lg text-muted-foreground">
              Phone numbers, bank accounts and emails reported on ScamGuards, ranked by how many
              separate sources named them, then by the most recent report. A source is a person who
              reported it here, or a public list or warning we copied it from. An entry appears{" "}
              <strong className="font-semibold text-foreground">automatically</strong> as soon as one
              user reports it, so it can rest on a single user report; each row shows how many separate
              sources named it. The reports are submitted by users or copied from public lists and
              published warnings, and are not individually verified
              by us. Being listed means someone reported it as a scam, not that its owner has been
              proven to be a scammer. Anyone named can dispute an entry; an upheld dispute, or a
              moderator removing it, takes it off this list.
            </p>
          }
          ms={
            <p className="mt-3 text-lg text-muted-foreground">
              Nombor telefon, akaun bank dan e-mel yang dilaporkan di ScamGuards, disusun mengikut
              bilangan sumber berasingan yang menamakannya, kemudian mengikut laporan terbaru. Sumber
              ialah orang yang melaporkannya di sini, atau senarai awam atau amaran yang kami salin.
              Entri dipaparkan{" "}
              <strong className="font-semibold text-foreground">secara automatik</strong> sebaik
              sahaja seorang pengguna melaporkannya, jadi satu entri boleh berdasarkan
              satu laporan pengguna sahaja; setiap baris menunjukkan bilangan sumber berasingan. Laporan dihantar
              oleh pengguna atau disalin daripada senarai awam dan amaran yang diterbitkan, dan tidak
              disahkan satu persatu oleh kami. Berada dalam senarai ini bermakna ada orang
              melaporkannya sebagai scam, bukan bukti bahawa pemiliknya scammer. Sesiapa yang
              dinamakan boleh membuat pertikaian; pertikaian yang diterima, atau keputusan moderator
              untuk mengeluarkannya, akan membuangnya daripada senarai ini.
            </p>
          }
        />
      </header>

      <nav aria-label="Tapis senarai / Filter the list" className="mb-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-full text-xs font-medium uppercase tracking-wide text-muted-foreground sm:w-auto sm:pr-1">
            <T en="Period" ms="Tempoh" />
          </span>
          {LEADERBOARD_WINDOWS.map((w) => (
            <FilterLink key={w} filters={{ ...filters, window: w }} current={filters.window === w}>
              <T {...WINDOW_LABELS[w]} />
            </FilterLink>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-full text-xs font-medium uppercase tracking-wide text-muted-foreground sm:w-auto sm:pr-1">
            <T en="Type" ms="Jenis" />
          </span>
          <FilterLink filters={{ ...filters, type: null }} current={filters.type === null}>
            <T en="All" ms="Semua" />
          </FilterLink>
          {LEADERBOARD_TYPES.map((t) => (
            <FilterLink key={t} filters={{ ...filters, type: t }} current={filters.type === t}>
              <T en={TYPE_FILTER_LABELS[t]} ms={TYPE_FILTER_LABELS_MS[t]} />
            </FilterLink>
          ))}
        </div>
      </nav>

      <section aria-labelledby="list-heading" className="mb-8">
        <h2 id="list-heading" className="mb-3 text-xl font-semibold">
          <T
            en={`Most reported${typeText ? ` ${typeText}` : ""}, ${windowText}`}
            ms={`${filters.type ? TYPE_FILTER_LABELS_MS[filters.type] : "Paling banyak dilaporkan"}${typeTextMs ? " paling banyak dilaporkan" : ""}, ${windowTextMs}`}
          />
        </h2>
        {!list.ok ? (
          <div className="rounded-lg border bg-muted/30 p-5 text-sm">
            <p className="font-medium"><T en="The list could not be loaded right now." ms="Senarai tidak dapat dimuatkan sekarang." /></p>
            <p className="mt-1 text-muted-foreground">
              <T en="Please try again later. You can still" ms="Sila cuba lagi kemudian. Anda masih boleh" />{" "}
              <Link href="/search" className={`underline hover:text-primary ${FOCUS_RING}`}>
                <T en="check a number or account" ms="menyemak nombor atau akaun" />
              </Link>
              .
            </p>
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-lg border bg-muted/30 p-5 text-sm">
            <p className="font-medium">
              <T
                en={`No ${typeText ?? "numbers, accounts or emails"} have been reported${
                  filters.window === "all-time" ? "" : ` in the ${windowText}`
                } yet.`}
                ms={`Belum ada ${typeTextMs ?? "nombor, akaun atau e-mel"} dilaporkan${
                  filters.window === "all-time" ? "" : ` dalam ${windowTextMs}`
                }.`}
              />
            </p>
            <p className="mt-1 text-muted-foreground">
              <T en="An entry appears by itself as soon as one user reports it. If you were targeted, your report helps others spot it." ms="Entri muncul dengan sendirinya sebaik sahaja seorang pengguna melaporkannya. Jika anda menjadi sasaran, laporan anda membantu orang lain mengenalinya." />
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/submit"
                className={`inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90 ${FOCUS_RING}`}
              >
                <FileText className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                <span><T en="Report a scam" ms="Lapor scam" /></span>
              </Link>
              {!isDefaultView(filters) && (
                <Link
                  href="/most-reported"
                  className={`inline-flex h-10 items-center rounded-md border bg-background px-5 text-sm font-medium hover:bg-accent ${FOCUS_RING}`}
                >
                  <T en="See the full list" ms="Lihat senarai penuh" />
                </Link>
              )}
            </div>
          </div>
        ) : (
          <LeaderboardList entries={entries} labelledBy="list-heading" />
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          <T en="ScamGuards reports are submitted by users or copied from public lists and published warnings, not individually verified, and not legal proof of fraud. Each entry links to its own page with the reports behind it." ms="Laporan ScamGuards dihantar oleh pengguna atau disalin daripada senarai awam dan amaran yang diterbitkan, tidak disahkan satu persatu, dan bukan bukti undang-undang. Setiap entri ada halaman sendiri dengan laporan di sebaliknya." />
        </p>
      </section>

      <SponsoredProjectsSection placement="inline" className="mb-10" />

      <TrendsSection trends={trends} windowDays={trendDays} />

      <section aria-labelledby="how-heading" className="mb-8 rounded-xl border bg-muted/30 p-5">
        <h2 id="how-heading" className="mb-2 text-lg font-semibold">
          <T en="How this list works, and how to disagree with an entry" ms="Cara senarai ini berfungsi, dan cara mempertikaikan entri" />
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>
            <T en="Entries are ranked by the number of separate sources, then by the most recent report. Several reports from the same source count once, and one report is enough for an entry to appear." ms="Entri disusun mengikut bilangan sumber berasingan, kemudian mengikut laporan terbaru. Beberapa laporan daripada sumber yang sama dikira sekali, dan satu laporan sudah cukup untuk satu entri muncul." />
          </li>
          <li>
            <T en="Entries appear automatically: no one checks an entry before it is shown, and the reports behind it are not individually verified. “With evidence” counts reports with a file the reporter attached; we do not vouch for the file." ms="Entri muncul secara automatik: tiada siapa menyemaknya sebelum ia dipaparkan, dan laporan di sebaliknya tidak disahkan satu persatu. “Ada bukti” mengira laporan yang dilampirkan fail oleh pelapor; kami tidak menjamin kesahihan fail itu." />
          </li>
          <li>
            <T en="Only published reports count. New reports reach this list within about five minutes; a moderator’s decision takes effect when the page next rebuilds, usually within minutes." ms="Hanya laporan yang diterbitkan dikira. Laporan baru masuk ke senarai ini dalam kira-kira lima minit; keputusan moderator berkuat kuasa apabila halaman ini dikemas kini semula, biasanya dalam beberapa minit." />
          </li>
          <li>
            <T en="If you own a number, account or email on this list and the reports are wrong, submit a dispute. A moderator reviews it, and an upheld dispute takes the entry off this list. A moderator can also remove an entry that does not hold up, and it then stays off." ms="Jika nombor, akaun atau e-mel dalam senarai ini milik anda dan laporannya salah, hantar pertikaian. Moderator akan menyemaknya, dan pertikaian yang diterima akan membuang entri itu daripada senarai. Moderator juga boleh membuang entri yang tidak berasas, dan ia tidak akan dimasukkan semula." />
          </li>
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/dispute"
            className={`inline-flex h-10 items-center rounded-md border bg-background px-5 text-sm font-medium hover:bg-accent ${FOCUS_RING}`}
          >
            <T en="Dispute an entry" ms="Pertikaikan entri" />
          </Link>
          <Link
            href="/how-it-works"
            className={`inline-flex h-10 items-center rounded-md border bg-background px-5 text-sm font-medium hover:bg-accent ${FOCUS_RING}`}
          >
            <T en="How ScamGuards works" ms="Cara ScamGuards berfungsi" />
          </Link>
          <Link
            href="/search"
            className={`inline-flex h-10 items-center gap-2 rounded-md border bg-background px-5 text-sm font-medium hover:bg-accent ${FOCUS_RING}`}
          >
            <Search className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            <span><T en="Check a number" ms="Semak nombor" /></span>
          </Link>
        </div>
      </section>
    </div>
  );
}
