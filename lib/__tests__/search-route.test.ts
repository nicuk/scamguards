import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// /api/search against a fake database that applies the route's own filters.
const db = vi.hoisted(() => ({
  points: [] as { id: string; type: string; normalized_value: string; reports: Record<string, unknown> }[],
  error: null as null | { message: string },
  sources: 1,
  logged: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      if (table === "audit_logs") {
        return { insert: async (row: Record<string, unknown>) => (db.logged.push(row), { error: null }) };
      }
      let rows = [...db.points];
      const query = {
        select: () => query,
        eq: (column: "type" | "normalized_value", value: string) => {
          rows = rows.filter((r) => r[column] === value);
          return query;
        },
        in: (column: "type", values: string[]) => {
          rows = rows.filter((r) => values.includes(r[column]));
          return query;
        },
        ilike: () => query,
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve({ data: db.error ? null : rows, error: db.error }).then(resolve),
      };
      return query;
    },
    rpc: async () => ({
      data: [
        {
          total_reports: 1,
          distinct_sources: db.sources,
          evidence_reports: 0,
          moderator_verified_reports: 0,
          disputed_reports: 0,
          first_reported: null,
          last_reported: null,
          heat_level: "LOW",
        },
      ],
      error: null,
    }),
  }),
}));

import { POST } from "@/app/api/search/route";

const point = (id: string, type: string, value: string, report: Record<string, unknown> = {}) => ({
  id: `p-${id}-${type}`,
  type,
  normalized_value: value,
  reports: {
    id,
    status: "active",
    created_at: "2026-12-20T10:00:00Z",
    scam_type: "ecommerce_scam",
    is_verified: false,
    is_disputed: false,
    evidence_url: null,
    ...report,
  },
});

async function search(...inputs: { type: string; value: string }[]) {
  const res = await POST(
    new NextRequest("http://localhost/api/search", { method: "POST", body: JSON.stringify({ inputs }) })
  );
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.points = [];
  db.error = null;
  db.sources = 1;
  db.logged = [];
});

describe("/api/search", () => {
  it("answers with counts only", async () => {
    db.points = [point("r1", "phone", "60123456789"), point("r2", "phone", "60123456789", { evidence_url: "x.png" })];
    db.sources = 2;
    const { status, body } = await search({ type: "phone", value: "012-345 6789" });
    expect(status).toBe(200);
    expect(body).toEqual({
      reportCount: 2,
      uniqueReporters: 2,
      identifierCount: 1,
      evidenceCount: 1,
      moderatorVerifiedCount: 0,
      disputedCount: 0,
      matchedTypes: ["phone"],
      scamTypes: ["ecommerce_scam"],
      dateRange: { earliest: "2026-12-20T10:00:00.000Z", latest: "2026-12-20T10:00:00.000Z" },
      pages: [{ href: "/check/phone/60123456789", label: "012-345 6789" }],
    });
  });

  it("answers zero, with nothing that reads as safe, when nobody reported it", async () => {
    const { body } = await search({ type: "phone", value: "0120000000" });
    expect(body).toMatchObject({ reportCount: 0, pages: [], scamTypes: [] });
    expect(JSON.stringify(body)).not.toMatch(/confidence|score|clear|safe|summary/i);
  });

  it.each([
    ["phone", "whatsapp"],
    ["whatsapp", "phone"],
  ])("finds a number checked as %s that was reported as %s", async (checked, reported) => {
    db.points = [point("r1", reported, "60123456789")];
    const { body } = await search({ type: checked, value: "0123456789" });
    expect(body.reportCount).toBe(1);
  });

  // Until 31 Dec 2026 the home page box took anything starting 01, 60 or 0 for
  // a phone number: 4 of the 18 bank accounts reported on the live site came
  // back "no reports found". Guessing the other way hid 51 reported phones.
  it.each([
    ["an account taken for a phone", "phone", "01100000016", "bank_account", "01100000016"],
    ["an account typed with dashes", "phone", "011-0000-0016", "bank_account", "01100000016"],
    ["a phone taken for an account", "bank_account", "6020000016", "phone", "6020000016"],
    ["a phone typed in the account box", "bank_account", "012-000 0016", "phone", "60120000016"],
    ["a WhatsApp number typed in the account box", "bank_account", "0120000016", "whatsapp", "60120000016"],
  ])("finds %s", async (_, searched, value, reported, stored) => {
    db.points = [point("r1", reported, stored)];
    const { body } = await search({ type: searched, value });
    expect(body.reportCount).toBe(1);
    expect(body.matchedTypes).toEqual([reported]);
  });

  it("matches the whole number only", async () => {
    db.points = [point("r1", "bank_account", "01100000016"), point("r2", "phone", "60120000016")];
    for (const value of ["0110000001", "011000000160", "0120000017", "120000016"]) {
      expect((await search({ type: "phone", value })).body.reportCount, value).toBe(0);
    }
  });

  it("counts one report once when it lists the number under both types", async () => {
    db.points = [point("r1", "phone", "60123456789"), point("r1", "whatsapp", "60123456789")];
    const { body } = await search({ type: "phone", value: "0123456789" });
    expect(body.reportCount).toBe(1);
  });

  it("leaves out reports that are not published", async () => {
    db.points = [point("r1", "phone", "60123456789", { status: "pending" })];
    expect((await search({ type: "phone", value: "0123456789" })).body.reportCount).toBe(0);
  });

  it.each([
    { type: "phone", value: "0123456789" },
    { type: "name", value: "Ali" },
  ])("is an error, not 'no reports', when the database cannot be read ($type)", async (input) => {
    db.error = { message: "connection refused" };
    const { status, body } = await search(input);
    expect(status).toBe(500);
    expect(body.reportCount).toBeUndefined();
  });

  it("logs whether something was found, never what was searched", async () => {
    await search({ type: "phone", value: "0123456789" });
    expect(db.logged).toHaveLength(1);
    expect(JSON.stringify(db.logged)).not.toMatch(/123456789/);
  });
});
