import { describe, expect, it } from "vitest";
import {
  checkIndexPath,
  collectCheckPages,
  paginateCheckIndex,
  type CheckPageSourceRow,
  type IndexableCheckPage,
} from "@/lib/check-pages";

const active = (created_at: string) => ({ status: "active", created_at });
const removed = (created_at: string) => ({ status: "removed", created_at });

describe("collectCheckPages", () => {
  it("dates each identifier by its newest ACTIVE report, across all of its rows", () => {
    const rows: CheckPageSourceRow[] = [
      { type: "phone", normalized_value: "60123456789", reports: active("2026-03-01T10:00:00Z") },
      { type: "phone", normalized_value: "60123456789", reports: [active("2026-05-02T08:00:00Z")] },
      // A newer report that is not active must not move the date
      { type: "phone", normalized_value: "60123456789", reports: removed("2026-11-30T00:00:00Z") },
    ];
    const pages = collectCheckPages(rows);
    expect(pages).toHaveLength(1);
    expect(pages[0].path).toBe("/check/phone/60123456789");
    expect(pages[0].lastModified.toISOString()).toBe("2026-05-02T08:00:00.000Z");
  });

  it("leaves out identifiers whose reports are all inactive or missing", () => {
    const rows: CheckPageSourceRow[] = [
      { type: "phone", normalized_value: "60111111111", reports: removed("2026-01-01T00:00:00Z") },
      { type: "phone", normalized_value: "60122222222", reports: { status: "under_review", created_at: "2026-01-01T00:00:00Z" } },
      { type: "bank_account", normalized_value: "1234567890", reports: null },
      { type: "email", normalized_value: "a@b.co", reports: [] },
      { type: "phone", normalized_value: "60133333333", reports: active("2026-02-01T00:00:00Z") },
    ];
    expect(collectCheckPages(rows).map((p) => p.canonical)).toEqual(["60133333333"]);
  });

  it("leaves out values that would 404 or redirect, and types without check pages", () => {
    const rows: CheckPageSourceRow[] = [
      { type: "phone", normalized_value: "0123456789", reports: active("2026-01-01T00:00:00Z") }, // not canonical
      { type: "email", normalized_value: "Upper@Case.com", reports: active("2026-01-01T00:00:00Z") }, // would redirect
      { type: "bank_account", normalized_value: "12-34", reports: active("2026-01-01T00:00:00Z") }, // invalid
      { type: "whatsapp", normalized_value: "60123456789", reports: active("2026-01-01T00:00:00Z") }, // no page type
      { type: "bank_account", normalized_value: "1013041100083926", reports: active("2026-01-01T00:00:00Z") },
      { type: "email", normalized_value: "scam+x@example.com", reports: active("2026-01-01T00:00:00Z") },
    ];
    expect(collectCheckPages(rows).map((p) => p.path).sort()).toEqual([
      "/check/account/1013041100083926",
      "/check/email/scam%2Bx%40example.com",
    ]);
  });

  it("sorts newest first and caps the number of pages", () => {
    const rows: CheckPageSourceRow[] = ["60100000001", "60100000002", "60100000003"].map((v, i) => ({
      type: "phone",
      normalized_value: v,
      reports: active(`2026-0${i + 1}-01T00:00:00Z`),
    }));
    expect(collectCheckPages(rows, 2).map((p) => p.canonical)).toEqual(["60100000003", "60100000002"]);
  });

  it("ignores reports with an unreadable date", () => {
    const rows: CheckPageSourceRow[] = [
      { type: "phone", normalized_value: "60123456789", reports: [{ status: "active", created_at: "not a date" }] },
    ];
    expect(collectCheckPages(rows)).toEqual([]);
  });
});

describe("paginateCheckIndex", () => {
  const page = (type: "phone" | "account", n: number): IndexableCheckPage => ({
    type,
    canonical: `x${n}`,
    path: `/check/${type}/x${n}`,
    lastModified: new Date(Date.UTC(2026, 0, 31 - n)),
  });

  it("splits one type into pages and dates each page by its newest item", () => {
    const pages = [page("phone", 1), page("account", 2), page("phone", 3), page("phone", 4)];
    const out = paginateCheckIndex(pages, "phone", 2);
    expect(out.map((p) => p.path)).toEqual(["/check/phone", "/check/phone/halaman/2"]);
    expect(out[0].items.map((i) => i.canonical)).toEqual(["x1", "x3"]);
    expect(out[1].items.map((i) => i.canonical)).toEqual(["x4"]);
    expect(out[1].lastModified).toEqual(page("phone", 4).lastModified);
  });

  it("returns an empty page 1 for a type with nothing reported", () => {
    const out = paginateCheckIndex([page("phone", 1)], "account");
    expect(out).toHaveLength(1);
    expect(out[0].items).toEqual([]);
    expect(out[0].lastModified).toBeNull();
  });

  it("puts page 1 at the bare type path", () => {
    expect(checkIndexPath("email", 1)).toBe("/check/email");
    expect(checkIndexPath("email", 3)).toBe("/check/email/halaman/3");
  });
});
