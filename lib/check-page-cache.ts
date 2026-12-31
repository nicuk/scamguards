import { revalidatePath, unstable_cache } from "next/cache";
import {
  buildCheckPath,
  canonicalizeIdentifier,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { SCAM_TYPES } from "@/lib/scam-data";

/**
 * Keeping the cached /check pages honest.
 *
 * The check pages, the /check index and the sitemap are cached (ISR, 300 s).
 * Without these calls a moderator's change, or a new report, would show only
 * when that cache expired. Every helper here is safe to call from a route
 * handler after its write has succeeded: it never throws, and a failure is
 * logged (the write is already saved, and the page expires within 300 s
 * anyway).
 */

/** How long a page that could not read the database is kept before it reads again. */
export const CHECK_RETRY_AFTER_FAILURE_SECONDS = 60;

const DATA_TYPE_TO_CHECK_TYPE: Record<string, CheckType> = {
  phone: "phone",
  email: "email",
  bank_account: "account",
};

function revalidate(path: string, type: "page" | "layout" | undefined, reason: string): void {
  try {
    if (type) revalidatePath(path, type);
    else revalidatePath(path);
  } catch (error) {
    console.error(`revalidatePath(${path}) after ${reason} failed:`, error);
  }
}

/**
 * Guides that list reported identifiers: reportedType in lib/scam-data.ts and
 * reportedList in lib/landing-pages.ts. Each guide has an English and a Malay
 * page (app/ms/scams).
 */
export const GUIDES_LISTING_REPORTS = [
  ...SCAM_TYPES.filter((s) => s.reportedType).flatMap((s) => [`/scams/${s.slug}`, `/ms/scams/${s.slug}`]),
  ...LANDING_PAGES.filter((p) => p.reportedList).map((p) => `/${p.slug}`),
];

/**
 * After a moderator changes a report or a dispute: every page under /check
 * (each identifier's page, the index and its pagination), the sitemap and
 * the guides that list reported identifiers rebuild on their next request.
 * A moderator action can touch any of them
 * (hiding a report, upholding a dispute), and it is rare, so clear them all.
 */
export function refreshAllCheckPages(reason: string): void {
  revalidate("/check", "layout", reason);
  revalidate("/sitemap.xml", undefined, reason);
  // They list reported identifiers too (components/reported-by-type.tsx)
  for (const path of GUIDES_LISTING_REPORTS) revalidate(path, undefined, reason);
}

export interface DataPointRef {
  type: string;
  normalized_value?: string | null;
  value?: string | null;
}

/**
 * The paths a new report changes: the page of each phone, email or bank
 * account it names, the /check index, and the index of each of those types.
 * Values that are not a valid identifier, and types without a check page,
 * are skipped. Sorted and without duplicates.
 */
export function checkPathsFor(dataPoints: DataPointRef[]): string[] {
  const paths = new Set<string>();
  for (const point of dataPoints) {
    if (!point || !Object.prototype.hasOwnProperty.call(DATA_TYPE_TO_CHECK_TYPE, point.type)) continue;
    const type = DATA_TYPE_TO_CHECK_TYPE[point.type];
    const raw = point.normalized_value ?? point.value;
    if (typeof raw !== "string" || !raw) continue;
    const canonical = canonicalizeIdentifier(type, raw);
    if (!isValidCanonicalIdentifier(type, canonical)) continue;
    paths.add(buildCheckPath(type, canonical));
    paths.add(`/check/${type}`);
    paths.add("/check");
  }
  return Array.from(paths).sort();
}

/**
 * After a new report is saved: rebuild the pages it changes on their next
 * request, so a number opened before its first report stops showing 404.
 */
export function refreshCheckPagesFor(dataPoints: DataPointRef[], reason = "new report"): void {
  let paths: string[];
  try {
    paths = checkPathsFor(dataPoints);
  } catch (error) {
    console.error(`could not work out the check pages to refresh after ${reason}:`, error);
    return;
  }
  for (const path of paths) revalidate(path, undefined, reason);
}

// Calling an unstable_cache function lowers the revalidate time of the page
// being rendered to the function's own (Next 14.2 keeps the smallest one).
// This one stores nothing useful; it only shortens the page's lifetime. The
// same technique as lib/leaderboard-data.ts.
const shortenPageLifetime = unstable_cache(async () => true, ["check-pages-retry-after-failure"], {
  revalidate: CHECK_RETRY_AFTER_FAILURE_SECONDS,
});

/**
 * Keep the page being rendered for CHECK_RETRY_AFTER_FAILURE_SECONDS only,
 * because it rendered without its data. Never throws.
 */
export async function keepCheckPageShortLived(reason: string): Promise<void> {
  try {
    await shortenPageLifetime();
  } catch (error) {
    console.error(`could not shorten the page lifetime after ${reason}:`, error);
  }
}
