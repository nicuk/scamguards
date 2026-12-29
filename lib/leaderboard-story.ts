/**
 * The story under a most-reported entry, as the browser receives it: its
 * shape, the check that a cached value still has that shape, and how its
 * date reads. No masking code here (that is lib/leaderboard-stories.ts,
 * server side), so client bundles stay small.
 */

/** About two lines in the list. */
export const STORY_MAX_CHARS = 140;

export interface Story {
  /** Masked by buildReportSnippet, at most STORY_MAX_CHARS. */
  text: string;
  /** The report's created_at (ISO). */
  reportedAt: string;
  /** The list or warning it was copied from (lib/report-origin.ts); absent for a user's report. */
  copiedFrom?: string;
}

export function validDate(v: unknown): v is string {
  return typeof v === "string" && !Number.isNaN(new Date(v).getTime());
}

/** What parseLeaderboardRows accepts as a story: anything else becomes null. */
export function parseStory(raw: unknown): Story | null {
  if (!raw || typeof raw !== "object") return null;
  const { text, reportedAt, copiedFrom } = raw as Record<string, unknown>;
  if (typeof text !== "string" || text.trim() === "" || Array.from(text).length > STORY_MAX_CHARS) return null;
  if (!validDate(reportedAt)) return null;
  return typeof copiedFrom === "string" && copiedFrom ? { text, reportedAt, copiedFrom } : { text, reportedAt };
}

/**
 * "today", "yesterday", "3 days ago", "2 weeks ago", "4 months ago",
 * "over a year ago", and in Malay. Whole days, so the server and the
 * browser agree except right at midnight.
 */
export function relativeDay(iso: string, now: number, lang: "en" | "ms"): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const days = Math.max(0, Math.floor((now - then) / 86_400_000));
  const ms = lang === "ms";
  if (days === 0) return ms ? "hari ini" : "today";
  if (days === 1) return ms ? "semalam" : "yesterday";
  if (days < 14) return ms ? `${days} hari lalu` : `${days} days ago`;
  if (days < 60) {
    const w = Math.floor(days / 7);
    return ms ? `${w} minggu lalu` : `${w} weeks ago`;
  }
  if (days < 365) {
    const m = Math.floor(days / 30);
    return ms ? `${m} bulan lalu` : `${m} months ago`;
  }
  return ms ? "lebih setahun lalu" : "over a year ago";
}

export const STORY_COPY = {
  en: { wrote: "A reporter wrote", copied: (from: string) => `Copied from ${from}` },
  ms: { wrote: "Pelapor menulis", copied: (from: string) => `Disalin daripada ${from}` },
} as const;
