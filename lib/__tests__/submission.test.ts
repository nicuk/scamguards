import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  evidenceBucketPrefix,
  evidenceObjectPath,
  MAX_DATA_POINTS,
  MAX_DESCRIPTION_LENGTH,
  MAX_EVIDENCE_BYTES,
  MAX_VALUE_LENGTH,
  checkEvidenceFile,
  parseAmountLost,
  sanitizeCountry,
  sanitizeDataPoints,
  sanitizeDescription,
  sanitizePlatform,
  sniffImageType,
} from "@/lib/submission";

describe("sanitizeDataPoints", () => {
  it("keeps known types and normalizes values", () => {
    const r = sanitizeDataPoints([
      { type: "phone", value: " 012-345 6789 " },
      { type: "email", value: "Scam@Example.com" },
    ]);
    expect(r).toEqual({
      ok: true,
      value: [
        { type: "phone", value: "012-345 6789", normalizedValue: "60123456789" },
        { type: "email", value: "Scam@Example.com", normalizedValue: "scam@example.com" },
      ],
    });
  });

  it("rejects an unknown type", () => {
    expect(sanitizeDataPoints([{ type: "ssn", value: "123" }])).toEqual({
      ok: false,
      error: "Invalid data point type",
    });
  });

  it("rejects a non-string value", () => {
    expect(sanitizeDataPoints([{ type: "phone", value: 60123456789 }]).ok).toBe(false);
  });

  it("drops empty values and values that normalize to nothing", () => {
    const r = sanitizeDataPoints([
      { type: "phone", value: "   " },
      { type: "phone", value: "call me" },
      { type: "bank_account", value: "1234567890" },
    ]);
    expect(r.ok && r.value.map((d) => d.type)).toEqual(["bank_account"]);
  });

  it("de-duplicates the same identifier written two ways", () => {
    const r = sanitizeDataPoints([
      { type: "phone", value: "012-345 6789" },
      { type: "phone", value: "+60 12 345 6789" },
      { type: "whatsapp", value: "0123456789" },
    ]);
    expect(r.ok && r.value).toHaveLength(2);
    expect(r.ok && r.value.map((d) => `${d.type}:${d.normalizedValue}`)).toEqual([
      "phone:60123456789",
      "whatsapp:60123456789",
    ]);
  });

  it("requires at least one usable data point", () => {
    expect(sanitizeDataPoints([]).ok).toBe(false);
    expect(sanitizeDataPoints([{ type: "phone", value: "" }]).ok).toBe(false);
    expect(sanitizeDataPoints("not an array").ok).toBe(false);
    expect(sanitizeDataPoints(undefined).ok).toBe(false);
  });

  it(`allows ${MAX_DATA_POINTS} data points and rejects more`, () => {
    const make = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ type: "bank_account", value: `55500000${i}` }));
    expect(sanitizeDataPoints(make(MAX_DATA_POINTS)).ok).toBe(true);
    expect(sanitizeDataPoints(make(MAX_DATA_POINTS + 1)).ok).toBe(false);
  });

  it("counts the cap after de-duplication", () => {
    const repeated = Array.from({ length: 15 }, () => ({ type: "phone", value: "0123456789" }));
    const r = sanitizeDataPoints(repeated);
    expect(r.ok && r.value).toHaveLength(1);
  });

  it(`rejects values over ${MAX_VALUE_LENGTH} characters`, () => {
    expect(sanitizeDataPoints([{ type: "name", value: "a".repeat(MAX_VALUE_LENGTH) }]).ok).toBe(true);
    expect(sanitizeDataPoints([{ type: "name", value: "a".repeat(MAX_VALUE_LENGTH + 1) }]).ok).toBe(false);
  });
});

describe("other fields", () => {
  it("description: trimmed, empty -> null, capped", () => {
    expect(sanitizeDescription("  hi  ")).toEqual({ ok: true, value: "hi" });
    expect(sanitizeDescription("   ")).toEqual({ ok: true, value: null });
    expect(sanitizeDescription(undefined)).toEqual({ ok: true, value: null });
    expect(sanitizeDescription("x".repeat(MAX_DESCRIPTION_LENGTH)).ok).toBe(true);
    expect(sanitizeDescription("x".repeat(MAX_DESCRIPTION_LENGTH + 1)).ok).toBe(false);
    expect(sanitizeDescription(42).ok).toBe(false);
  });

  it("platform: trimmed and truncated, empty -> null", () => {
    expect(sanitizePlatform(" WhatsApp ")).toBe("WhatsApp");
    expect(sanitizePlatform("")).toBeNull();
    expect(sanitizePlatform(null)).toBeNull();
    expect(sanitizePlatform("p".repeat(500))).toHaveLength(100);
  });

  it("country: missing -> MY, unknown -> OTHER", () => {
    expect(sanitizeCountry(undefined)).toBe("MY");
    expect(sanitizeCountry("SG")).toBe("SG");
    expect(sanitizeCountry("XX")).toBe("OTHER");
  });

  it("amount: positive and within DECIMAL(12,2), else null", () => {
    expect(parseAmountLost("1500.456")).toBe(1500.46);
    expect(parseAmountLost(250)).toBe(250);
    expect(parseAmountLost("")).toBeNull();
    expect(parseAmountLost("0")).toBeNull();
    expect(parseAmountLost(-5)).toBeNull();
    expect(parseAmountLost("abc")).toBeNull();
    expect(parseAmountLost(1e11)).toBeNull();
  });
});

describe("evidence files", () => {
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const GIF = new TextEncoder().encode("GIF89a......");
  const WEBP = new TextEncoder().encode("RIFF\0\0\0\0WEBP");
  const HTML = new TextEncoder().encode("<html><script>");

  it("sniffs the four allowed image types", () => {
    expect(sniffImageType(PNG)).toBe("image/png");
    expect(sniffImageType(JPEG)).toBe("image/jpeg");
    expect(sniffImageType(GIF)).toBe("image/gif");
    expect(sniffImageType(WEBP)).toBe("image/webp");
    expect(sniffImageType(HTML)).toBeNull();
  });

  it("accepts a real image and stores it under its sniffed type", () => {
    expect(
      checkEvidenceFile({ type: "image/png", name: "chat.PNG", size: 1000, head: PNG })
    ).toEqual({ ok: true, value: { contentType: "image/png", extension: "png" } });
  });

  it("rejects a declared type outside the allowed list", () => {
    expect(
      checkEvidenceFile({ type: "text/html", name: "x.png", size: 10, head: PNG }).ok
    ).toBe(false);
  });

  it("rejects a non-image extension", () => {
    expect(
      checkEvidenceFile({ type: "image/png", name: "x.html", size: 10, head: PNG }).ok
    ).toBe(false);
    expect(
      checkEvidenceFile({ type: "image/png", name: "noextension", size: 10, head: PNG }).ok
    ).toBe(false);
  });

  it("rejects bytes that are not an image, whatever the name says", () => {
    expect(
      checkEvidenceFile({ type: "image/png", name: "x.png", size: 10, head: HTML }).ok
    ).toBe(false);
  });

  it("enforces the 5MB cap", () => {
    expect(
      checkEvidenceFile({ type: "image/png", name: "x.png", size: MAX_EVIDENCE_BYTES, head: PNG }).ok
    ).toBe(true);
    expect(
      checkEvidenceFile({ type: "image/png", name: "x.png", size: MAX_EVIDENCE_BYTES + 1, head: PNG }).ok
    ).toBe(false);
  });
});

describe("evidenceObjectPath", () => {
  const prefix = "https://abc.supabase.co/storage/v1/object/public/evidence/";

  it("returns the flat object name of one of our evidence URLs", () => {
    expect(
      evidenceObjectPath(`${prefix}1700000000000-3f2b8c1e-9a4d-4c6b-8e2f-1a2b3c4d5e6f.png`, prefix)
    ).toBe("1700000000000-3f2b8c1e-9a4d-4c6b-8e2f-1a2b3c4d5e6f.png");
    expect(evidenceObjectPath(`${prefix}1700000000000-k3j2h1.jpg`, prefix)).toBe("1700000000000-k3j2h1.jpg");
    // a prefix given without the trailing slash works the same
    expect(evidenceObjectPath(`${prefix}a.png`, prefix.slice(0, -1))).toBe("a.png");
  });

  it("refuses the same path on a foreign host or a look-alike host", () => {
    const path = "/storage/v1/object/public/evidence/1700000000000-k3j2h1.jpg";
    expect(evidenceObjectPath(`https://evil.test${path}`, prefix)).toBeNull();
    expect(evidenceObjectPath(`https://abc.supabase.co.evil.test${path}`, prefix)).toBeNull();
    expect(evidenceObjectPath(`https://xabc.supabase.co${path}`, prefix)).toBeNull();
    expect(evidenceObjectPath(`http://abc.supabase.co${path}`, prefix)).toBeNull();
    expect(evidenceObjectPath(`https://abc.supabase.co:8443${path}`, prefix)).toBeNull();
    expect(evidenceObjectPath(`https://abc.supabase.co@evil.test${path}`, prefix)).toBeNull();
  });

  it("refuses anything that is not a plain name in the evidence bucket", () => {
    expect(evidenceObjectPath(null, prefix)).toBeNull();
    expect(evidenceObjectPath("https://abc.supabase.co/storage/v1/object/public/other/x.png", prefix)).toBeNull();
    expect(evidenceObjectPath("https://abc.supabase.co/storage/v1/object/public/evidence-x/x.png", prefix)).toBeNull();
    expect(evidenceObjectPath(`${prefix}folder/x.png`, prefix)).toBeNull();
    expect(evidenceObjectPath(`${prefix}..%2Fsecret.png`, prefix)).toBeNull();
    expect(evidenceObjectPath(`${prefix}%E0%A4%A`, prefix)).toBeNull();
    expect(evidenceObjectPath(`${prefix}x.png?download=1`, prefix)).toBeNull();
    expect(evidenceObjectPath("not a url", prefix)).toBeNull();
    expect(evidenceObjectPath(`${prefix}x.png`, "not a url")).toBeNull();
  });
});

describe("evidenceBucketPrefix (what the dashboard links and the delete route removes)", () => {
  const client = {
    storage: {
      from: (bucket: string) => ({
        getPublicUrl: (p: string) => ({
          data: { publicUrl: `https://abc.supabase.co/storage/v1/object/public/${bucket}/${p}` },
        }),
      }),
    },
  };

  it("is this project's evidence bucket URL, and only its own files pass", () => {
    const prefix = evidenceBucketPrefix(client);
    expect(prefix).toBe("https://abc.supabase.co/storage/v1/object/public/evidence/");
    expect(evidenceObjectPath(`${prefix}1-a.png`, prefix)).toBe("1-a.png");
    for (const bad of [
      "javascript:alert(1)",
      "https://evil.test/storage/v1/object/public/evidence/1-a.png",
      "https://abc.supabase.co/storage/v1/object/public/other/1-a.png",
      `${prefix}../x.png`,
      null,
    ]) {
      expect(evidenceObjectPath(bad, prefix)).toBeNull();
    }
  });

  it("is the only way the dashboard decides to link evidence", () => {
    const page = readFileSync(
      fileURLToPath(new URL("../../app/admin/dashboard/page.tsx", import.meta.url)),
      "utf8"
    );
    expect(page).toContain("evidenceObjectPath(selectedReport.evidence_url, evidencePrefix) ?");
    expect(page.match(/href=\{selectedReport\.evidence_url\}/g)).toHaveLength(1);
  });
});
