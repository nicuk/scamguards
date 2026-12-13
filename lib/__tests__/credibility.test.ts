import { describe, expect, it } from "vitest";
import {
  NO_TEMPLATE_HISTORY,
  scoreCredibility,
  templateHash,
} from "@/lib/utils/credibility";

const TEN_WORDS = "they asked me to pay a deposit for the card first";
const FIVE_WORDS = "seller vanished after taking payment";
const THREE_WORDS = "seller never delivered";

describe("scoreCredibility levels", () => {
  it("70 -> high: 10+ words, specific scam type", () => {
    const r = scoreCredibility(TEN_WORDS, 1, "collectibles_scam", NO_TEMPLATE_HISTORY);
    expect(r).toEqual({ score: 70, flags: [], level: "high" });
  });

  it("60 -> high (boundary): 5-9 words, specific type", () => {
    const r = scoreCredibility(FIVE_WORDS, 1, "ecommerce_scam", NO_TEMPLATE_HISTORY);
    expect(r.score).toBe(60);
    expect(r.level).toBe("high");
  });

  it("55 -> medium: 5-9 words, generic type", () => {
    const r = scoreCredibility(FIVE_WORDS, 1, "other", NO_TEMPLATE_HISTORY);
    expect(r.score).toBe(55);
    expect(r.level).toBe("medium");
  });

  it("35 -> medium (boundary)", () => {
    const r = scoreCredibility(TEN_WORDS, 1, "other", {
      sameSourceLastHour: 2,
      allSourcesLastHour: 2,
    });
    expect(r.score).toBe(35);
    expect(r.level).toBe("medium");
  });

  it("30 -> low: no description, generic type, one data point", () => {
    const r = scoreCredibility(null, 1, "other", NO_TEMPLATE_HISTORY);
    expect(r).toEqual({
      score: 30,
      flags: ["no_description", "zero_effort"],
      level: "low",
    });
  });

  it("adds 5 for two data points and 10 for three or more", () => {
    expect(scoreCredibility(THREE_WORDS, 2, "other", NO_TEMPLATE_HISTORY).score).toBe(55);
    expect(scoreCredibility(THREE_WORDS, 3, "other", NO_TEMPLATE_HISTORY).score).toBe(60);
  });
});

describe("scoreCredibility flags", () => {
  it("no_description without zero_effort when the type is specific", () => {
    const r = scoreCredibility("", 1, "macau_scam", NO_TEMPLATE_HISTORY);
    expect(r.flags).toEqual(["no_description"]);
    expect(r.score).toBe(45);
  });

  it("no zero_effort with two data points", () => {
    expect(scoreCredibility(null, 2, "other", NO_TEMPLATE_HISTORY).flags).toEqual([
      "no_description",
    ]);
  });

  it("similar_recent: second use of a template from this source (-10)", () => {
    const r = scoreCredibility(TEN_WORDS, 1, "collectibles_scam", {
      sameSourceLastHour: 1,
      allSourcesLastHour: 1,
    });
    expect(r.flags).toEqual(["similar_recent"]);
    expect(r.score).toBe(60);
  });

  it("template_spam: third+ use from this source (-30)", () => {
    const r = scoreCredibility(TEN_WORDS, 1, "collectibles_scam", {
      sameSourceLastHour: 2,
      allSourcesLastHour: 2,
    });
    expect(r.flags).toEqual(["template_spam"]);
    expect(r.score).toBe(40);
  });

  it("mass_template: fifth+ use across all sources (-40), not the fourth", () => {
    const fourth = scoreCredibility(TEN_WORDS, 1, "collectibles_scam", {
      sameSourceLastHour: 0,
      allSourcesLastHour: 3,
    });
    expect(fourth.flags).toEqual([]);

    const fifth = scoreCredibility(TEN_WORDS, 1, "collectibles_scam", {
      sameSourceLastHour: 0,
      allSourcesLastHour: 4,
    });
    expect(fifth.flags).toEqual(["mass_template"]);
    expect(fifth.score).toBe(30);
    expect(fifth.level).toBe("low");
  });

  it("ignores template history for descriptions under 3 words", () => {
    const r = scoreCredibility("scammer lah", 1, "other", {
      sameSourceLastHour: 9,
      allSourcesLastHour: 9,
    });
    expect(r.flags).toEqual([]);
    expect(r.score).toBe(50);
  });

  it("clamps at 0", () => {
    const r = scoreCredibility(THREE_WORDS, 1, "other", {
      sameSourceLastHour: 2,
      allSourcesLastHour: 4,
    });
    expect(r.flags).toEqual(["template_spam", "mass_template"]);
    expect(r.score).toBe(0);
    expect(r.level).toBe("low");
  });

  it("is pure: the same input scores the same every time", () => {
    const a = scoreCredibility(TEN_WORDS, 1, "other", NO_TEMPLATE_HISTORY);
    const b = scoreCredibility(TEN_WORDS, 1, "other", NO_TEMPLATE_HISTORY);
    const c = scoreCredibility(TEN_WORDS, 1, "other", NO_TEMPLATE_HISTORY);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });
});

describe("templateHash", () => {
  it("is null under 3 words", () => {
    expect(templateHash(null)).toBeNull();
    expect(templateHash("two words")).toBeNull();
  });

  it("treats different numbers as the same template", () => {
    expect(templateHash("I lost RM500 to this seller today")).toBe(
      templateHash("I lost RM800 to this seller today")
    );
  });

  it("differs for different text", () => {
    expect(templateHash("seller never delivered the cards")).not.toBe(
      templateHash("buyer never paid for the cards")
    );
  });
});
