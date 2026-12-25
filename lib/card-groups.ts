/**
 * Report links for card trading groups: /kad/1, /kad/2 and /kad/3, one per
 * group. Each is the ordinary report form with "Collectibles scam" already
 * chosen.
 *
 * One path per group, not a query parameter: analytics drops every query
 * string (lib/analytics-url.ts), so only the path can tell groups apart.
 * The number says which link was opened, never who opened it. Which group has
 * which number is kept by the owner, not in this public repository.
 */

import type { ScamType } from "@/lib/constants";

export const CARD_GROUP_IDS = ["1", "2", "3"] as const;

export const CARD_SCAM_TYPE: ScamType = "collectibles_scam";

/**
 * The type to use for a story the AI read on a card link. It keeps a specific
 * other type (a loan scam reported from a card group is still a loan scam),
 * but a missing or general one becomes the card type.
 */
export function cardLinkScamType(read: ScamType | null | undefined): ScamType {
  return !read || read === "other" || read === "ecommerce_scam" ? CARD_SCAM_TYPE : read;
}
