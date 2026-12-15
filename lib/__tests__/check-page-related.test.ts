import { beforeEach, describe, expect, it, vi } from "vitest";

let result: { data: unknown[] | null; error: { message: string } | null } = { data: [], error: null };
const calls: unknown[][] = [];
vi.mock("@/lib/supabase/read", () => ({
  createReadClient: () => ({
    from: () => {
      const b = {
        select: () => b,
        in: (...a: unknown[]) => (calls.push(a), b),
        order: () => b,
        limit: async () => result,
      };
      return b;
    },
  }),
}));
let blocked: Record<string, "dispute" | "removed"> = {};
let blockError = false;
vi.mock("@/lib/check-pages", () => ({
  hasUpheldDispute: async (_t: string, c: string) => {
    if (blockError) throw new Error("no key");
    return blocked[c] === "dispute";
  },
  isRemovedIdentifier: async (_t: string, c: string) => blocked[c] === "removed",
}));

import { RELATED_LIMIT, fetchRelatedIdentifiers, relatedFrom } from "@/lib/check-page-related";

const SELF = { type: "phone" as const, canonical: "60123456789" };
const row = (type: string, normalized_value: string) => ({ type, normalized_value });

beforeEach(() => {
  result = { data: [], error: null };
  calls.length = 0;
  blocked = {};
  blockError = false;
});

describe("relatedFrom", () => {
  it("drops the page's own identifier, repeats, other types and anything that has no page", () => {
    expect(
      relatedFrom(
        [
          row("phone", "60123456789"),
          row("bank_account", "157091428184"),
          row("bank_account", "157091428184"),
          row("name", "ahmad"),
          row("whatsapp", "60111111111"),
          row("phone", "not a number"),
          row("__proto__", "60111111111"),
        ],
        SELF
      )
    ).toEqual([{ type: "account", canonical: "157091428184" }]);
  });

  it("stops at the limit, so a pasted list does not flood a page", () => {
    const rows = Array.from({ length: 20 }, (_, i) => row("phone", `6011${String(i).padStart(7, "0")}`));
    expect(relatedFrom(rows, SELF)).toHaveLength(RELATED_LIMIT);
  });
});

describe("fetchRelatedIdentifiers", () => {
  it("never links an identifier with an upheld dispute or one a moderator removed", async () => {
    result.data = [row("phone", "60111111111"), row("phone", "60122222222"), row("phone", "60133333333")];
    blocked = { "60111111111": "dispute", "60122222222": "removed" };
    expect(await fetchRelatedIdentifiers(SELF, ["r1"])).toEqual([{ type: "phone", canonical: "60133333333" }]);
    expect(calls).toContainEqual(["report_id", ["r1"]]);
  });

  it("shows nothing, and logs, when a read fails", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    result = { data: null, error: { message: "timeout" } };
    expect(await fetchRelatedIdentifiers(SELF, ["r1"])).toEqual([]);
    result = { data: [row("phone", "60111111111")], error: null };
    blockError = true;
    expect(await fetchRelatedIdentifiers(SELF, ["r1"])).toEqual([]);
    expect(errors).toHaveBeenCalledTimes(2);
    errors.mockRestore();
  });

  it("does not read at all without a report", async () => {
    expect(await fetchRelatedIdentifiers(SELF, [])).toEqual([]);
    expect(calls).toEqual([]);
  });
});
