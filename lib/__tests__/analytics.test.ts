import { afterEach, describe, expect, it, vi } from "vitest";
import {
  EVENT_SPECS,
  reportEntryFrom,
  sanitizeEventParams,
  searchIdType,
  trackEvent,
} from "@/lib/analytics";

describe("sanitizeEventParams", () => {
  it("keeps declared parameters of the declared kind", () => {
    expect(
      sanitizeEventParams("report_submitted", {
        detail_score: 5,
        detail_max: 7,
        has_evidence: true,
        pending: false,
        entry: "results_none",
        batch: false,
      })
    ).toEqual({ detail_score: 5, detail_max: 7, has_evidence: true, pending: false, entry: "results_none", batch: false });
  });

  it("drops free text, identifiers and undeclared keys, however they are smuggled in", () => {
    const out = sanitizeEventParams("search", {
      result: "found",
      input_count: 1,
      id_type: "0123456789",
      search_term: "0123456789",
      value: "scammer@example.com",
      description: "my name is Siti",
    });
    expect(out).toEqual({ result: "found", input_count: 1 });

    expect(sanitizeEventParams("report_submitted", { entry: "Ali bin Abu", detail_score: "5", has_evidence: "true" })).toEqual({});
    expect(sanitizeEventParams("search", { result: "found; 0123456789" })).toEqual({});
    expect(sanitizeEventParams("search", { input_count: Number.NaN })).toEqual({});
  });

  it("refuses an event it does not know", () => {
    expect(sanitizeEventParams("page_view", { page_location: "x" })).toBeNull();
    expect(sanitizeEventParams("__proto__", {})).toBeNull();
    expect(sanitizeEventParams("toString", {})).toBeNull();
  });

  it("declares no free-text parameter anywhere", () => {
    for (const [event, spec] of Object.entries(EVENT_SPECS)) {
      for (const [key, kind] of Object.entries(spec)) {
        const ok = kind === "number" || kind === "boolean" || (Array.isArray(kind) && kind.length > 0);
        expect(ok, `${event}.${key}`).toBe(true);
      }
    }
  });
});

describe("trackEvent", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the cleaned parameters through gtag", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", { gtag });
    trackEvent("search", { result: "none", input_count: 2, id_type: "mixed" });
    expect(gtag).toHaveBeenCalledWith("event", "search", { result: "none", input_count: 2, id_type: "mixed" });
  });

  it("does nothing without gtag (GA not configured, or blocked)", () => {
    vi.stubGlobal("window", {});
    expect(() => trackEvent("report_started", { entry: "direct" })).not.toThrow();
  });

  it("logs, and does not throw, when gtag throws", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("window", { gtag: () => { throw new Error("blocked"); } });
    expect(() => trackEvent("report_shared", { channel: "whatsapp" })).not.toThrow();
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("helpers", () => {
  it("searchIdType names one type, or mixed", () => {
    expect(searchIdType(["phone"])).toBe("phone");
    expect(searchIdType(["phone", "phone"])).toBe("phone");
    expect(searchIdType(["phone", "email"])).toBe("mixed");
    expect(searchIdType(["0123456789"])).toBeUndefined();
  });

  it("reportEntryFrom reads only our own words", () => {
    expect(reportEntryFrom("?type=phone&value=60123456789&from=results_none", true)).toBe("results_none");
    expect(reportEntryFrom("?from=results_found", false)).toBe("results_found");
    expect(reportEntryFrom("?type=phone&value=60123456789", true)).toBe("check_page");
    expect(reportEntryFrom("?from=evil", false)).toBe("direct");
    expect(reportEntryFrom("", false)).toBe("direct");
  });
});
