import { describe, expect, it } from "vitest";
import { containsPattern, escapeIlike, mergeById, topIdentifiers } from "@/lib/search";

describe("escapeIlike / containsPattern", () => {
  it("escapes LIKE wildcards and the escape character", () => {
    expect(escapeIlike("100%_off\\")).toBe("100\\%\\_off\\\\");
  });

  it("turns PostgREST's * wildcard into a single-character wildcard", () => {
    expect(escapeIlike("a*b")).toBe("a_b");
  });

  it("leaves PostgREST .or() syntax characters as plain text", () => {
    // These only matter inside .or("..."); the route no longer builds one,
    // and through .ilike() they are ordinary characters.
    const hostile = 'x%,value.ilike.*,reports.is_verified.eq.true,("a")';
    const pattern = containsPattern(hostile);
    expect(pattern.startsWith("%")).toBe(true);
    expect(pattern.endsWith("%")).toBe(true);
    expect(pattern.slice(1, -1)).not.toMatch(/(^|[^\\])%/);
    expect(pattern).toContain(',("a")');
  });

  it("wraps plain text for a contains match", () => {
    expect(containsPattern("ali bin abu")).toBe("%ali bin abu%");
  });
});

describe("mergeById", () => {
  it("keeps the first row per id across lists, in order", () => {
    const merged = mergeById(
      [{ id: "a", n: 1 }, { id: "b", n: 1 }],
      [{ id: "b", n: 2 }, { id: "c", n: 2 }],
      []
    );
    expect(merged).toEqual([
      { id: "a", n: 1 },
      { id: "b", n: 1 },
      { id: "c", n: 2 },
    ]);
  });
});

describe("topIdentifiers", () => {
  const point = (v: string) => ({ type: "name", normalized_value: v });

  it("ranks identifiers by how many matched reports contain them", () => {
    const reports = [
      { id: "r1", matched_points: [point("rare"), point("common")] },
      { id: "r2", matched_points: [point("common")] },
      { id: "r3", matched_points: [point("common"), point("mid")] },
      { id: "r4", matched_points: [point("mid")] },
    ];
    const { identifiers, total } = topIdentifiers(reports, 2);
    expect(total).toBe(3);
    expect(identifiers.map((i) => [i.normalizedValue, i.matchedReports])).toEqual([
      ["common", 3],
      ["mid", 2],
    ]);
  });

  it("counts a report once even if it lists the identifier twice", () => {
    const reports = [{ id: "r1", matched_points: [point("dup"), point("dup")] }];
    expect(topIdentifiers(reports, 25).identifiers[0].matchedReports).toBe(1);
  });

  it("picks the most-matched 25 when more than 25 identifiers match", () => {
    // 30 one-off identifiers listed first, then one identifier in 5 reports
    const reports = [
      ...Array.from({ length: 30 }, (_, i) => ({
        id: `once${i}`,
        matched_points: [point(`once${String(i).padStart(2, "0")}`)],
      })),
      ...Array.from({ length: 5 }, (_, i) => ({
        id: `hot${i}`,
        matched_points: [point("zz-hot")],
      })),
    ];
    const { identifiers, total } = topIdentifiers(reports, 25);
    expect(total).toBe(31);
    expect(identifiers).toHaveLength(25);
    expect(identifiers[0]).toEqual({ type: "name", normalizedValue: "zz-hot", matchedReports: 5 });
  });

  it("keeps type in the identity: same value, two types, two identifiers", () => {
    const reports = [
      { id: "r1", matched_points: [{ type: "name", normalized_value: "x" }, { type: "company", normalized_value: "x" }] },
    ];
    expect(topIdentifiers(reports, 25).total).toBe(2);
  });
});
