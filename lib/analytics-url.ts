/**
 * What GA4 may know about the page: origin and path, nothing else.
 *
 * Searched and reported identifiers travel in URLs (/results?value_0=…,
 * /submit?value=…, /check/phone/60123456789), and gtag would otherwise send
 * the full URL and the page title with every hit. components/analytics.tsx
 * and lib/analytics.ts pass every page_location, page_referrer and
 * page_title through these functions.
 */

/** Replaces the identifier segment of a check page path. */
export const CHECK_ID_PLACEHOLDER = "_id";
/** Page title sent for check pages, whose real title contains the identifier. */
export const CHECK_PAGE_TITLE = "Check page | ScamGuards";

const CHECK_PATH = /^\/check\/([^/]+)\/[^/]+(\/.*)?$/i;

/**
 * A path segment that looks like a phone number, account number or email:
 * anything with an @, or six or more digits once spaces, + - . ( ) and
 * their URL encodings are ignored. Backstop for any route that puts an
 * identifier in its path, not only /check.
 */
export function looksLikeIdentifier(segment: string): boolean {
  let s = segment;
  try {
    s = decodeURIComponent(segment);
  } catch {
    // keep the raw segment
  }
  if (s.includes("@")) return true;
  return /^[\d\s+\-.()_]+$/.test(s) && s.replace(/\D/g, "").length >= 6;
}

export function scrubPath(pathname: string): string {
  const m = CHECK_PATH.exec(pathname);
  const path = m ? `/check/${m[1]}/${CHECK_ID_PLACEHOLDER}${m[2] ?? ""}` : pathname;
  return path
    .split("/")
    .map((seg) => (seg && looksLikeIdentifier(seg) ? CHECK_ID_PLACEHOLDER : seg))
    .join("/");
}

/** origin + scrubbed path, no query, no hash. Null when it is not a URL. */
export function scrubPageUrl(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  return `${u.origin}${scrubPath(u.pathname)}`;
}

/**
 * A referrer on this site is scrubbed like a page URL; any other site is
 * reduced to its origin (a search engine's URL can hold the searched
 * number too). Empty when there is none.
 */
export function scrubReferrer(referrer: string, siteOrigin: string): string {
  if (!referrer) return "";
  let u: URL;
  try {
    u = new URL(referrer);
  } catch {
    return "";
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "";
  if (u.origin === siteOrigin) return scrubPageUrl(referrer) ?? "";
  return `${u.origin}/`;
}

/** The title to report: a fixed one on check pages, the real one elsewhere. */
export function scrubTitle(pathname: string, title: string): string {
  return CHECK_PATH.test(pathname) ? CHECK_PAGE_TITLE : title;
}

/** The page fields every GA hit should carry for the given location. */
export function scrubbedPageFields(
  loc: { href: string; origin: string; pathname: string },
  title: string,
  referrer: string
): { page_location: string; page_referrer: string; page_title: string } {
  return {
    page_location: scrubPageUrl(loc.href) ?? `${loc.origin}${scrubPath(loc.pathname)}`,
    page_referrer: scrubReferrer(referrer, loc.origin),
    page_title: scrubTitle(loc.pathname, title),
  };
}
