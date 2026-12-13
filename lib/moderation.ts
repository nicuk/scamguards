/**
 * Moderator actions, as /api/admin/reports and /api/admin/disputes accept
 * them. Pure, so the rules are unit-tested; the routes do the admin check
 * and the writes.
 */

import type { Checked } from "@/lib/submission";
import { hasUnsafeIdentifierChars } from "@/lib/utils/validation";

/**
 * SQLSTATE admin_delete_report (migration 011) raises for a report marked
 * disputed, and what the moderator is told (DELETE /api/admin/reports, 409).
 */
export const DELETE_DISPUTED_SQLSTATE = "SG409";
export const DELETE_DISPUTED_MESSAGE =
  "This report has an upheld dispute, so deleting it would also drop that record. Hide it instead, or clear the dispute first.";

export const REPORT_STATUSES = ["active", "pending", "under_review", "removed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Where "Hide" puts a report: off the public site, kept for the record. */
export const HIDE_STATUS: ReportStatus = "removed";

export type ReportAction = "verify" | "unverify" | "set_status" | "clear_disputed";
export type DisputeAction = "uphold_dispute" | "reject_dispute";

export interface ReportChange {
  kind: "report";
  id: string;
  action: ReportAction;
  /** Columns to write on reports */
  update: { is_verified?: boolean; status?: ReportStatus; is_disputed?: boolean };
  /** audit_logs.action */
  auditAction: "admin_verify" | "admin_unverify" | "admin_set_status" | "admin_clear_disputed";
}

export interface DisputeDecision {
  kind: "dispute";
  disputeId: string;
  action: DisputeAction;
  uphold: boolean;
  auditAction: "admin_uphold_dispute" | "admin_reject_dispute";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isReportId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function isReportStatus(value: unknown): value is ReportStatus {
  return typeof value === "string" && (REPORT_STATUSES as readonly string[]).includes(value);
}

/**
 * Report actions (body { id, action, status? }):
 *   verify          is_verified = true, status = active (a moderator checked
 *                   it, so it is shown)
 *   unverify        is_verified = false; status unchanged
 *   set_status      status only (Approve = active, Hide = HIDE_STATUS)
 *   clear_disputed  is_disputed = false
 */
export function parseReportAction(body: unknown): Checked<ReportChange> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body" };
  }
  const { id, action, status } = body as Record<string, unknown>;
  if (!isReportId(id)) return { ok: false, error: "Invalid report id" };

  const change = (
    a: ReportAction,
    update: ReportChange["update"],
    auditAction: ReportChange["auditAction"]
  ): Checked<ReportChange> => ({ ok: true, value: { kind: "report", id, action: a, update, auditAction } });

  switch (action) {
    case "verify":
      return change("verify", { is_verified: true, status: "active" }, "admin_verify");
    case "unverify":
      return change("unverify", { is_verified: false }, "admin_unverify");
    case "set_status":
      if (!isReportStatus(status)) return { ok: false, error: "Invalid status" };
      return change("set_status", { status }, "admin_set_status");
    case "clear_disputed":
      return change("clear_disputed", { is_disputed: false }, "admin_clear_disputed");
    default:
      return { ok: false, error: "Invalid action" };
  }
}

/** Dispute decisions (body { disputeId, action }). */
export function parseDisputeAction(body: unknown): Checked<DisputeDecision> {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body" };
  }
  const { disputeId, action } = body as Record<string, unknown>;
  if (!isReportId(disputeId)) return { ok: false, error: "Invalid dispute id" };
  switch (action) {
    case "uphold_dispute":
      return {
        ok: true,
        value: { kind: "dispute", disputeId, action, uphold: true, auditAction: "admin_uphold_dispute" },
      };
    case "reject_dispute":
      return {
        ok: true,
        value: { kind: "dispute", disputeId, action, uphold: false, auditAction: "admin_reject_dispute" },
      };
    default:
      return { ok: false, error: "Invalid action" };
  }
}

export type DashboardButton = "verify" | "unverify" | "approve" | "hide" | "clear_disputed";

/** Which moderation buttons the dashboard shows for a report. */
export function buttonsFor(report: {
  status: string;
  is_verified: boolean;
  is_disputed?: boolean | null;
}): DashboardButton[] {
  const buttons: DashboardButton[] = [report.is_verified ? "unverify" : "verify"];
  if (report.status !== "active") buttons.push("approve");
  if (report.status !== HIDE_STATUS) buttons.push("hide");
  if (report.is_disputed) buttons.push("clear_disputed");
  return buttons;
}

// ---------------------------------------------------------------------------
// Most-reported list: a moderator lists or unlists one identifier
// (admin_list_identifier / admin_unlist_identifier, migration 013)
// ---------------------------------------------------------------------------

export const LISTABLE_TYPES = ["phone", "email", "bank_account"] as const;
export type ListableType = (typeof LISTABLE_TYPES)[number];

/** SQLSTATEs admin_list_identifier raises (migration 013). */
export const LIST_NOT_CANDIDATE_SQLSTATE = "SG422";
export const LIST_ALREADY_LISTED_SQLSTATE = "SG409";

export const MAX_LISTING_NOTE_LENGTH = 500;

export interface ListingChange {
  action: "list_identifier" | "unlist_identifier";
  type: ListableType;
  normalizedValue: string;
  note: string | null;
  auditAction: "admin_list_identifier" | "admin_unlist_identifier";
}

/**
 * POST /api/admin/leaderboard-candidates body:
 * { action: "list_identifier" | "unlist_identifier", type, normalized_value, note? }
 * The database decides whether the identifier may be listed; this only
 * refuses what is malformed.
 */
export function parseListingAction(body: unknown): Checked<ListingChange> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const { action, type, normalized_value, note } = body as Record<string, unknown>;
  if (action !== "list_identifier" && action !== "unlist_identifier") {
    return { ok: false, error: "Invalid action" };
  }
  if (typeof type !== "string" || !(LISTABLE_TYPES as readonly string[]).includes(type)) {
    return { ok: false, error: "Only phone numbers, bank accounts and emails can be listed" };
  }
  if (
    typeof normalized_value !== "string" ||
    normalized_value.length === 0 ||
    normalized_value.length > 254 ||
    normalized_value !== normalized_value.trim() ||
    hasUnsafeIdentifierChars(normalized_value)
  ) {
    return { ok: false, error: "Invalid identifier" };
  }
  if (note !== undefined && note !== null && typeof note !== "string") {
    return { ok: false, error: "Invalid note" };
  }
  const cleanNote = typeof note === "string" ? note.trim() : "";
  if (cleanNote.length > MAX_LISTING_NOTE_LENGTH) {
    return { ok: false, error: `The note must be ${MAX_LISTING_NOTE_LENGTH} characters or fewer` };
  }
  return {
    ok: true,
    value: {
      action,
      type: type as ListableType,
      normalizedValue: normalized_value,
      note: action === "list_identifier" && cleanNote ? cleanNote : null,
      auditAction: action === "list_identifier" ? "admin_list_identifier" : "admin_unlist_identifier",
    },
  };
}
