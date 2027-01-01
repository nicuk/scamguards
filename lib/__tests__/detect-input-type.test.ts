import { afterEach, describe, expect, it, vi } from "vitest";
import { extractDataPoints } from "@/lib/ai/extract";
import { detectInputType } from "@/lib/utils/validation";

/**
 * The home page box has no type to pick, so /search guesses it, for the label
 * on the results page and for the report form. Whether a report is found does
 * not depend on the guess (search-route.test.ts).
 * The numbers here are made up, in the shapes of real ones.
 */
const ACCOUNTS = [
  "001100000016", // 12 digits, starts 00
  "0110000000000016", // 16 digits, starts 01
  "0110 0000 0000 0016",
  "03000000016", // 11 digits: one too many for 03-xxxx xxxx
  "012000000001", // 12 digits: one too many for 011-xxxx xxxx
  "60100000000016", // 14 digits, starts 60
  "6010000016", // 10 digits: one too few for 60 + a mobile number
  "512000000016",
  "1000000016",
];

const PHONES = [
  "0120000016",
  "012-000 0016",
  "011-0000 0016",
  "+60 12-000 0016",
  "60120000016",
  "601100000016",
  "03-0000 0016",
  "04-000 0016",
  "082-000016",
];

describe("what the home page box takes a number for", () => {
  it.each(ACCOUNTS)("%s is a bank account", (value) => {
    expect(detectInputType(value)).toBe("bank_account");
  });

  it.each(PHONES)("%s is a phone number", (value) => {
    expect(detectInputType(value)).toBe("phone");
  });

  it("leaves the other kinds as they were", () => {
    expect(detectInputType("seller@example.com")).toBe("email");
    expect(detectInputType("https://example.com")).toBe("website");
    expect(detectInputType("Ahmad Contoh")).toBe("name");
    // Still being typed: too short to be either
    expect(detectInputType("0120")).toBe("phone");
  });
});

describe("a pasted chat, read without the AI", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("does not cut a phone number out of a bank account number", async () => {
    vi.stubEnv("DASHSCOPE_API_KEY", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { dataPoints } = await extractDataPoints("Bayar ke 0110000000000016, call 012-000 0016 kalau dah");
    expect(dataPoints.map((d) => [d.type, d.value])).toEqual([
      ["phone", "012-000 0016"],
      ["bank_account", "0110000000000016"],
    ]);
  });
});
