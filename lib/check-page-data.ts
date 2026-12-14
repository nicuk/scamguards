import { createReadClient } from "@/lib/supabase/read";
import { fetchIdentifierTrust, heatLevelFor, type HeatLevel } from "@/lib/trust";
import { checkTypeToDataType, type CheckType } from "@/lib/utils/check-url";
import { hasUpheldDispute } from "@/lib/check-pages";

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
  heatLevel: HeatLevel;
  scamTypes: string[];
  earliest: string;
  latest: string;
  reports: CheckReportRow[];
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
  // service role can see it (throws on failure, see above).
  const disputeUpheld = disputedCount > 0 || (await hasUpheldDispute(type, canonical));

  return {
    totalReports,
    distinctSources,
    sourcesKnown: trust !== null,
    evidenceCount,
    moderatorVerifiedCount,
    disputedCount,
    disputeUpheld,
    heatLevel: heatLevelFor(distinctSources),
    scamTypes: Array.from(new Set(reports.map((r) => r.scam_type).filter(Boolean) as string[])),
    earliest: reports[reports.length - 1].created_at,
    latest: reports[0].created_at,
    reports,
  };
}
