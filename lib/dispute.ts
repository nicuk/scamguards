/**
 * Server-side checks for /api/dispute. The dispute form checks too, but
 * anyone can call the API directly.
 */

import type { Checked } from "@/lib/submission";
import { normalizeName, normalizePhone } from "@/lib/utils/normalize";

export const MAX_DISPUTED_INFO_LENGTH = 200;
export const MAX_REASON_LENGTH = 2000;
export const MAX_EMAIL_LENGTH = 254;
/** Shortest disputed text accepted at all (non-space characters). */
export const MIN_DISPUTED_INFO_CHARS = 2;
/**
 * Shortest normalized text that is matched against identifiers. Shorter
 * text is accepted but stored as an unmatched dispute for a moderator, so a
 * two-letter name is never attached to every report that happens to use it.
 */
export const MIN_DISPUTE_MATCH_LENGTH = 6;
/**
 * What file_dispute() (migration 011) returns instead of a match count when
 * the filing network already has 10 pending dispute rows from the last 24
 * hours; nothing is stored and /api/dispute answers 429.
 */
export const DISPUTE_SOURCE_CAPPED = -1;

/**
 * A practical email check: one @, a local part of allowed characters with no
 * leading, trailing or double dots, and a domain of valid labels ending in an
 * alphabetic TLD of 2+ letters.
 */
export function isValidEmail(email: string): boolean {
  if (email.length > MAX_EMAIL_LENGTH) return false;
  const at = email.lastIndexOf("@");
  if (at <= 0 || email.indexOf("@") !== at) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64) return false;
  if (!/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local)) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  const labels = domain.split(".");
  if (labels.length < 2) return false;
  if (!labels.every((l) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(l))) return false;
  return /^[A-Za-z]{2,}$/.test(labels[labels.length - 1]);
}

/** The form the dispute route matches on: lowercase, no spaces or dashes. */
export function normalizeDisputedInfo(value: string): string {
  return value.toLowerCase().replace(/[\s-]/g, "");
}

/**
 * Normalized values a data point would have if it were exactly this
 * identifier, across the ways lib/utils/normalize.ts normalizes types:
 * stripped (bank accounts), phone, email, name. The type is not inferred:
 * a dispute is attached to an exact match of ANY type. That is acceptable
 * because attaching flags nothing; a moderator decides each dispute.
 * The list goes to file_dispute() as an array parameter, never into a
 * PostgREST filter string.
 */
export function exactMatchCandidates(disputedInfo: string): string[] {
  const raw = disputedInfo.trim();
  const candidates = new Set<string>([
    normalizeDisputedInfo(raw),
    raw.toLowerCase(),
    normalizeName(raw),
  ]);
  if (/^\+?[\d\s().-]+$/.test(raw)) candidates.add(normalizePhone(raw));
  candidates.delete("");
  return Array.from(candidates);
}

/** Candidates to match, or none when the text is too short to match safely. */
export function disputeMatchCandidates(disputedInfo: string): string[] {
  if (normalizeDisputedInfo(disputedInfo.trim()).length < MIN_DISPUTE_MATCH_LENGTH) return [];
  return exactMatchCandidates(disputedInfo);
}

export interface CleanDispute {
  disputedInfo: string;
  reason: string;
  contactEmail: string;
}

export function validateDispute(body: unknown): Checked<CleanDispute> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body" };
  }
  const { disputedInfo, reason, contactEmail } = body as Record<string, unknown>;

  if (typeof disputedInfo !== "string" || !disputedInfo.trim()) {
    return { ok: false, error: "Disputed information is required" };
  }
  const info = disputedInfo.trim();
  if (info.length > MAX_DISPUTED_INFO_LENGTH) {
    return {
      ok: false,
      error: `Disputed information must be ${MAX_DISPUTED_INFO_LENGTH} characters or fewer`,
    };
  }
  if (info.replace(/\s/g, "").length < MIN_DISPUTED_INFO_CHARS) {
    return { ok: false, error: "Please enter what you are disputing" };
  }

  if (typeof reason !== "string" || !reason.trim()) {
    return { ok: false, error: "Reason is required" };
  }
  const cleanReason = reason.trim();
  if (cleanReason.length > MAX_REASON_LENGTH) {
    return { ok: false, error: `Reason must be ${MAX_REASON_LENGTH} characters or fewer` };
  }

  if (typeof contactEmail !== "string" || !isValidEmail(contactEmail.trim())) {
    return { ok: false, error: "Valid email is required" };
  }

  return {
    ok: true,
    value: {
      disputedInfo: info,
      reason: cleanReason,
      contactEmail: contactEmail.trim(),
    },
  };
}
