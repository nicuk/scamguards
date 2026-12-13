import { describe, expect, it } from "vitest";
import { isReportId, parseModerationRequest } from "@/lib/moderation";

const id = "3f2b8c1e-9a4d-4c6b-8e2f-1a2b3c4d5e6f";

describe("parseModerationRequest", () => {
  it("verify sets is_verified and makes the report active", () => {
    expect(parseModerationRequest({ id, action: "verify" })).toEqual({
      ok: true,
      value: {
        id,
        action: "verify",
        update: { is_verified: true, status: "active" },
        auditAction: "admin_verify",
      },
    });
  });

  it("unverify clears is_verified and holds the report as pending", () => {
    const r = parseModerationRequest({ id, action: "unverify" });
    expect(r.ok && r.value.update).toEqual({ is_verified: false, status: "pending" });
    expect(r.ok && r.value.auditAction).toBe("admin_unverify");
  });

  it("set_status changes only the status, to a known value", () => {
    const r = parseModerationRequest({ id, action: "set_status", status: "removed" });
    expect(r.ok && r.value.update).toEqual({ status: "removed" });
    expect(parseModerationRequest({ id, action: "set_status", status: "deleted" }).ok).toBe(false);
    expect(parseModerationRequest({ id, action: "set_status" }).ok).toBe(false);
  });

  it("a caller cannot set is_verified through set_status", () => {
    const r = parseModerationRequest({ id, action: "set_status", status: "active", is_verified: true });
    expect(r.ok && "is_verified" in r.value.update).toBe(false);
  });

  it("rejects unknown actions, bad ids and bad bodies", () => {
    expect(parseModerationRequest({ id, action: "delete" }).ok).toBe(false);
    expect(parseModerationRequest({ id: "1 or 1=1", action: "verify" }).ok).toBe(false);
    expect(parseModerationRequest(null).ok).toBe(false);
    expect(parseModerationRequest("verify").ok).toBe(false);
  });
});

describe("isReportId", () => {
  it("accepts UUIDs only", () => {
    expect(isReportId(id)).toBe(true);
    expect(isReportId(id.toUpperCase())).toBe(true);
    expect(isReportId(`${id},x`)).toBe(false);
    expect(isReportId(42)).toBe(false);
  });
});
