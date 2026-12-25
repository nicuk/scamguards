import { describe, expect, it } from "vitest";
import { generateMetadata, generateStaticParams } from "@/app/kad/[group]/page";
import { sanitizeEventParams } from "@/lib/analytics";
import { scrubPageUrl } from "@/lib/analytics-url";
import { CARD_GROUP_IDS, cardLinkScamType } from "@/lib/card-groups";
import { SCAM_TYPES } from "@/lib/constants";

describe("card group links", () => {
  it("exist for each group, stay out of search, and preview as a card report", () => {
    expect(generateStaticParams()).toEqual(CARD_GROUP_IDS.map((group) => ({ group })));
    for (const group of CARD_GROUP_IDS) {
      const meta = generateMetadata({ params: { group } });
      expect(meta.robots).toEqual({ index: false, follow: true });
      expect(meta.openGraph?.url).toBe(`https://scamguards.app/kad/${group}`);
      expect(String(meta.description).length).toBeLessThanOrEqual(165);
    }
  });

  it("reach analytics with the group in the path, and nothing from the query", () => {
    const sent = CARD_GROUP_IDS.map((g) => scrubPageUrl(`https://scamguards.app/kad/${g}?fbclid=abc&value=60123456789`));
    expect(sent).toEqual(CARD_GROUP_IDS.map((g) => `https://scamguards.app/kad/${g}`));
    expect(sanitizeEventParams("report_submitted", { entry: "card_group" })).toEqual({ entry: "card_group" });
    expect(sanitizeEventParams("report_started", { entry: "card_group" })).toEqual({ entry: "card_group" });
  });
});

describe("cardLinkScamType", () => {
  it("fills in the card type only when the AI's answer is missing or general", () => {
    expect(cardLinkScamType(null)).toBe("collectibles_scam");
    expect(cardLinkScamType("other")).toBe("collectibles_scam");
    expect(cardLinkScamType("ecommerce_scam")).toBe("collectibles_scam");
    expect(cardLinkScamType("loan_scam")).toBe("loan_scam");
    expect(SCAM_TYPES[cardLinkScamType(null)]).toMatch(/TCG/);
  });
});
