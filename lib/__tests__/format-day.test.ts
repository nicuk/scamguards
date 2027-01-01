import { describe, expect, it } from "vitest";
import { formatDay } from "@/lib/format-day";

describe("dates in the language being shown", () => {
  it("names the month in that language", () => {
    expect(formatDay("2026-12-31", "ms")).toBe("31 Disember 2026");
    expect(formatDay("2026-12-31", "en")).toBe("31 December 2026");
  });

  it("stays on the written day wherever the page is made", () => {
    const before = process.env.TZ;
    try {
      for (const zone of ["America/Los_Angeles", "Asia/Kuala_Lumpur", "Pacific/Kiritimati"]) {
        process.env.TZ = zone;
        expect(formatDay("2026-01-01", "en"), zone).toBe("1 January 2026");
      }
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });
});
