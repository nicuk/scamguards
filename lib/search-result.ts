import type { Language } from "@/lib/i18n";
import { identifierHeadline, publicScamTypes } from "@/lib/check-page-seo";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import {
  CHECK_TYPES,
  buildCheckPath,
  canonicalizeIdentifier,
  checkTypeToDataType,
  isValidCanonicalIdentifier,
} from "@/lib/utils/check-url";

/**
 * What a search found, counted from the reports that match it.
 *
 * There is no score, no "safe" result and no AI here. The page says how many
 * reports there are and from how many separate sources, and that finding
 * nothing proves nothing. lib/__tests__/search-result.test.ts and
 * scam-claims.test.ts fail if any of that comes back.
 */
export interface SearchResult {
  /** Published reports that contain what was searched. */
  reportCount: number;
  /** Separate sources behind the most-reported matched detail. 0 = unknown. */
  uniqueReporters: number;
  /** How many distinct details (number, account...) matched. */
  identifierCount: number;
  /** Reports with a file attached. An upload is not a check. */
  evidenceCount: number;
  /** Reports a moderator checked. */
  moderatorVerifiedCount: number;
  /** Reports with a dispute a moderator upheld. */
  disputedCount: number;
  /** Kinds of detail that matched (phone, bank_account...). */
  matchedTypes: string[];
  /** Known kinds of scam in the reports, without "other". */
  scamTypes: string[];
  /** When the first and the latest report were added here. */
  dateRange?: { earliest: string; latest: string };
  /** Public pages about the matched details, most-reported first. */
  pages: { href: string; label: string }[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MatchedReport = Record<string, any>;

/** Per-report facts, each counted on its own. */
export function countReports(reports: MatchedReport[]) {
  const added = reports.map((r) => new Date(r.created_at).getTime());
  return {
    reportCount: reports.length,
    evidenceCount: reports.filter((r) => r.evidence_url).length,
    moderatorVerifiedCount: reports.filter((r) => r.is_verified).length,
    disputedCount: reports.filter((r) => r.is_disputed).length,
    matchedTypes: Array.from(
      new Set(reports.flatMap((r) => r.matched_points.map((p: { type: string }) => p.type as string)))
    ),
    scamTypes: publicScamTypes(reports.map((r) => r.scam_type)),
    dateRange:
      reports.length > 0
        ? {
            earliest: new Date(Math.min(...added)).toISOString(),
            latest: new Date(Math.max(...added)).toISOString(),
          }
        : undefined,
  };
}

const MAX_PAGES = 3;

/** Phone numbers, accounts and emails have a public page; other details do not. */
export function reportedPages(identifiers: { type: string; normalizedValue: string }[]): SearchResult["pages"] {
  const pages: SearchResult["pages"] = [];
  for (const { type, normalizedValue } of identifiers) {
    const checkType = CHECK_TYPES.find((t) => checkTypeToDataType(t) === type);
    if (!checkType) continue;
    const canonical = canonicalizeIdentifier(checkType, normalizedValue);
    if (!isValidCanonicalIdentifier(checkType, canonical)) continue;
    pages.push({ href: buildCheckPath(checkType, canonical), label: identifierHeadline(checkType, canonical) });
    if (pages.length === MAX_PAGES) break;
  }
  return pages;
}

export function resultHeading(result: Pick<SearchResult, "reportCount">, lang: Language): string {
  if (result.reportCount > 0) return lang === "ms" ? "Dilaporkan sebagai scammer" : "Reported as a scammer";
  return lang === "ms" ? "Tiada Laporan Dijumpai" : "No Reports Found";
}

/** The line under the heading: "3 reports from 2 separate sources". */
export function resultCounts(
  { reportCount, uniqueReporters, identifierCount }: Pick<SearchResult, "reportCount" | "uniqueReporters" | "identifierCount">,
  lang: Language
): string {
  const ms = lang === "ms";
  if (reportCount === 0) return ms ? "Ini tidak bermakna ia selamat." : "This does not mean it is safe.";
  const reports = ms ? `${reportCount} laporan` : `${reportCount} ${reportCount === 1 ? "report" : "reports"}`;
  if (uniqueReporters < 2) return reports;
  // The sources are counted for one detail, so several matches make it a minimum
  if (identifierCount > 1) {
    return ms
      ? `${reports} daripada sekurang-kurangnya ${uniqueReporters} sumber berasingan`
      : `${reports} from at least ${uniqueReporters} separate sources`;
  }
  return ms
    ? `${reports} daripada ${uniqueReporters} sumber berasingan`
    : `${reports} from ${uniqueReporters} separate sources`;
}

const kindOf = (type: string) => (type === "whatsapp" ? "phone" : type);

/**
 * Said beside the counts when the reports are about another kind of number than
 * the one searched. A number is looked up as a phone and as a bank account
 * (lookupsFor), and a report about a phone number is not one about the account
 * someone is about to pay. Null when a kind that was searched matched.
 */
export function otherKindNote(
  { reportCount, matchedTypes }: Pick<SearchResult, "reportCount" | "matchedTypes">,
  searchedTypes: string[],
  lang: Language
): string | null {
  const searched = searchedTypes.map(kindOf);
  const matched = matchedTypes.map(kindOf);
  if (reportCount === 0 || matched.some((kind) => searched.includes(kind))) return null;
  const phone = matched.includes("phone");
  if (lang === "ms") {
    return phone
      ? "Laporan itu tentang nombor telefon, bukan akaun bank."
      : "Laporan itu tentang akaun bank, bukan nombor telefon.";
  }
  const subject = reportCount === 1 ? "The report is" : "The reports are";
  return phone ? `${subject} about a phone number, not a bank account.` : `${subject} about a bank account, not a phone number.`;
}

/** Date added and kind of scam, or what to do when nothing was found. */
export function resultSummary(
  { reportCount, scamTypes, dateRange }: Pick<SearchResult, "reportCount" | "scamTypes" | "dateRange">,
  lang: Language
): string {
  const ms = lang === "ms";
  if (reportCount === 0) {
    return ms
      ? "Tiada laporan di ScamGuards yang sepadan dengan carian anda. Pangkalan data kami masih kecil, jadi semak juga di Semak Mule PDRM dan bayar dengan cara yang melindungi anda."
      : "No report on ScamGuards matches what you searched. Our database is still small, so check PDRM's Semak Mule too, and pay in a way that protects you.";
  }
  const sentences: string[] = [];
  if (dateRange) {
    const day = (iso: string) =>
      new Date(iso).toLocaleDateString(ms ? "ms-MY" : "en-MY", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Kuala_Lumpur",
      });
    const first = day(dateRange.earliest);
    const last = day(dateRange.latest);
    // "Added", not "made": some entries were copied here from published lists
    if (first === last) {
      sentences.push(
        ms
          ? `Laporan ini dimasukkan pada ${last}.`
          : `The ${reportCount === 1 ? "report was" : "reports were"} added on ${last}.`
      );
    } else {
      sentences.push(
        ms
          ? `Laporan ini dimasukkan antara ${first} dan ${last}.`
          : `The reports were added between ${first} and ${last}.`
      );
    }
  }
  if (scamTypes.length > 0) {
    const types = scamTypes.map((key) => scamTypeShortLabel(key, lang)).join(", ");
    sentences.push(ms ? `Jenis scam yang dilaporkan: ${types}.` : `Type of scam reported: ${types}.`);
  }
  return sentences.join(" ");
}
