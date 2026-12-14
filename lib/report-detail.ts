/**
 * How DETAILED a report is: a checklist of the facts it includes, scored out
 * of REPORT_DETAIL_MAX. The submit form shows it live ("Report detail 4/7"),
 * the thank-you shows the submitted report's score ("Detail: 5/7"), and
 * report_submitted carries it to GA4. No published report shows it yet.
 *
 * Completeness, never truth. A full score says the reporter filled things
 * in, not that anything they wrote is correct or was checked. So this score
 * must NOT feed heat or risk level (separate reporters, lib/trust.ts),
 * credibility or moderation (lib/utils/credibility.ts), the most-reported
 * list, or any ordering. Only a moderator verifies a report.
 *
 * Pure, so the same rule scores the form, a stored report and the audit log.
 */

import type { DataPointType } from "@/lib/constants";

export const REPORT_DETAIL_ITEMS = [
  "scamType",
  "description",
  "platform",
  "moneyTrail",
  "amountLost",
  "evidence",
  "secondDetail",
] as const;

export type ReportDetailItem = (typeof REPORT_DETAIL_ITEMS)[number];

export const REPORT_DETAIL_MAX = REPORT_DETAIL_ITEMS.length;

/** "A couple of sentences": counted in words, so it works without punctuation (WhatsApp-style text, Malay or English). */
export const MIN_DESCRIPTION_WORDS = 20;

/** Details that show where the money went. */
const MONEY_TRAIL_TYPES: ReadonlySet<string> = new Set<DataPointType>([
  "bank_account",
  "ewallet",
  "crypto_wallet",
]);

export interface ReportDetailInput {
  scamType?: string | null;
  platform?: string | null;
  description?: string | null;
  /** Amount lost, as a number or the form's text field. */
  amountLost?: number | string | null;
  hasEvidence?: boolean | null;
  /** Details about the scammer that have a value (blank rows are ignored). */
  dataPoints?: ReadonlyArray<{ type: string; value?: string | null }> | null;
}

export interface ReportDetail {
  score: number;
  max: number;
  items: Record<ReportDetailItem, boolean>;
  /** The first missing item, in REPORT_DETAIL_ITEMS order (most useful first), or null when complete. */
  next: ReportDetailItem | null;
}

// Unicode property escapes need the u flag, which TypeScript's ES5 target
// refuses in a regex literal; the constructor is fine at runtime.
const HAS_LETTER_OR_DIGIT = new RegExp(String.raw`[\p{L}\p{N}]`, "u");

export function countWords(text: string): number {
  const words = text.trim().split(/\s+/).filter((w) => HAS_LETTER_OR_DIGIT.test(w));
  return words.length;
}

function positiveAmount(raw: number | string | null | undefined): boolean {
  if (raw === null || raw === undefined || raw === "") return false;
  const n = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(n) && n > 0;
}

export function scoreReportDetail(input: ReportDetailInput): ReportDetail {
  const points = (input.dataPoints ?? []).filter(
    (dp) => dp && typeof dp.type === "string" && typeof dp.value === "string" && dp.value.trim() !== ""
  );
  const distinct = new Set(points.map((dp) => `${dp.type}\u0000${dp.value!.trim().toLowerCase()}`));

  const items: Record<ReportDetailItem, boolean> = {
    scamType: typeof input.scamType === "string" && input.scamType.trim() !== "",
    description:
      typeof input.description === "string" && countWords(input.description) >= MIN_DESCRIPTION_WORDS,
    platform: typeof input.platform === "string" && input.platform.trim() !== "",
    moneyTrail: points.some((dp) => MONEY_TRAIL_TYPES.has(dp.type)),
    amountLost: positiveAmount(input.amountLost),
    evidence: input.hasEvidence === true,
    secondDetail: distinct.size >= 2,
  };

  const score = REPORT_DETAIL_ITEMS.filter((k) => items[k]).length;
  const next = REPORT_DETAIL_ITEMS.find((k) => !items[k]) ?? null;
  return { score, max: REPORT_DETAIL_MAX, items, next };
}

/**
 * Score a stored report row (reports + its data_points). Not used by a page
 * yet: it is for the planned "Detail: N/7" on check page report cards
 * (app/check/**), which needs amount_lost and data_points in that query.
 */
export function scoreStoredReport(report: {
  scam_type?: string | null;
  platform?: string | null;
  description?: string | null;
  amount_lost?: number | string | null;
  evidence_url?: string | null;
  data_points?: ReadonlyArray<{ type: string; value?: string | null }> | null;
}): ReportDetail {
  return scoreReportDetail({
    scamType: report.scam_type,
    platform: report.platform,
    description: report.description,
    amountLost: report.amount_lost,
    hasEvidence: typeof report.evidence_url === "string" && report.evidence_url !== "",
    dataPoints: report.data_points,
  });
}
