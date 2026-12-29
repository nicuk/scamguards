/**
 * Where a report came from, read from its own text.
 *
 * Most entries are sent in by users. The others were copied: a batch from
 * public lists in April 2026, and, from December 2026, numbers named in
 * published warnings (news reports quoting the police, and notices by a
 * school or company being impersonated). Each copied description ends with
 * "Source: <name>.". They are not user reports, so a page built on one must
 * not call it user-submitted, and none counts as a page with its own story
 * (hasOwnStory), which is what the sitemap lists.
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

/**
 * Who published the warnings copied since December 2026, as written in the
 * descriptions. Add a publisher here before importing a warning from it.
 */
export const PUBLISHED_WARNING_SOURCES = [
  "DayakDaily",
  "Oriental Daily Malaysia",
  "Chinese High School, Batu Pahat",
  "Kian Kok Middle School, Kota Kinabalu",
  "Nan Hwa Independent High School, Manjung",
  "Top-Mech Provincial Sdn Bhd",
  "Easy One Stop Business Sdn Bhd",
  "Malay Mail",
  "The Borneo Post",
  "Suara Sarawak",
  "Kwong Wah Yit Poh",
  "Berjaya Corporation Berhad",
] as const;

/** What copied entries came from: a warning is dated by its publisher, a list is not. */
export type CopiedKind = "list" | "warning" | "both";

/** Null when nothing was copied. Names are what publicListSource returned. */
export function copiedKind(sources: string[]): CopiedKind | null {
  if (sources.length === 0) return null;
  const warnings = sources.filter((s) => (PUBLISHED_WARNING_SOURCES as readonly string[]).includes(s)).length;
  return warnings === 0 ? "list" : warnings === sources.length ? "warning" : "both";
}

/** The one site each publisher's warnings may be linked to. */
const WARNING_HOSTS: Record<(typeof PUBLISHED_WARNING_SOURCES)[number], string> = {
  "DayakDaily": "dayakdaily.com",
  "Oriental Daily Malaysia": "www.orientaldaily.com.my",
  "Chinese High School, Batu Pahat": "chsbp.edu.my",
  "Kian Kok Middle School, Kota Kinabalu": "kiankok.edu.my",
  "Nan Hwa Independent High School, Manjung": "nanhwafs.edu.my",
  "Top-Mech Provincial Sdn Bhd": "www.topmech.com.my",
  "Easy One Stop Business Sdn Bhd": "www.eosbusiness.com.my",
  "Malay Mail": "www.malaymail.com",
  "The Borneo Post": "www.theborneopost.com",
  "Suara Sarawak": "suarasarawak.my",
  "Kwong Wah Yit Poh": "www.kwongwah.com.my",
  "Berjaya Corporation Berhad": "www.berjaya.com",
};

const BY_LOWER = new Map<string, string>(
  [...PUBLIC_LIST_SOURCES, ...PUBLISHED_WARNING_SOURCES].map((s) => [s.toLowerCase(), s])
);

/**
 * The public list or published warning a description says it was copied from, or null for a
 * report someone wrote. Only the fixed names above match, so free text can
 * never put a name of its own on a page.
 */
export function publicListSource(description: string | null | undefined): string | null {
  const match = (description ?? "").trim().match(/\bSource:\s*([^\n]+?)\.?$/i);
  return match ? BY_LOWER.get(match[1].trim().toLowerCase()) ?? null : null;
}

/**
 * The address of the original warning, or null. Anyone can type a report
 * that ends like a copied one, so an address counts only on the named
 * publisher's own site.
 */
export function warningUrl(description: string | null | undefined): string | null {
  const host = (WARNING_HOSTS as Record<string, string>)[publicListSource(description) ?? ""];
  const raw = description?.match(/(https:\/\/\S+)\s+Source:[^\n]*$/i)?.[1];
  if (!host || !raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.host === host && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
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
