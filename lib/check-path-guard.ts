import {
  canonicalizeIdentifier,
  isCheckType,
  isValidCanonicalIdentifier,
} from "@/lib/utils/check-url";

/**
 * Which /check URLs can ever be a page. middleware.ts answers 404 for every
 * other /check URL before the route renders, so an impossible URL
 * (/check/foo/123, /check/phone/abc) never writes an entry into the ISR
 * cache. Pure and edge-safe: no database, no Node APIs.
 *
 * A URL that is merely not canonical (/check/phone/012-345%206789,
 * /check/email/Foo%40Bar.com) passes, so the page can still 308 it to the
 * canonical form.
 */

/** Page numbers of /check/<type>/halaman/<n>: plain numbers from 2 to 9999. */
export function parseIndexPageNumber(raw: string): number | null {
  // Page 1 lives at /check/<type>
  if (!/^[1-9]\d{0,3}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 2 ? n : null;
}

/** The share-preview images Next serves under each check page. */
export const CHECK_IMAGE_SEGMENTS = ["opengraph-image", "twitter-image"] as const;

export function isPossibleCheckPath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "check") return true; // not ours
  const [, type, id, page, ...rest] = parts;
  if (rest.length > 0) return false;
  if (type === undefined) return true; // /check
  if (!isCheckType(type)) return false;
  if (id === undefined) return true; // /check/<type>
  if (id === "halaman" && page !== undefined) return parseIndexPageNumber(page) !== null;
  if (page !== undefined && !(CHECK_IMAGE_SEGMENTS as readonly string[]).includes(page)) return false;
  return isValidCanonicalIdentifier(type, canonicalizeIdentifier(type, id));
}
