/**
 * Whether the report form should ask for a phone number, bank account or
 * email. Only those three have a check page and can be on the most-reported
 * list, so a report with only a name, a username or a link is saved but is
 * in neither, and nothing else tells the reporter that.
 *
 * A hint, never a requirement: the report can be sent without one.
 */

import {
  CHECK_TYPES,
  canonicalizeIdentifier,
  checkTypeToDataType,
  isValidCanonicalIdentifier,
} from "@/lib/utils/check-url";

/** The details that get a check page and can be on the most-reported list. */
const LISTED_TYPES: ReadonlySet<string> = new Set(CHECK_TYPES.map(checkTypeToDataType));

export type IdentifierHint =
  /** Nothing that can be listed: ask for a number, account or email. */
  | { kind: "missing" }
  /** A WhatsApp number, which is not listed under that type: offer it as a phone number too. */
  | { kind: "whatsapp"; value: string };

/** Null when there is nothing to say: no detail typed yet, or one that can be listed. */
export function identifierHint(
  dataPoints: ReadonlyArray<{ type: string; value?: string | null }>
): IdentifierHint | null {
  const filled = dataPoints.filter((dp) => typeof dp.value === "string" && dp.value.trim() !== "");
  if (filled.length === 0) return null;
  if (filled.some((dp) => LISTED_TYPES.has(dp.type))) return null;

  const whatsapp = filled.find(
    (dp) =>
      dp.type === "whatsapp" &&
      isValidCanonicalIdentifier("phone", canonicalizeIdentifier("phone", dp.value!))
  );
  return whatsapp ? { kind: "whatsapp", value: whatsapp.value!.trim() } : { kind: "missing" };
}

/** Puts a number in the first blank phone field, or in a new one when there is none. */
export function addPhone<T extends { id: string; type: string; value: string }>(
  points: T[],
  value: string
): (T | { id: string; type: "phone"; value: string })[] {
  const blank = points.findIndex((dp) => dp.type === "phone" && dp.value.trim() === "");
  if (blank === -1) return [...points, { id: crypto.randomUUID(), type: "phone", value }];
  return points.map((dp, i) => (i === blank ? { ...dp, value } : dp));
}
