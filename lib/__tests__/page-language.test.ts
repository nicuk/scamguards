import { describe, expect, it } from "vitest";
import { BLOG_POSTS } from "@/lib/blog-data";
import { DEFAULT_LANGUAGE, translations } from "@/lib/i18n";
import {
  MALAY_POST_SLUGS,
  POST_TRANSLATIONS,
  counterpartPath,
  localizedPath,
  pageLanguage,
} from "@/lib/page-language";

describe("page language", () => {
  it("knows the language of every post, and its translation", () => {
    expect([...MALAY_POST_SLUGS].sort()).toEqual(
      BLOG_POSTS.filter((p) => p.language === "ms").map((p) => p.slug).sort()
    );
    const pairs = BLOG_POSTS.filter((p) => p.language !== "ms" && p.translationSlug).map((p) => [p.slug, p.translationSlug]);
    expect(Object.entries(POST_TRANSLATIONS).sort()).toEqual(pairs.sort());
  });

  it("is fixed for guides and posts, and left to the visitor elsewhere", () => {
    expect(pageLanguage("/scams")).toBe("en");
    expect(pageLanguage("/scams/loan-scam")).toBe("en");
    expect(pageLanguage("/ms/scams")).toBe("ms");
    expect(pageLanguage("/ms/scams/loan-scam")).toBe("ms");
    expect(pageLanguage("/blog/love-scam-malaysia")).toBe("ms");
    expect(pageLanguage("/blog/how-to-report-scammer-malaysia")).toBe("en");
    for (const path of ["/", "/search", "/submit", "/blog", "/most-reported", "/scamsomething", null, undefined]) {
      expect(pageLanguage(path), String(path)).toBeNull();
    }
  });

  it("maps guide addresses between languages and leaves others alone", () => {
    expect(localizedPath("/scams", "ms")).toBe("/ms/scams");
    expect(localizedPath("/scams/loan-scam", "ms")).toBe("/ms/scams/loan-scam");
    expect(localizedPath("/ms/scams/loan-scam", "ms")).toBe("/ms/scams/loan-scam");
    expect(localizedPath("/ms/scams/loan-scam", "en")).toBe("/scams/loan-scam");
    expect(localizedPath("/search", "ms")).toBe("/search");
  });

  it("sends the language button to the page's other version", () => {
    expect(counterpartPath("/scams/loan-scam", "ms")).toBe("/ms/scams/loan-scam");
    expect(counterpartPath("/ms/scams", "en")).toBe("/scams");
    expect(counterpartPath("/blog/how-to-report-scammer-malaysia", "ms")).toBe("/blog/cara-lapor-penipu-malaysia");
    expect(counterpartPath("/blog/cara-lapor-penipu-malaysia", "en")).toBe("/blog/how-to-report-scammer-malaysia");
    expect(counterpartPath("/blog/love-scam-malaysia", "en")).toBe("/blog");
  });
});

describe("interface text", () => {
  it("defaults to Malay and has both languages for every label", () => {
    expect(DEFAULT_LANGUAGE).toBe("ms");
    expect(Object.keys(translations.ms).sort()).toEqual(Object.keys(translations.en).sort());
  });
});
