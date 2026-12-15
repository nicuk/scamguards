/**
 * Where a report came from, read from its own text.
 *
 * Most entries are sent in by users. A batch added in April 2026 was copied
 * from public lists instead, and each of those descriptions ends with
 * "Source: <list>.". They are not user reports, so a page built on one must
 * not call it user-submitted, and most say nothing beyond "reported scam
 * number", which is too little for a search result of its own.
 */

/** The lists that batch was copied from, as written in the descriptions. */
export const PUBLIC_LIST_SOURCES = [
  "Scribd Malaysia Scammer Phone Numbers List",
  "CCID Portal / PDRM SemakMule",
  "PriceShop Malaysia",
  "Facebook Public Post",
  "Facebook Scam Alert Group",
  "Reddit r/malaysia",
  "Lowyat Forum",
] as const;

const BY_LOWER = new Map<string, string>(PUBLIC_LIST_SOURCES.map((s) => [s.toLowerCase(), s]));

/**
 * The public list a description says it was copied from, or null for a
 * report someone wrote. Only the fixed names above match, so free text can
 * never put a name of its own on a page.
 */
export function publicListSource(description: string | null | undefined): string | null {
  const match = (description ?? "").trim().match(/\bSource:\s*([^\n]+?)\.?$/i);
  return match ? BY_LOWER.get(match[1].trim().toLowerCase()) ?? null : null;
}

/** Shortest report, in words, that says enough to be worth a search result. */
export const SUBSTANCE_MIN_WORDS = 12;

/**
 * Whether a description tells a reader something: written by a reporter (not
 * copied from a list) and at least SUBSTANCE_MIN_WORDS long.
 */
export function hasOwnStory(description: string | null | undefined): boolean {
  const text = (description ?? "").trim();
  if (!text || publicListSource(text)) return false;
  return text.split(/\s+/).length >= SUBSTANCE_MIN_WORDS;
}
