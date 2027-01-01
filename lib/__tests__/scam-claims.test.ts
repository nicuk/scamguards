import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCAM_TYPES } from "@/lib/scam-data";
import {
  ANNUAL,
  BY_TYPE,
  LOSS_INCREASE_2025_PERCENT,
  THREE_YEAR_LOSSES_BN,
  YEAR_TO_DATE,
} from "@/lib/scam-stats";

const ROOT = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function sourceFilesUnder(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFilesUnder(file);
    return /\.(ts|tsx)$/.test(entry.name) ? [file] : [];
  });
}

/** Everything a visitor or an AI engine can read, plus the code behind it. */
const FILES = [
  "public/llms.txt",
  "public/llm.txt",
  ...sourceFilesUnder("app"),
  ...sourceFilesUnder("components"),
  ...sourceFilesUnder("lib"),
];

/**
 * Wording the site used to carry that was wrong or could not be backed.
 * RM2.77 billion is allowed only where the text explains it was superseded.
 */
const BANNED: Array<[string, RegExp, string[]]> = [
  ["the superseded 2025 total", /RM2\.77/i, ["lib/scam-stats.ts", "lib/blog-data.ts", "lib/blog-answers.ts"]],
  ["the superseded three-year total", /5\.62/, []],
  ["the superseded 2023 total", /RM1\.28 b/i, []],
  ["the superseded rise", /76%/, []],
  ["January-November 2025 figures labelled 2024", /(28,698|14,881|9,296|978)[^.\n]{0,80}\b(in|pada) 2024|(715\.7|123\.7|43\.7) (million|juta)[^.\n]{0,60}\b(in|pada) 2024/i, []],
  ["links to an article nobody could open", /scoop\.my/i, []],
  ["a claim to be the only one", /only free (AI|scam)/i, []],
  // A search is a lookup of reports: no score, no "safe" result, no AI (lib/search-result.ts)
  ["a score or risk level on a result", /how sure we are|confidence score|risk (score|level)|(skor|tahap) (keyakinan|risiko)/i, []],
  ["a result that says nothing is wrong", /suspicious patterns|corak mencurigakan|["“;]clear["”&\\]|suspicious, unknown|looks safe/i, []],
  ["AI doing the check", /\bAI[- ]powered|dikuasakan (oleh )?AI\b|\bAI (scam check|scans|analysis)|analisis AI\b|\bAI (kami )?(imbas|semak|cari |terus menyemak|akan tunjukkan)|our AI (instantly )?(searches|checks)/i, []],
  // Pasted text goes to an AI service before the report is submitted (the privacy page says so)
  ["pasted text not being sent", /(nothing|anything) is sent|(tiada|sebelum) apa(-apa)? dihantar/i, []],
  ["thousands of reports", /(ribuan|thousands of) (community |scam )?(laporan|reports)/i, []],
  ["official databases as our source", /compiled from public reports|official databases/i, []],
];

describe("claims the site must not make", () => {
  it.each(BANNED)("%s", (_name, pattern, allowed) => {
    const hits = FILES.filter((file) => !allowed.includes(file) && pattern.test(read(file)));
    expect(hits).toEqual([]);
  });

  it("explains the superseded 2025 total wherever a post still mentions it", () => {
    for (const file of ["lib/blog-data.ts", "lib/blog-answers.ts"]) {
      const lines = read(file).split("\n").filter((line) => line.includes("RM2.77"));
      expect(lines.length, file).toBeGreaterThan(0);
      for (const line of lines) expect(line, file).toContain("January 2026");
    }
  });

  it("gives a 'real example' only where the founder's own case backs it", () => {
    for (const scam of SCAM_TYPES) {
      if (scam.realExample) expect(scam.realExample, scam.slug).toContain("founder of ScamGuards");
    }
  });
});

describe("scam figures", () => {
  it("states the derived figures the way the text does", () => {
    expect(LOSS_INCREASE_2025_PERCENT).toBe(89);
    expect(THREE_YEAR_LOSSES_BN).toBe(5.76);
  });

  it("llms.txt, the statistics post and the home FAQ use the same annual figures", () => {
    const post = read("lib/blog-data.ts");
    for (const [name, text] of [["llms.txt", read("public/llms.txt")], ["statistics post", post]] as const) {
      for (const [year, { lossesBn, cases }] of Object.entries(ANNUAL)) {
        expect(text, `${name} ${year}`).toContain(`RM${lossesBn} billion`);
        expect(text, `${name} ${year}`).toContain(cases.toLocaleString("en-US"));
      }
      expect(text, name).toContain(`RM${YEAR_TO_DATE.lossesBn} billion`);
      for (const [type, { cases }] of Object.entries(BY_TYPE)) {
        if (name === "llms.txt" && type === "eFinance") continue; // no guide to link
        expect(text, `${name} ${type}`).toContain(cases.toLocaleString("en-US"));
      }
    }
    const home = read("app/page.tsx");
    expect(home).toContain(`RM${ANNUAL[2025].lossesBn} billion`);
    expect(home).toContain(`up ${LOSS_INCREASE_2025_PERCENT}%`);
    expect(home).toContain(ANNUAL[2025].cases.toLocaleString("en-US"));
  });

  it("averages quoted in the statistics post follow from the police figures", () => {
    const perCase = (t: keyof typeof BY_TYPE) => (BY_TYPE[t].lossesM * 1e6) / BY_TYPE[t].cases;
    expect(Math.round(perCase("investment") / 1000)).toBe(147);
    expect(Math.round(perCase("telecom") / 1000)).toBe(25);
    expect(Math.round(perCase("ecommerce") / 100) * 100).toBe(8300);
    expect(Math.round(perCase("love") / 100) * 100).toBe(44700);
  });

  it("llm.txt is the same file as llms.txt", () => {
    expect(read("public/llm.txt")).toBe(read("public/llms.txt"));
  });

  it("llms.txt gives every address as a named link", () => {
    const text = read("public/llms.txt");
    expect(text.match(/\]\(https:\/\//g)!.length).toBeGreaterThan(20);
    expect(text).not.toMatch(/(?<!\]\()https?:\/\//);
  });
});
