import { describe, expect, it } from "vitest";
import {
  SNIPPET_MAX_CHARS,
  maskLikelyNames,
  buildReportSnippet,
  cutAtWord,
  maskDigitRun,
  maskIdentifier,
} from "@/lib/report-snippet";

/**
 * Longest run of digits, in ANY script (\p{Nd}), with up to three
 * non-alphanumeric characters between them. Counting every script is what
 * makes the fullwidth and Arabic-Indic cases fail if normalisation goes.
 */
function longestDigitRun(text: string): number {
  const runs = text.match(new RegExp(String.raw`\p{Nd}(?:[^\p{L}\p{N}]{0,3}\p{Nd})*`, "gu")) || [];
  return Math.max(0, ...runs.map((r) => (r.match(new RegExp(String.raw`\p{Nd}`, "gu")) || []).length));
}

/** Digits in the whole text, any script. */
function digitCount(text: string): number {
  return (text.match(new RegExp(String.raw`\p{Nd}`, "gu")) || []).length;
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

  it("masks a phone as 012-XXX-789 and an account as 564****890", () => {
    expect(snip("He called me from 012-345 6789 about a parcel stuck at customs")).toBe(
      "He called me from 012-XXX-789 about a parcel stuck at customs"
    );
    expect(snip("Saya bank in ke akaun 5641 2345 6789 0 untuk deposit pelaburan")).toBe(
      "Saya bank in ke akaun 564****890 untuk deposit pelaburan"
    );
  });

  it.each([
    ["six", "Dia minta kod 123456 dan terus tutup telefon tanpa cakap apa"],
    ["seven", "Dia minta kod 1234567 dan terus tutup telefon tanpa cakap apa"],
    ["eight", "Dia minta kod 12345678 dan terus tutup telefon tanpa cakap apa"],
  ])("masks a %s-digit run", (_n, input) => {
    expect(digitCount(snip(input))).toBeLessThanOrEqual(Math.floor(input.replace(/\D/g, "").length / 2));
    expect(snip(input)).toMatch(/\*\*\*\*/);
  });

  // Reviewer's inputs (independent review of feat/better-reports).
  it.each([
    ["commas", "acct 1234,5678,9012 at maybank"],
    ["comma phone", "pay first then call 012,345,6789 for delivery details"],
    ["colons", "pay first then call 012:345:6789 for delivery details"],
    ["asterisks", "pay first then call 012*345*6789 for delivery details"],
    ["middle dots", "pay first then call 012·345·6789 for delivery details"],
    ["Arabic-Indic digits", "call ٠١٢٣٤٥٦٧٨٩ before the parcel is returned to sender"],
    ["Devanagari digits", "call ०१२३४५६७८९ before the parcel is returned to sender"],
    ["RM with too many digits", "he asked me to transfer to RM123456789 straight away"],
    ["dollar with too many digits", "send to account $ 123456789 straight away please"],
  ])("masks %s", (_name, input) => {
    const out = snip(input);
    expect(out).not.toBe("");
    expect(longestDigitRun(out)).toBeLessThanOrEqual(3);
  });

  it("masks a number sent in chunks", () => {
    const out = snip("send the deposit to 01234 then 56789 and wait for the courier");
    expect(digitCount(out)).toBe(0);
    expect(out).toContain("****");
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

  it("keeps an amount with up to seven whole digits", () => {
    expect(snip("Lost RM 1,234,567.89 to an investment group on Telegram")).toContain("RM 1,234,567.89");
    expect(snip("Lost RM1234567 to an investment group on Telegram")).toContain("RM1234567");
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

  it("masks emails written to dodge a pattern", () => {
    for (const input of [
      "write to john.doe at gmail dot com for the refund form",
      "write to johndoe[at]gmail[dot]com for the refund form",
      "write to johndoe @ gmail.com for the refund form",
      "write to john.doe at gmail.com for the refund form",
    ]) {
      const out = snip(input);
      expect(out, input).toMatch(/jo\*\*\*@gmail\.com/);
      expect(out, input).not.toMatch(/john|doe/);
    }
    // "at" and a full stop with a space after it are not an address.
    expect(snip("We met at Pavilion. Then he asked for the deposit by transfer")).toBe(
      "We met at P***. Then he asked for the deposit by transfer"
    );
  });

  it("masks a fullwidth email (needs NFKC)", () => {
    const out = snip("email ａｌｉｂａｂａ＠ｇｍａｉｌ．ｃｏｍ for the refund form today");
    expect(out).toContain("al***@gmail.com");
    expect(out).not.toMatch(/alibaba|ａｌｉ/);
  });

  it("masks @handles like the strip does", () => {
    expect(snip("contact @ahmad_scammer88 on telegram for the job offer")).toBe(
      "contact @a***88 on telegram for the job offer"
    );
  });

  it("removes bare domains", () => {
    const out = snip("visit scam-shop.com.my for refund and pay the admin fee first");
    expect(out).not.toMatch(/scam-shop|\.com/);
    expect(out).toContain("visit for refund");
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

  it("is applied to snippets", () => {
    const out = buildReportSnippet("The seller Ahmad asked me to pay a deposit by bank transfer first")!;
    expect(out).toBe("The seller A*** asked me to pay a deposit by bank transfer first");
  });

  it.each([
    ["ALL-CAPS names", "ALI told me to pay, then AHMAD and SITI took the money and ran", /ALI|AHMAD|SITI/],
    ["Tan Ah Kow", "the agent Tan Ah Kow said the parcel was held at customs for tax", /Tan|Kow/],
    ["Chinese name after 叫", "他说他叫王小明，要我先付押金 then blocked me on WhatsApp", /王小明/],
  ])("does not leak %s", (_name, input, leak) => {
    expect(maskLikelyNames(input)).not.toMatch(leak);
  });
});

describe("delta review cases", () => {
  it.each([
    ["名字是", "卖家说他名字是王小明，要我先付押金 then blocked me", /王小明/],
    ["名字", "卖家的名字李大华，要我先转账 then blocked me", /李大华/],
    ["名为", "一个名为陈美玲的人叫我投资 then blocked me", /陈美玲/],
  ])("masks a Chinese name after %s", (_k, input, leak) => {
    expect(maskLikelyNames(input)).not.toMatch(leak);
  });

  it.each([
    ["telegram:", "contact telegram: ahmad_scammer88 for the job offer today", "telegram: ah***88"],
    ["tele:", "contact tele:ahmad_scammer88 for the job offer today", "tele: ah***88"],
    ["ig:", "seller ig: ahmad.shop.88 sent fake receipts to everyone", "ig: ah***88"],
    ["wechat:", "agent wechat: ahmad_scammer88 for the job offer today", "wechat: ah***88"],
    ["line:", "agent line: ahmad_scammer88 for the job offer today", "line: ah***88"],
  ])("masks a handle after %s without @", (_k, input, expected) => {
    const out = snip(input);
    expect(out).toContain(expected);
    expect(out).not.toMatch(/scammer|ahmad/);
  });

  it("masks a number split by long separators once the text holds 8+ digits", () => {
    const out = snip("call 012 -- 345 -- 6789 after you pay the deposit");
    expect(digitCount(out)).toBe(0);
  });

  it.each([
    ["scam-shop . com", "visit scam-shop . com for refund and pay the admin fee", /scam-shop|\bcom\b/],
    ["t . me / x", "join t . me / scamgroup88 for the investment tips today", /t \. me|scamgroup/],
    ["t.me / x", "join t.me / scamgroup88 for the investment tips today", /t\.me|scamgroup/],
  ])("removes the spaced link %s", (_k, input, leak) => {
    expect(snip(input)).not.toMatch(leak);
  });

  it("does not read prose with a full stop as a domain", () => {
    expect(snip("I paid. My money is gone and the seller blocked me on WhatsApp")).toBe(
      "I paid. My money is gone and the seller blocked me on WhatsApp"
    );
  });

  it("does not mask tuan rumah (landlord)", () => {
    expect(maskLikelyNames("tuan rumah minta deposit dua bulan dulu")).toBe("tuan rumah minta deposit dua bulan dulu");
    expect(maskLikelyNames("Tuan Hassan minta deposit")).toBe("Tuan H*** minta deposit");
  });
});

describe("buildReportSnippet: no snippet when it would be mostly stars or names", () => {
  it("gives none when over a quarter of the words are masked", () => {
    expect(buildReportSnippet("My name is Siti Aminah, I live at Jalan Ampang. Scammer called 012-345 6789")).toBeNull();
  });

  it("gives none for Title Case or capitals", () => {
    expect(buildReportSnippet("Beware Of This Seller On Carousell Selling Fake Pokemon Cards")).toBeNull();
    expect(buildReportSnippet("PLEASE BEWARE THIS SELLER IS A SCAMMER DO NOT PAY HIM")).toBeNull();
  });
});
