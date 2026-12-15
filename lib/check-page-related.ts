import { createReadClient } from "@/lib/supabase/read";
import { hasUpheldDispute, isRemovedIdentifier } from "@/lib/check-pages";
import {
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";

/**
 * The other phone numbers, bank accounts and emails named in the same active
 * reports as a check page's identifier, for links between those pages. Each
 * already has its own public page built from the same report.
 */
export interface RelatedIdentifier {
  type: CheckType;
  canonical: string;
}

export const RELATED_LIMIT = 6;

const CHECK_TYPE_OF: Record<string, CheckType> = {
  phone: "phone",
  email: "email",
  bank_account: "account",
};

interface RelatedRow {
  type: string;
  normalized_value: string;
}

/** Valid identifiers other than the page's own, each once, in row order. */
export function relatedFrom(
  rows: RelatedRow[],
  self: RelatedIdentifier,
  limit: number = RELATED_LIMIT
): RelatedIdentifier[] {
  const out: RelatedIdentifier[] = [];
  const seen = new Set([`${self.type}:${self.canonical}`]);
  for (const row of rows) {
    const type = Object.prototype.hasOwnProperty.call(CHECK_TYPE_OF, row.type)
      ? CHECK_TYPE_OF[row.type]
      : null;
    if (!type || !isValidCanonicalIdentifier(type, row.normalized_value)) continue;
    const key = `${type}:${row.normalized_value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ type, canonical: row.normalized_value });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Never throws: these links are an extra, so a failed read is logged and the
 * page shows none. An identifier with an upheld dispute, or one a moderator
 * took off the list, is never linked.
 */
export async function fetchRelatedIdentifiers(
  self: RelatedIdentifier,
  reportIds: string[]
): Promise<RelatedIdentifier[]> {
  if (reportIds.length === 0) return [];
  try {
    const { data, error } = await createReadClient()
      .from("data_points")
      .select("type, normalized_value")
      .in("report_id", reportIds.slice(0, 50))
      .in("type", Object.keys(CHECK_TYPE_OF))
      .order("id", { ascending: true })
      .limit(50);
    if (error) throw new Error(error.message);
    const related = relatedFrom((data ?? []) as RelatedRow[], self);
    const blocked = await Promise.all(
      related.map(async (r) =>
        (await hasUpheldDispute(r.type, r.canonical)) || (await isRemovedIdentifier(r.type, r.canonical))
      )
    );
    return related.filter((_, i) => !blocked[i]);
  } catch (err) {
    console.error("[check-page] related identifiers could not be read:", err);
    return [];
  }
}
