import type { Language } from "@/lib/i18n";
import { dataPointLabel } from "@/lib/labels";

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

export interface SearchInput {
  type: string;
  value: string;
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

/**
 * Call Qwen API via DashScope for analysis
 */
async function callQwen(prompt: string): Promise<string> {
  const apiKey = process.env.DASHSCOPE_API_KEY;
  
  if (!apiKey) {
    throw new Error("DASHSCOPE_API_KEY is not configured");
  }

  const response = await fetch(
    "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "qwen-turbo",
        messages: [
          {
            role: "system",
            content: `You are a fraud risk analyst for ScamGuards Malaysia. Analyze search results and provide risk assessments.

IMPORTANT GUIDELINES:
- Use neutral, non-accusatory language
- State facts, not accusations
- "Suspicious" means matching reports exist, not confirmed fraud
- Always explain the factors that influenced your assessment
- Be helpful but cautious`,
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 500,
      }),
    }
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("Qwen API error:", error);
    throw new Error(`Qwen API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || "";
}

/**
 * Analyze search results using Qwen AI
 */
export async function analyzeSearchResults(
  inputs: SearchInput[],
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

  // Build prompt with context
  const inputSummary = inputs
    .map((i) => `- ${i.type}: ${i.value}`)
    .join("\n");

  const matchSummary = matchedReports
    .map((r, idx) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const points = r.matched_points.map((p: any) => p.type).join(", ");
      const verified = r.is_verified ? "(checked by a moderator)" : "(not checked by a moderator)";
      const evidence = r.evidence_url ? "(evidence file attached, not reviewed)" : "";
      const disputed = r.is_disputed ? "(a moderator upheld a dispute against this report)" : "";
      return `${idx + 1}. Scam type: ${r.scam_type} ${verified} ${evidence} ${disputed}\n   Matched: ${points}\n   Date: ${new Date(r.created_at).toLocaleDateString()}`;
    })
    .join("\n");

  const { evidenceCount, moderatorVerifiedCount, disputedCount } =
    reportFacts(matchedReports);

  const prompt = `Analyze these search results and provide a fraud risk assessment.

USER SEARCHED FOR:
${inputSummary}

DATABASE MATCHES FOUND: ${matchedReports.length} report(s)
${matchSummary}

ADDITIONAL CONTEXT:
- Separate reporters (for the most-reported detail): ${trust.distinctSources}
  (several reports from one reporter count once; weigh this more than the number of reports)
- Reports with an evidence file attached (not reviewed by anyone): ${evidenceCount}
- Reports checked and verified by a moderator: ${moderatorVerifiedCount}
- Reports where a moderator upheld a dispute (the reported party showed it may be wrong): ${disputedCount}

${tr("", "Write the summary and every factor in simple Bahasa Melayu as used in Malaysia. Keep the JSON keys and the status and impact values in English.\n\n")}Respond in JSON format only:
{
  "status": "suspicious" | "no_known_info" | "clear",
  "confidence": 0-100,
  "summary": "1-2 sentence factual explanation",
  "matched_fields": ["list of matched data types"],
  "factors": [
    {"factor": "description of factor", "impact": "positive" | "negative" | "neutral"}
  ]
}`;

  try {
    const response = await callQwen(prompt);
    
    // Parse JSON from response
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Could not parse JSON from response");
    }
    
    const result = JSON.parse(jsonMatch[0]) as AnalysisResult;
    
    // Ensure valid status
    if (!["suspicious", "no_known_info", "clear"].includes(result.status)) {
      result.status = matchedReports.length > 0 ? "suspicious" : "no_known_info";
    }
    
    // Ensure confidence is in range
    result.confidence = Math.max(0, Math.min(100, result.confidence));
    
    return result;
  } catch (error) {
    console.error("Analysis error:", error);
    
    // Fallback to rule-based analysis
    return fallbackAnalysis(matchedReports, trust, tr);
  }
}

/**
 * Fallback rule-based analysis if AI fails
 */
function fallbackAnalysis(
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
