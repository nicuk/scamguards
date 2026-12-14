import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MIN_DESCRIPTION_WORDS,
  REPORT_DETAIL_ITEMS,
  REPORT_DETAIL_MAX,
  countWords,
  scoreReportDetail,
  scoreStoredReport,
} from "@/lib/report-detail";

const words = (n: number) => Array.from({ length: n }, (_, i) => `kata${i}`).join(" ");

const FULL = {
  scamType: "parcel_scam",
  platform: "WhatsApp",
  description: words(MIN_DESCRIPTION_WORDS),
  amountLost: "350.50",
  hasEvidence: true,
  dataPoints: [
    { type: "phone", value: "0123456789" },
    { type: "bank_account", value: "5641 2345 6789" },
  ],
};

describe("scoreReportDetail", () => {
  it("scores an empty form 0/7, with the first item as the next tip", () => {
    const d = scoreReportDetail({});
    expect(d).toMatchObject({ score: 0, max: 7, next: "scamType" });
    expect(REPORT_DETAIL_MAX).toBe(7);
  });

  it("scores a complete report 7/7 with no next tip", () => {
    const d = scoreReportDetail(FULL);
    expect(d.score).toBe(7);
    expect(d.next).toBeNull();
    expect(Object.values(d.items).every(Boolean)).toBe(true);
  });

  it("gives one tick per item, and names the first missing one", () => {
    for (const item of REPORT_DETAIL_ITEMS) {
      const without = { ...FULL } as Record<string, unknown>;
      switch (item) {
        case "scamType": without.scamType = ""; break;
        case "description": without.description = words(MIN_DESCRIPTION_WORDS - 1); break;
        case "platform": without.platform = "  "; break;
        case "moneyTrail": without.dataPoints = [{ type: "phone", value: "0123456789" }, { type: "email", value: "a@b.co" }]; break;
        case "amountLost": without.amountLost = "0"; break;
        case "evidence": without.hasEvidence = false; break;
        case "secondDetail": without.dataPoints = [{ type: "ewallet", value: "0123456789" }]; break;
      }
      const d = scoreReportDetail(without);
      expect(d.score, item).toBe(6);
      expect(d.items[item], item).toBe(false);
      expect(d.next, item).toBe(item);
    }
  });

  it("counts a description by words, punctuation or not, in any language", () => {
    expect(countWords("  Dia   minta\nTAC  ")).toBe(3);
    expect(countWords("— - … !!")).toBe(0);
    const malay = "dia call saya kata dari bank negara akaun saya dibekukan kena transfer duit ke akaun selamat sekarang juga kalau tak polis datang";
    expect(countWords(malay)).toBeGreaterThanOrEqual(MIN_DESCRIPTION_WORDS);
    expect(scoreReportDetail({ description: malay }).items.description).toBe(true);
    expect(scoreReportDetail({ description: "Scam. Scam. Scam." }).items.description).toBe(false);
    expect(scoreReportDetail({ description: "a ".repeat(30) }).items.description).toBe(true);
  });

  it("ignores blank and duplicate details", () => {
    const d = scoreReportDetail({
      dataPoints: [
        { type: "bank_account", value: "   " },
        { type: "phone", value: "0123456789" },
        { type: "phone", value: " 0123456789 " },
      ],
    });
    expect(d.items.moneyTrail).toBe(false);
    expect(d.items.secondDetail).toBe(false);
  });

  it("only takes a positive amount", () => {
    for (const bad of [null, undefined, "", "abc", "-5", 0, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(scoreReportDetail({ amountLost: bad as never }).items.amountLost, String(bad)).toBe(false);
    }
    expect(scoreReportDetail({ amountLost: 1 }).items.amountLost).toBe(true);
  });

  it("is never more than the max, whatever is thrown at it", () => {
    const d = scoreReportDetail({
      ...FULL,
      dataPoints: Array.from({ length: 50 }, (_, i) => ({ type: "bank_account", value: String(1000000 + i) })),
    });
    expect(d.score).toBe(REPORT_DETAIL_MAX);
  });
});

describe("scoreStoredReport", () => {
  it("scores a stored row the same way as the form", () => {
    const stored = scoreStoredReport({
      scam_type: "parcel_scam",
      platform: "WhatsApp",
      description: FULL.description,
      amount_lost: 350.5,
      evidence_url: "https://x.supabase.co/storage/v1/object/public/evidence/a.png",
      data_points: FULL.dataPoints,
    });
    expect(stored).toEqual(scoreReportDetail(FULL));
    expect(scoreStoredReport({ evidence_url: "" }).items.evidence).toBe(false);
  });
});

describe("detail never feeds trust, ranking or moderation", () => {
  // Completeness is not truth. These files decide risk, heat, credibility,
  // moderation and the most-reported list; none may read the detail score.
  const root = fileURLToPath(new URL("../../", import.meta.url));
  it.each([
    "lib/trust.ts",
    "lib/utils/credibility.ts",
    "lib/moderation.ts",
    "lib/leaderboard.ts",
    "lib/leaderboard-data.ts",
    "lib/search.ts",
    "app/api/search/route.ts",
  ])("%s does not import report-detail", (file) => {
    const src = readFileSync(`${root}${file}`, "utf8");
    expect(src).not.toMatch(/report-detail|scoreReportDetail|scoreStoredReport/);
  });

  it("/api/submit uses it only for the audit log, after status is decided", () => {
    const src = readFileSync(`${root}app/api/submit/route.ts`, "utf8");
    const statusAt = src.indexOf("const reportStatus");
    const detailAt = src.indexOf("scoreReportDetail(");
    expect(statusAt).toBeGreaterThan(0);
    expect(detailAt).toBeGreaterThan(statusAt);
    expect(src.match(/detail\.score/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
});
