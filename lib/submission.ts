/**
 * Server-side checks for /api/submit. The browser form does its own checks,
 * but anyone can call the API directly, so nothing here trusts the client.
 */

import {
  COUNTRIES,
  DATA_POINT_TYPES,
  type Country,
  type DataPointType,
} from "@/lib/constants";
import { normalizeDataPoint } from "@/lib/utils/normalize";
import { collapseWhitespace, hasUnsafeIdentifierChars, isValidEmail } from "@/lib/utils/validation";

export const MAX_DATA_POINTS = 10;
export const MAX_VALUE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 5000;
export const MAX_PLATFORM_LENGTH = 100;
/** Same 5MB cap as components/submit/evidence-upload.tsx. */
export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
/** DECIMAL(12,2) in reports.amount_lost. */
const MAX_AMOUNT = 9_999_999_999.99;

/** Same image types as components/submit/evidence-upload.tsx, with their extensions. */
export const EVIDENCE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
const EVIDENCE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif"];

export interface CleanDataPoint {
  type: DataPointType;
  value: string;
  normalizedValue: string;
}

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

export function isDataPointType(type: unknown): type is DataPointType {
  return typeof type === "string" && Object.prototype.hasOwnProperty.call(DATA_POINT_TYPES, type);
}

/**
 * Known types only, no empty values, length-capped, at most MAX_DATA_POINTS,
 * and one entry per (type, normalized value) so a submission cannot list the
 * same number twice.
 */
export function sanitizeDataPoints(raw: unknown): Checked<CleanDataPoint[]> {
  if (!Array.isArray(raw)) {
    return { ok: false, error: "At least one data point is required" };
  }
  if (raw.length > MAX_DATA_POINTS * 5) {
    return { ok: false, error: `At most ${MAX_DATA_POINTS} data points per report` };
  }

  const seen = new Set<string>();
  const clean: CleanDataPoint[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Invalid data point" };
    }
    const { type, value } = item as { type?: unknown; value?: unknown };

    if (!isDataPointType(type)) {
      return { ok: false, error: "Invalid data point type" };
    }
    if (value !== undefined && value !== null && typeof value !== "string") {
      return { ok: false, error: "Invalid data point value" };
    }

    // A tab or line break pasted into a detail becomes a space; any other
    // control character still rejects the report below.
    const trimmed = collapseWhitespace(value || "");
    if (!trimmed) continue;
    if (trimmed.length > MAX_VALUE_LENGTH) {
      return {
        ok: false,
        error: `Each detail must be ${MAX_VALUE_LENGTH} characters or fewer`,
      };
    }

    // Identifiers are published (check pages, JSON-LD, the most-reported
    // list), so they may not carry markup or control characters, and an
    // email must be a plain address.
    if (hasUnsafeIdentifierChars(trimmed)) {
      return {
        ok: false,
        error: "Details cannot contain < or >, control characters or invisible formatting characters",
      };
    }

    const normalizedValue = normalizeDataPoint(type, trimmed);
    if (!normalizedValue) continue;

    if (type === "email" && !isValidEmail(normalizedValue)) {
      return { ok: false, error: "Please enter a valid email address" };
    }

    const key = `${type}\u0000${normalizedValue}`;
    if (seen.has(key)) continue;
    seen.add(key);

    clean.push({ type, value: trimmed, normalizedValue });
  }

  if (clean.length === 0) {
    return { ok: false, error: "At least one data point is required" };
  }
  if (clean.length > MAX_DATA_POINTS) {
    return { ok: false, error: `At most ${MAX_DATA_POINTS} data points per report` };
  }

  return { ok: true, value: clean };
}

export function sanitizeDescription(raw: unknown): Checked<string | null> {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "Invalid description" };
  const trimmed = raw.trim();
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer`,
    };
  }
  return { ok: true, value: trimmed || null };
}

export function sanitizePlatform(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, MAX_PLATFORM_LENGTH);
  return trimmed || null;
}

/** Missing → MY (the form's default); anything unrecognised → OTHER. */
export function sanitizeCountry(raw: unknown): Country {
  if (raw === undefined || raw === null || raw === "") return "MY";
  if (typeof raw === "string" && Object.prototype.hasOwnProperty.call(COUNTRIES, raw)) {
    return raw as Country;
  }
  return "OTHER";
}

/** A positive amount that fits the column, else null. */
export function parseAmountLost(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n <= 0 || n > MAX_AMOUNT) return null;
  return Math.round(n * 100) / 100;
}

/** Image type from the file's first bytes, ignoring what the client claims. */
export function sniffImageType(bytes: Uint8Array): string | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return "image/png";
  }
  if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) {
    return "image/gif";
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Accept an evidence file only if its declared type, file extension and
 * actual bytes all say it is one of the allowed images, and it is within the
 * size cap. Returns the content type and extension to store it under.
 */
export function checkEvidenceFile(file: {
  type: string;
  name: string;
  size: number;
  head: Uint8Array;
}): Checked<{ contentType: string; extension: string }> {
  const invalidType = "Evidence must be an image file (JPEG, PNG, WebP, or GIF)";

  if (file.size > MAX_EVIDENCE_BYTES) {
    return { ok: false, error: "Evidence file must be less than 5MB" };
  }
  if (!Object.prototype.hasOwnProperty.call(EVIDENCE_TYPES, file.type)) {
    return { ok: false, error: invalidType };
  }
  const ext = file.name.includes(".")
    ? file.name.split(".").pop()!.toLowerCase()
    : "";
  if (!EVIDENCE_EXTENSIONS.includes(ext)) {
    return { ok: false, error: invalidType };
  }
  const sniffed = sniffImageType(file.head);
  if (!sniffed) {
    return { ok: false, error: invalidType };
  }

  return { ok: true, value: { contentType: sniffed, extension: EVIDENCE_TYPES[sniffed] } };
}

/** Anything with Supabase's storage API (the browser or the service client). */
interface StorageClient {
  storage: { from(bucket: string): { getPublicUrl(path: string): { data: { publicUrl: string } } } };
}

/**
 * This project's public URL prefix for the evidence bucket, built the way
 * /api/submit builds the stored URL (getPublicUrl). Used with
 * evidenceObjectPath by the delete route (what to remove) and the admin
 * dashboard (what to link).
 */
export function evidenceBucketPrefix(client: StorageClient): string {
  return client.storage.from("evidence").getPublicUrl("x").data.publicUrl.replace(/x$/, "");
}

/**
 * The object name inside the evidence bucket for a stored evidence_url, or
 * null. `bucketPrefix` is this project's public URL for the bucket, as
 * getPublicUrl builds it (".../storage/v1/object/public/evidence/"): the URL
 * must have exactly that origin and path prefix, so a URL on any other host
 * can never name an object in our bucket. Uploads are flat file names (old
 * and new naming), so anything with a slash, "..", a query, or an unexpected
 * character is refused rather than passed to storage.remove.
 */
export function evidenceObjectPath(
  url: string | null | undefined,
  bucketPrefix: string
): string | null {
  if (!url) return null;
  let target: URL;
  let prefix: URL;
  try {
    target = new URL(url);
    prefix = new URL(bucketPrefix);
  } catch {
    return null;
  }
  if (target.origin !== prefix.origin || target.search || target.hash) return null;
  const base = prefix.pathname.endsWith("/") ? prefix.pathname : `${prefix.pathname}/`;
  if (!target.pathname.startsWith(base)) return null;
  let name: string;
  try {
    name = decodeURIComponent(target.pathname.slice(base.length));
  } catch {
    return null;
  }
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) && !name.includes("..") ? name : null;
}
