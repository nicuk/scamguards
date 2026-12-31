import type { Language } from "@/lib/i18n";
import { QWEN_CHAT_URL } from "@/lib/ai/qwen";
import { dataPointLabel } from "@/lib/labels";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";

export interface AnalysisResult {
  status: "suspicious" | "no_known_info" | "clear";
  confidence: number;
  summary: string;
  matched_fields: string[];
  factors: {
    factor: string;
    impact: "positive" | "negative" | "neutral";
  }[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MatchedReport = Record<string, any>;

/** Counts computed by get_identifier_trust (see lib/trust.ts). */
export interface SearchTrustContext {
  /** Separate reporters behind the most-reported matched identifier. */
  distinctSources: number;
}

/**
 * Per-report facts kept apart on purpose: an attached file is not a check,
 * and only a moderator sets is_verified.
 */
function reportFacts(matchedReports: MatchedReport[]) {
  return {
    evidenceCount: matchedReports.filter((r) => r.evidence_url).length,
    moderatorVerifiedCount: matchedReports.filter((r) => r.is_verified).length,
    disputedCount: matchedReports.filter((r) => r.is_disputed).length,
  };
}

/** How long to wait for the AI sentence before showing the standard one. */
const SUMMARY_TIMEOUT_MS = 6000;

/** One plain-text answer from Qwen. Throws when there is none. */
async function callQwen(prompt: string): Promise<string> {
  const apiKey = process.env.DASHSCOPE_API_KEY;
  if (!apiKey) {
    throw new Error("DASHSCOPE_API_KEY is not configured");
  }

  const response = await fetch(QWEN_CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "qwen-plus",
      messages: [
        {
          role: "system",
          content: `You write one short summary for ScamGuards Malaysia, a site where people report suspected scammers.
- Use only the facts you are given. Do not add numbers, dates or details.
- Reports are not proof. Never say that someone is a scammer, and never say that they are safe.
- Use plain, neutral words.
- Reply with the summary only: 1 or 2 sentences, no heading, no quotation marks, no Markdown.`,
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 200,
    }),
    signal: AbortSignal.timeout(SUMMARY_TIMEOUT_MS),
  });

  if (!response.ok) {
    console.error("Qwen API error:", await response.text());
    throw new Error(`Qwen API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content ?? "";
}

/**
 * The AI's sentence when it is fit to show, else null. It is written about a
 * reported person, so it is refused when it is empty or long, uses a number
 * we did not give it, calls someone a scammer, or calls them safe.
 */
export function usableSummary(text: string, facts: string): string | null {
  const summary = text.trim().replace(/\s+/g, " ");
  if (!summary || summary.length > 400) return null;
  const given = new Set(facts.match(/\d+/g) ?? []);
  if ((summary.match(/\d+/g) ?? []).some((n) => !given.has(n))) return null;
  if (/\b(is|are|ialah|adalah|seorang) (an? |the )?(\w+ )?(scammers?|fraudsters?|penipu)\b/i.test(summary)) return null;
  if (/\b(safe|trustworthy|legitimate|selamat|sah|dipercayai)\b/i.test(summary)) return null;
  return summary;
}

/**
 * What the AI is told: our own counts, and nothing a visitor or a reporter
 * typed. The results page takes its search from the link, so text from there
 * could otherwise tell the AI what to write.
 */
function summaryFacts(matchedReports: MatchedReport[], trust: SearchTrustContext): string {
  const { evidenceCount, moderatorVerifiedCount, disputedCount } = reportFacts(matchedReports);
  const kinds = Array.from(new Set(matchedReports.map((r) => scamTypeShortLabel(r.scam_type, "en"))));
  return [
    `Reports that mention what was searched: ${matchedReports.length}`,
    trust.distinctSources > 0 && `Separate reporters: ${trust.distinctSources}`,
    `Kinds of scam reported: ${kinds.join(", ")}`,
    moderatorVerifiedCount > 0 && `Reports checked by a moderator: ${moderatorVerifiedCount}`,
    evidenceCount > 0 && `Reports with a file attached that nobody has reviewed: ${evidenceCount}`,
    disputedCount > 0 && `Reports a moderator found may be wrong after a dispute: ${disputedCount}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * The verdict, the percentage and the reasons come from fixed rules over the
 * reports. The AI only writes the summary sentence, and the standard sentence
 * is shown when it cannot.
 */
export async function analyzeSearchResults(
  matchedReports: MatchedReport[],
  trust: SearchTrustContext = { distinctSources: 0 },
  lang: Language = "en"
): Promise<AnalysisResult> {
  const tr = (en: string, ms: string) => (lang === "ms" ? ms : en);
  // If no matches, return early
  if (matchedReports.length === 0) {
    return {
      status: "no_known_info",
      confidence: 95,
      summary: tr(
        "No matching reports were found in our database for the information you provided.",
        "Tiada laporan yang sepadan dijumpai dalam pangkalan data kami untuk maklumat yang anda beri."
      ),
      matched_fields: [],
      factors: [
        {
          factor: tr("No matching data points found in database", "Tiada maklumat sepadan dalam pangkalan data"),
          impact: "neutral",
        },
      ],
    };
  }

  const analysis = ruleBasedAnalysis(matchedReports, trust, tr);
  const facts = summaryFacts(matchedReports, trust);
  try {
    const written = await callQwen(
      `${facts}\n\nWrite the summary in ${tr("English", "simple Bahasa Melayu as used in Malaysia")}. End by telling the reader to be careful.`
    );
    const summary = usableSummary(written, facts);
    if (!summary) throw new Error(`AI summary refused: ${written.slice(0, 200)}`);
    return { ...analysis, summary };
  } catch (error) {
    console.error("Standard summary shown, AI summary failed:", error);
    return analysis;
  }
}

/** Status, percentage, reasons and the standard summary, from the reports alone. */
function ruleBasedAnalysis(
  matchedReports: MatchedReport[],
  trust: SearchTrustContext,
  tr: (en: string, ms: string) => string
): AnalysisResult {
  const matchedTypes = new Set<string>();
  matchedReports.forEach((r) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.matched_points.forEach((p: any) => matchedTypes.add(p.type));
  });

  const { evidenceCount, moderatorVerifiedCount, disputedCount } =
    reportFacts(matchedReports);
  
  // Calculate confidence based on rules
  let confidence = 50;
  const factors: AnalysisResult["factors"] = [];

  // More separate reporters = higher confidence. Repeat reports from one
  // reporter do not count again.
  if (trust.distinctSources >= 3) {
    confidence += 20;
    factors.push({
      factor: tr(
        `Found in ${matchedReports.length} reports from ${trust.distinctSources} separate reporters`,
        `Dijumpai dalam ${matchedReports.length} laporan daripada ${trust.distinctSources} pelapor berasingan`
      ),
      impact: "negative",
    });
  } else if (matchedReports.length >= 1) {
    confidence += 10;
    factors.push({
      factor:
        trust.distinctSources >= 2
          ? tr(
        `Found in ${matchedReports.length} reports from ${trust.distinctSources} separate reporters`,
        `Dijumpai dalam ${matchedReports.length} laporan daripada ${trust.distinctSources} pelapor berasingan`
      )
          : tr(
        `Found in ${matchedReports.length} report(s)`,
        `Dijumpai dalam ${matchedReports.length} laporan`
      ),
      impact: "negative",
    });
  }

  // A moderator's check matters most
  if (moderatorVerifiedCount > 0) {
    confidence += 15;
    factors.push({
      factor: tr(
        `${moderatorVerifiedCount} report(s) checked by a moderator`,
        `${moderatorVerifiedCount} laporan telah disemak oleh moderator`
      ),
      impact: "negative",
    });
  }

  // Attached evidence helps a little, but nobody has reviewed it
  if (evidenceCount > 0) {
    confidence += 5;
    factors.push({
      factor: tr(
        `${evidenceCount} report(s) include an evidence file (not yet reviewed)`,
        `${evidenceCount} laporan ada fail bukti (belum disemak)`
      ),
      impact: "negative",
    });
  }

  // A dispute a moderator upheld reduces confidence (filing one does not)
  if (disputedCount > 0) {
    confidence -= 10;
    factors.push({
      factor: tr(
        `${disputedCount} report(s) have a dispute upheld by a moderator`,
        `${disputedCount} laporan ada pertikaian yang diterima moderator`
      ),
      impact: "positive",
    });
  }

  // Multiple data types matching is more significant
  if (matchedTypes.size >= 2) {
    confidence += 10;
    factors.push({
      factor: tr(
        `Multiple data types matched (${Array.from(matchedTypes).join(", ")})`,
        `Lebih daripada satu jenis maklumat sepadan (${Array.from(matchedTypes).map((t) => dataPointLabel(t, "ms")).join(", ")})`
      ),
      impact: "negative",
    });
  }

  confidence = Math.max(0, Math.min(100, confidence));

  return {
    status: matchedReports.length > 0 ? "suspicious" : "no_known_info",
    confidence,
    summary:
      matchedReports.length > 0
        ? tr(
        `The information you searched has appeared in ${matchedReports.length} previous report(s). Please exercise caution.`,
        `Maklumat yang anda semak pernah muncul dalam ${matchedReports.length} laporan. Sila berhati-hati.`
      )
        : tr("No matching reports found.", "Tiada laporan yang sepadan dijumpai."),
    matched_fields: Array.from(matchedTypes),
    factors,
  };
}
