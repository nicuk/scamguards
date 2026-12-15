import { createReadClient } from "@/lib/supabase/read";
import { fetchIdentifierTrust, heatLevelFor, type HeatLevel } from "@/lib/trust";
import { checkTypeToDataType, type CheckType } from "@/lib/utils/check-url";
import { hasUpheldDispute, isRemovedIdentifier } from "@/lib/check-pages";
import { getAgreedName } from "@/lib/agreed-names-data";
import { fetchRelatedIdentifiers, type RelatedIdentifier } from "@/lib/check-page-related";
import type { AgreedName } from "@/lib/agreed-names";

/**
 * Everything one /check/<type>/<id> page shows, read once per render.
 *
 * Errors THROW. The page is cached (ISR): when a rebuild throws, Next keeps
 * serving the last good page, and a first render that throws is answered
 * with a 500 that is not cached. Returning "nothing found" instead would
 * cache a 404 with noindex for a number that has real reports.
 */

export interface CheckReportRow {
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

/**
 * The reports a check page may show: active ones only, each once (several
 * data_points rows can carry the same report), newest first.
 */
export function activeReportsFrom(
  rows: Array<{ reports: CheckReportRow | CheckReportRow[] | null }>
): CheckReportRow[] {
  const reports: CheckReportRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const r = row?.reports;
    const list = Array.isArray(r) ? r : r ? [r] : [];
    for (const report of list) {
      if (!report || report.status !== "active") continue;
      if (seen.has(report.id)) continue;
      seen.add(report.id);
      reports.push(report);
    }
  }
  return reports.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export interface CheckAggregate {
  totalReports: number;
  distinctSources: number;
  sourcesKnown: boolean;
  evidenceCount: number;
  moderatorVerifiedCount: number;
  /** Active reports marked disputed (get_identifier_trust). */
  disputedCount: number;
  /** A dispute was upheld on any report naming this identifier, any status. */
  disputeUpheld: boolean;
  /**
   * A moderator took it off the most-reported list (removed_identifiers).
   * Only makes the page noindex; the page never says so.
   */
  removedByModerator: boolean;
  /**
   * The name at least two separate reporters gave (lib/agreed-names.ts), or
   * null. Always null when a dispute was upheld or a moderator removed it.
   */
  agreedName: AgreedName | null;
  heatLevel: HeatLevel;
  scamTypes: string[];
  earliest: string;
  latest: string;
  reports: CheckReportRow[];
  /** Other identifiers named in the same reports (lib/check-page-related.ts). */
  related: RelatedIdentifier[];
}

/**
 * Robots for a check page that renders: noindex, follow when a moderator
 * upheld a dispute on one of its reports or took it off the most-reported
 * list (reachable for whoever has the link, out of search results, and left
 * out of the index pages and sitemap by the same rule, lib/check-pages.ts).
 */
export function checkPageRobots(
  aggregate: Pick<CheckAggregate, "disputeUpheld" | "removedByModerator">
): { index: false; follow: true } | undefined {
  return aggregate.disputeUpheld || aggregate.removedByModerator
    ? { index: false, follow: true }
    : undefined;
}

/**
 * Null when the identifier has no active report (the page 404s). Throws
 * when the database cannot be read.
 */
export async function loadCheckAggregate(
  type: CheckType,
  canonical: string
): Promise<CheckAggregate | null> {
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
    throw new Error(`check page read failed for ${type}: ${error.message}`);
  }

  const reports = activeReportsFrom(
    (data || []) as Array<{ reports: CheckReportRow | CheckReportRow[] | null }>
  );
  if (reports.length === 0) return null;

  // Counts come from get_identifier_trust, the single source of truth for
  // separate reporters and heat. If that lookup fails (logged), fall back to
  // the rows we loaded and claim no more than one reporter.
  const totalReports = trust?.totalReports ?? reports.length;
  const distinctSources = trust?.distinctSources ?? Math.min(1, reports.length);
  const evidenceCount = trust?.evidenceReports ?? reports.filter((r) => r.evidence_url).length;
  const moderatorVerifiedCount =
    trust?.moderatorVerifiedReports ?? reports.filter((r) => r.is_verified).length;
  const disputedCount = trust?.disputedReports ?? reports.filter((r) => r.is_disputed).length;

  // A hidden or removed report keeps its upheld-dispute flag, and only the
  // service role can see it, as it alone can read moderator removals
  // (both throw on failure, see above).
  // getAgreedName never throws: before migration 015, or on a failed read,
  // there is simply no name.
  const [disputeUpheld, removedByModerator, agreedName, related] = await Promise.all([
    disputedCount > 0 ? true : hasUpheldDispute(type, canonical),
    isRemovedIdentifier(type, canonical),
    getAgreedName(type, canonical),
    // never throws either
    fetchRelatedIdentifiers({ type, canonical }, reports.map((r) => r.id)),
  ]);

  return {
    totalReports,
    distinctSources,
    sourcesKnown: trust !== null,
    evidenceCount,
    moderatorVerifiedCount,
    disputedCount,
    disputeUpheld,
    removedByModerator,
    agreedName: disputeUpheld || removedByModerator ? null : agreedName,
    heatLevel: heatLevelFor(distinctSources),
    scamTypes: Array.from(new Set(reports.map((r) => r.scam_type).filter(Boolean) as string[])),
    earliest: reports[reports.length - 1].created_at,
    latest: reports[0].created_at,
    reports,
    related: disputeUpheld || removedByModerator ? [] : related,
  };
}
