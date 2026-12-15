"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Shield,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  FileText,
  Search,
  ExternalLink,
  RefreshCw,
  Trash2,
  LogOut,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SCAM_TYPES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { HIDE_STATUS, buttonsFor, type DashboardButton, type LeaderboardAction } from "@/lib/moderation";
import { agreedNameQualifier, type AgreedName } from "@/lib/agreed-names";
import { dataTypeToCheckType } from "@/lib/leaderboard";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import {
  CHECK_TYPES,
  buildCheckPath,
  canonicalizeIdentifier,
  checkTypeLabel,
  checkTypeToDataType,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";
import { evidenceBucketPrefix, evidenceObjectPath } from "@/lib/submission";

interface Report {
  id: string;
  scam_type: string;
  platform: string;
  description: string;
  status: string;
  is_verified: boolean;
  is_disputed: boolean;
  created_at: string;
  evidence_url: string | null;
  amount_lost: number | null;
  currency: string;
  data_points: {
    id: string;
    type: string;
    value: string;
  }[];
}

interface Dispute {
  id: string;
  created_at: string;
  reason: string;
  contact_email: string;
  disputed_info: string | null;
  report_id: string | null;
  reports: {
    id: string;
    scam_type: string;
    status: string;
    is_verified: boolean;
    is_disputed: boolean;
    description: string | null;
    data_points: { type: string; value: string }[];
  } | null;
}

/** GET /api/admin/leaderboard (migration 014) */
interface BoardRow {
  type: string;
  normalized_value: string;
  distinct_sources: number;
  total_reports: number;
  evidence_reports: number;
  last_reported: string | null;
  scam_types: string[] | null;
  report_ids: string[];
  disputed_reports: { id: string; status: string; upheld_dispute_on_record: boolean }[] | null;
  /** On-list rows only: the name the public sees (migration 015), or null. */
  agreed_name?: AgreedName | null;
}

interface HiddenName {
  type: string;
  normalized_value: string;
  hidden_by: string;
  hidden_at: string;
  note: string | null;
}

/** Every identifier that shows a name now, listed or not (migration 015). */
interface NamedIdentifier {
  type: string;
  normalized_value: string;
  agreed_name: AgreedName;
}

interface RemovedIdentifier {
  type: string;
  normalized_value: string;
  removed_by: string;
  removed_at: string;
  note: string | null;
}

interface Board {
  onList: BoardRow[];
  heldByDispute: BoardRow[];
  removed: RemovedIdentifier[];
  /** Null before migration 015 is applied. */
  hiddenNames: HiddenName[] | null;
  /** Null before migration 015 is applied. */
  namedIdentifiers: NamedIdentifier[] | null;
}

/** What the public list is, shown on the cards and in the confirmations. */
const LIST_EXPLAINED =
  "The public Most reported page and the home page's Top 10 fill themselves: any phone number, bank account or email with even one active report from a known source appears there, with no moderator check first. Reports are not checked one by one.";
const REMOVE_EXPLAINED =
  "Remove takes it off the public list at once and keeps it off however many reports arrive, until you restore it. It does not hide or delete the reports themselves. Remove it when the reports do not hold up: it looks like a victim's or a bank's number, one person reporting under several names, or the reports do not describe a scam.";

const HIDE_NAME_EXPLAINED =
  "A name shows next to a number, account or email only when a second, separate reporter gave the same name, always with \"may be fake or stolen\". Hide it when it looks like a real person whose name was used (a mule, a victim, someone impersonated), or it is not a name. The identifier stays on the list; hiding keeps any name off it until you show it again.";

const STATUS_LABELS: Record<string, string> = {
  active: "Active (public)",
  pending: "Pending",
  under_review: "Under review",
  removed: "Hidden",
};

const BUTTON_LABELS: Record<DashboardButton, string> = {
  verify: "Verify",
  unverify: "Unverify",
  approve: "Approve (make public)",
  hide: "Hide",
  clear_disputed: "Clear disputed",
};

/** PATCH body for each report button (lib/moderation.ts parseReportAction). */
function actionBody(button: DashboardButton, id: string) {
  switch (button) {
    case "approve":
      return { id, action: "set_status", status: "active" };
    case "hide":
      return { id, action: "set_status", status: HIDE_STATUS };
    default:
      return { id, action: button };
  }
}

interface Stats {
  totalReports: number;
  verifiedReports: number;
  totalSearches: number;
  pendingModeration: number;
}

interface AdminUser {
  email: string;
}

export default function AdminDashboard() {
  const router = useRouter();
  // This project's evidence bucket URL, read in the browser only (the page
  // is prerendered without Supabase settings). Until it is known, no
  // evidence is linked.
  const [evidencePrefix, setEvidencePrefix] = useState("");
  useEffect(() => {
    try {
      setEvidencePrefix(evidenceBucketPrefix(createClient()));
    } catch (error) {
      console.error("Could not work out the evidence bucket URL; evidence links stay hidden:", error);
    }
  }, []);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [nameLookupType, setNameLookupType] = useState<CheckType>("phone");
  const [nameLookupValue, setNameLookupValue] = useState("");

  // Check authentication on mount
  useEffect(() => {
    async function checkAuth() {
      try {
        const supabase = createClient();
        const { data: { user: authUser } } = await supabase.auth.getUser();

        if (!authUser?.email) {
          router.push("/admin/login");
          return;
        }

        // Verify admin whitelist
        // Session-derived on the server; no email is posted
        const response = await fetch("/api/admin/check-access", {
          method: "POST",
        });

        if (!response.ok) {
          await supabase.auth.signOut();
          router.push("/admin/login");
          return;
        }

        setUser({ email: authUser.email });
        setAuthorized(true);

        // Fetch data
        await fetchData();
      } catch (error) {
        console.error("Auth check error:", error);
        router.push("/admin/login");
      } finally {
        setLoading(false);
      }
    }

    checkAuth();
  }, [router]);

  const fetchData = async () => {
    try {
      const response = await fetch("/api/admin/reports");
      if (!response.ok) {
        console.error("Failed to fetch admin data");
        return;
      }
      
      const data = await response.json();
      setReports(data.reports || []);
      setStats(data.stats || null);

      const disputesResponse = await fetch("/api/admin/disputes");
      if (disputesResponse.ok) {
        const disputeData = await disputesResponse.json();
        setDisputes(disputeData.disputes || []);
      } else {
        console.error("Failed to fetch disputes");
      }

      const boardResponse = await fetch("/api/admin/leaderboard");
      if (boardResponse.ok) {
        const boardData = await boardResponse.json();
        setBoard({
          onList: boardData.onList || [],
          heldByDispute: boardData.heldByDispute || [],
          removed: boardData.removed || [],
          hiddenNames: Array.isArray(boardData.hiddenNames) ? boardData.hiddenNames : null,
          namedIdentifiers: Array.isArray(boardData.namedIdentifiers) ? boardData.namedIdentifiers : null,
        });
      } else {
        console.error("Failed to fetch the leaderboard");
        setBoard(null);
      }
    } catch (error) {
      console.error("Fetch data error:", error);
    }
  };

  // Moderation goes through /api/admin/reports, which checks the admin list
  // on the server and writes with the service role (plus the audit row). The
  // browser Supabase client is only used for sign-in state here.
  const handleReportAction = async (reportId: string, button: DashboardButton) => {
    setActionLoading(reportId);
    try {
      const response = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(actionBody(button, reportId)),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.report) {
        console.error(`${button} failed:`, data.error || response.status);
        alert(`Could not ${BUTTON_LABELS[button].toLowerCase()}: ${data.error || response.status}`);
        return;
      }

      const updated = data.report as Pick<Report, "id" | "is_verified" | "status" | "is_disputed">;
      const merge = (r: Report): Report =>
        r.id === reportId
          ? { ...r, is_verified: updated.is_verified, status: updated.status, is_disputed: updated.is_disputed }
          : r;
      setReports((prev) => prev.map(merge));
      if (selectedReport?.id === reportId) {
        setSelectedReport(merge(selectedReport));
      }

      // Update stats
      await fetchData();
    } catch (error) {
      console.error("Moderation error:", error);
    } finally {
      setActionLoading(null);
    }
  };

  // Remove or restore one identifier on the public list. The server checks
  // the admin; the database writes the audit row; the route clears the page
  // cache.
  const handleBoard = async (
    action: LeaderboardAction,
    type: string,
    normalizedValue: string
  ) => {
    let note: string | null = null;
    if (action === "remove_identifier" || action === "hide_name") {
      const answer = prompt(
        action === "remove_identifier"
          ? `Remove ${normalizedValue} from the public list?\n\n${REMOVE_EXPLAINED}\n\nOptional note (why), then OK:`
          : `Hide the name shown for ${normalizedValue}?\n\n${HIDE_NAME_EXPLAINED}\n\nOptional note (why), then OK:`,
        ""
      );
      if (answer === null) return;
      note = answer.trim() || null;
    } else if (
      !confirm(
        action === "restore_identifier"
          ? `Restore ${normalizedValue}? It shows on the public list again whenever it has an active report from a known source and no upheld dispute.`
          : `Show names for ${normalizedValue} again? A name shows whenever a second, separate reporter gave the same one.`
      )
    ) {
      return;
    }
    const key = `${type}:${normalizedValue}`;
    setActionLoading(key);
    try {
      const response = await fetch("/api/admin/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, type, normalized_value: normalizedValue, note }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error(`${action} failed:`, data.error || response.status);
        const verb = { remove_identifier: "remove", restore_identifier: "restore", hide_name: "hide the name of", restore_name: "show the name of" }[action];
        alert(`Could not ${verb} it: ${data.error || response.status}`);
      }
      await fetchData();
    } catch (error) {
      console.error("Leaderboard action error:", error);
    } finally {
      setActionLoading(null);
    }
  };

  const openReport = (id: string) => {
    const report = reports.find((r) => r.id === id);
    if (!report) return;
    setSelectedReport(report);
    document.getElementById("report-details")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const boardRowHeader = (c: BoardRow) => {
    const checkType = dataTypeToCheckType(c.type);
    return (
      <>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge variant="outline">{c.type}</Badge>
          <span className="font-mono font-medium break-all">{c.normalized_value}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          {c.distinct_sources} separate reporters · {c.total_reports} reports · {c.evidence_reports} with
          evidence
          {c.last_reported && ` · last ${new Date(c.last_reported).toLocaleDateString()}`}
          {c.scam_types?.length ? ` · ${c.scam_types.map((t) => scamTypeShortLabel(t)).join(", ")}` : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          {c.report_ids.map((id, i) => {
            const report = reports.find((r) => r.id === id);
            return (
              <Button
                key={id}
                size="sm"
                variant="outline"
                disabled={!report}
                title={report ? undefined : "Not among the latest 500 reports loaded above"}
                onClick={() => openReport(id)}
              >
                Open report {i + 1}
                {report?.evidence_url ? " (evidence)" : ""}
              </Button>
            );
          })}
          {checkType && (
            <Button size="sm" variant="ghost" asChild>
              <a href={buildCheckPath(checkType, c.normalized_value)} target="_blank" rel="noopener noreferrer">
                Public check page
              </a>
            </Button>
          )}
        </div>
      </>
    );
  };

  const handleDispute = async (disputeId: string, uphold: boolean) => {
    setActionLoading(disputeId);
    try {
      const response = await fetch("/api/admin/disputes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disputeId, action: uphold ? "uphold_dispute" : "reject_dispute" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error("Dispute decision failed:", data.error || response.status);
        alert(`Could not ${uphold ? "uphold" : "reject"} the dispute: ${data.error || response.status}`);
        return;
      }
      setSelectedReport(null);
      await fetchData();
    } catch (error) {
      console.error("Dispute decision error:", error);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (reportId: string) => {
    if (!confirm("Are you sure you want to delete this report? This cannot be undone.")) {
      return;
    }
    
    setActionLoading(reportId);
    try {
      const response = await fetch(`/api/admin/reports?id=${encodeURIComponent(reportId)}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        console.error("Delete failed:", data.error || response.status);
        alert(`Could not delete the report: ${data.error || response.status}`);
        return;
      }

      setReports((prev) => prev.filter((r) => r.id !== reportId));
      if (selectedReport?.id === reportId) {
        setSelectedReport(null);
      }
    } catch (error) {
      console.error("Delete error:", error);
    } finally {
      setActionLoading(null);
    }
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/admin/login");
  };

  const refreshData = async () => {
    setLoading(true);
    await fetchData();
    setLoading(false);
  };

  // Loading state
  if (loading || authorized === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // Not authorized - redirect handled in useEffect
  if (!authorized) {
    return null;
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Shield className="h-8 w-8 text-primary" />
            ScamGuards Admin
          </h1>
          <p className="text-muted-foreground">Secure Administration Panel</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <User className="h-4 w-4" />
            <span>{user?.email}</span>
          </div>
          <Button onClick={refreshData} variant="outline" size="sm" disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={handleLogout} variant="ghost" size="sm">
            <LogOut className="h-4 w-4 mr-2" />
            Logout
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <FileText className="h-8 w-8 text-primary" />
              <div>
                <p className="text-2xl font-bold">{stats?.totalReports || 0}</p>
                <p className="text-sm text-muted-foreground">Total Reports</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <CheckCircle className="h-8 w-8 text-green-500" />
              <div>
                <p className="text-2xl font-bold">{stats?.verifiedReports || 0}</p>
                <p className="text-sm text-muted-foreground">Verified</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <Clock className="h-8 w-8 text-yellow-500" />
              <div>
                <p className="text-2xl font-bold">{stats?.pendingModeration || 0}</p>
                <p className="text-sm text-muted-foreground">Pending / under review</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-4">
              <Search className="h-8 w-8 text-blue-500" />
              <div>
                <p className="text-2xl font-bold">{stats?.totalSearches || 0}</p>
                <p className="text-sm text-muted-foreground">Searches</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Reports List */}
        <Card>
          <CardHeader>
            <CardTitle>All Reports</CardTitle>
            <CardDescription>Click to view details and verify</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {reports.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  No reports yet
                </p>
              ) : (
                reports.map((report) => (
                  <div
                    key={report.id}
                    onClick={() => setSelectedReport(report)}
                    className={`p-4 rounded-lg border cursor-pointer transition-colors ${
                      selectedReport?.id === report.id
                        ? "border-primary bg-primary/5"
                        : "hover:bg-muted/50"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium truncate">
                            {SCAM_TYPES[report.scam_type as keyof typeof SCAM_TYPES] ||
                              report.scam_type}
                          </span>
                          <Badge variant="outline">
                            {STATUS_LABELS[report.status] || report.status}
                          </Badge>
                          {report.is_verified && (
                            <Badge className="bg-green-500">Verified</Badge>
                          )}
                          {report.is_disputed && (
                            <Badge variant="destructive">Disputed</Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground truncate">
                          {report.platform} • {report.data_points?.length || 0} data points
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(report.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <Eye className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Report Details */}
        <Card id="report-details">
          <CardHeader>
            <CardTitle>Report Details</CardTitle>
            <CardDescription>
              {selectedReport ? "Review and take action" : "Select a report to view"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedReport ? (
              <div className="text-center py-12 text-muted-foreground">
                <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Select a report from the list</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Status */}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    <Clock className="h-3 w-3 mr-1" />
                    {STATUS_LABELS[selectedReport.status] || selectedReport.status}
                  </Badge>
                  {selectedReport.is_verified ? (
                    <Badge className="bg-green-500 text-white">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Verified
                    </Badge>
                  ) : (
                    <Badge variant="outline">Not verified</Badge>
                  )}
                  {selectedReport.is_disputed && (
                    <Badge variant="destructive">Disputed (upheld)</Badge>
                  )}
                </div>

                {/* Scam Type */}
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1">
                    Scam Type
                  </h4>
                  <p className="font-medium">
                    {SCAM_TYPES[selectedReport.scam_type as keyof typeof SCAM_TYPES] ||
                      selectedReport.scam_type}
                  </p>
                </div>

                {/* Platform */}
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1">
                    Platform
                  </h4>
                  <p>{selectedReport.platform || "Not specified"}</p>
                </div>

                {/* Amount Lost */}
                {selectedReport.amount_lost && (
                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-1">
                      Amount Lost
                    </h4>
                    <p className="text-red-600 font-medium">
                      {selectedReport.currency} {selectedReport.amount_lost.toLocaleString()}
                    </p>
                  </div>
                )}

                {/* Description */}
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-1">
                    Description
                  </h4>
                  <p className="text-sm whitespace-pre-wrap bg-muted/50 p-3 rounded-lg max-h-32 overflow-y-auto">
                    {selectedReport.description || "No description provided"}
                  </p>
                </div>

                {/* Data Points */}
                <div>
                  <h4 className="text-sm font-medium text-muted-foreground mb-2">
                    Data Points ({selectedReport.data_points?.length || 0})
                  </h4>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {selectedReport.data_points?.map((dp) => (
                      <div
                        key={dp.id}
                        className="flex items-center gap-2 text-sm bg-muted/50 p-2 rounded"
                      >
                        <Badge variant="outline" className="text-xs">
                          {dp.type}
                        </Badge>
                        <span className="font-mono truncate">{dp.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Evidence */}
                {selectedReport.evidence_url && (
                  <div>
                    <h4 className="text-sm font-medium text-muted-foreground mb-2">
                      Evidence
                    </h4>
                    <div className="space-y-2">
                      {/* Linked only when it is a file in this project's own evidence
                          bucket (the check the delete route uses): any other URL,
                          javascript: included, could run or phish in the admin's session */}
                      {evidenceObjectPath(selectedReport.evidence_url, evidencePrefix) ? (
                        <a
                          href={selectedReport.evidence_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-sm text-primary hover:underline"
                        >
                          <ExternalLink className="h-4 w-4" />
                          View Evidence
                        </a>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Evidence not linked: its URL is not a file in this site&rsquo;s evidence
                          storage.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-4 border-t">
                  {buttonsFor(selectedReport).map((button) => (
                    <Button
                      key={button}
                      onClick={() => handleReportAction(selectedReport.id, button)}
                      disabled={actionLoading === selectedReport.id}
                      variant={button === "verify" ? "default" : "outline"}
                      className={button === "verify" ? "bg-green-600 hover:bg-green-700" : undefined}
                    >
                      {button === "verify" ? (
                        <CheckCircle className="h-4 w-4 mr-2" />
                      ) : button === "unverify" || button === "hide" ? (
                        <XCircle className="h-4 w-4 mr-2" />
                      ) : null}
                      {BUTTON_LABELS[button]}
                    </Button>
                  ))}
                  <Button
                    onClick={() => handleDelete(selectedReport.id)}
                    disabled={actionLoading === selectedReport.id}
                    variant="destructive"
                    aria-label="Delete report"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>

                {/* Metadata */}
                <div className="text-xs text-muted-foreground pt-2">
                  <p>ID: {selectedReport.id}</p>
                  <p>Created: {new Date(selectedReport.created_at).toLocaleString()}</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Disputes */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Disputes ({disputes.length} pending)</CardTitle>
          <CardDescription>
            A dispute changes nothing until you decide it. Uphold marks the report as disputed
            on the public site; Reject clears that mark unless another upheld dispute remains.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {disputes.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No pending disputes</p>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {disputes.map((dispute) => (
                <div key={dispute.id} className="p-4 rounded-lg border space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{dispute.disputed_info || "(no details recorded)"}</span>
                    {dispute.reports ? (
                      <>
                        <Badge variant="outline">
                          {SCAM_TYPES[dispute.reports.scam_type as keyof typeof SCAM_TYPES] ||
                            dispute.reports.scam_type}
                        </Badge>
                        <Badge variant="outline">
                          {STATUS_LABELS[dispute.reports.status] || dispute.reports.status}
                        </Badge>
                        {dispute.reports.is_disputed && (
                          <Badge variant="destructive">Disputed</Badge>
                        )}
                      </>
                    ) : (
                      <Badge variant="outline">No matching report</Badge>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {new Date(dispute.created_at).toLocaleString()}
                    </span>
                  </div>
                  {dispute.reports && (
                    <p className="text-xs text-muted-foreground">
                      Report {dispute.reports.id}:{" "}
                      {(dispute.reports.data_points || []).map((dp) => `${dp.type} ${dp.value}`).join(", ")}
                    </p>
                  )}
                  <p className="text-sm whitespace-pre-wrap">{dispute.reason}</p>
                  <p className="text-xs text-muted-foreground">Contact: {dispute.contact_email}</p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleDispute(dispute.id, true)}
                      disabled={actionLoading === dispute.id}
                    >
                      Uphold
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDispute(dispute.id, false)}
                      disabled={actionLoading === dispute.id}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* The automatic public list */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>On the public leaderboard{board ? ` (${board.onList.length})` : ""}</CardTitle>
          <CardDescription>
            {LIST_EXPLAINED} {REMOVE_EXPLAINED}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {board === null ? (
            <p className="text-center text-muted-foreground py-8">Could not load the leaderboard</p>
          ) : board.onList.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nothing is on the public list yet</p>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {board.onList.map((c) => (
                <div key={`${c.type}:${c.normalized_value}`} className="p-4 rounded-lg border space-y-2">
                  {boardRowHeader(c)}
                  {c.agreed_name && (
                    <p className="text-sm">
                      <span className="font-medium">{c.agreed_name.display}</span>
                      {c.agreed_name.otherNames > 0 && (
                        <span className="text-muted-foreground"> (+{c.agreed_name.otherNames} other)</span>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        Shown publicly: {agreedNameQualifier(c.agreed_name, "en")}
                      </span>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleBoard("remove_identifier", c.type, c.normalized_value)}
                      disabled={actionLoading === `${c.type}:${c.normalized_value}`}
                    >
                      Remove from the public list
                    </Button>
                    {c.agreed_name && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleBoard("hide_name", c.type, c.normalized_value)}
                        disabled={actionLoading === `${c.type}:${c.normalized_value}`}
                      >
                        Hide the name
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Held back by a disputed flag (reviewer note N3) */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Held back by a disputed report{board ? ` (${board.heldByDispute.length})` : ""}</CardTitle>
          <CardDescription>
            These would be on the public list but stay off it because one of
            their reports is marked disputed. Before migration 011, every anonymous dispute set that
            mark without a moderator, so a mark with no upheld dispute on record is probably stale:
            read the report and clear the mark if the dispute never held up. Clearing it puts the
            identifier back on the public list by itself.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {board === null ? (
            <p className="text-center text-muted-foreground py-8">Could not load the leaderboard</p>
          ) : board.heldByDispute.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nothing is held back</p>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {board.heldByDispute.map((c) => (
                <div key={`${c.type}:${c.normalized_value}`} className="p-4 rounded-lg border space-y-2">
                  {boardRowHeader(c)}
                  <ul className="space-y-2 text-sm">
                    {(c.disputed_reports ?? []).map((d) => (
                      <li key={d.id} className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs">{d.id.slice(0, 8)}</span>
                        <Badge variant="outline">{STATUS_LABELS[d.status] ?? d.status}</Badge>
                        <Badge variant={d.upheld_dispute_on_record ? "destructive" : "secondary"}>
                          {d.upheld_dispute_on_record ? "Upheld dispute on record" : "No upheld dispute on record (probably stale)"}
                        </Badge>
                        <Button size="sm" variant="outline" disabled={!reports.some((r) => r.id === d.id)} onClick={() => openReport(d.id)}>
                          Open
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actionLoading === d.id}
                          onClick={() => {
                            if (confirm("Clear the disputed mark on this report? If no other report is disputed, the identifier goes back on the public list.")) {
                              handleReportAction(d.id, "clear_disputed");
                            }
                          }}
                        >
                          Clear disputed mark
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Removed by a moderator */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Removed identifiers{board ? ` (${board.removed.length})` : ""}</CardTitle>
          <CardDescription>
            Taken off the public list by a moderator. They stay off however many reports arrive.
            Restore puts one back whenever it meets the bar again.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {board === null ? (
            <p className="text-center text-muted-foreground py-8">Could not load the removed identifiers</p>
          ) : board.removed.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nothing removed</p>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {board.removed.map((l) => (
                <div
                  key={`${l.type}:${l.normalized_value}`}
                  className="p-4 rounded-lg border flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge variant="outline">{l.type}</Badge>
                      <span className="font-mono font-medium break-all">{l.normalized_value}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Removed by {l.removed_by} on {new Date(l.removed_at).toLocaleDateString()}
                      {l.note ? ` · ${l.note}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleBoard("restore_identifier", l.type, l.normalized_value)}
                    disabled={actionLoading === `${l.type}:${l.normalized_value}`}
                  >
                    Restore
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Every identifier that shows a name now, and hide by lookup (migration 015) */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>
            Names shown publicly{board?.namedIdentifiers ? ` (${board.namedIdentifiers.length})` : ""}
          </CardTitle>
          <CardDescription>
            Every phone number, bank account or email that shows a name anywhere on the site (its check page, the
            lists and its share card), whether or not it is on the list above. {HIDE_NAME_EXPLAINED}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => e.preventDefault()}
            aria-label="Hide or show the name of any phone number, bank account or email"
          >
            <label className="text-sm space-y-1">
              <span className="block text-muted-foreground">Type</span>
              <select
                className="h-9 rounded-md border bg-background px-2 text-sm"
                value={nameLookupType}
                onChange={(e) => setNameLookupType(e.target.value as CheckType)}
              >
                {CHECK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {checkTypeLabel(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm space-y-1 flex-1 min-w-[12rem]">
              <span className="block text-muted-foreground">Number, account or email</span>
              <input
                className="h-9 w-full rounded-md border bg-background px-2 text-sm font-mono"
                value={nameLookupValue}
                onChange={(e) => setNameLookupValue(e.target.value)}
                placeholder="012-345 6789"
              />
            </label>
            {(["hide_name", "restore_name"] as const).map((action) => (
              <Button
                key={action}
                type="button"
                size="sm"
                variant="outline"
                disabled={actionLoading !== null || nameLookupValue.trim() === ""}
                onClick={() => {
                  const canonical = canonicalizeIdentifier(nameLookupType, nameLookupValue.trim());
                  if (!isValidCanonicalIdentifier(nameLookupType, canonical)) {
                    alert(`That is not a ${checkTypeLabel(nameLookupType).toLowerCase()} the site can show.`);
                    return;
                  }
                  handleBoard(action, checkTypeToDataType(nameLookupType), canonical);
                }}
              >
                {action === "hide_name" ? "Hide the name" : "Show names again"}
              </Button>
            ))}
          </form>
          {board === null ? (
            <p className="text-center text-muted-foreground py-8">Could not load the names</p>
          ) : board.namedIdentifiers === null ? (
            <p className="text-center text-muted-foreground py-8">
              Names are off until database migration 015 is applied.
            </p>
          ) : board.namedIdentifiers.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No name is shown anywhere</p>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {board.namedIdentifiers.map((n) => (
                <div
                  key={`${n.type}:${n.normalized_value}`}
                  className="p-4 rounded-lg border flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge variant="outline">{n.type}</Badge>
                      <span className="font-mono font-medium break-all">{n.normalized_value}</span>
                    </div>
                    <p className="text-sm">
                      <span className="font-medium">{n.agreed_name.display}</span>
                      {n.agreed_name.otherNames > 0 && (
                        <span className="text-muted-foreground"> (+{n.agreed_name.otherNames} other)</span>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        Shown publicly: {agreedNameQualifier(n.agreed_name, "en")}
                      </span>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleBoard("hide_name", n.type, n.normalized_value)}
                    disabled={actionLoading === `${n.type}:${n.normalized_value}`}
                  >
                    Hide the name
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Names a moderator hid (migration 015) */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Hidden names{board?.hiddenNames ? ` (${board.hiddenNames.length})` : ""}</CardTitle>
          <CardDescription>{HIDE_NAME_EXPLAINED}</CardDescription>
        </CardHeader>
        <CardContent>
          {board === null ? (
            <p className="text-center text-muted-foreground py-8">Could not load the hidden names</p>
          ) : board.hiddenNames === null ? (
            <p className="text-center text-muted-foreground py-8">
              Names are off until database migration 015 is applied.
            </p>
          ) : board.hiddenNames.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No name hidden</p>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {board.hiddenNames.map((h) => (
                <div
                  key={`${h.type}:${h.normalized_value}`}
                  className="p-4 rounded-lg border flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge variant="outline">{h.type}</Badge>
                      <span className="font-mono font-medium break-all">{h.normalized_value}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Name hidden by {h.hidden_by} on {new Date(h.hidden_at).toLocaleDateString()}
                      {h.note ? ` · ${h.note}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleBoard("restore_name", h.type, h.normalized_value)}
                    disabled={actionLoading === `${h.type}:${h.normalized_value}`}
                  >
                    Show names again
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
