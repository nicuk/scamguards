/**
 * How much weight the community reports about one identifier carry.
 *
 * Risk ("heat") is driven by how many SEPARATE sources reported an identifier,
 * never by how many submissions there were: one person submitting the same
 * number ten times is still one source.
 *
 * The SQL function public.get_identifier_trust (supabase/migrations/
 * 011_report_trust.sql, re-written in 013_leaderboard.sql to read the one
 * source rule in report_source_keys) computes the counts; the SQL thresholds
 * live in public.trust_heat_level (013). Both sides are pinned by tests:
 * lib/__tests__/trust.test.ts for this file and supabase/tests/
 * report_trust.sql + leaderboard.sql for the SQL. Change one, change both.
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type HeatLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

/** Minimum number of separate sources for each level. */
export const HEAT_THRESHOLDS = {
  MEDIUM: 3,
  HIGH: 5,
  CRITICAL: 10,
} as const;

export function heatLevelFor(distinctSources: number): HeatLevel {
  if (distinctSources >= HEAT_THRESHOLDS.CRITICAL) return "CRITICAL";
  if (distinctSources >= HEAT_THRESHOLDS.HIGH) return "HIGH";
  if (distinctSources >= HEAT_THRESHOLDS.MEDIUM) return "MEDIUM";
  return "LOW";
}

/**
 * The badge text. The lowest level never says "low risk": one or two reports
 * is little evidence, not evidence of safety.
 */
const HEAT_LABELS: Record<HeatLevel, { en: string; ms: string }> = {
  LOW: { en: "Reported", ms: "Dilaporkan" },
  MEDIUM: { en: "Medium risk", ms: "Risiko sederhana" },
  HIGH: { en: "High risk", ms: "Risiko tinggi" },
  CRITICAL: { en: "Critical risk", ms: "Risiko kritikal" },
};

export function heatLabel(level: HeatLevel, lang: "en" | "ms" = "en"): string {
  return HEAT_LABELS[level][lang];
}

/** 50 base + 10 per separate source, capped at 100. */
export function confidenceFor(distinctSources: number): number {
  return Math.min(100, 50 + Math.max(0, distinctSources) * 10);
}

export interface IdentifierTrust {
  /** Active reports that contain this identifier. */
  totalReports: number;
  /** Separate sources among those reports (see get_identifier_trust). */
  distinctSources: number;
  /** Reports with an evidence file attached. Not reviewed by anyone. */
  evidenceReports: number;
  /** Reports a moderator marked as verified in the admin dashboard. */
  moderatorVerifiedReports: number;
  disputedReports: number;
  firstReported: string | null;
  lastReported: string | null;
  heatLevel: HeatLevel;
}

export const EMPTY_TRUST: IdentifierTrust = {
  totalReports: 0,
  distinctSources: 0,
  evidenceReports: 0,
  moderatorVerifiedReports: 0,
  disputedReports: 0,
  firstReported: null,
  lastReported: null,
  heatLevel: "LOW",
};

/** Row shape returned by the get_identifier_trust RPC. */
export interface IdentifierTrustRow {
  total_reports: number | null;
  distinct_sources: number | null;
  evidence_reports: number | null;
  moderator_verified_reports: number | null;
  disputed_reports: number | null;
  first_reported: string | null;
  last_reported: string | null;
  heat_level: string | null;
}

/**
 * Map the RPC row to the app shape. Heat is recomputed here from
 * distinct_sources so the UI only ever uses heatLevelFor.
 */
export function parseIdentifierTrust(
  row: IdentifierTrustRow | null | undefined
): IdentifierTrust {
  if (!row) return EMPTY_TRUST;
  const distinctSources = Number(row.distinct_sources) || 0;
  return {
    totalReports: Number(row.total_reports) || 0,
    distinctSources,
    evidenceReports: Number(row.evidence_reports) || 0,
    moderatorVerifiedReports: Number(row.moderator_verified_reports) || 0,
    disputedReports: Number(row.disputed_reports) || 0,
    firstReported: row.first_reported ?? null,
    lastReported: row.last_reported ?? null,
    heatLevel: heatLevelFor(distinctSources),
  };
}

/**
 * Fetch trust counts for one identifier (exact type + normalized value).
 * Returns null when the lookup fails; the error is logged, never swallowed.
 */
export async function fetchIdentifierTrust(
  client: SupabaseClient,
  type: string,
  normalizedValue: string
): Promise<IdentifierTrust | null> {
  const { data, error } = await client.rpc("get_identifier_trust", {
    p_type: type,
    p_normalized_value: normalizedValue,
  });

  if (error) {
    console.error("get_identifier_trust failed:", { type, error });
    return null;
  }

  const rows = (Array.isArray(data) ? data : [data]) as IdentifierTrustRow[];
  return parseIdentifierTrust(rows[0]);
}

/**
 * The most-reported identifier among several. Used when one search matches
 * many identifiers (several inputs, or a fuzzy name match): heat is shown for
 * the strongest single identifier, never summed across identifiers.
 */
export function strongestTrust(trusts: IdentifierTrust[]): IdentifierTrust {
  let best = EMPTY_TRUST;
  for (const t of trusts) {
    if (
      t.distinctSources > best.distinctSources ||
      (t.distinctSources === best.distinctSources &&
        t.totalReports > best.totalReports)
    ) {
      best = t;
    }
  }
  return best;
}
