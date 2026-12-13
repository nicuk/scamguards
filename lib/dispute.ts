/**
 * Server-side checks for /api/dispute. The dispute form checks too, but
 * anyone can call the API directly.
 */

import type { Checked } from "@/lib/submission";
import { normalizeName, normalizePhone } from "@/lib/utils/normalize";

export const MAX_DISPUTED_INFO_LENGTH = 200;
export const MAX_REASON_LENGTH = 2000;
export const MAX_EMAIL_LENGTH = 254;
/**
 * Shortest identifier a dispute may name, after normalizing. A short string
 * would partly match many unrelated identifiers and flag their reports as
 * disputed.
 */
export const MIN_DISPUTE_MATCH_LENGTH = 6;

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
 * stripped (bank accounts), phone, email, name.
 *
 * These go into a PostgREST in.(...) list. postgrest-js wraps a value holding
 * , ( or ) in double quotes but does not escape a " or \ inside it, so a
 * value with either could close the quotes and add its own list entries.
 * Such values are dropped (no real identifier needs them; the partial match
 * still runs).
 */
export function exactMatchCandidates(disputedInfo: string): string[] {
  const raw = disputedInfo.trim();
  const candidates = new Set<string>([
    normalizeDisputedInfo(raw),
    raw.toLowerCase(),
    normalizeName(raw),
  ]);
  if (/^\+?[\d\s().-]+$/.test(raw)) candidates.add(normalizePhone(raw));
  return Array.from(candidates).filter((c) => c !== "" && !/["\\]/.test(c));
}

export interface CleanDispute {
  disputedInfo: string;
  reason: string;
  contactEmail: string;
  /** normalizeDisputedInfo(disputedInfo), for the partial match */
  normalized: string;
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
  const normalized = normalizeDisputedInfo(info);
  if (normalized.length < MIN_DISPUTE_MATCH_LENGTH) {
    return {
      ok: false,
      error: `Please enter the full phone number, account number, email or name (at least ${MIN_DISPUTE_MATCH_LENGTH} characters)`,
    };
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
      normalized,
    },
  };
}
