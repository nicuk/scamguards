import { describe, expect, it } from "vitest";
import { buildReportPrefillPath, parseReportPrefill } from "@/lib/report-prefill";

describe("buildReportPrefillPath", () => {
  it("puts the type and canonical value in the query string", () => {
    expect(buildReportPrefillPath("phone", "60123456789")).toBe("/submit?type=phone&value=60123456789");
    expect(buildReportPrefillPath("email", "a+b@x.test")).toBe("/submit?type=email&value=a%2Bb%40x.test");
  });

  it("round-trips through parseReportPrefill for each type", () => {
    for (const [type, value] of [
      ["phone", "60123456789"],
      ["account", "1234567890"],
      ["email", "a+b@x.test"],
    ] as const) {
      const p = parseReportPrefill(buildReportPrefillPath(type, value).split("?")[1]);
      expect(p, `${type}:${value}`).not.toBeNull();
      expect(p!.canonical).toBe(value);
      expect(p!.checkType).toBe(type);
    }
  });
});

describe("parseReportPrefill", () => {
  it("maps a valid identifier to the form's data type, display and check page", () => {
    expect(parseReportPrefill("?type=account&value=1234567890")).toEqual({
      checkType: "account",
      dataType: "bank_account",
      canonical: "1234567890",
      display: "1234 5678 90",
      checkPath: "/check/account/1234567890",
    });
    expect(parseReportPrefill(new URLSearchParams({ type: "phone", value: "60123456789" }))).toMatchObject({
      dataType: "phone",
      display: "+60 12-345 6789",
      checkPath: "/check/phone/60123456789",
    });
  });

  it.each([
    ["nothing", ""],
    ["no value", "type=phone"],
    ["no type", "value=60123456789"],
    ["unknown type", "type=whatsapp&value=60123456789"],
    ["data type rather than check type", "type=bank_account&value=1234567890"],
    ["prototype key as type", "type=__proto__&value=60123456789"],
    ["not canonical (local format)", "type=phone&value=0123456789"],
    ["not canonical (spaces)", "type=phone&value=6012%20345%206789"],
    ["not canonical (upper-case email)", "type=email&value=A@X.TEST"],
    ["too short", "type=phone&value=6012"],
    ["not a phone", "type=phone&value=abc"],
    ["script", "type=email&value=%3Cscript%3Ealert(1)%3C%2Fscript%3E"],
    ["html in email", "type=email&value=%22%3E%3Cimg%20src%3Dx%3E@x.test"],
    ["javascript url", "type=email&value=javascript:alert(1)"],
    ["path traversal", "type=account&value=..%2F..%2Fadmin"],
    ["double-encoded", "type=phone&value=%2560123456789"],
    ["duplicated value", "type=phone&value=60123456789&value=60111111111"],
    ["duplicated type", "type=phone&type=email&value=60123456789"],
    ["over-long", `type=email&value=${"a".repeat(250)}@x.test`],
    ["huge", `type=account&value=${"1".repeat(100000)}`],
    ["null byte", "type=phone&value=60123456789%00"],
  ])("ignores %s", (_label, search) => {
    expect(parseReportPrefill(search)).toBeNull();
  });

  it("ignores null and undefined", () => {
    expect(parseReportPrefill(null)).toBeNull();
    expect(parseReportPrefill(undefined)).toBeNull();
  });
});
