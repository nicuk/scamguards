/**
 * Moderator actions on a report, as /api/admin/reports accepts them. Pure, so
 * the rules are unit-tested; the route does the admin check and the writes.
 */

import type { Checked } from "@/lib/submission";

export const REPORT_STATUSES = ["active", "pending", "under_review", "removed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export type ModerationAction = "verify" | "unverify" | "set_status";

export interface ModerationChange {
  id: string;
  action: ModerationAction;
  /** Columns to write on reports */
  update: { is_verified?: boolean; status?: ReportStatus };
  /** audit_logs.action */
  auditAction: "admin_verify" | "admin_unverify" | "admin_set_status";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isReportId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function isReportStatus(value: unknown): value is ReportStatus {
  return typeof value === "string" && (REPORT_STATUSES as readonly string[]).includes(value);
}

/**
 * verify:     is_verified = true,  status = active (a checked report is shown)
 * unverify:   is_verified = false, status = pending (held until checked again)
 * set_status: status only; is_verified is left as it is
 */
export function parseModerationRequest(body: unknown): Checked<ModerationChange> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body" };
  }
  const { id, action, status } = body as Record<string, unknown>;

  if (!isReportId(id)) return { ok: false, error: "Invalid report id" };

  switch (action) {
    case "verify":
      return {
        ok: true,
        value: { id, action, update: { is_verified: true, status: "active" }, auditAction: "admin_verify" },
      };
    case "unverify":
      return {
        ok: true,
        value: { id, action, update: { is_verified: false, status: "pending" }, auditAction: "admin_unverify" },
      };
    case "set_status":
      if (!isReportStatus(status)) return { ok: false, error: "Invalid status" };
      return {
        ok: true,
        value: { id, action, update: { status }, auditAction: "admin_set_status" },
      };
    default:
      return { ok: false, error: "Invalid action" };
  }
}
