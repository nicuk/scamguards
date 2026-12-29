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
      "Adakah 012-345 6789 Scammer? Number Check | ScamGuards"
    );
    expect(checkPageTitle("account", "1234567890")).toBe(
      "Akaun 1234567890 Scammer? Bank Account Check | ScamGuards"
    );
    expect(checkPageTitle("email", "a@b.co")).toBe("Adakah a@b.co Scammer? Email Check | ScamGuards");
    expect(checkPageTitle("phone", "60123456789")).not.toBe(checkPageTitle("phone", "60123456780"));
  });

  it("keeps titles near 60 characters for a long account number or a typical email", () => {
    // 16 digits, like the bank accounts already ranking in Search Console
    expect(checkPageTitle("account", "1013041100083926").length).toBeLessThanOrEqual(63);
    expect(checkPageTitle("email", "scammer.job@gmail.com").length).toBeLessThanOrEqual(63);
    expect(checkPageTitle("phone", "601112345678").length).toBeLessThanOrEqual(66);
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

  it("says when a moderator has upheld a dispute, in the summary, description and FAQ", () => {
    const disputed = { ...base, disputeUpheld: true };
    const en = "A moderator has upheld a dispute on at least one report about this phone number.";
    const ms = "Moderator telah menerima pertikaian (dispute) terhadap sekurang-kurangnya satu laporan mengenai nombor telefon ini.";
    expect(checkPageSummary(disputed, "en")).toContain(en);
    expect(checkPageSummary(disputed, "ms")).toContain(ms);
    expect(checkPageDescription(disputed)).toContain(en);
    expect(checkPageDescription(disputed)).toContain(ms);
    const faqText = checkPageFaqs(disputed).map((f) => f.answer).join(" ");
    expect(faqText).toContain(en);
    expect(faqText).toContain(ms);
    // and not when there is none
    const clean = [
      checkPageSummary(base, "en"),
      checkPageSummary(base, "ms"),
      checkPageDescription(base),
      ...checkPageFaqs(base).map((f) => f.answer),
    ].join(" ");
    expect(clean).not.toMatch(/upheld a dispute|menerima pertikaian/);
  });

  describe("entries copied from a public list", () => {
    const LIST = "Scribd Malaysia Scammer Phone Numbers List";
    const copied = { ...base, totalReports: 1, distinctSources: 1, listSources: [LIST], fromListsOnly: true };
    const text = (f: CheckPageFacts) =>
      [
        checkPageDescription(f),
        checkPageSummary(f, "en"),
        checkPageSummary(f, "ms"),
        ...checkPageFaqs(f).map((q) => q.answer),
      ].join(" ");

    it("are never called user reports, and name the list", () => {
      const t = text(copied);
      expect(t).not.toMatch(/user-submitted|dihantar oleh pengguna dan|separate reporter|pelapor berasingan/i);
      expect(checkPageSummary(copied, "en")).toContain(
        `This was copied from a public list (${LIST}), not sent in by a ScamGuards user, and ScamGuards has not verified it.`
      );
      expect(checkPageSummary(copied, "ms")).toContain(`disalin daripada senarai awam (${LIST})`);
      expect(checkPageDescription(copied)).toContain("not verified by ScamGuards");
    });

    it("call a published warning that, dated by when it was published, not added", () => {
      const warned = { ...copied, listSources: ["DayakDaily"] };
      const t = text(warned);
      expect(t).toContain("copied from a published warning (DayakDaily)");
      expect(t).toContain("disalin daripada amaran yang diterbitkan (DayakDaily)");
      expect(checkPageSummary(warned, "en")).toContain("Warning published in");
      expect(checkPageSummary(warned, "ms")).toContain("Amaran diterbitkan pada");
      expect(t).not.toMatch(/public list|senarai awam|Added to|Dimasukkan|user-submitted/);
      expect(text(copied)).toMatch(/Added to ScamGuards in/);
      // a list and a warning are dated differently, so no date is claimed
      const both = text({ ...copied, listSources: [LIST, "DayakDaily"] });
      expect(both).toContain("public lists and published warnings");
      expect(both).not.toMatch(/Added to|Warning published in/);
    });

    it("say so next to real reports when a page has both", () => {
      const mixed = { ...base, listSources: [LIST], fromListsOnly: false };
      expect(checkPageSummary(mixed, "en")).toContain("Some reports are user-submitted and some were copied");
      expect(checkPageSummary(mixed, "en")).toContain("2 separate reporters");
    });
  });
});
