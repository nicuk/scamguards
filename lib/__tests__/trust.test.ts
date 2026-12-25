import { describe, expect, it } from "vitest";
import {
  EMPTY_TRUST,
  HEAT_THRESHOLDS,
  confidenceFor,
  heatLabel,
  heatLevelFor,
  parseIdentifierTrust,
  strongestTrust,
  type IdentifierTrust,
} from "@/lib/trust";

// The same boundaries are asserted against get_identifier_trust in
// supabase/tests/report_trust.sql. If you change one, change both.
describe("heatLevelFor", () => {
  it.each([
    [0, "LOW"],
    [1, "LOW"],
    [2, "LOW"],
    [3, "MEDIUM"],
    [4, "MEDIUM"],
    [5, "HIGH"],
    [9, "HIGH"],
    [10, "CRITICAL"],
    [250, "CRITICAL"],
  ])("%i separate sources -> %s", (sources, level) => {
    expect(heatLevelFor(sources)).toBe(level);
  });

  it("pins the thresholds", () => {
    expect(HEAT_THRESHOLDS).toEqual({ MEDIUM: 3, HIGH: 5, CRITICAL: 10 });
  });
});

describe("confidenceFor", () => {
  it("is 50 + 10 per source, capped at 100", () => {
    expect(confidenceFor(0)).toBe(50);
    expect(confidenceFor(1)).toBe(60);
    expect(confidenceFor(5)).toBe(100);
    expect(confidenceFor(40)).toBe(100);
    expect(confidenceFor(-3)).toBe(50);
  });
});

describe("parseIdentifierTrust", () => {
  it("maps the RPC row and derives heat from distinct sources, not reports", () => {
    const t = parseIdentifierTrust({
      total_reports: 12,
      distinct_sources: 1,
      evidence_reports: 4,
      moderator_verified_reports: 0,
      disputed_reports: 2,
      first_reported: "2026-01-01T00:00:00Z",
      last_reported: "2026-02-01T00:00:00Z",
      heat_level: "LOW",
    });
    expect(t).toEqual({
      totalReports: 12,
      distinctSources: 1,
      evidenceReports: 4,
      moderatorVerifiedReports: 0,
      disputedReports: 2,
      firstReported: "2026-01-01T00:00:00Z",
      lastReported: "2026-02-01T00:00:00Z",
      heatLevel: "LOW",
    });
  });

  it("treats a missing row as no reports", () => {
    expect(parseIdentifierTrust(null)).toEqual(EMPTY_TRUST);
    expect(parseIdentifierTrust(undefined)).toEqual(EMPTY_TRUST);
  });
});

describe("strongestTrust", () => {
  const make = (distinctSources: number, totalReports: number): IdentifierTrust => ({
    ...EMPTY_TRUST,
    distinctSources,
    totalReports,
    heatLevel: heatLevelFor(distinctSources),
  });

  it("picks the identifier with the most separate sources, never a sum", () => {
    const best = strongestTrust([make(2, 2), make(4, 4), make(3, 9)]);
    expect(best.distinctSources).toBe(4);
    expect(best.heatLevel).toBe("MEDIUM");
  });

  it("breaks ties on report count", () => {
    expect(strongestTrust([make(2, 2), make(2, 7)]).totalReports).toBe(7);
  });

  it("returns the empty trust for no identifiers", () => {
    expect(strongestTrust([])).toEqual(EMPTY_TRUST);
  });
});

describe("heatLabel", () => {
  it("never calls a reported identifier low risk", () => {
    for (const lang of ["en", "ms"] as const) {
      expect(heatLabel(heatLevelFor(1), lang)).not.toMatch(/low|rendah|risk|risiko/i);
    }
    expect(heatLabel(heatLevelFor(10))).toBe("Critical risk");
  });
});
