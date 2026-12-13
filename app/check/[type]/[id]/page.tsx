import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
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
import { createReadClient } from "@/lib/supabase/read";
import { fetchIdentifierTrust, heatLevelFor } from "@/lib/trust";
import { SITE_URL, SITE_NAME, generateFAQSchema } from "@/lib/seo-config";
import { buildReportPrefillPath } from "@/lib/report-prefill";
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
  identifierAlternateForms,
  publicScamTypes,
  type CheckPageFacts,
} from "@/lib/check-page-seo";
import { CHECK_INDEX_LINKS, guidePathForScamTypeKey } from "@/lib/internal-links";

export const revalidate = 3600;

// No page is built ahead of time; each is rendered on its first request and
// then served from the cache for up to an hour (ISR). Listing this function,
// even empty, is what marks the route as cacheable rather than per-request.
export function generateStaticParams(): { type: string; id: string }[] {
  return [];
}

interface CheckPageParams {
  type: string;
  id: string;
}

interface ReportRow {
  id: string;
  scam_type: string | null;
  description: string | null;
  platform: string | null;
  created_at: string;
  evidence_url: string | null;
  is_verified: boolean;
  is_disputed: boolean;
  status: string;
}

// Cookie-free client: the page is the same for every visitor, so it can be
// rendered once and cached (ISR, revalidate above) instead of on every hit.
// cache() shares one load between generateMetadata and the page.
const loadAggregate = cache(async (type: CheckType, canonical: string) => {
  const supabase = createReadClient();
  const dbType = checkTypeToDataType(type);

  const [{ data, error }, trust] = await Promise.all([
    supabase
      .from("data_points")
      .select("id, type, value, normalized_value, reports(*)")
      .eq("type", dbType)
      .eq("normalized_value", canonical),
    fetchIdentifierTrust(supabase, dbType, canonical),
  ]);

  if (error) {
    console.error("Check page query error:", error);
    return null;
  }

  const reports: ReportRow[] = [];
  const seen = new Set<string>();
  for (const row of (data || []) as Array<{ reports: ReportRow | ReportRow[] | null }>) {
    const r = row.reports;
    const list = Array.isArray(r) ? r : r ? [r] : [];
    for (const report of list) {
      if (!report || report.status !== "active") continue;
      if (seen.has(report.id)) continue;
      seen.add(report.id);
      reports.push(report);
    }
  }

  if (reports.length === 0) return null;

  reports.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  // Counts come from get_identifier_trust, the single source of truth for
  // separate reporters and heat. If that lookup fails (logged), fall back to
  // the rows we loaded and claim no more than one reporter.
  const totalReports = trust?.totalReports ?? reports.length;
  const distinctSources = trust?.distinctSources ?? Math.min(1, reports.length);
  const evidenceCount =
    trust?.evidenceReports ?? reports.filter((r) => r.evidence_url).length;
  const moderatorVerifiedCount =
    trust?.moderatorVerifiedReports ?? reports.filter((r) => r.is_verified).length;
  const disputedCount =
    trust?.disputedReports ?? reports.filter((r) => r.is_disputed).length;
  const heatLevel = heatLevelFor(distinctSources);

  const scamTypes = Array.from(
    new Set(reports.map((r) => r.scam_type).filter(Boolean) as string[])
  );

  const earliest = reports[reports.length - 1].created_at;
  const latest = reports[0].created_at;

  return {
    totalReports,
    distinctSources,
    sourcesKnown: trust !== null,
    evidenceCount,
    moderatorVerifiedCount,
    disputedCount,
    heatLevel,
    scamTypes,
    earliest,
    latest,
    reports,
  };
});

function factsFor(
  type: CheckType,
  canonical: string,
  aggregate: NonNullable<Awaited<ReturnType<typeof loadAggregate>>>
): CheckPageFacts {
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
  const description = checkPageDescription(factsFor(type, canonical, aggregate));

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "article",
      siteName: SITE_NAME,
      locale: "ms_MY",
      alternateLocale: "en_MY",
      modifiedTime: aggregate.latest,
    },
    twitter: { card: "summary_large_image", title, description },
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

  const display = formatIdentifierDisplay(type, canonical);
  const label = checkTypeLabel(type);
  const pageUrl = `${SITE_URL}${buildCheckPath(type, canonical)}`;
  const facts = factsFor(type, canonical, aggregate);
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
          Home
        </Link>
        <span className="mx-2">/</span>
        <Link href={indexLink.href} className="hover:text-primary">
          {indexLink.title}
        </Link>
        <span className="mx-2">/</span>
        <span className="text-foreground">{display}</span>
      </nav>

      <header className="mb-8">
        <div
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold uppercase tracking-wide ${heatColors[aggregate.heatLevel]}`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {aggregate.heatLevel} risk
        </div>
        <h1 className="mt-4 text-3xl md:text-4xl font-bold tracking-tight break-words">
          <span lang="ms-MY">{checkPageQuestion(type, canonical, "ms")}</span>
          <span className="block mt-1 text-2xl md:text-3xl font-semibold text-muted-foreground">
            {checkPageQuestion(type, canonical, "en")}
          </span>
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          {aggregate.totalReports === 1
            ? `This ${label.toLowerCase()} has been reported once in the ScamGuards Malaysia community database.`
            : aggregate.distinctSources >= 2
            ? `This ${label.toLowerCase()} has been reported ${aggregate.totalReports} times by ${aggregate.distinctSources} separate reporters in the ScamGuards Malaysia community database.`
            : `This ${label.toLowerCase()} has been reported ${aggregate.totalReports} times in the ScamGuards Malaysia community database${aggregate.sourcesKnown ? ", not yet by more than one reporter" : ""}.`}
        </p>
        {alternateForms.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            Also written as {alternateForms.join(", ")}.
          </p>
        )}
      </header>

      <section className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
        <Stat label="Reports" value={aggregate.totalReports} />
        <Stat label="Separate reporters" value={aggregate.distinctSources} />
        <Stat label="With evidence" value={aggregate.evidenceCount} />
        <Stat label="Verified by moderator" value={aggregate.moderatorVerifiedCount} />
        <Stat label="Dispute upheld by moderator" value={aggregate.disputedCount} />
        <Stat
          label="First Reported"
          value={new Date(aggregate.earliest).toLocaleDateString("en-MY", {
            year: "numeric",
            month: "short",
          })}
        />
      </section>

      <section className="mb-8 rounded-xl border p-5">
        <h2 className="text-lg font-semibold mb-3">Ringkasan / Summary</h2>
        <p className="text-sm leading-relaxed mb-3" lang="ms-MY">
          {checkPageSummary(facts, "ms")}
        </p>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {checkPageSummary(facts, "en")}
        </p>
      </section>

      {aggregate.scamTypes.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold mb-3">Reported Scam Types</h2>
          <div className="flex flex-wrap gap-2">
            {aggregate.scamTypes.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted text-sm"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {scamTypeShortLabel(s, "en")}
              </span>
            ))}
          </div>
          {guideLinks.length > 0 && (
            <ul className="mt-4 space-y-2">
              {guideLinks.map((g) => (
                <li key={g.key}>
                  <Link
                    href={g.href}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                  >
                    How a {scamTypeShortLabel(g.key, "en").toLowerCase()} works and what to do
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">Recent Reports</h2>
        <div className="space-y-3">
          {aggregate.reports.slice(0, 5).map((r) => (
            <article
              key={r.id}
              className="p-4 rounded-lg border bg-card text-card-foreground"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">
                  {r.scam_type ? scamTypeShortLabel(r.scam_type, "en") : "Scam report"}
                </span>
                <time className="text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleDateString("en-MY")}
                </time>
              </div>
              {r.description && (
                <p className="text-sm text-muted-foreground line-clamp-3">
                  {r.description}
                </p>
              )}
              {(r.evidence_url || r.is_verified) && (
                <div className="mt-2 flex flex-wrap gap-3">
                  {r.evidence_url && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Paperclip className="h-3 w-3" />
                      Evidence attached
                    </span>
                  )}
                  {r.is_verified && (
                    <span className="inline-flex items-center gap-1 text-xs text-green-700">
                      <ShieldCheck className="h-3 w-3" />
                      Verified by moderator
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-xl border bg-muted/30 p-5 mb-8">
        <h2 className="text-lg font-semibold mb-2">
          Have you been contacted by this {label.toLowerCase()}?
        </h2>
        <p className="text-sm text-muted-foreground mb-4">
          Add your report to help warn others. Takes 2 minutes, no sign-up.
          For urgent help, call the National Scam Response Centre at{" "}
          <strong>997</strong>.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href={buildReportPrefillPath(type, canonical)}
            rel="nofollow"
            className="inline-flex items-center gap-2 h-10 px-5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <FileText className="h-4 w-4 flex-shrink-0" />
            <span>This happened to me too</span>
          </Link>
          <Link
            href="/search"
            className="inline-flex items-center gap-2 h-10 px-5 rounded-md border bg-background hover:bg-accent text-sm font-medium"
          >
            <Search className="h-4 w-4 flex-shrink-0" />
            <span>Check another</span>
          </Link>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="text-lg font-semibold mb-3">Soalan lazim / Questions</h2>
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
        <h2 className="text-lg font-semibold mb-3">More checks</h2>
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
              {indexLink.title}
            </Link>
          </li>
        </ul>
      </section>

      <p className="text-xs text-muted-foreground">
        Disagree with a report?{" "}
        <Link href="/dispute" className="underline hover:text-primary">
          Submit a dispute
        </Link>
        . ScamGuards reports are community-sourced and not legal proof of
        fraud.
      </p>

      <div className="mt-8">
        <Link
          href="/search"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4 flex-shrink-0" />
          <span>Back to search</span>
        </Link>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}
