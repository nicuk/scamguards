import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { errorMessage, malayErrorMessage } from "@/lib/error-messages";

/** Every file whose messages a visitor can be shown. */
const SOURCES = [
  "app/api/submit/route.ts",
  "app/api/extract/route.ts",
  "app/api/analyze-report/route.ts",
  "app/api/search/route.ts",
  "app/api/dispute/route.ts",
  "app/api/sponsors/enquiry/route.ts",
  "lib/submission.ts",
  "lib/dispute.ts",
  "lib/utils/validation.ts",
];

/** `error: "..."`, a template, `invalidType = "..."` or a badRequest("...") call. */
const MESSAGE = /(?:\berror:\s*|\binvalidType\s*=\s*|badRequest\(\s*)(?:"((?:[^"\\\n]|\\.)*)"|`([^`]*)`)/g;

function messagesIn(source: string): string[] {
  return Array.from(source.matchAll(MESSAGE), (m) =>
    // a limit in a template stands for any number
    (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, "42")
  );
}

describe("Malay error messages", () => {
  it.each(SOURCES)("%s: every message has a Malay version", (file) => {
    const messages = messagesIn(readFileSync(file, "utf8"));
    expect(messages.length).toBeGreaterThan(0);
    expect(messages.filter((m) => malayErrorMessage(m) === null)).toEqual([]);
  });

  it("keeps the number of a limit", () => {
    expect(errorMessage("Reason must be 2000 characters or fewer", "ms")).toBe(
      "Sebab mesti 2000 aksara atau kurang"
    );
    expect(errorMessage("Bid must be at least $16", "ms")).toBe("Bida mesti sekurang-kurangnya $16");
  });

  it("leaves English alone, and never shows an unknown message in English to a Malay reader", () => {
    expect(errorMessage("Failed to create report", "en")).toBe("Failed to create report");
    expect(errorMessage("socket hang up", "ms")).toBe("Ada masalah. Sila cuba lagi.");
  });
});
