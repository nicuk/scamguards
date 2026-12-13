import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DELETE_DISPUTED_MESSAGE,
  DELETE_DISPUTED_SQLSTATE,
  HIDE_STATUS,
  buttonsFor,
  isReportId,
  parseDisputeAction,
  parseListingAction,
  parseReportAction,
} from "@/lib/moderation";

const id = "3f2b8c1e-9a4d-4c6b-8e2f-1a2b3c4d5e6f";

describe("parseReportAction", () => {
  it("verify sets is_verified and makes the report active", () => {
    expect(parseReportAction({ id, action: "verify" })).toEqual({
      ok: true,
      value: {
        kind: "report",
        id,
        action: "verify",
        update: { is_verified: true, status: "active" },
        auditAction: "admin_verify",
      },
    });
  });

  it("unverify only clears is_verified; the status stays", () => {
    const r = parseReportAction({ id, action: "unverify" });
    expect(r.ok && r.value.update).toEqual({ is_verified: false });
    expect(r.ok && r.value.auditAction).toBe("admin_unverify");
  });

  it("approve and hide are set_status, and never touch is_verified", () => {
    const approve = parseReportAction({ id, action: "set_status", status: "active" });
    expect(approve.ok && approve.value.update).toEqual({ status: "active" });
    const hide = parseReportAction({ id, action: "set_status", status: HIDE_STATUS });
    expect(hide.ok && hide.value.update).toEqual({ status: "removed" });
    const sneaky = parseReportAction({ id, action: "set_status", status: "active", is_verified: true });
    expect(sneaky.ok && "is_verified" in sneaky.value.update).toBe(false);
  });

  it("set_status accepts only known statuses", () => {
    expect(parseReportAction({ id, action: "set_status", status: "deleted" }).ok).toBe(false);
    expect(parseReportAction({ id, action: "set_status" }).ok).toBe(false);
  });

  it("clear_disputed only clears is_disputed", () => {
    const r = parseReportAction({ id, action: "clear_disputed" });
    expect(r.ok && r.value.update).toEqual({ is_disputed: false });
    expect(r.ok && r.value.auditAction).toBe("admin_clear_disputed");
  });

  it("rejects unknown actions, bad ids and bad bodies", () => {
    expect(parseReportAction({ id, action: "delete" }).ok).toBe(false);
    expect(parseReportAction({ id, action: "uphold_dispute" }).ok).toBe(false);
    expect(parseReportAction({ id: "1 or 1=1", action: "verify" }).ok).toBe(false);
    expect(parseReportAction(null).ok).toBe(false);
    expect(parseReportAction("verify").ok).toBe(false);
  });
});

describe("parseDisputeAction", () => {
  it("uphold and reject carry the decision and their audit action", () => {
    const up = parseDisputeAction({ disputeId: id, action: "uphold_dispute" });
    expect(up.ok && [up.value.uphold, up.value.auditAction]).toEqual([true, "admin_uphold_dispute"]);
    const no = parseDisputeAction({ disputeId: id, action: "reject_dispute" });
    expect(no.ok && [no.value.uphold, no.value.auditAction]).toEqual([false, "admin_reject_dispute"]);
  });

  it("rejects report actions and bad ids", () => {
    expect(parseDisputeAction({ disputeId: id, action: "verify" }).ok).toBe(false);
    expect(parseDisputeAction({ disputeId: "x", action: "uphold_dispute" }).ok).toBe(false);
    expect(parseDisputeAction(undefined).ok).toBe(false);
  });
});

describe("buttonsFor", () => {
  it("a pending, unverified report can be verified, approved or hidden", () => {
    expect(buttonsFor({ status: "pending", is_verified: false })).toEqual(["verify", "approve", "hide"]);
  });

  it("an active verified report can be unverified or hidden, not approved", () => {
    expect(buttonsFor({ status: "active", is_verified: true })).toEqual(["unverify", "hide"]);
  });

  it("a hidden report can be approved again, not hidden again", () => {
    expect(buttonsFor({ status: HIDE_STATUS, is_verified: false })).toEqual(["verify", "approve"]);
  });

  it("a disputed report also offers clear_disputed", () => {
    expect(buttonsFor({ status: "active", is_verified: false, is_disputed: true })).toContain("clear_disputed");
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

describe("deleting a disputed report", () => {
  const read = (p: string) =>
    readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), "utf8");

  it("uses one SQLSTATE in migration 011 and in the route, which answers 409 with the message", () => {
    const sql = read("supabase/migrations/011_report_trust.sql");
    const fn = sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.admin_delete_report("));
    expect(fn.slice(0, fn.indexOf("$$;"))).toContain(`USING ERRCODE = '${DELETE_DISPUTED_SQLSTATE}'`);
    const route = read("app/api/admin/reports/route.ts");
    expect(route).toMatch(
      /if \(error\?\.code === DELETE_DISPUTED_SQLSTATE\) \{\s*return NextResponse\.json\(\{ error: DELETE_DISPUTED_MESSAGE \}, \{ status: 409 \}\);/
    );
    expect(DELETE_DISPUTED_MESSAGE).toMatch(/Hide it instead, or clear the dispute first/);
  });
});

describe("parseListingAction (list / unlist one identifier)", () => {
  it("accepts a list or unlist of a phone, account or email", () => {
    expect(
      parseListingAction({ action: "list_identifier", type: "phone", normalized_value: "60123456789", note: "  read all 3  " })
    ).toEqual({
      ok: true,
      value: {
        action: "list_identifier",
        type: "phone",
        normalizedValue: "60123456789",
        note: "read all 3",
        auditAction: "admin_list_identifier",
      },
    });
    const un = parseListingAction({ action: "unlist_identifier", type: "email", normalized_value: "a@x.co", note: "x" });
    expect(un.ok && un.value).toMatchObject({ auditAction: "admin_unlist_identifier", note: null });
  });

  it.each([
    [null],
    [{ action: "verify", type: "phone", normalized_value: "60123456789" }],
    [{ action: "list_identifier", type: "whatsapp", normalized_value: "60123456789" }],
    [{ action: "list_identifier", type: "phone", normalized_value: "" }],
    [{ action: "list_identifier", type: "phone", normalized_value: " 60123456789" }],
    [{ action: "list_identifier", type: "email", normalized_value: "<b>@x.co" }],
    [{ action: "list_identifier", type: "phone", normalized_value: "6012\u202e3456789" }],
    [{ action: "list_identifier", type: "phone", normalized_value: "6".repeat(255) }],
    [{ action: "list_identifier", type: "phone", normalized_value: "60123456789", note: 5 }],
    [{ action: "list_identifier", type: "phone", normalized_value: "60123456789", note: "x".repeat(501) }],
  ])("refuses %j", (body) => {
    expect(parseListingAction(body).ok).toBe(false);
  });
});
