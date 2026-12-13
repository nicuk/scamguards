import { describe, expect, it } from "vitest";
import {
  SNIPPET_MAX_CHARS,
  maskLikelyNames,
  buildReportSnippet,
  cutAtWord,
  maskDigitRun,
  maskIdentifier,
} from "@/lib/report-snippet";

/** No run of 4+ digits (ignoring separators) may survive in a snippet. */
function longestDigitRun(text: string): number {
  const runs = text.match(/\d(?:[\s\-.()/_]*\d)*/g) || [];
  return Math.max(0, ...runs.map((r) => r.replace(/\D/g, "").length));
}

const snip = (s: string) => buildReportSnippet(s, 400) ?? "";

describe("maskIdentifier (the strip's existing masking)", () => {
  it("is unchanged from the route it was moved out of", () => {
    expect(maskIdentifier("phone", "+60 12-345 6789")).toBe("601-XXX-789");
    expect(maskIdentifier("email", "scammer@gmail.com")).toBe("sc***@gmail.com");
    expect(maskIdentifier("bank_account", "1234 5678 9012")).toBe("123****012");
    expect(maskIdentifier("telegram", "@fakeagent")).toBe("@f***nt");
    expect(maskIdentifier("phone", "")).toBe("***");
  });
});

describe("buildReportSnippet: phone numbers and accounts", () => {
  it.each([
    ["plain local", "He called me from 0123456789 and said I won a prize from the bank"],
    ["dashes", "He called me from 012-345-6789 and said I won a prize from the bank"],
    ["spaces", "He called me from 012 345 6789 and said I won a prize from the bank"],
    ["+60 with spaces", "He called me from +60 12 345 6789 and said I won a prize from the bank"],
    ["+60 dashes", "He called me from +6012-3456789 and said I won a prize from the bank"],
    ["brackets", "He called me from (012) 345-6789 and said I won a prize from the bank"],
    ["dots", "He called me from 012.345.6789 and said I won a prize from the bank"],
    ["one digit at a time", "He called me from 0 1 2 3 4 5 6 7 8 9 and said I won a prize from the bank"],
    ["zero-width split", "He called me from 012​345‍6789 and said I won a prize from the bank"],
    ["fullwidth digits", "He called me from ０１２３４５６７８９ and said I won a prize from the bank"],
    ["bank account", "Saya bank in RM500 ke akaun Maybank 5641 2345 6789 atas nama Ali bin Abu"],
    ["IBAN-like", "Transfer to MY12 3456 7890 1234 5678 or GB82WEST12345698765432 please"],
    ["victim's own number too", "Saya 0198765432, dia guna 011-2345 6789 untuk WhatsApp saya setiap hari"],
  ])("masks %s", (_name, input) => {
    const out = snip(input);
    expect(out).not.toBe("");
    expect(longestDigitRun(out)).toBeLessThanOrEqual(3);
  });

  it("keeps the strip's phone and account mask shape", () => {
    expect(snip("He called me from 012-345 6789 about a parcel stuck at customs")).toContain("012-XXX-789");
    expect(snip("Saya bank in ke akaun 5641 2345 6789 0 untuk deposit pelaburan")).toContain("564****890");
  });

  it("hides at least half of a short run", () => {
    expect(maskDigitRun("123456")).toBe("1****6");
    expect(maskDigitRun("12345678")).toBe("12****78");
    expect(maskDigitRun("+60123456789")).toBe("601-XXX-789");
  });

  it("leaves money amounts and short numbers readable", () => {
    const out = snip("Lost RM 12000.00 and RM5,000 after 3 days, order no 4521 never came");
    expect(out).toContain("RM 12000.00");
    expect(out).toContain("RM5,000");
    expect(out).toContain("4521");
  });

  it("still masks a long number written after RM", () => {
    expect(longestDigitRun(snip("Bayar RM 5641234567890 kepada ejen itu semalam petang"))).toBeLessThanOrEqual(3);
    expect(longestDigitRun(snip("Bayar RM 012-345 6789 kepada ejen itu semalam petang"))).toBeLessThanOrEqual(3);
  });
});

describe("buildReportSnippet: emails, links and markup", () => {
  it.each([
    ["simple", "Emailed me from ali.baba@gmail.com asking for my IC number and bank login", "al***@gmail.com"],
    ["subdomain", "Invoice came from billing+urgent@mail.secure.pos-malaysia.com.my with a link", "bi***@mail.secure.pos-malaysia.com.my"],
    ["upper case", "Reply to ALI@EXAMPLE.COM to claim the parcel before Friday please", "al***@example.com"],
  ])("masks a %s email", (_name, input, expected) => {
    const out = snip(input);
    expect(out).toContain(expected);
    expect(out).not.toMatch(/ali\.baba|billing\+urgent|ALI@/);
  });

  it("removes links of every shape", () => {
    const out = snip(
      "Click https://evil.example/login?u=1 or http://x.co, www.scam-bank.my/verify and bit.ly/3abcXYZ or wa.me/60123456789 [here](https://t.co/x) now"
    );
    expect(out).not.toMatch(/https?:|www\.|bit\.ly|wa\.me|evil\.example|t\.co|scam-bank|\(/);
    expect(out).toContain("Click");
    expect(out).toContain("here now");
  });

  it("strips markup and entities", () => {
    const out = snip('<script>alert(1)</script><b>Dia</b> minta <img src=x onerror=alert(1)> wang &lt;segera&gt; untuk bungkusan');
    expect(out).not.toMatch(/[<>]|&lt;|onerror|script|alert/);
    expect(out).toBe("Dia minta wang segera untuk bungkusan");
  });

  it("collapses whitespace and line breaks", () => {
    expect(snip("Dia   telefon\n\nsaya\tdan  minta\r\nTAC nombor  untuk akaun bank")).toBe(
      "Dia telefon saya dan minta TAC nombor untuk akaun bank"
    );
  });
});

describe("buildReportSnippet: length and edge cases", () => {
  it("cuts at a word boundary within the limit", () => {
    const text =
      "Penjual di Carousell minta saya bayar deposit dahulu untuk telefon bimbit, kemudian terus block saya selepas menerima wang itu";
    const out = buildReportSnippet(text)!;
    expect(Array.from(out).length).toBeLessThanOrEqual(SNIPPET_MAX_CHARS);
    expect(out.endsWith("…")).toBe(true);
    expect(text.startsWith(out.slice(0, -1))).toBe(true);
    expect(text.charAt(out.length - 1)).toMatch(/[\s,]/);
  });

  it("hard-cuts one very long word", () => {
    const out = buildReportSnippet("Scam " + "a".repeat(5000))!;
    expect(Array.from(out).length).toBeLessThanOrEqual(SNIPPET_MAX_CHARS);
    expect(out.endsWith("…")).toBe(true);
  });

  it("does not split a surrogate pair", () => {
    const out = cutAtWord("😀".repeat(200), 20);
    expect(out).toBe("😀".repeat(19) + "…");
  });

  it("returns null when nothing useful is left", () => {
    expect(buildReportSnippet(null)).toBeNull();
    expect(buildReportSnippet(undefined)).toBeNull();
    expect(buildReportSnippet(42)).toBeNull();
    expect(buildReportSnippet("   ")).toBeNull();
    expect(buildReportSnippet("0123456789")).toBeNull();
    expect(buildReportSnippet("https://scam.example/x a@b.co")).toBeNull();
    expect(buildReportSnippet("<p></p>")).toBeNull();
  });

  it("returns short text as it is", () => {
    expect(buildReportSnippet("Fake parcel delivery asking for customs fee")).toBe(
      "Fake parcel delivery asking for customs fee"
    );
  });

  it("does not let a planted placeholder through", () => {
    const out = snip("Dia hantar \u00010\u0001 kod dan minta saya kongsi 123456789 segera");
    expect(out).not.toContain("\u0001");
    expect(longestDigitRun(out)).toBeLessThanOrEqual(3);
  });
});

describe("maskLikelyNames (heuristic)", () => {
  it.each([
    ["two-word name opening the text", "Siti Aminah called me about a parcel", "S*** A*** called me about a parcel"],
    ["name mid-sentence", "The seller Ahmad asked me to pay first", "The seller A*** asked me to pay first"],
    ["bin / binti, any case", "akaun atas nama ali bin abu dan siti binti hassan", "akaun atas nama a*** bin a*** dan s*** binti h***"],
    ["a/l", "transfer to Muthu a/l Rajan today", "transfer to M*** a/l R*** today"],
    ["my name is", "my name is siti, he called me", "my name is s***, he called me"],
    ["nama saya", "Nama saya aminah dan dia minta duit", "Nama saya a*** dan dia minta duit"],
    ["honorific", "Encik Ali said he was from LHDN", "Encik A*** said he was from LHDN"],
    ["street address", "I live at Jalan Ampang near the mall", "I live at J*** A*** near the mall"],
  ])("masks a %s", (_name, input, expected) => {
    expect(maskLikelyNames(input)).toBe(expected);
  });

  it("keeps platforms, banks, agencies, acronyms, days and sentence openers", () => {
    const text =
      "He said he was from PDRM and Bank Negara. Then asked me to pay via Maybank and Touch 'n Go on Monday. Dia guna WhatsApp dan Telegram, minta OTP.";
    expect(maskLikelyNames(text)).toBe(text);
  });

  it("is applied to snippets, before the cut", () => {
    const out = buildReportSnippet("My name is Siti Aminah, I live at Jalan Ampang. Scammer called 012-345 6789")!;
    expect(out).not.toMatch(/Siti|Aminah|Jalan|Ampang/);
    expect(out).toContain("S*** A***");
  });
});
