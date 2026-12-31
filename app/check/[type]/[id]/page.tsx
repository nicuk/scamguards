import { cache, type ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { T } from "@/components/i18n/t";
import { LocaleLink } from "@/components/i18n/locale-link";
import { notFound, permanentRedirect } from "next/navigation";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  FileText,
  Paperclip,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { checkPageRobots, loadCheckAggregate, type CheckAggregate } from "@/lib/check-page-data";
import { SITE_URL, SITE_NAME, generateFAQSchema } from "@/lib/seo-config";
import { buildReportPrefillPath } from "@/lib/report-prefill";
import { heatLabel } from "@/lib/trust";
import {
  buildCheckPath,
  canonicalizeIdentifier,
  checkTypeLabel,
  checkTypeToDataType,
  formatIdentifierDisplay,
  isCheckType,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";
import { jsonLdScript } from "@/lib/json-ld";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import {
  checkPageDescription,
  checkPageFaqs,
  checkPageQuestion,
  checkPageSummary,
  checkPageTitle,
  checkShareTitle,
  identifierAlternateForms,
  identifierHeadline,
  publicScamTypes,
  type CheckPageFacts,
} from "@/lib/check-page-seo";
import { CHECK_INDEX_LINKS, CHECK_INDEX_LINKS_MS, guidePathForScamTypeKey } from "@/lib/internal-links";
import { ShareControl } from "@/components/leaderboard/share-control";
import { AgreedNameLine } from "@/components/leaderboard/agreed-name";
import { getLeaderboardCount } from "@/lib/leaderboard-data";
import { copiedKind, publicListSource, warningUrl } from "@/lib/report-origin";

// Rendered on first request, then cached for at most 5 minutes (ISR).
// Moderator changes clear the cache at once (refreshAllCheckPages in the
// admin routes). Shapes that can never be a phone, email or account are
// answered 404 by middleware.ts before this renders, so they are never
// cached. Pinned by lib/__tests__/check-page-routes.test.ts.
export const revalidate = 300;

// No page is built ahead of time. Listing this function, even empty, is what
// marks the route as cacheable rather than rendered per request. NOT
// dynamicParams = false (on Next 14.2 a revalidation then 404s the route).
export function generateStaticParams(): { type: string; id: string }[] {
  return [];
}

/** Wording for a page made only of copied entries (lib/report-origin.ts). */
const COPIED_COPY = {
  list: {
    badge: { en: "On a public list", ms: "Dalam senarai awam" },
    why: { en: "appeared on a public list", ms: "ada dalam satu senarai awam" },
    count: { en: "List entries", ms: "Entri senarai" },
    date: { en: "Added", ms: "Ditambah" },
    heading: { en: "What the list says", ms: "Apa kata senarai itu" },
  },
  warning: {
    badge: { en: "In a published warning", ms: "Dalam amaran yang diterbitkan" },
    why: { en: "was named in a published warning", ms: "dinamakan dalam satu amaran yang diterbitkan" },
    count: { en: "Warnings", ms: "Amaran" },
    date: { en: "Warning published", ms: "Amaran diterbitkan" },
    heading: { en: "What the warning says", ms: "Apa kata amaran itu" },
  },
  both: {
    badge: { en: "On public lists", ms: "Dalam senarai awam" },
    why: {
      en: "appeared on a public list and in a published warning",
      ms: "ada dalam satu senarai awam dan satu amaran yang diterbitkan",
    },
    count: { en: "Entries", ms: "Entri" },
    date: { en: "First listed", ms: "Mula disenaraikan" },
    heading: { en: "What they say", ms: "Apa kata mereka" },
  },
} as const;

interface CheckPageParams {
  type: string;
  id: string;
}

// One load shared by generateMetadata and the page. Throws when the
// database cannot be read, so a failed read is never cached as a 404
// (lib/check-page-data.ts).
const loadAggregate = cache(loadCheckAggregate);

function factsFor(
  type: CheckType,
  canonical: string,
  aggregate: CheckAggregate
): CheckPageFacts {
  const sources = aggregate.reports.map((r) => publicListSource(r.description));
  return {
    type,
    canonical,
    totalReports: aggregate.totalReports,
    distinctSources: aggregate.distinctSources,
    sourcesKnown: aggregate.sourcesKnown,
    scamTypes: aggregate.reports.map((r) => r.scam_type ?? ""),
    platforms: aggregate.reports.map((r) => r.platform),
    firstReported: aggregate.earliest,
    lastReported: aggregate.latest,
    disputeUpheld: aggregate.disputeUpheld,
    listSources: Array.from(new Set(sources.filter((s): s is string => s !== null))),
    fromListsOnly: sources.length > 0 && sources.every((s) => s !== null),
  };
}

function parseAndValidate(params: CheckPageParams):
  | { ok: true; type: CheckType; canonical: string; rawId: string }
  | { ok: false } {
  const { type, id } = params;
  if (!isCheckType(type)) return { ok: false };
  const canonical = canonicalizeIdentifier(type, id);
  if (!isValidCanonicalIdentifier(type, canonical)) return { ok: false };
  return { ok: true, type, canonical, rawId: id };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<CheckPageParams>;
}): Promise<Metadata> {
  const resolved = await params;
  const parsed = parseAndValidate(resolved);
  if (!parsed.ok) {
    return {
      title: `Not Found | ${SITE_NAME}`,
      robots: { index: false, follow: false },
    };
  }

  const { type, canonical } = parsed;
  const url = `${SITE_URL}${buildCheckPath(type, canonical)}`;
  const aggregate = await loadAggregate(type, canonical);

  // No active report: the page 404s, and must never be indexed
  if (!aggregate) {
    return {
      title: `Not Found | ${SITE_NAME}`,
      robots: { index: false, follow: false },
    };
  }

  const title = checkPageTitle(type, canonical);
  // what a shared link shows: neutral, never the "… Scammer?" SEO title
  const shareTitle = checkShareTitle(type, canonical);
  const description = checkPageDescription(factsFor(type, canonical, aggregate));
  const robots = checkPageRobots(aggregate);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: shareTitle,
      description,
      url,
      type: "article",
      siteName: SITE_NAME,
      locale: "ms_MY",
      alternateLocale: "en_MY",
      modifiedTime: aggregate.latest,
    },
    twitter: { card: "summary_large_image", title: shareTitle, description },
    // A moderator upheld a dispute on one of its reports, or took it off the
    // most-reported list: keep it reachable for whoever has the link, out of
    // search results (checkPageRobots)
    ...(robots ? { robots } : {}),
  };
}

export default async function CheckPage({
  params,
}: {
  params: Promise<CheckPageParams>;
}) {
  const resolved = await params;
  const parsed = parseAndValidate(resolved);
  if (!parsed.ok) notFound();

  const { type, canonical, rawId } = parsed;

  // 308 redirect any non-canonical URL variant to the canonical form.
  // Next.js auto-decodes the dynamic segment, so we compare canonical to the
  // decoded rawId (not its encoded form) to avoid redirect loops on emails.
  let decodedRawId = rawId;
  try {
    decodedRawId = decodeURIComponent(rawId);
  } catch {
    /* keep rawId as-is */
  }
  if (decodedRawId !== canonical) {
    permanentRedirect(buildCheckPath(type, canonical));
  }

  const aggregate = await loadAggregate(type, canonical);
  if (!aggregate) notFound();
  // the count the public list shows (014), so a shared count matches it;
  // the page's own count when the identifier is not on the list
  const shareCount = (await getLeaderboardCount(type, canonical)) ?? aggregate.distinctSources;

  const display = formatIdentifierDisplay(type, canonical);
  const label = checkTypeLabel(type);
  const labelMs = checkTypeLabel(type, "ms");
  const pageUrl = `${SITE_URL}${buildCheckPath(type, canonical)}`;
  const facts = factsFor(type, canonical, aggregate);
  const copied = facts.fromListsOnly ? COPIED_COPY[copiedKind(facts.listSources ?? []) ?? "list"] : null;
  const alternateForms = identifierAlternateForms(type, canonical);
  const faqs = checkPageFaqs(facts);
  const reportedTypes = publicScamTypes(facts.scamTypes);
  const guideLinks = reportedTypes
    .map((key) => ({ key, href: guidePathForScamTypeKey(key) }))
    .filter((g): g is { key: string; href: string } => g.href !== null);
  const indexLink = CHECK_INDEX_LINKS[type];

  const heatColors: Record<string, string> = {
    CRITICAL: "bg-red-500/10 text-red-700 border-red-500/30",
    HIGH: "bg-orange-500/10 text-orange-700 border-orange-500/30",
    MEDIUM: "bg-yellow-500/10 text-yellow-700 border-yellow-500/30",
    LOW: "bg-blue-500/10 text-blue-700 border-blue-500/30",
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          {
            "@type": "ListItem",
            position: 2,
            name: indexLink.title,
            item: `${SITE_URL}${indexLink.href}`,
          },
          { "@type": "ListItem", position: 3, name: display, item: pageUrl },
        ],
      },
      {
        "@type": "WebPage",
        "@id": `${pageUrl}/#webpage`,
        url: pageUrl,
        name: checkPageQuestion(type, canonical, "ms"),
        alternateName: checkPageQuestion(type, canonical, "en"),
        description: checkPageDescription(facts),
        inLanguage: ["ms-MY", "en-MY"],
        datePublished: aggregate.earliest,
        dateModified: aggregate.latest,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@type": "Thing", name: `${label}: ${display}` },
      },
      generateFAQSchema(faqs.map(({ question, answer }) => ({ question, answer }))),
    ],
  };

  return (
    <div className="container mx-auto px-4 py-12 max-w-3xl">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />

      <nav className="mb-6 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-primary">
          <T en="Home" ms="Utama" />
        </Link>
        <span className="mx-2">/</span>
        <Link href={indexLink.href} className="hover:text-primary">
          <T en={indexLink.title} ms={CHECK_INDEX_LINKS_MS[type].title} />
        </Link>
        <span className="mx-2">/</span>
        <span className="text-foreground">{display}</span>
      </nav>

      <header className="mb-8">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold uppercase tracking-wide ${heatColors[aggregate.heatLevel]}`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <T
            {...(copied?.badge ?? {
              en: heatLabel(aggregate.heatLevel),
              ms: heatLabel(aggregate.heatLevel, "ms"),
            })}
          />
        </div>
        <h1 className="mt-4 text-3xl md:text-4xl font-bold tracking-tight break-words">
          <span lang="ms-MY">{checkPageQuestion(type, canonical, "ms")}</span>
          <span className="block mt-1 text-2xl md:text-3xl font-semibold text-muted-foreground">
            {checkPageQuestion(type, canonical, "en")}
          </span>
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          <T
            en={
              copied
                ? `This ${label.toLowerCase()} is on ScamGuards because it ${copied.why.en}. No user report about it is published here yet.`
                : aggregate.totalReports === 1
                ? `This ${label.toLowerCase()} has been reported once in the ScamGuards Malaysia community database.`
                : aggregate.distinctSources >= 2
                ? `This ${label.toLowerCase()} has been reported ${aggregate.totalReports} times by ${aggregate.distinctSources} separate reporters in the ScamGuards Malaysia community database.`
                : `This ${label.toLowerCase()} has been reported ${aggregate.totalReports} times in the ScamGuards Malaysia community database${aggregate.sourcesKnown ? ", not yet by more than one reporter" : ""}.`
            }
            ms={
              copied
                ? `${labelMs} ini berada di ScamGuards kerana ia ${copied.why.ms}. Belum ada laporan pengguna tentangnya diterbitkan di sini.`
                : aggregate.distinctSources >= 2
                ? `${labelMs} ini telah dilaporkan ${aggregate.totalReports} kali oleh ${aggregate.distinctSources} pelapor berasingan dalam pangkalan data komuniti ScamGuards Malaysia.`
                : `${labelMs} ini telah dilaporkan ${aggregate.totalReports} kali dalam pangkalan data komuniti ScamGuards Malaysia${aggregate.totalReports > 1 && aggregate.sourcesKnown ? ", belum oleh lebih daripada seorang pelapor" : ""}.`
            }
          />
        </p>
        {/* The name two or more separate reporters gave, with its qualifier,
            after the facts rather than under the heading's question. Null
            after an upheld dispute or a moderator removal
            (loadCheckAggregate). Never in the title, the description or the
            JSON-LD. */}
        <AgreedNameLine name={aggregate.agreedName} size="lg" className="mt-3" />
        {alternateForms.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            <T en="Also written as" ms="Juga ditulis sebagai" /> {alternateForms.join(", ")}.
          </p>
        )}
        {/* No share button once a dispute was upheld or a moderator took it
            off the list (the same rule that makes the page noindex). */}
        {!checkPageRobots(aggregate) && (
          <div className="mt-3">
            <ShareControl
              checkType={type}
              canonical={canonical}
              display={display}
              distinctSources={shareCount}
              name={aggregate.agreedName}
              surface="check_page"
              align="start"
              labelAlways
              className="-ml-2.5 inline-block"
            />
          </div>
        )}
      </header>

      <section className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
        <Stat label={<T {...(copied?.count ?? { en: "Reports", ms: "Laporan" })} />} value={aggregate.totalReports} />
        {!copied && (
          <Stat label={<T en="Separate reporters" ms="Pelapor berasingan" />} value={aggregate.distinctSources} />
        )}
        <Stat label={<T en="With evidence" ms="Ada bukti" />} value={aggregate.evidenceCount} />
        <Stat label={<T en="Verified by moderator" ms="Disahkan moderator" />} value={aggregate.moderatorVerifiedCount} />
        <Stat label={<T en="Dispute upheld by moderator" ms="Pertikaian diterima moderator" />} value={aggregate.disputedCount} />
        <Stat
          label={<T {...(copied?.date ?? { en: "First Reported", ms: "Laporan pertama" })} />}
          value={
            <T
              en={monthYear(aggregate.earliest, "en-MY")}
              ms={monthYear(aggregate.earliest, "ms-MY")}
            />
          }
        />
      </section>

      <section className="mb-8 rounded-xl border p-5">
        <h2 className="text-lg font-semibold mb-3"><T en="Summary" ms="Ringkasan" /></h2>
        <p className="text-sm leading-relaxed mb-3" lang="ms-MY">
          {checkPageSummary(facts, "ms")}
        </p>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {checkPageSummary(facts, "en")}
        </p>
      </section>

      {aggregate.scamTypes.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold mb-3"><T en="Reported Scam Types" ms="Jenis Scam Dilaporkan" /></h2>
          <div className="flex flex-wrap gap-2">
            {aggregate.scamTypes.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted text-sm"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <T en={scamTypeShortLabel(s, "en")} ms={scamTypeShortLabel(s, "ms")} />
              </span>
            ))}
          </div>
          {guideLinks.length > 0 && (
            <ul className="mt-4 space-y-2">
              {guideLinks.map((g) => (
                <li key={g.key}>
                  <LocaleLink
                    href={g.href}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                  >
                    <T
                      en={`How a ${scamTypeShortLabel(g.key, "en").toLowerCase()} works and what to do`}
                      ms={`${scamTypeShortLabel(g.key, "ms")}: cara ia berlaku dan apa perlu dibuat`}
                    />
                    <ArrowRight className="h-3.5 w-3.5" />
                  </LocaleLink>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">
          <T {...(copied?.heading ?? { en: "Recent Reports", ms: "Laporan Terkini" })} />
        </h2>
        <div className="space-y-3">
          {aggregate.reports.slice(0, 5).map((r) => (
            <article
              key={r.id}
              className="p-4 rounded-lg border bg-card text-card-foreground"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">
                  <T
                    en={r.scam_type ? scamTypeShortLabel(r.scam_type, "en") : "Scam report"}
                    ms={r.scam_type ? scamTypeShortLabel(r.scam_type, "ms") : "Laporan scam"}
                  />
                </span>
                <time className="text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleDateString("en-MY")}
                </time>
              </div>
              {r.description && (
                <p className="text-sm text-muted-foreground line-clamp-3 [overflow-wrap:anywhere]">
                  {r.description}
                </p>
              )}
              {warningUrl(r.description) && (
                <a
                  href={warningUrl(r.description) as string}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  className="mt-2 inline-block text-xs font-medium text-primary hover:underline"
                >
                  <T en="Read the original warning" ms="Baca amaran asal" /> ({publicListSource(r.description)})
                </a>
              )}
              {(r.evidence_url || r.is_verified) && (
                <div className="mt-2 flex flex-wrap gap-3">
                  {r.evidence_url && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Paperclip className="h-3 w-3" />
                      <T en="Evidence attached" ms="Bukti dilampirkan" />
                    </span>
                  )}
                  {r.is_verified && (
                    <span className="inline-flex items-center gap-1 text-xs text-green-700">
                      <ShieldCheck className="h-3 w-3" />
                      <T en="Verified by moderator" ms="Disahkan moderator" />
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {aggregate.related.length > 0 && (
        <section className="mb-10">
          <h2 className="text-lg font-semibold mb-1">
            <T en="Named in the same report" ms="Disebut dalam laporan yang sama" />
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">
            <T en="The same report named these too. That does not prove they belong to one person." ms="Laporan yang sama turut menamakan ini. Itu tidak membuktikan semuanya milik orang yang sama." />
          </p>
          <ul className="space-y-2">
            {aggregate.related.map((r) => (
              <li key={`${r.type}:${r.canonical}`}>
                <Link
                  href={buildCheckPath(r.type, r.canonical)}
                  className="inline-flex min-h-[44px] items-center gap-2 break-all text-sm font-medium text-primary hover:underline"
                >
                  <T en={checkTypeLabel(r.type)} ms={checkTypeLabel(r.type, "ms")} />: {identifierHeadline(r.type, r.canonical)}
                  <ArrowRight className="h-3.5 w-3.5 flex-shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border bg-muted/30 p-5 mb-8">
        <h2 className="text-lg font-semibold mb-2">
          <T
            en={`Have you been contacted by this ${label.toLowerCase()}?`}
            ms={`Pernah dihubungi oleh ${labelMs.toLowerCase()} ini?`}
          />
        </h2>
        <p className="text-sm text-muted-foreground mb-4">
          <T
            en="Add your report to help warn others. Takes 2 minutes, no sign-up. For urgent help, call the National Scam Response Centre at"
            ms="Tambah laporan anda untuk memberi amaran kepada orang lain. Ambil masa 2 minit, tanpa daftar. Untuk bantuan segera, hubungi Pusat Respons Scam Kebangsaan (NSRC) di"
          />{" "}
          <strong>997</strong>.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href={buildReportPrefillPath(type, canonical)}
            rel="nofollow"
            className="inline-flex items-center gap-2 h-10 px-5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <FileText className="h-4 w-4 flex-shrink-0" />
            <span><T en="This happened to me too" ms="Saya pun kena" /></span>
          </Link>
          <Link
            href="/search"
            className="inline-flex items-center gap-2 h-10 px-5 rounded-md border bg-background hover:bg-accent text-sm font-medium"
          >
            <Search className="h-4 w-4 flex-shrink-0" />
            <span><T en="Check another" ms="Semak yang lain" /></span>
          </Link>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3"><T en="Questions" ms="Soalan lazim" /></h2>
        <div className="space-y-3">
          {faqs.map((faq) => (
            <div key={faq.question} className="rounded-lg border p-4" lang={faq.lang === "ms" ? "ms-MY" : "en-MY"}>
              <h3 className="font-semibold mb-1">{faq.question}</h3>
              <p className="text-sm text-muted-foreground">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>

      <SponsoredProjectsSection placement="inline" className="mb-8" />

      <section className="mb-8">
        <h2 className="text-lg font-semibold mb-3"><T en="More checks" ms="Semakan lain" /></h2>
        <ul className="space-y-2 text-sm">
          {type === "phone" && (
            <li>
              <Link href="/nombor-tidak-dikenali" className="text-primary hover:underline" lang="ms-MY">
                Siapa call saya? Semak nombor tidak dikenali
              </Link>
            </li>
          )}
          <li>
            <Link href="/semak-akaun-bank-scammer" className="text-primary hover:underline" lang="ms-MY">
              Semak akaun bank scammer dan akaun keldai
            </Link>
          </li>
          <li>
            <Link href={indexLink.href} className="text-primary hover:underline">
              <T en={indexLink.title} ms={CHECK_INDEX_LINKS_MS[type].title} />
            </Link>
          </li>
        </ul>
      </section>

      <p className="text-xs text-muted-foreground">
        <T en="Disagree with a report?" ms="Tidak setuju dengan laporan?" />{" "}
        <Link href="/dispute" className="underline hover:text-primary">
          <T en="Submit a dispute" ms="Hantar pertikaian" />
        </Link>
        .{" "}
        <T en="ScamGuards reports are community-sourced and not legal proof of fraud." ms="Laporan ScamGuards datang daripada komuniti dan bukan bukti undang-undang." />
      </p>

      <div className="mt-8">
        <Link
          href="/search"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4 flex-shrink-0" />
          <span><T en="Back to search" ms="Kembali ke semakan" /></span>
        </Link>
      </div>
    </div>
  );
}

function monthYear(iso: string, locale: string): string {
  return new Date(iso).toLocaleDateString(locale, { year: "numeric", month: "short" });
}

function Stat({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}
