/**
 * The "report it" invitation on the results page. With no reports it is the
 * main thing on the page; with reports it is a smaller "this happened to me
 * too" line. Each link opens /submit with the searched detail already filled
 * in (lib/report-prefill.ts) when it is a phone, email or bank account that
 * forms a valid check URL; anything else opens the empty form.
 *
 * "from" tells the report form where the visit came from, for analytics
 * (lib/analytics.ts reportEntryFrom). parseReportPrefill ignores it.
 */

import { buildReportPrefillPath } from "@/lib/report-prefill";
import {
  canonicalizeIdentifier,
  formatIdentifierDisplay,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";

export type InviteKind = CheckType | "other";

export interface ReportInviteLink {
  href: string;
  kind: InviteKind;
  /** How the detail is shown in the link text, or null for the empty form. */
  display: string | null;
}

export interface ReportInvite {
  result: "found" | "none";
  /** Main call to action (nothing found) or a quieter line (reports exist). */
  prominent: boolean;
  links: ReportInviteLink[];
}

export const MAX_INVITE_LINKS = 3;

const DATA_TO_CHECK_TYPE: Record<string, CheckType> = {
  phone: "phone",
  email: "email",
  bank_account: "account",
};

export function buildReportInvite(
  inputs: ReadonlyArray<{ type: string; value: string }>,
  reportCount: number
): ReportInvite {
  const result = reportCount > 0 ? "found" : "none";
  const from = result === "found" ? "results_found" : "results_none";
  const links: ReportInviteLink[] = [];
  const seen = new Set<string>();

  for (const input of inputs) {
    if (!input || typeof input.type !== "string" || typeof input.value !== "string") continue;
    if (!Object.prototype.hasOwnProperty.call(DATA_TO_CHECK_TYPE, input.type)) continue;
    const checkType = DATA_TO_CHECK_TYPE[input.type];
    const canonical = canonicalizeIdentifier(checkType, input.value.trim());
    if (!isValidCanonicalIdentifier(checkType, canonical)) continue;
    const href = `${buildReportPrefillPath(checkType, canonical)}&from=${from}`;
    if (seen.has(href)) continue;
    seen.add(href);
    links.push({ href, kind: checkType, display: formatIdentifierDisplay(checkType, canonical) });
    if (links.length >= MAX_INVITE_LINKS) break;
  }

  if (links.length === 0) {
    links.push({ href: `/submit?from=${from}`, kind: "other", display: null });
  }

  return { result, prominent: result === "none", links };
}
