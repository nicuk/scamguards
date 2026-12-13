import { describe, expect, it } from "vitest";
import {
  checkPageDescription,
  checkPageFaqs,
  checkPageSummary,
  checkPageTitle,
  formatMonthYear,
  identifierAlternateForms,
  localPhoneDisplay,
  publicPlatforms,
  publicScamTypes,
  reportCountPhrase,
  type CheckPageFacts,
} from "@/lib/check-page-seo";

const base: CheckPageFacts = {
  type: "phone",
  canonical: "60123456789",
  totalReports: 3,
  distinctSources: 2,
  sourcesKnown: true,
  scamTypes: ["job_scam", "job_scam", "other"],
  platforms: ["telegram", "WhatsApp", "my cousin's group chat", null],
  firstReported: "2026-03-01T02:00:00Z",
  lastReported: "2026-11-20T02:00:00Z",
};

describe("phone formats", () => {
  it("writes Malaysian numbers the way people type them", () => {
    expect(localPhoneDisplay("60123456789")).toBe("012-345 6789");
    expect(localPhoneDisplay("601112345678")).toBe("011-1234 5678");
    expect(localPhoneDisplay("60321234567")).toBe("03-2123 4567");
    expect(localPhoneDisplay("6082123456")).toBe("082-123456");
    expect(localPhoneDisplay("60821234567")).toBe("082-123 4567");
  });

  it("lists the other spellings so a search for any of them matches the page", () => {
    expect(identifierAlternateForms("phone", "60123456789")).toEqual([
      "0123456789",
      "+60123456789",
      "+60 12-345 6789",
    ]);
    expect(identifierAlternateForms("account", "1234567890")).toEqual(["1234567890"]);
    expect(identifierAlternateForms("email", "a@b.co")).toEqual([]);
  });
});

describe("formatMonthYear", () => {
  it("uses Malaysia time, so a late-night report falls in the right month", () => {
    // 31 Jan 20:00 UTC is 1 Feb 04:00 in Malaysia
    expect(formatMonthYear("2026-01-31T20:00:00Z", "en")).toBe("Feb 2026");
    expect(formatMonthYear("2026-08-10T00:00:00Z", "ms")).toBe("Ogo 2026");
    expect(formatMonthYear("nonsense", "en")).toBe("");
  });
});

describe("public values only", () => {
  it("keeps free text typed into a report out of titles and descriptions", () => {
    expect(publicPlatforms(base.platforms)).toEqual(["Telegram", "WhatsApp"]);
    expect(publicPlatforms(["Other", "  sms "])).toEqual(["SMS"]);
    expect(publicScamTypes(["job_scam", "other", "<script>", null, "loan_scam"])).toEqual([
      "job_scam",
      "loan_scam",
    ]);
  });
});

describe("report counts", () => {
  it("speaks of separate reporters, and never claims more than one when unknown", () => {
    expect(reportCountPhrase(base, "en")).toBe("reported 3 times by 2 separate reporters");
    expect(reportCountPhrase(base, "ms")).toBe("dilaporkan 3 kali oleh 2 pelapor berasingan");
    expect(reportCountPhrase({ ...base, distinctSources: 1 }, "en")).toBe(
      "reported 3 times, not yet by more than one reporter"
    );
    expect(reportCountPhrase({ ...base, distinctSources: 1, sourcesKnown: false }, "en")).toBe(
      "reported 3 times"
    );
    expect(reportCountPhrase({ ...base, totalReports: 1, distinctSources: 1 }, "ms")).toBe(
      "dilaporkan sekali"
    );
  });
});

describe("title, description, summary and FAQs", () => {
  it("asks the question in Malay and English, unique to the identifier", () => {
    expect(checkPageTitle("phone", "60123456789")).toBe(
      "Adakah 012-345 6789 Scammer? Is This Number a Scam? | ScamGuards"
    );
    expect(checkPageTitle("account", "1234567890")).toContain("1234 5678 90");
    expect(checkPageTitle("phone", "60123456789")).not.toBe(checkPageTitle("phone", "60123456780"));
  });

  it("builds the description only from the page's data", () => {
    const d = checkPageDescription(base);
    expect(d).toContain("012-345 6789 dilaporkan 3 kali oleh 2 pelapor berasingan");
    expect(d).toContain("Penipuan kerja");
    expect(d).toContain("Telegram");
    expect(d).toContain("terkini Nov 2026");
    expect(d).toContain("User-submitted, not individually verified.");
    expect(d).not.toContain("cousin");
  });

  it("summarises types, platforms and dates in both languages", () => {
    expect(checkPageSummary(base, "en")).toBe(
      "The phone number 012-345 6789 has been reported 3 times by 2 separate reporters on ScamGuards. " +
        "Scam types reported: Job scam. Platforms named in the reports: Telegram and WhatsApp. " +
        "First reported in Mar 2026, most recently in Nov 2026. Reports are user-submitted and not individually verified."
    );
    expect(checkPageSummary(base, "ms")).toContain("tidak disahkan satu per satu");
  });

  it("never calls a report verified, except to say it is not", () => {
    const text = [
      checkPageTitle("phone", base.canonical),
      checkPageDescription(base),
      checkPageSummary(base, "en"),
      ...checkPageFaqs(base).flatMap((f) => [f.question, f.answer]),
    ].join(" ");
    const verifiedMentions = text.match(/verified/gi) ?? [];
    const negated = text.match(/not individually verified/gi) ?? [];
    expect(verifiedMentions.length).toBe(negated.length);
    expect(text).not.toMatch(/confirmed scammer|is a scammer\./i);
  });

  it("points to Semak Mule only for what Semak Mule checks", () => {
    const phoneFaqs = checkPageFaqs(base).map((f) => f.answer).join(" ");
    const emailFaqs = checkPageFaqs({ ...base, type: "email", canonical: "a@b.co" })
      .map((f) => f.answer)
      .join(" ");
    expect(phoneFaqs).toContain("Semak Mule");
    expect(emailFaqs).not.toContain("Semak Mule");
  });
});
