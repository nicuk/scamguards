import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/language-context", () => ({ useLanguage: () => ({ lang: "ms" }) }));

import { AccountCheckForm } from "@/components/search/account-check-form";
import { LANDING_PAGES } from "@/lib/landing-pages";

const html = renderToStaticMarkup(createElement(AccountCheckForm));
const input = html.match(/<input[^>]*name="value_0"[^>]*>/)![0];
const attribute = (tag: string, name: string) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];

describe("the check box on the bank account page", () => {
  it("opens the results page as one bank account search", () => {
    expect(html).toContain('action="/results"');
    expect(html).toContain('method="get"');
    const sent = Array.from(html.matchAll(/<input[^>]*type="hidden"[^>]*>/g), ([tag]) => [
      attribute(tag, "name"),
      attribute(tag, "value"),
    ]);
    // The names results-view.tsx reads. The type is fixed, so the results page
    // calls it a bank account and says so when a report is about a phone number.
    expect(sent).toEqual([
      ["type_0", "bank_account"],
      ["count", "1"],
    ]);
  });

  it("has a visible label and a named button", () => {
    expect(html).toContain(`<label for="${attribute(input, "id")}"`);
    expect(html).toContain("Nombor akaun bank untuk disemak");
    expect(html).toMatch(/<button type="submit"[^>]*>.*Semak<\/button>/);
  });

  // Browsers read the pattern attribute with the v flag and anchor it
  const accepts = new RegExp(`^(?:${attribute(input, "pattern")})$`, "v");

  it.each(["0110000000000016", "60111222333444", "1234 5678 90", "12345-6789-01", " 1234567890 "])("accepts %j", (value) => {
    expect(accepts.test(value)).toBe(true);
  });

  it.each(["", "   ", "1234567", "123456789012345678901", "Ali bin Abu", "012-345 6789 (Maybank)"])("rejects %j", (value) => {
    expect(accepts.test(value)).toBe(false);
  });

  it("is switched on for the bank account page only", () => {
    expect(LANDING_PAGES.filter((p) => p.checkForm).map((p) => p.slug)).toEqual(["semak-akaun-bank-scammer"]);
  });
});
