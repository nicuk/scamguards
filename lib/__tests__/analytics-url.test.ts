import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHECK_PAGE_TITLE,
  scrubPageUrl,
  scrubPath,
  scrubReferrer,
  scrubTitle,
  scrubbedPageFields,
} from "@/lib/analytics-url";
import { trackEvent } from "@/lib/analytics";

const SITE = "https://scamguards.app";

describe("scrubPageUrl", () => {
  it.each([
    ["query stripped", `${SITE}/results?count=1&type_0=phone&value_0=0123456789`, `${SITE}/results`],
    ["prefill stripped", `${SITE}/submit?type=phone&value=60123456789&from=results_none`, `${SITE}/submit`],
    ["hash stripped", `${SITE}/blog/x#a@b.co`, `${SITE}/blog/x`],
    ["check id replaced", `${SITE}/check/phone/60123456789`, `${SITE}/check/phone/_id`],
    ["encoded email id replaced", `${SITE}/check/email/ali%40example.com?x=1`, `${SITE}/check/email/_id`],
    ["check id with trailing path", `${SITE}/check/account/564123456789/`, `${SITE}/check/account/_id/`],
    ["home untouched", `${SITE}/`, `${SITE}/`],
    ["other paths untouched", `${SITE}/most-reported/7-days`, `${SITE}/most-reported/7-days`],
    ["check index untouched", `${SITE}/check`, `${SITE}/check`],
  ])("%s", (_name, input, expected) => {
    expect(scrubPageUrl(input)).toBe(expected);
  });

  it("refuses what is not a web URL", () => {
    expect(scrubPageUrl("not a url")).toBeNull();
    expect(scrubPageUrl("javascript:alert(1)")).toBeNull();
  });

  it("scrubPath on its own", () => {
    expect(scrubPath("/check/phone/60123456789")).toBe("/check/phone/_id");
    expect(scrubPath("/submit")).toBe("/submit");
  });
});

describe("scrubReferrer", () => {
  it("scrubs a same-site referrer and cuts another site to its origin", () => {
    expect(scrubReferrer(`${SITE}/check/phone/60123456789?a=1`, SITE)).toBe(`${SITE}/check/phone/_id`);
    expect(scrubReferrer("https://www.google.com/search?q=0123456789", SITE)).toBe("https://www.google.com/");
    expect(scrubReferrer("", SITE)).toBe("");
    expect(scrubReferrer("garbage", SITE)).toBe("");
  });
});

describe("scrubTitle and scrubbedPageFields", () => {
  it("replaces a check page title, which names the identifier", () => {
    expect(scrubTitle("/check/phone/60123456789", "Is +60 12-345 6789 a scammer? | ScamGuards")).toBe(CHECK_PAGE_TITLE);
    expect(scrubTitle("/search", "Check a number | ScamGuards")).toBe("Check a number | ScamGuards");
  });

  it("builds all three fields with no identifier left", () => {
    const f = scrubbedPageFields(
      { href: `${SITE}/check/phone/60123456789?ref=x#y`, origin: SITE, pathname: "/check/phone/60123456789" },
      "Is +60 12-345 6789 a scammer?",
      `${SITE}/results?value_0=0123456789`
    );
    expect(f).toEqual({
      page_location: `${SITE}/check/phone/_id`,
      page_referrer: `${SITE}/results`,
      page_title: CHECK_PAGE_TITLE,
    });
    expect(JSON.stringify(f)).not.toMatch(/\d{5}/);
  });
});

describe("events carry the scrubbed page fields", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("overrides page_location and page_title on a custom event", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", {
      gtag,
      location: { href: `${SITE}/submit?type=phone&value=60123456789`, origin: SITE, pathname: "/submit" },
    });
    vi.stubGlobal("document", { title: "Report a Scammer", referrer: "" });
    trackEvent("report_started", { entry: "check_page", prefilled: true });
    expect(gtag).toHaveBeenCalledWith("event", "report_started", {
      entry: "check_page",
      prefilled: true,
      page_location: `${SITE}/submit`,
      page_title: "Report a Scammer",
    });
  });
});

describe("components/analytics.tsx", () => {
  const src = readFileSync(fileURLToPath(new URL("../../components/analytics.tsx", import.meta.url)), "utf8");
  it("turns off the automatic page_view and sends scrubbed fields", () => {
    expect(src).toMatch(/send_page_view:\s*false/);
    expect(src).toContain("scrubbedPageFields(");
    expect(src).not.toMatch(/gtag\(\s*['"]config['"],\s*['"`$]/); // no bare config with defaults
  });
});
