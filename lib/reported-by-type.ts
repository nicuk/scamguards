import type { IndexableCheckPage } from "@/lib/check-pages";

/** Fewer than this says nothing useful about a scam type, so show no list. */
export const MIN_REPORTED_TO_SHOW = 5;
/** Rows shown on the guide; the rest are in the /check index. */
export const REPORTED_LIST_SIZE = 10;

/** What a guide's reported list shows, or null for no list at all. */
export function reportedListView(
  pages: IndexableCheckPage[] | null
): { total: number; items: IndexableCheckPage[] } | null {
  if (!pages || pages.length < MIN_REPORTED_TO_SHOW) return null;
  return { total: pages.length, items: pages.slice(0, REPORTED_LIST_SIZE) };
}
