/**
 * The short story under each most-reported entry: one masked excerpt from
 * that identifier's reports.
 *
 * Per identifier: the most recent report that is ACTIVE, NOT DISPUTED, and
 * whose description gives a usable snippet through lib/report-snippet.ts
 * (the masking the home page's recent-reports strip uses: numbers, emails,
 * handles, links and likely names masked; nothing when too much would be
 * masked). Only the masked snippet and the report's date leave this module:
 * never the description, the report id or anything about the reporter. No
 * usable snippet means no story (null), never a placeholder.
 *
 * Read with one query for the whole list (lib/leaderboard-data.ts, inside
 * the cached read), never one per row.
 */

import { buildReportSnippet } from "@/lib/report-snippet";
import { publicListSource } from "@/lib/report-origin";
import { STORY_MAX_CHARS, validDate, type Story } from "@/lib/leaderboard-story";

export type { Story };

/** Newest matching reports read for a whole list at most. */
export const STORY_ROW_LIMIT = 1000;
/** Rows read for one identifier the capped list read left without a story. */
export const STORY_FOLLOW_UP_ROWS = 25;

/** One row of the batched read: a report with the data points it matched. */
export interface StoryReportRow {
  description?: unknown;
  created_at?: unknown;
  status?: unknown;
  is_disputed?: unknown;
  data_points?: unknown;
}

export interface StoryKey {
  type: string;
  normalized_value: string;
}

export const storyKey = (type: string, value: string) => `${type}\u0000${value}`;

/**
 * The story for each identifier asked for, from the rows of the batched
 * read. Rows that are not active, are disputed, have no date or no usable
 * snippet are skipped; per identifier the newest usable one wins.
 */
export function pickStories(rows: unknown, wanted: StoryKey[]): Map<string, Story> {
  const want = new Set(wanted.map((w) => storyKey(w.type, w.normalized_value)));
  const out = new Map<string, Story>();
  if (!Array.isArray(rows)) return out;

  const usable = (rows as StoryReportRow[])
    .filter(
      (r) =>
        r &&
        typeof r === "object" &&
        r.status === "active" &&
        r.is_disputed === false &&
        validDate(r.created_at)
    )
    .sort((a, b) => new Date(b.created_at as string).getTime() - new Date(a.created_at as string).getTime());

  for (const report of usable) {
    const points = Array.isArray(report.data_points) ? report.data_points : [];
    const keys = points
      .filter((p): p is StoryKey => !!p && typeof p.type === "string" && typeof p.normalized_value === "string")
      .map((p) => storyKey(p.type, p.normalized_value))
      .filter((k) => want.has(k) && !out.has(k));
    if (keys.length === 0) continue;
    const text = buildReportSnippet(report.description, STORY_MAX_CHARS);
    if (!text) continue;
    const copiedFrom = publicListSource(report.description as string);
    const story: Story = { text, reportedAt: report.created_at as string };
    if (copiedFrom) story.copiedFrom = copiedFrom;
    for (const k of keys) out.set(k, story);
  }
  return out;
}

