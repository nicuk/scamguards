import { describe, expect, it } from "vitest";
import { sanitizeDataPoints } from "@/lib/submission";
import { collapseWhitespace, hasUnsafeIdentifierChars, isValidEmail } from "@/lib/utils/validation";
import { canonicalizeIdentifier, isValidCanonicalIdentifier } from "@/lib/utils/check-url";

const XSS_EMAIL = "</script><script>alert(1)</script>@x.co";

describe("isValidEmail (the one stored email shape)", () => {
  it.each([
    "ali@gmail.com",
    "ali.bin.abu@yahoo.com.my",
    "seller+shopee@hotmail.com",
    "first_last-99@sub.domain.co",
    "Upper.Case@Example.MY",
    "a@b.cd",
    `${"a".repeat(64)}@x.co`,
  ])("accepts %s", (ok) => {
    expect(isValidEmail(ok)).toBe(true);
  });

  it.each([
    XSS_EMAIL,
    "<a>@x.co",
    "a@x.co<",
    '"quoted"@x.co',
    "o'brien@x.co",
    "a`b@x.co",
    "a(b)@x.co",
    "a{b}@x.co",
    "a[b]@x.co",
    "a\\b@x.co",
    "a b@x.co",
    "a@b@x.co",
    "a@x",
    "a@x.c",
    "a@x.c0m",
    "a@-x.co",
    "a@x-.co",
    "a@x..co",
    "@x.co",
    "a@",
    "a\u0000@x.co",
    "a\n@x.co",
    "a\u2028@x.co",
    `${"a".repeat(65)}@x.co`,
    `a@${"b".repeat(250)}.co`,
    "",
  ])("rejects %j", (bad) => {
    expect(isValidEmail(bad)).toBe(false);
  });
});

describe("hasUnsafeIdentifierChars", () => {
  it.each(["0123456789", "+60 12-345 6789", "Ali bin Abu", "O'Brien Sdn. Bhd.", "@scam_user", "0x" + "a".repeat(40)])(
    "allows %j",
    (v) => expect(hasUnsafeIdentifierChars(v)).toBe(false)
  );
  it.each(["<b>", "a>b", "a\u0000", "a\tb", "a\u007f", "a\u0085", "a\u2028b", "a\u2029b"])("rejects %j", (v) =>
    expect(hasUnsafeIdentifierChars(v)).toBe(true)
  );
});

describe("isValidCanonicalIdentifier", () => {
  it("rejects the reported XSS email, so its check page is a 404", () => {
    expect(isValidCanonicalIdentifier("email", XSS_EMAIL)).toBe(false);
    expect(isValidCanonicalIdentifier("email", canonicalizeIdentifier("email", encodeURIComponent(XSS_EMAIL)))).toBe(false);
  });

  it("still accepts normal Malaysian phones, accounts and emails", () => {
    expect(isValidCanonicalIdentifier("phone", canonicalizeIdentifier("phone", "012-345 6789"))).toBe(true);
    expect(isValidCanonicalIdentifier("phone", canonicalizeIdentifier("phone", "+60 11-2345 6789"))).toBe(true);
    expect(isValidCanonicalIdentifier("account", canonicalizeIdentifier("account", "1234-5678-9012"))).toBe(true);
    expect(isValidCanonicalIdentifier("email", canonicalizeIdentifier("email", "Seller+Shopee@Yahoo.com.my"))).toBe(true);
    expect(isValidCanonicalIdentifier("email", "ali.bin.abu@gmail.com")).toBe(true);
  });

  it("rejects an email that is not lower case (not canonical)", () => {
    expect(isValidCanonicalIdentifier("email", "Ali@gmail.com")).toBe(false);
  });
});

describe("sanitizeDataPoints (what /api/submit stores)", () => {
  it("rejects the XSS email", () => {
    expect(sanitizeDataPoints([{ type: "email", value: XSS_EMAIL }])).toEqual({
      ok: false,
      error: "Details cannot contain < or >, control characters or invisible formatting characters",
    });
  });

  it("rejects an email that is not a plain address", () => {
    expect(sanitizeDataPoints([{ type: "email", value: '"a"@x.co' }])).toEqual({
      ok: false,
      error: "Please enter a valid email address",
    });
  });

  it.each(["whatsapp", "telegram", "name", "company", "website", "social_media", "ewallet", "crypto_wallet"])(
    "rejects markup and control characters in a %s value",
    (type) => {
      expect(sanitizeDataPoints([{ type, value: "x<script>" }]).ok).toBe(false);
      expect(sanitizeDataPoints([{ type, value: "x\u0000y" }]).ok).toBe(false);
    }
  );

  it("keeps normal values of every kind", () => {
    const res = sanitizeDataPoints([
      { type: "phone", value: "012-345 6789" },
      { type: "bank_account", value: "1234 5678 9012" },
      { type: "email", value: "Seller+Shopee@Yahoo.com.my" },
      { type: "name", value: "O'Brien bin Ali" },
      { type: "website", value: "https://shop.example.my/item?id=1&x=2" },
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.map((d) => d.normalizedValue)).toContain("seller+shopee@yahoo.com.my");
      expect(res.value).toHaveLength(5);
    }
  });
});

describe("round 3: %, invisible characters, pasted whitespace", () => {
  it("rejects % in an email, which the twice-decoded check URL cannot carry", () => {
    expect(isValidEmail("a%41b@x.co")).toBe(false);
    expect(sanitizeDataPoints([{ type: "email", value: "a%41b@x.co" }])).toEqual({
      ok: false,
      error: "Please enter a valid email address",
    });
    // and every email that is accepted survives the check URL unchanged
    for (const e of ["seller+shopee@yahoo.com.my", "a.b-c_d@x.co", "x!#$&*/=?^~@x.co"]) {
      expect(isValidEmail(e)).toBe(true);
      expect(canonicalizeIdentifier("email", encodeURIComponent(e))).toBe(e);
    }
  });

  it.each([
    ["U+202E right-to-left override", "\u202e"],
    ["U+202A", "\u202a"],
    ["U+2066 left-to-right isolate", "\u2066"],
    ["U+2069 pop directional isolate", "\u2069"],
    ["U+200B zero-width space", "\u200b"],
    ["U+200D zero-width joiner", "\u200d"],
    ["U+FEFF byte-order mark", "\ufeff"],
  ])("rejects %s inside an identifier", (_name, ch) => {
    expect(hasUnsafeIdentifierChars(`0123${ch}456789`)).toBe(true);
    expect(sanitizeDataPoints([{ type: "phone", value: `012${ch}3456789` }]).ok).toBe(false);
    expect(sanitizeDataPoints([{ type: "name", value: `Ali${ch}Abu` }]).ok).toBe(false);
  });

  it("keeps a report whose detail has a pasted tab or line break, collapsed to one space", () => {
    const res = sanitizeDataPoints([
      { type: "name", value: "  Ali\tbin\r\n\r\nAbu  " },
      { type: "phone", value: "012-345\n6789" },
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value[0].value).toBe("Ali bin Abu");
      expect(res.value[1].normalizedValue).toBe("60123456789");
    }
    expect(collapseWhitespace(" a \t\n b ")).toBe("a b");
  });

  it("still rejects other control characters", () => {
    for (const c of ["\u0000", "\u0007", "\u001b", "\u007f", "\u0085"]) {
      expect(sanitizeDataPoints([{ type: "name", value: `Ali${c}Abu` }]).ok).toBe(false);
    }
  });
});
