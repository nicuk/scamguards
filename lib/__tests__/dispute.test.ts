import { describe, expect, it } from "vitest";
import {
  MAX_DISPUTED_INFO_LENGTH,
  MAX_REASON_LENGTH,
  DISPUTE_SOURCE_CAPPED,
  MIN_DISPUTE_MATCH_LENGTH,
  disputeMatchCandidates,
  exactMatchCandidates,
  isValidEmail,
  validateDispute,
} from "@/lib/dispute";

const valid = {
  disputedInfo: "012-345 6789",
  reason: "This is my business line, not a scam.",
  contactEmail: "owner@example.com",
};

describe("isValidEmail", () => {
  it("accepts ordinary addresses", () => {
    for (const ok of ["a@b.co", "first.last+tag@sub.example.com.my", "x_y@ex-ample.org"]) {
      expect(isValidEmail(ok)).toBe(true);
    }
  });

  it("rejects malformed addresses", () => {
    for (const bad of [
      "@",
      "a@",
      "@b.com",
      "a@b",
      "a@@b.com",
      "a@b@c.com",
      "a b@c.com",
      ".a@b.com",
      "a.@b.com",
      "a..b@c.com",
      "a@-b.com",
      "a@b-.com",
      "a@b.c",
      "a@b.c0m",
      "a@b..com",
      "<script>@x.com",
      `${"a".repeat(65)}@b.com`,
      `a@${"b".repeat(250)}.com`,
    ]) {
      expect(isValidEmail(bad)).toBe(false);
    }
  });
});

describe("validateDispute", () => {
  it("accepts a complete dispute and trims it", () => {
    const r = validateDispute({ ...valid, contactEmail: "  owner@example.com " });
    expect(r).toEqual({
      ok: true,
      value: {
        disputedInfo: "012-345 6789",
        reason: valid.reason,
        contactEmail: "owner@example.com",
      },
    });
  });

  it("rejects missing or non-string fields", () => {
    expect(validateDispute(null).ok).toBe(false);
    expect(validateDispute({ ...valid, disputedInfo: 123 }).ok).toBe(false);
    expect(validateDispute({ ...valid, reason: "   " }).ok).toBe(false);
    expect(validateDispute({ ...valid, contactEmail: "nope" }).ok).toBe(false);
  });

  it("caps the length of every field", () => {
    expect(validateDispute({ ...valid, disputedInfo: "1".repeat(MAX_DISPUTED_INFO_LENGTH) }).ok).toBe(true);
    expect(validateDispute({ ...valid, disputedInfo: "1".repeat(MAX_DISPUTED_INFO_LENGTH + 1) }).ok).toBe(false);
    expect(validateDispute({ ...valid, reason: "r".repeat(MAX_REASON_LENGTH) }).ok).toBe(true);
    expect(validateDispute({ ...valid, reason: "r".repeat(MAX_REASON_LENGTH + 1) }).ok).toBe(false);
    expect(validateDispute({ ...valid, contactEmail: `${"a".repeat(64)}@${"b".repeat(190)}.com` }).ok).toBe(false);
  });

  it("accepts short text (2+ non-space characters); only shorter is rejected", () => {
    expect(validateDispute({ ...valid, disputedInfo: "Al" }).ok).toBe(true);
    expect(validateDispute({ ...valid, disputedInfo: " A " }).ok).toBe(false);
    expect(validateDispute({ ...valid, disputedInfo: "A B" }).ok).toBe(true);
  });
});

describe("exactMatchCandidates", () => {
  it("covers the phone, stripped, email and name normalizations", () => {
    expect(exactMatchCandidates("012-345 6789")).toEqual(
      expect.arrayContaining(["0123456789", "60123456789"])
    );
    expect(exactMatchCandidates(" Scam@Example.COM ")).toContain("scam@example.com");
    expect(exactMatchCandidates("Ali  Bin Abu")).toEqual(
      expect.arrayContaining(["ali bin abu", "alibinabu"])
    );
  });

  it("does not phone-normalize text", () => {
    expect(exactMatchCandidates("0abcdef")).not.toContain("60abcdef");
  });
});

describe("disputeMatchCandidates", () => {
  it("matches nothing for text shorter than the match minimum", () => {
    expect(disputeMatchCandidates("1".repeat(MIN_DISPUTE_MATCH_LENGTH - 1))).toEqual([]);
    // spaces and dashes do not count towards the length
    expect(disputeMatchCandidates("1 2-3 4-5")).toEqual([]);
    expect(disputeMatchCandidates("Al")).toEqual([]);
  });

  it("uses the exact candidates from the minimum length up", () => {
    expect(disputeMatchCandidates("1".repeat(MIN_DISPUTE_MATCH_LENGTH))).toEqual(
      exactMatchCandidates("1".repeat(MIN_DISPUTE_MATCH_LENGTH))
    );
    expect(disputeMatchCandidates("012-345 6789")).toContain("60123456789");
  });
});

describe("DISPUTE_SOURCE_CAPPED", () => {
  it("is -1, the value file_dispute returns when a source is capped", () => {
    // supabase/tests/report_trust.sql asserts the SQL side ("... capped: -1")
    expect(DISPUTE_SOURCE_CAPPED).toBe(-1);
  });
});
