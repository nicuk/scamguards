/**
 * GA4 events. GA is loaded by components/analytics.tsx (gtag.js, only when
 * NEXT_PUBLIC_GA_ID is set); this sends events through the global gtag it
 * defines, and does nothing when GA is not on the page.
 *
 * No identifier, description, name or any other text a person typed goes
 * into an event:
 * - each event has a fixed set of parameters, each a number, a boolean or
 *   one of a few fixed words; anything else is dropped by
 *   sanitizeEventParams before it is sent;
 * - the page fields gtag attaches to every hit (page_location,
 *   page_referrer, page_title) are sent scrubbed (lib/analytics-url.ts: no
 *   query string, no check page identifier), here and in the page_view
 *   that components/analytics.tsx sends.
 * Pinned by lib/__tests__/analytics.test.ts and analytics-url.test.ts.
 *
 * Outside this code: GA4's Enhanced measurement sends hits of its own
 * (history page views, outbound clicks, site search, form interactions);
 * the owner must switch those off as listed in components/analytics.tsx.
 */

import { scrubbedPageFields } from "@/lib/analytics-url";

export type SearchResultKind = "found" | "none";
/** Where a report was started from. */
export type ReportEntry = "results_none" | "results_found" | "check_page" | "card_group" | "direct";

type EventSpec = Record<string, "number" | "boolean" | readonly string[]>;

const ENTRY_VALUES = ["results_none", "results_found", "check_page", "card_group", "direct"] as const;
const ID_TYPES = [
  "phone", "email", "bank_account", "whatsapp", "telegram", "ewallet",
  "social_media", "website", "crypto_wallet", "name", "company", "mixed",
] as const;

export const EVENT_SPECS = {
  /** A search finished. result: found (matching reports) or none. */
  search: { result: ["found", "none"], input_count: "number", id_type: ID_TYPES },
  /** Someone clicked a "report it" link on the results page. */
  report_invite_click: { result: ["found", "none"] },
  /** First interaction with the report form, once per visit to the page. */
  report_started: { entry: ENTRY_VALUES, prefilled: "boolean" },
  /** /api/submit accepted a report. detail_score is lib/report-detail.ts. */
  report_submitted: {
    detail_score: "number",
    detail_max: "number",
    has_evidence: "boolean",
    pending: "boolean",
    entry: ENTRY_VALUES,
    batch: "boolean",
  },
  /** The WhatsApp share button on the thank-you screen. */
  report_shared: { channel: ["whatsapp"] },
  /**
   * A share of a reported identifier's check page, from the home Top 10, the
   * most-reported list or the check page. Never the identifier itself: its
   * type, its rank on the list (none on the check page) and the channel.
   */
  leaderboard_shared: {
    channel: ["whatsapp", "facebook", "copy", "native"],
    id_type: ["phone", "email", "bank_account"],
    rank: "number",
    surface: ["home_top10", "most_reported", "check_page"],
  },
} as const satisfies Record<string, EventSpec>;

export type AnalyticsEvent = keyof typeof EVENT_SPECS;

type ParamValue<S> = S extends "number" ? number : S extends "boolean" ? boolean : S extends readonly (infer V)[] ? V : never;
export type EventParams<E extends AnalyticsEvent> = {
  [K in keyof (typeof EVENT_SPECS)[E]]?: ParamValue<(typeof EVENT_SPECS)[E][K]>;
};

/**
 * Keep only the parameters this event declares, with a value of the declared
 * kind. A string is kept only when it is one of the declared words, so free
 * text can never get through, even from a caller that casts its way past
 * the types.
 */
export function sanitizeEventParams(
  event: string,
  params: Record<string, unknown> | undefined
): Record<string, string | number | boolean> | null {
  if (!Object.prototype.hasOwnProperty.call(EVENT_SPECS, event)) return null;
  const spec = EVENT_SPECS[event as AnalyticsEvent] as EventSpec;
  const out: Record<string, string | number | boolean> = {};
  for (const [key, kind] of Object.entries(spec)) {
    const value = params?.[key];
    if (value === undefined) continue;
    if (kind === "number") {
      if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    } else if (kind === "boolean") {
      if (typeof value === "boolean") out[key] = value;
    } else if (typeof value === "string" && kind.includes(value)) {
      out[key] = value;
    }
  }
  return out;
}

type Gtag = (command: "event", name: string, params: Record<string, unknown>) => void;

export function trackEvent<E extends AnalyticsEvent>(event: E, params?: EventParams<E>): void {
  if (typeof window === "undefined") return;
  const clean = sanitizeEventParams(event, params as Record<string, unknown> | undefined);
  if (!clean) return;
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (typeof gtag !== "function") return;
  const page =
    typeof document !== "undefined" && window.location
      ? scrubbedPageFields(window.location, document.title, document.referrer)
      : null;
  try {
    // Page fields last, so nothing can override them with a raw URL.
    gtag("event", event, page ? { ...clean, page_location: page.page_location, page_title: page.page_title } : clean);
  } catch (error) {
    console.error("Analytics event failed:", event, error);
  }
}

/** The data type of a search, or "mixed" for several types. */
export function searchIdType(types: string[]): EventParams<"search">["id_type"] {
  const unique = Array.from(new Set(types));
  if (unique.length !== 1) return "mixed";
  return (ID_TYPES as readonly string[]).includes(unique[0])
    ? (unique[0] as (typeof ID_TYPES)[number])
    : undefined;
}

/** The "from" query parameter our own report links add, read back. */
export function reportEntryFrom(search: string, prefilled: boolean): ReportEntry {
  let from: string | null = null;
  try {
    from = new URLSearchParams(search).get("from");
  } catch {
    from = null;
  }
  if (from === "results_none" || from === "results_found") return from;
  // The check page's "This happened to me too" link carries no "from".
  return prefilled ? "check_page" : "direct";
}
