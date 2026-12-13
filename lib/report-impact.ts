/**
 * The thank-you after a report: what it adds, in numbers that are true, and a
 * WhatsApp message to warn friends.
 *
 * The only count shown is SEPARATE REPORTERS for the reported detail, from
 * get_identifier_trust via /api/submit (sourceCount), and only when that
 * lookup worked (sourcesKnown). There is no per-detail search count anywhere
 * (audit_logs "search" rows hold only input types and match counts, and
 * search impressions are site-wide), so nothing here says how often the
 * detail was searched.
 */

import { SITE_URL } from "@/lib/seo-config";
import {
  buildCheckPath,
  formatIdentifierDisplay,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";

/** One entry of duplicateInfo.dataPoints in the /api/submit response. */
export interface SubmittedDataPoint {
  type?: string;
  normalizedValue?: string;
  sourceCount?: number;
  sourcesKnown?: boolean;
  isNew?: boolean;
  /**
   * True only when the server confirmed no other PUBLISHED (active) report
   * names this detail. Reports under review or removed are not counted, so
   * nothing about them is revealed; the wording says "first published".
   */
  firstReport?: boolean;
}

export interface ReportImpact {
  checkType: CheckType;
  display: string;
  /** Separate reporters now on record, or null when it could not be read. */
  separateReporters: number | null;
  /** The report is held for review and not counted yet. */
  pending: boolean;
  /** This is the first published report naming the detail (server-confirmed). */
  first: boolean;
  /** Where the share link points: the check page when it has a report to show, else the search page. */
  shareUrl: string;
}

const DATA_TO_CHECK_TYPE: Record<string, CheckType> = {
  phone: "phone",
  email: "email",
  bank_account: "account",
};

/**
 * The detail to talk about: the one the form was pre-filled with if it was
 * sent, else the first phone, email or bank account that has a check page.
 */
export function buildReportImpact(
  dataPoints: ReadonlyArray<SubmittedDataPoint> | null | undefined,
  opts: { pending: boolean; preferCanonical?: string | null }
): ReportImpact | null {
  const usable = (dataPoints ?? []).filter((dp): dp is SubmittedDataPoint & { type: string; normalizedValue: string } => {
    if (!dp || typeof dp.type !== "string" || typeof dp.normalizedValue !== "string") return false;
    if (!Object.prototype.hasOwnProperty.call(DATA_TO_CHECK_TYPE, dp.type)) return false;
    return isValidCanonicalIdentifier(DATA_TO_CHECK_TYPE[dp.type], dp.normalizedValue);
  });
  const chosen =
    usable.find((dp) => opts.preferCanonical && dp.normalizedValue === opts.preferCanonical) ?? usable[0];
  if (!chosen) return whatsappImpact(dataPoints ?? [], opts.pending);

  const checkType = DATA_TO_CHECK_TYPE[chosen.type];
  const known =
    chosen.sourcesKnown === true && typeof chosen.sourceCount === "number" && Number.isFinite(chosen.sourceCount);
  // An active report is counted at once, so a working lookup cannot say 0.
  const separateReporters =
    known && (opts.pending || chosen.sourceCount! > 0) ? Math.max(0, Math.floor(chosen.sourceCount!)) : null;
  const isNew = chosen.isNew === true;
  // A pending report about a new detail has nothing on its check page yet.
  const pageHasReports = !opts.pending || !isNew;

  return {
    checkType,
    display: formatIdentifierDisplay(checkType, chosen.normalizedValue),
    separateReporters,
    pending: opts.pending,
    first: !opts.pending && chosen.firstReport === true,
    shareUrl: pageHasReports
      ? `${SITE_URL}${buildCheckPath(checkType, chosen.normalizedValue)}`
      : `${SITE_URL}/search`,
  };
}

/**
 * A WhatsApp number has no check page of its own (check pages are for
 * phone, email and account details), so it gets the neutral thank-you, no
 * counts, and a share link to the search page.
 */
function whatsappImpact(dataPoints: ReadonlyArray<SubmittedDataPoint>, pending: boolean): ReportImpact | null {
  const wa = dataPoints.find(
    (dp) =>
      dp &&
      dp.type === "whatsapp" &&
      typeof dp.normalizedValue === "string" &&
      isValidCanonicalIdentifier("phone", dp.normalizedValue)
  );
  if (!wa) return null;
  return {
    checkType: "phone",
    display: formatIdentifierDisplay("phone", wa.normalizedValue!),
    separateReporters: null,
    pending,
    first: false,
    shareUrl: `${SITE_URL}/search`,
  };
}

const NOUN = {
  en: { phone: "number", email: "email", account: "account" },
  ms: { phone: "nombor", email: "e-mel", account: "akaun" },
} as const;

/** The thank-you sentence. Only says what ReportImpact can back. */
export function impactMessage(impact: ReportImpact, lang: "en" | "ms"): string {
  const noun = NOUN[lang][impact.checkType];
  const n = impact.separateReporters;
  if (lang === "ms") {
    if (impact.pending) {
      return n && n > 0
        ? `Terima kasih. ${noun.charAt(0).toUpperCase() + noun.slice(1)} ini sudah dilaporkan oleh ${n} pelapor berasingan. Laporan anda akan ditambah selepas disemak.`
        : "Terima kasih. Laporan anda akan ditambah selepas disemak.";
    }
    if (n === null) return `Terima kasih. Laporan anda akan memberi amaran kepada sesiapa yang menyemak ${noun} ini.`;
    if (impact.first) return `Terima kasih. Laporan anda ialah laporan pertama yang diterbitkan tentang ${noun} ini. Ia akan memberi amaran kepada sesiapa yang menyemaknya.`;
    return `Terima kasih. ${noun.charAt(0).toUpperCase() + noun.slice(1)} ini kini dilaporkan oleh ${n} pelapor berasingan. Laporan anda akan memberi amaran kepada sesiapa yang menyemaknya.`;
  }
  if (impact.pending) {
    return n && n > 0
      ? `Thank you. This ${noun} already has reports from ${n} separate ${n === 1 ? "reporter" : "reporters"}. Yours will be added once it has been checked.`
      : "Thank you. Your report will be added once it has been checked.";
  }
  if (n === null) return `Thank you. Your report will warn anyone who checks this ${noun}.`;
  if (impact.first) return `Thank you. Yours is the first published report about this ${noun}. It will warn anyone who checks it.`;
  return `Thank you. This ${noun} has now been reported by ${n} separate ${n === 1 ? "reporter" : "reporters"}. Your report will warn anyone who checks it.`;
}

/** Short message for WhatsApp, both languages, current one first. */
export function shareMessage(impact: ReportImpact, lang: "en" | "ms"): string {
  const en = `I reported ${impact.display} to ScamGuards as a possible scam. Check before you pay:`;
  const ms = `Saya telah laporkan ${impact.display} di ScamGuards sebagai kemungkinan penipuan. Semak dulu sebelum bayar:`;
  const lines = lang === "ms" ? [ms, en] : [en, ms];
  return `${lines.join("\n")}\n${impact.shareUrl}`;
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
