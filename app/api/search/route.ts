import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { analyzeSearchResults } from "@/lib/ai/analyze";
import { normalizeDataPoint } from "@/lib/utils/normalize";
import {
  confidenceFor,
  fetchIdentifierTrust,
  heatLevelFor,
  strongestTrust,
  type IdentifierTrust,
} from "@/lib/trust";
import { containsPattern, mergeById, topIdentifiers } from "@/lib/search";

interface SearchInput {
  type: string;
  value: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;

/** Cap on identifiers looked up per search (a fuzzy name can match many). */
const MAX_TRUST_LOOKUPS = 25;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { inputs } = body as { inputs: SearchInput[] };
    // The language the summary is written in
    const lang = body.lang === "ms" ? "ms" : "en";

    if (!inputs || inputs.length === 0) {
      return NextResponse.json(
        { error: "No search inputs provided" },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // Normalize all inputs
    const normalizedInputs = inputs.map((input) => ({
      ...input,
      normalizedValue: normalizeDataPoint(input.type, input.value),
    }));

    // Search for matching data points (exact + fuzzy for names)
    const matchPromises = normalizedInputs.map(async (input) => {
      // For names, use fuzzy matching; for others, use exact match
      if (input.type === "name" || input.type === "company") {
        // Partial match on either column. Two queries merged here rather than
        // one .or("..."): user text inside an .or() string is parsed as
        // PostgREST filter syntax.
        const [byNormalized, byValue] = await Promise.all([
          supabase
            .from("data_points")
            .select("*, reports(*)")
            .eq("type", input.type)
            .ilike("normalized_value", containsPattern(input.normalizedValue)),
          supabase
            .from("data_points")
            .select("*, reports(*)")
            .eq("type", input.type)
            .ilike("value", containsPattern(input.value)),
        ]);

        if (byNormalized.error || byValue.error) {
          console.error("Fuzzy search error:", byNormalized.error || byValue.error);
        }
        type Row = AnyRecord & { id: string };
        return mergeById(
          (byNormalized.data || []) as Row[],
          (byValue.data || []) as Row[]
        );
      } else {
        // Exact match for phone, email, etc.
        const { data, error } = await supabase
          .from("data_points")
          .select("*, reports(*)")
          .eq("normalized_value", input.normalizedValue)
          .eq("type", input.type);

        if (error) {
          console.error("Search error:", error);
          return [];
        }
        return (data || []) as AnyRecord[];
      }
    });

    const matchResults = await Promise.all(matchPromises);
    const allMatches = matchResults.flat();

    // Group by report and include matched points
    const reportMap = new Map<string, AnyRecord>();

    for (const match of allMatches) {
      const report = match.reports as AnyRecord;
      if (!report || report.status !== "active") continue;

      if (reportMap.has(report.id)) {
        reportMap.get(report.id)!.matched_points.push(match);
      } else {
        reportMap.set(report.id, {
          ...report,
          matched_points: [match],
        });
      }
    }

    const matchedReports = Array.from(reportMap.values());

    // Date range and per-report facts, over every matched active report
    let dateRange: { earliest: string; latest: string } | undefined;
    if (matchedReports.length > 0) {
      const dates = matchedReports.map((r) => new Date(r.created_at).getTime());
      dateRange = {
        earliest: new Date(Math.min(...dates)).toISOString(),
        latest: new Date(Math.max(...dates)).toISOString(),
      };
    }
    // Evidence attached and moderator-verified are separate facts: an upload
    // is not a check.
    const evidenceCount = matchedReports.filter((r) => r.evidence_url).length;
    const moderatorVerifiedCount = matchedReports.filter((r) => r.is_verified).length;
    const disputedCount = matchedReports.filter((r) => r.is_disputed).length;

    // Separate reporters and heat come from get_identifier_trust, per exact
    // identifier. A search can match several identifiers (several inputs, or
    // a fuzzy name match), so we show the strongest single identifier and
    // never add identifiers together. Past the cap, the identifiers in the
    // most matched reports are the ones looked up.
    const { identifiers: checkedIdentifiers, total: identifierCount } = topIdentifiers(
      matchedReports as { id: string; matched_points: { type: string; normalized_value: string }[] }[],
      MAX_TRUST_LOOKUPS
    );
    if (identifierCount > MAX_TRUST_LOOKUPS) {
      console.warn(`Search matched ${identifierCount} identifiers; trust checked for the ${MAX_TRUST_LOOKUPS} in the most reports`);
    }
    const trusts = await Promise.all(
      checkedIdentifiers.map((i) => fetchIdentifierTrust(supabase, i.type, i.normalizedValue))
    );
    const strongest = strongestTrust(
      trusts.filter((t): t is IdentifierTrust => t !== null)
    );
    const uniqueReporters = strongest.distinctSources;
    const heatLevel = heatLevelFor(uniqueReporters);
    const confidenceScore = confidenceFor(uniqueReporters);

    // Verdict by rule, summary sentence by AI
    const analysis = await analyzeSearchResults(
      matchedReports,
      { distinctSources: uniqueReporters },
      lang
    );

    // Log the search (audit trail)
    await supabase.from("audit_logs").insert({
      action: "search",
      metadata: {
        input_count: inputs.length,
        input_types: inputs.map((i) => i.type),
        match_count: matchedReports.length,
        result_status: analysis.status,
      },
    });

    return NextResponse.json({
      analysis,
      reportCount: matchedReports.length,
      dateRange,
      evidenceCount,
      moderatorVerifiedCount,
      disputedCount,
      uniqueReporters,
      identifierCount,
      scammerProfile: {
        totalReportCount: matchedReports.length,
        distinctSources: uniqueReporters,
        confidenceScore,
        heatLevel,
        corroborated: uniqueReporters >= 2,
        message: uniqueReporters >= 2
          ? `Reported by ${uniqueReporters} separate reporters`
          : matchedReports.length > 0
            ? "Reported, but not yet by more than one reporter"
            : null,
      },
    });
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
