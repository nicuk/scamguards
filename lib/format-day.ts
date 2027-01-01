import type { Language } from "@/lib/i18n";

/** "31 December 2026" or "31 Disember 2026", from a YYYY-MM-DD date. */
export function formatDay(iso: string, lang: Language): string {
  return new Date(iso).toLocaleDateString(lang === "ms" ? "ms-MY" : "en-MY", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
