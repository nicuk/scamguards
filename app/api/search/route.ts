import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeDataPoint } from "@/lib/utils/normalize";
import { fetchIdentifierTrust, strongestTrust, type IdentifierTrust } from "@/lib/trust";
import { containsPattern, lookupsFor, mergeById, topIdentifiers } from "@/lib/search";
import { countReports, reportedPages, type SearchResult } from "@/lib/search-result";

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

    if (!inputs || inputs.length === 0) {
      return NextResponse.json(
        { error: "No search inputs provided" },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // Search for matching data points (exact + fuzzy for names). A failed
    // lookup is an error: answering "no reports" would be a false all-clear.
    const matchPromises = inputs.map(async (input) => {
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
            .ilike("normalized_value", containsPattern(normalizeDataPoint(input.type, input.value))),
          supabase
            .from("data_points")
            .select("*, reports(*)")
            .eq("type", input.type)
            .ilike("value", containsPattern(input.value)),
        ]);

        const failed = byNormalized.error || byValue.error;
        if (failed) throw new Error(`Name lookup failed: ${failed.message}`);
        type Row = AnyRecord & { id: string };
        return mergeById(
          (byNormalized.data || []) as Row[],
          (byValue.data || []) as Row[]
        );
      } else {
        // Exact match for phone, email, etc.
        const found = await Promise.all(
          lookupsFor(input.type, input.value).map(({ types, value }) =>
            supabase
              .from("data_points")
              .select("*, reports(*)")
              .eq("normalized_value", value)
              .in("type", types)
          )
        );

        const failed = found.find((f) => f.error)?.error;
        if (failed) throw new Error(`Lookup failed: ${failed.message}`);
        return found.flatMap((f) => (f.data || []) as AnyRecord[]);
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

    // Separate sources come from get_identifier_trust, per exact identifier. A
    // search can match several identifiers (several inputs, or a fuzzy name
    // match), so we show the strongest single identifier and never add
    // identifiers together. Past the cap, the identifiers in the most matched
    // reports are the ones looked up.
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

    const result: SearchResult = {
      ...countReports(matchedReports),
      uniqueReporters: strongest.distinctSources,
      identifierCount,
      pages: reportedPages(checkedIdentifiers),
    };

    // Log the search (audit trail)
    await supabase.from("audit_logs").insert({
      action: "search",
      metadata: {
        input_count: inputs.length,
        input_types: inputs.map((i) => i.type),
        match_count: matchedReports.length,
        result_status: matchedReports.length > 0 ? "suspicious" : "no_known_info",
      },
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Search API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
