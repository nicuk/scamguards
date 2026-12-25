import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addPhone, identifierHint } from "@/lib/report-identifier-hint";

describe("identifierHint", () => {
  it("says nothing before anything is typed", () => {
    expect(identifierHint([])).toBeNull();
    expect(identifierHint([{ type: "phone", value: "" }, { type: "company", value: "   " }])).toBeNull();
  });

  it.each(["phone", "bank_account", "email"])("says nothing once a %s is given", (type) => {
    expect(
      identifierHint([{ type: "company", value: "Kedai Contoh" }, { type, value: "012-345 6789" }])
    ).toBeNull();
  });

  it.each(["name", "company", "telegram", "ewallet", "social_media", "website", "crypto_wallet"])(
    "asks for one when the report only has a %s",
    (type) => {
      expect(identifierHint([{ type, value: "contoh" }])).toEqual({ kind: "missing" });
    }
  );

  it("still asks when the phone row is blank", () => {
    expect(
      identifierHint([{ type: "phone", value: " " }, { type: "company", value: "Kedai Contoh" }])
    ).toEqual({ kind: "missing" });
  });

  it("offers a Malaysian WhatsApp number as a phone number", () => {
    expect(
      identifierHint([{ type: "name", value: "Ali Contoh" }, { type: "whatsapp", value: " 012-345 6789 " }])
    ).toEqual({ kind: "whatsapp", value: "012-345 6789" });
  });

  it("asks for another detail when the WhatsApp number could not be listed as a phone number", () => {
    expect(identifierHint([{ type: "whatsapp", value: "12345" }])).toEqual({ kind: "missing" });
    expect(identifierHint([{ type: "whatsapp", value: "+1 415 555 0100" }])).toEqual({ kind: "missing" });
  });
});

describe("addPhone", () => {
  const whatsapp = { id: "a", type: "whatsapp", value: "012-345 6789" };

  it("adds a phone field and keeps the WhatsApp one", () => {
    const next = addPhone([whatsapp], "012-345 6789");
    expect(next).toEqual([whatsapp, { id: expect.any(String), type: "phone", value: "012-345 6789" }]);
    expect(identifierHint(next)).toBeNull();
  });

  it("fills a blank phone field instead of adding a second one", () => {
    expect(addPhone([{ id: "b", type: "phone", value: " " }, whatsapp], "012-345 6789")).toEqual([
      { id: "b", type: "phone", value: "012-345 6789" },
      whatsapp,
    ]);
  });
});

describe("the report form", () => {
  const form = readFileSync(join(process.cwd(), "components/submit/submit-form.tsx"), "utf8");

  it("shows the note", () => {
    expect(form).toContain("<IdentifierHintNote");
  });

  it("never blocks a report for lacking one", () => {
    expect(form).not.toContain("identifierHint(");
  });
});
