import { normalizeDataPoint } from "@/lib/utils/normalize";

/**
 * Helpers for matching user input against data_points through PostgREST.
 */

/**
 * Escape user input for an ILIKE pattern: backslash, % and _ become literals.
 * PostgREST also reads * in a like/ilike value as %, so * becomes the
 * single-character wildcard _ (it still matches a literal *).
 *
 * Use it with the column filter methods (.ilike(column, pattern)), which send
 * the value as its own URL parameter. Never interpolate user input into
 * .or("...") strings: commas, parentheses and quotes there are PostgREST
 * syntax and let the input add its own filters.
 */
export function escapeIlike(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/%/g, "\\%")
    .replace(/_/g, "\\_")
    .replace(/\*/g, "_");
}

/** ILIKE pattern for "contains this text". */
export function containsPattern(value: string): string {
  return `%${escapeIlike(value)}%`;
}

const PHONE_TYPES = ["phone", "whatsapp"];

/**
 * Where to look for a detail: each form it can be stored in, with the types
 * stored that way.
 *
 * A number is looked up as a phone and as a bank account, whichever was
 * picked. The home page box has to guess (detectInputType) and the two look
 * alike, so trusting the guess would answer "no reports" about a number that
 * has them. The result says when the reports are about the other kind
 * (otherKindNote). A WhatsApp number is a phone number: the reporter and the
 * person checking may each have picked either one.
 */
export function lookupsFor(type: string, value: string): { types: string[]; value: string }[] {
  if (type !== "bank_account" && !PHONE_TYPES.includes(type)) {
    return [{ types: [type], value: normalizeDataPoint(type, value) }];
  }
  return [
    { types: PHONE_TYPES, value: normalizeDataPoint("phone", value) },
    { types: ["bank_account"], value: normalizeDataPoint("bank_account", value) },
  ].filter((lookup) => lookup.value !== "");
}

/** Concatenate result lists, keeping the first row seen for each id. */
export function mergeById<T extends { id: string }>(...lists: T[][]): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const list of lists) {
    for (const row of list) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      merged.push(row);
    }
  }
  return merged;
}

export type MatchedReport = {
  id: string;
  matched_points: { type: string; normalized_value: string }[];
};

export type RankedIdentifier = {
  type: string;
  normalizedValue: string;
  /** How many of the matched reports contain this identifier */
  matchedReports: number;
};

/**
 * Every identifier the matched reports contain, most-matched first (ties in
 * a fixed order), capped at `limit`. `total` is the uncapped count.
 */
export function topIdentifiers(
  reports: MatchedReport[],
  limit: number
): { identifiers: RankedIdentifier[]; total: number } {
  const byKey = new Map<string, { type: string; normalizedValue: string; reports: Set<string> }>();
  for (const report of reports) {
    for (const point of report.matched_points) {
      const key = `${point.type}\u0000${point.normalized_value}`;
      let entry = byKey.get(key);
      if (!entry) {
        entry = { type: point.type, normalizedValue: point.normalized_value, reports: new Set() };
        byKey.set(key, entry);
      }
      entry.reports.add(report.id);
    }
  }

  const ranked = Array.from(byKey.values())
    .map((e) => ({ type: e.type, normalizedValue: e.normalizedValue, matchedReports: e.reports.size }))
    .sort(
      (a, b) =>
        b.matchedReports - a.matchedReports ||
        a.type.localeCompare(b.type) ||
        a.normalizedValue.localeCompare(b.normalizedValue)
    );

  return { identifiers: ranked.slice(0, Math.max(0, limit)), total: ranked.length };
}
