import { describe, expect, it } from "vitest";
import {
  countReports,
  reportedPages,
  resultCounts,
  resultHeading,
  resultSummary,
} from "@/lib/search-result";

const report = (over: Record<string, unknown> = {}) => ({
  created_at: "2026-12-20T10:00:00Z",
  scam_type: "love_scam",
  is_verified: false,
  is_disputed: false,
  evidence_url: null,
  matched_points: [{ type: "phone", normalized_value: "60123456789" }],
  ...over,
});

describe("countReports", () => {
  it("counts reports, evidence, moderator checks and disputes separately", () => {
    const counts = countReports([
      report({ evidence_url: "x.png", created_at: "2026-11-02T00:00:00Z" }),
      report({ is_verified: true, scam_type: "macau_scam" }),
      report({ is_disputed: true, matched_points: [{ type: "bank_account", normalized_value: "1234567890" }] }),
    ]);
    expect(counts).toMatchObject({
      reportCount: 3,
      evidenceCount: 1,
      moderatorVerifiedCount: 1,
      disputedCount: 1,
      matchedTypes: ["phone", "bank_account"],
      dateRange: { earliest: "2026-11-02T00:00:00.000Z", latest: "2026-12-20T10:00:00.000Z" },
    });
    expect([...counts.scamTypes].sort()).toEqual(["love_scam", "macau_scam"]);
  });

  it("leaves out kinds of scam that say nothing", () => {
    expect(countReports([report({ scam_type: "other" }), report({ scam_type: null })]).scamTypes).toEqual([]);
  });

  it("is all zeros, with no dates, when nothing matched", () => {
    expect(countReports([])).toEqual({
      reportCount: 0,
      evidenceCount: 0,
      moderatorVerifiedCount: 0,
      disputedCount: 0,
      matchedTypes: [],
      scamTypes: [],
      dateRange: undefined,
    });
  });
});

describe("reportedPages", () => {
  it("links the details that have a public page, up to three", () => {
    expect(
      reportedPages([
        { type: "name", normalizedValue: "ali bin abu" },
        { type: "whatsapp", normalizedValue: "60123456789" },
        { type: "phone", normalizedValue: "60123456789" },
        { type: "bank_account", normalizedValue: "1234567890" },
        { type: "phone", normalizedValue: "123" }, // not a number a page exists for
        { type: "email", normalizedValue: "seller@example.com" },
        { type: "phone", normalizedValue: "60199999999" },
      ])
    ).toEqual([
      { href: "/check/phone/60123456789", label: "012-345 6789" },
      { href: "/check/account/1234567890", label: "1234 5678 90" },
      { href: "/check/email/seller%40example.com", label: "seller@example.com" },
    ]);
  });
});

const counts = (reportCount: number, uniqueReporters: number, identifierCount = 1) => ({
  reportCount,
  uniqueReporters,
  identifierCount,
});

describe("what the result says", () => {
  it.each([
    [counts(1, 1), "1 report", "1 laporan"],
    [counts(3, 1), "3 reports", "3 laporan"],
    [counts(3, 2), "3 reports from 2 separate sources", "3 laporan daripada 2 sumber berasingan"],
    // The number of sources is known for one detail only
    [counts(5, 2, 3), "5 reports from at least 2 separate sources", "5 laporan daripada sekurang-kurangnya 2 sumber berasingan"],
    // The sources could not be read: never "0 sources"
    [counts(4, 0), "4 reports", "4 laporan"],
  ])("%j", (input, en, ms) => {
    expect(resultCounts(input, "en")).toBe(en);
    expect(resultCounts(input, "ms")).toBe(ms);
  });

  it("says when reports were added, in Malaysia time, and the kind of scam", () => {
    const one = {
      reportCount: 1,
      scamTypes: ["love_scam"],
      // 20:30 UTC on 30 Dec is already 31 Dec in Kuala Lumpur
      dateRange: { earliest: "2026-12-30T20:30:00Z", latest: "2026-12-30T20:30:00Z" },
    };
    expect(resultSummary(one, "en")).toBe("The report was added on 31 December 2026. Type of scam reported: Love scam.");
    expect(resultSummary(one, "ms")).toBe("Laporan ini dimasukkan pada 31 Disember 2026. Jenis scam yang dilaporkan: Love scam.");

    const two = { reportCount: 2, scamTypes: [], dateRange: { earliest: "2026-11-01T03:00:00Z", latest: "2026-12-24T03:00:00Z" } };
    expect(resultSummary(two, "en")).toBe("The reports were added between 1 November 2026 and 24 December 2026.");
    expect(resultSummary(two, "ms")).toBe("Laporan ini dimasukkan antara 1 November 2026 dan 24 Disember 2026.");
  });

  it("never calls anything safe, and never gives a score", () => {
    for (const lang of ["en", "ms"] as const) {
      for (const n of [0, 1, 7]) {
        const text = [
          resultHeading({ reportCount: n }, lang),
          resultCounts(counts(n, n), lang),
          resultSummary({ reportCount: n, scamTypes: [] }, lang),
        ].join(" ");
        expect(text).not.toMatch(/%|score|skor|confiden|keyakin/i);
        // The only "safe" is the one that says finding nothing does not mean it
        const claims = text.replace(lang === "ms" ? "Ini tidak bermakna ia selamat." : "This does not mean it is safe.", "");
        expect(claims).not.toMatch(/\bsafe\b|selamat/i);
        expect(text !== claims).toBe(n === 0);
      }
    }
  });

  it("sends people to Semak Mule when nothing was found", () => {
    for (const lang of ["en", "ms"] as const) {
      expect(resultSummary({ reportCount: 0, scamTypes: [] }, lang)).toContain("Semak Mule");
    }
  });
});
