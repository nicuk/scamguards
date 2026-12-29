import { describe, expect, it } from "vitest";
import { PUBLIC_LIST_SOURCES, PUBLISHED_WARNING_SOURCES, SUBSTANCE_MIN_WORDS, hasOwnStory, publicListSource, warningUrl } from "@/lib/report-origin";

describe("publicListSource", () => {
  it("names the list a copied entry came from", () => {
    expect(
      publicListSource("Reported scam number. Added 12 Oct 2024. Source: Scribd Malaysia Scammer Phone Numbers List.")
    ).toBe("Scribd Malaysia Scammer Phone Numbers List");
    expect(publicListSource("Top 10 Scammer Bank Account. Source: CCID Portal / PDRM SemakMule")).toBe(
      "CCID Portal / PDRM SemakMule"
    );
    for (const s of [...PUBLIC_LIST_SOURCES, ...PUBLISHED_WARNING_SOURCES]) expect(publicListSource(`x. Source: ${s}.`)).toBe(s);
  });

  it("never passes free text through, and leaves real reports alone", () => {
    expect(publicListSource("He lied. Source: Ahmad bin Ali.")).toBeNull();
    expect(publicListSource("Source: Lowyat Forum. But then he called me again.")).toBeNull();
    expect(publicListSource("Seller took my deposit.")).toBeNull();
    expect(publicListSource(null)).toBeNull();
    expect(publicListSource("")).toBeNull();
  });
});

describe("warningUrl", () => {
  const from = (url: string, source = "DayakDaily") => warningUrl(`Posed as the police. Published warning, 1 May 2026: ${url} Source: ${source}.`);
  it("gives the original warning's address", () => {
    expect(from("https://dayakdaily.com/a-story/")).toBe("https://dayakdaily.com/a-story/");
    expect(from("https://www.topmech.com.my/fraud-alert", "Top-Mech Provincial Sdn Bhd")).toBe("https://www.topmech.com.my/fraud-alert");
  });
  it("never links anywhere but the named publisher's own site, whatever a report says", () => {
    for (const bad of [
      "https://evil.example/a", "https://dayakdaily.com.evil.example/a", "https://dayakdaily.com@evil.example/a",
      "https://user:pw@dayakdaily.com/a", "https://dayakdaily.com:8443/a", "http://dayakdaily.com/a", "javascript:alert(1)//https://x",
      "https://www.topmech.com.my/fraud-alert",
    ]) expect(from(bad), bad).toBeNull();
    expect(from("https://dayakdaily.com/a", "Ahmad bin Ali")).toBeNull();
    expect(from("https://www.facebook.com/x", "Facebook Public Post")).toBeNull();
    expect(warningUrl("See https://dayakdaily.com/a for more.")).toBeNull();
    expect(warningUrl(null)).toBeNull();
  });
});

describe("hasOwnStory", () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
  it("needs enough words, written by a reporter", () => {
    expect(hasOwnStory(words(SUBSTANCE_MIN_WORDS))).toBe(true);
    expect(hasOwnStory(words(SUBSTANCE_MIN_WORDS - 1))).toBe(false);
    expect(hasOwnStory(`${words(30)}. Source: Lowyat Forum.`)).toBe(false);
    expect(hasOwnStory("   ")).toBe(false);
    expect(hasOwnStory(null)).toBe(false);
  });
});
