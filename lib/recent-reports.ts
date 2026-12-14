/**
 * What /api/recent-reports returns for the home page strip. The database row
 * includes the full description; the item built here never does. It carries
 * only a masked one-line snippet (lib/report-snippet.ts), and none at all
 * for a report that is disputed or not active.
 */

import { buildReportSnippet, maskIdentifier } from "@/lib/report-snippet";

export interface RecentReportRow {
  id: string;
  scam_type: string | null;
  created_at: string;
  status?: string | null;
  is_disputed?: boolean | null;
  description?: string | null;
  data_points?: { type: string; value: string }[] | null;
}

export interface RecentReportItem {
  id: string;
  scamType: string | null;
  createdAt: string;
  dataPointType: string | null;
  maskedValue: string | null;
  snippet: string | null;
}

/** Exactly these keys go to the browser. Pinned by a test. */
export const RECENT_REPORT_KEYS: ReadonlyArray<keyof RecentReportItem> = [
  "id",
  "scamType",
  "createdAt",
  "dataPointType",
  "maskedValue",
  "snippet",
];

export function toRecentReportItem(row: RecentReportRow): RecentReportItem {
  const dp = Array.isArray(row.data_points) ? row.data_points[0] : undefined;
  const showSnippet = row.status === "active" && row.is_disputed !== true;
  return {
    id: row.id,
    scamType: row.scam_type,
    createdAt: row.created_at,
    dataPointType: dp?.type || null,
    maskedValue: dp ? maskIdentifier(dp.type, dp.value) : null,
    snippet: showSnippet ? buildReportSnippet(row.description) : null,
  };
}
