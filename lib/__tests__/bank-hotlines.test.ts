import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BANK_HOTLINES, bankHotlineList } from "@/lib/bank-hotlines";
import { BLOG_POSTS, getBlogBySlug } from "@/lib/blog-data";

const REPO = join(__dirname, "..", "..");

function filesUnder(dir: string): string[] {
  return readdirSync(join(REPO, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : filesUnder(path);
    return /\.(tsx?|txt)$/.test(entry.name) ? [path] : [];
  });
}

const digits = (s: string) => s.replace(/\D/g, "");

// Published here until Dec 2026, but not on the bank's or MCMC's own pages
const NOT_CONFIRMED = {
  "Public Bank": "0321766000",
  "Bank Rakyat": "0326129600",
  BSN: "1300881900",
  "Affin Bank": "0320559000",
};

describe("bank hotlines", () => {
  it("each names the bank's own https page and the day it was read", () => {
    for (const h of BANK_HOTLINES) {
      expect(h.source, h.bank).toMatch(/^https:\/\/www\./);
      expect(h.checked, h.bank).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(new Set(BANK_HOTLINES.map((h) => h.bank)).size).toBe(BANK_HOTLINES.length);
  });

  it("no page, guide or text file gives a number or address that could not be confirmed", () => {
    const files = [...filesUnder("app"), ...filesUnder("components"), ...filesUnder("lib"), ...filesUnder("public")];
    expect(files.length).toBeGreaterThan(50);
    for (const file of files) {
      const text = readFileSync(join(REPO, file), "utf8");
      const numbers = (text.match(/\d[\d\s-]{7,}\d/g) ?? []).map(digits);
      for (const [bank, wrong] of Object.entries(NOT_CONFIRMED)) {
        expect(numbers, `${file}: ${bank}`).not.toContain(wrong);
      }
      expect(text, file).not.toMatch(/\baduan@mcmc/);
    }
  });

  it("guides print bank numbers from this list, not their own copy", () => {
    const source = readFileSync(join(REPO, "lib/blog-data.ts"), "utf8");
    for (const h of BANK_HOTLINES) expect(source, h.bank).not.toContain(h.number);
    for (const slug of ["how-to-report-scammer-malaysia", "how-to-get-money-back-scammed-malaysia"]) {
      expect(JSON.stringify(getBlogBySlug(slug)), slug).toContain("03-2177 3555");
    }
    expect(bankHotlineList("ms")).toContain("24 jam");
  });
});

describe("the reporting guides", () => {
  const en = getBlogBySlug("how-to-report-scammer-malaysia")!;
  const ms = getBlogBySlug("cara-lapor-penipu-malaysia")!;

  it("are each other's translation, as is every pair", () => {
    expect(en.translationSlug).toBe(ms.slug);
    for (const post of BLOG_POSTS) {
      if (!post.translationSlug) continue;
      const other = getBlogBySlug(post.translationSlug);
      expect(other?.translationSlug, post.slug).toBe(post.slug);
      expect(other?.language ?? "en", post.slug).not.toBe(post.language ?? "en");
    }
  });

  it("marks every Malay post as Malay, so it is not served as English", () => {
    const MALAY = /\b(dan|yang|anda|untuk|dengan)\b/gi;
    for (const post of BLOG_POSTS) {
      const text = post.sections.map((s) => s.content).join(" ");
      const share = (text.match(MALAY) ?? []).length / text.split(/\s+/).length;
      expect(post.language ?? "en", `${post.slug}: ${share.toFixed(3)}`).toBe(share > 0.04 ? "ms" : "en");
    }
  });

  it("answer the same questions and link the same places in both languages", () => {
    const links = (p: typeof en) =>
      Array.from(new Set(Array.from(JSON.stringify(p.sections).matchAll(/\]\(([^)]+)\)/g)).map((m) => m[1])))
        .filter((href) => !href.startsWith("/blog/"))
        .sort();
    expect(links(ms)).toEqual(links(en));
    // English carries one extra section: the short Malay summary
    expect(en.sections).toHaveLength(ms.sections.length + 1);
  });

  it("claim nothing about ScamGuards that is not true", () => {
    const text = JSON.stringify([en, ms]);
    expect(text).not.toMatch(/completely anonymous|sepenuhnya tanpa nama|thousands of times/i);
  });
});
