/**
 * Lightweight credibility scoring for report submissions.
 * No AI calls — pure heuristics, and no state: the caller supplies the recent
 * template counts (read from report_sources), so the result is the same on
 * every serverless instance.
 * Returns a score from 0-100 and flags.
 */

import { createHash } from "crypto";

export interface CredibilityResult {
  score: number;
  flags: string[];
  level: "high" | "medium" | "low";
}

/** How often this description's template was seen in the last hour. */
export interface TemplateCounts {
  /** Earlier submissions with the same template from this source. */
  sameSourceLastHour: number;
  /** Earlier submissions with the same template from any source, this source's included. */
  allSourcesLastHour: number;
}

export const NO_TEMPLATE_HISTORY: TemplateCounts = {
  sameSourceLastHour: 0,
  allSourcesLastHour: 0,
};

function countWords(text: string): number {
  return text ? text.split(/\s+/).length : 0;
}

/**
 * Fingerprint of a description with numbers, short words and punctuation
 * removed, so "lost RM500" and "lost RM800" share a template. Null for
 * descriptions under 3 words, which are too short to call a template.
 */
export function templateHash(description: string | null): string | null {
  const text = (description || "").trim();
  if (countWords(text) < 3) return null;

  const normalized = text
    .toLowerCase()
    .replace(/\d+/g, "N")             // numbers → N
    .replace(/\b\w{1,3}\b/g, "")       // strip short words
    .replace(/[^\w\s]/g, "")           // strip punctuation
    .replace(/\s+/g, " ")             // collapse whitespace
    .trim();

  return createHash("sha256").update(normalized).digest("hex").slice(0, 32);
}

export function scoreCredibility(
  description: string | null,
  dataPointCount: number,
  scamType: string,
  templateCounts: TemplateCounts
): CredibilityResult {
  const flags: string[] = [];
  let score = 50; // start neutral

  const text = (description || "").trim();
  const wordCount = countWords(text);

  // --- Data quality signals ---

  // Has any description at all
  if (wordCount === 0) {
    score -= 10;
    flags.push("no_description");
  } else if (wordCount >= 10) {
    score += 15;
  } else if (wordCount >= 5) {
    score += 5;
  }

  // Multiple data points = more effort = more likely genuine
  if (dataPointCount >= 3) score += 10;
  else if (dataPointCount >= 2) score += 5;

  if (scamType && scamType !== "other") score += 5;

  // Combined low-effort signal: no description + generic type + minimal data
  if (wordCount === 0 && (!scamType || scamType === "other") && dataPointCount <= 1) {
    score -= 10;
    flags.push("zero_effort");
  }

  // --- Template / spam detection ---
  // Same weights as the old in-memory counter: the 2nd use of a template from
  // one source is "similar_recent", the 3rd+ is "template_spam"; the 5th+ use
  // across all sources is "mass_template".
  if (wordCount >= 3) {
    if (templateCounts.sameSourceLastHour >= 2) {
      score -= 30;
      flags.push("template_spam");
    } else if (templateCounts.sameSourceLastHour === 1) {
      score -= 10;
      flags.push("similar_recent");
    }

    if (templateCounts.allSourcesLastHour >= 4) {
      score -= 40;
      flags.push("mass_template");
    }
  }

  // --- Clamp and classify ---
  score = Math.max(0, Math.min(100, score));

  const level: CredibilityResult["level"] =
    score >= 60 ? "high" :
    score >= 35 ? "medium" : "low";

  return { score, flags, level };
}
