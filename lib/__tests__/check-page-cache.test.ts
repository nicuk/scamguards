import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.fn();
let markerFails = false;
const markerCalls: number[] = [];

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
  unstable_cache: (fn: () => Promise<unknown>, _key: string[], options: { revalidate: number }) =>
    async () => {
      markerCalls.push(options.revalidate);
      if (markerFails) throw new Error("no incremental cache");
      return fn();
    },
}));

import {
  CHECK_RETRY_AFTER_FAILURE_SECONDS,
  GUIDES_LISTING_REPORTS,
  checkPathsFor,
  keepCheckPageShortLived,
  refreshAllCheckPages,
  refreshCheckPagesFor,
} from "@/lib/check-page-cache";

beforeEach(() => {
  revalidatePath.mockReset();
  markerFails = false;
  markerCalls.length = 0;
});

describe("refreshAllCheckPages", () => {
  it("clears every page under /check and the sitemap", () => {
    refreshAllCheckPages("admin_verify");
    expect(revalidatePath).toHaveBeenCalledWith("/check", "layout");
    expect(revalidatePath).toHaveBeenCalledWith("/sitemap.xml");
  });

  it("clears the guides that list reported sellers, so a hidden one goes at once", () => {
    refreshAllCheckPages("admin_verify");
    expect(GUIDES_LISTING_REPORTS).toEqual([
      "/scams/tcg-collectibles-scam",
      "/ms/scams/tcg-collectibles-scam",
      "/scams/ecommerce-scam",
      "/ms/scams/ecommerce-scam",
      "/scams/loan-scam",
      "/ms/scams/loan-scam",
      "/semak-akaun-bank-scammer",
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/scams/tcg-collectibles-scam");
  });

  it("never throws: the moderator's change is already saved", () => {
    revalidatePath.mockImplementation(() => {
      throw new Error("static generation store missing");
    });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => refreshAllCheckPages("admin_delete")).not.toThrow();
    expect(errors).toHaveBeenCalledTimes(2 + GUIDES_LISTING_REPORTS.length);
    errors.mockRestore();
  });
});

describe("checkPathsFor / refreshCheckPagesFor", () => {
  it("names the page of each phone, email and account, and their indexes", () => {
    expect(
      checkPathsFor([
        { type: "phone", value: "012-345 6789" },
        { type: "email", normalized_value: "scam+x@example.com" },
        { type: "bank_account", normalized_value: "1234567890" },
      ])
    ).toEqual([
      "/check",
      "/check/account",
      "/check/account/1234567890",
      "/check/email",
      "/check/email/scam%2Bx%40example.com",
      "/check/phone",
      "/check/phone/60123456789",
    ]);
  });

  it("skips types without a page, invalid values and duplicates", () => {
    expect(
      checkPathsFor([
        { type: "whatsapp", value: "60123456789" },
        { type: "name", value: "Ali" },
        { type: "phone", value: "abc" },
        { type: "__proto__", value: "60123456789" },
        { type: "phone", normalized_value: null, value: null },
      ])
    ).toEqual([]);
    expect(
      checkPathsFor([
        { type: "phone", value: "0123456789" },
        { type: "phone", normalized_value: "60123456789" },
      ])
    ).toEqual(["/check", "/check/phone", "/check/phone/60123456789"]);
  });

  it("revalidates each path, and never throws", () => {
    refreshCheckPagesFor([{ type: "phone", value: "0123456789" }]);
    expect(revalidatePath.mock.calls.map((c) => c[0]).sort()).toEqual([
      "/check",
      "/check/phone",
      "/check/phone/60123456789",
    ]);
    revalidatePath.mockImplementation(() => {
      throw new Error("boom");
    });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => refreshCheckPagesFor([{ type: "phone", value: "0123456789" }])).not.toThrow();
    // a malformed list is logged, not thrown
    expect(() => refreshCheckPagesFor(null as unknown as [])).not.toThrow();
    errors.mockRestore();
  });
});

describe("keepCheckPageShortLived", () => {
  it("lowers the page lifetime to the retry time, and never throws", async () => {
    await keepCheckPageShortLived("test");
    expect(markerCalls).toEqual([CHECK_RETRY_AFTER_FAILURE_SECONDS]);
    expect(CHECK_RETRY_AFTER_FAILURE_SECONDS).toBeLessThan(300);
    markerFails = true;
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(keepCheckPageShortLived("test")).resolves.toBeUndefined();
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
  });
});
