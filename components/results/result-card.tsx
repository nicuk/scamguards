"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfidenceIndicator } from "./confidence-indicator";
import type { AnalysisResult } from "@/lib/ai/analyze";
import { dataPointLabel } from "@/lib/labels";
import { useLanguage } from "@/lib/language-context";
import {
  ThumbsUp,
  ThumbsDown,
  Minus,
  Info,
  AlertCircle,
  CheckCircle2,
  Shield,
  ShieldCheck,
  ShieldAlert,
  Users,
  AlertTriangle,
  Paperclip,
} from "lucide-react";

interface ResultCardProps {
  result: AnalysisResult;
  reportCount?: number;
  dateRange?: { earliest: string; latest: string };
  /** Reports with an evidence file attached (not reviewed). */
  evidenceCount?: number;
  /** Reports a moderator checked and verified. */
  moderatorVerifiedCount?: number;
  disputedCount?: number;
  /** Separate sources behind the most-reported matched detail. */
  uniqueReporters?: number;
  /** How many distinct details (number, account...) matched. */
  identifierCount?: number;
}

export function ResultCard({ 
  result, 
  reportCount, 
  dateRange,
  evidenceCount = 0,
  moderatorVerifiedCount = 0,
  disputedCount = 0,
  uniqueReporters = 0,
  identifierCount = 1,
}: ResultCardProps) {
  const { lang, tr } = useLanguage();
  const day = (iso: string) => new Date(iso).toLocaleDateString(lang === "ms" ? "ms-MY" : "en-MY");
  const sourceCount = `${identifierCount > 1 ? tr("at least ", "sekurang-kurangnya ") : ""}${uniqueReporters} ${tr("separate sources", "sumber berasingan")}`;

  const getImpactIcon = (impact: "positive" | "negative" | "neutral") => {
    switch (impact) {
      case "positive":
        return <ThumbsUp className="h-4 w-4 text-success" />;
      case "negative":
        return <ThumbsDown className="h-4 w-4 text-destructive" />;
      default:
        return <Minus className="h-4 w-4 text-muted-foreground" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Status */}
      <ConfidenceIndicator
        status={result.status}
        confidence={result.confidence}
      />

      {/* Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            {tr("What We Found", "Apa Yang Kami Jumpa")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">{result.summary}</p>

          {/* Report Stats */}
          {reportCount !== undefined && reportCount > 0 && (
            <div className="mt-4 p-4 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle className="h-4 w-4 text-warning" />
                <span className="font-medium">{tr("What people reported", "Apa yang dilaporkan")}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="rounded-md border bg-background p-3">
                  <p className="text-xs text-muted-foreground">{tr("Reports", "Laporan")}</p>
                  <p className="text-xl font-semibold">{reportCount}</p>
                </div>
                <div className="rounded-md border bg-background p-3">
                  <p className="text-xs text-muted-foreground">
                    {tr("Separate sources", "Sumber berasingan")}
                    {identifierCount > 1 && tr(" (most-reported detail)", " (maklumat paling banyak dilaporkan)")}
                  </p>
                  <p className="text-xl font-semibold">{uniqueReporters}</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {tr("Found in", "Dijumpai dalam")} <strong>{reportCount}</strong>{" "}
                {tr(reportCount === 1 ? "community report" : "community reports", "laporan komuniti")}
                {uniqueReporters >= 2 && (
                  <> {tr("from", "daripada")} <strong>{sourceCount}</strong></>
                )}
                {dateRange && (
                  <>
                    {" "}
                    {tr("between", "antara")} <strong>{day(dateRange.earliest)}</strong> {tr("and", "dan")}{" "}
                    <strong>{day(dateRange.latest)}</strong>
                  </>
                )}
              </p>
              
              <div className="flex flex-wrap gap-2 mt-3">
                {uniqueReporters >= 2 && (
                  <Badge variant="destructive" className="flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    {uniqueReporters} {tr("separate sources", "sumber berasingan")}
                  </Badge>
                )}
                {uniqueReporters <= 1 && (
                  <Badge variant="outline" className="flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />
                    {reportCount === 1
                      ? tr("Single report — not yet confirmed by a separate source", "Satu laporan sahaja, belum disokong oleh sumber lain")
                      : tr("Not yet confirmed by a second source", "Belum disokong oleh sumber kedua")}
                  </Badge>
                )}
                {evidenceCount > 0 && (
                  <Badge variant="secondary" className="flex items-center gap-1">
                    <Paperclip className="h-3 w-3" />
                    {evidenceCount} {tr("with evidence attached", "ada bukti dilampirkan")}
                  </Badge>
                )}
                {moderatorVerifiedCount > 0 && (
                  <Badge variant="success" className="flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" />
                    {moderatorVerifiedCount} {tr("verified by a moderator", "disahkan oleh moderator")}
                  </Badge>
                )}
                {disputedCount > 0 && (
                  <Badge variant="warning" className="flex items-center gap-1">
                    <ShieldAlert className="h-3 w-3" />
                    {disputedCount} {tr("with a dispute upheld by a moderator", "ada pertikaian yang diterima moderator")}
                  </Badge>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Matched Fields */}
      {result.matched_fields.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{tr("What Matched", "Apa Yang Sepadan")}</CardTitle>
            <CardDescription>
              {tr("These contact details matched reports we already have", "Maklumat ini sepadan dengan laporan yang kami ada")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {result.matched_fields.map((field) => (
                <Badge key={field} variant="secondary">
                  {dataPointLabel(field, lang)}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Analysis Factors */}
      {result.factors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Info className="h-5 w-5" />
              {tr("Why We Think This", "Kenapa Kami Fikir Begini")}
            </CardTitle>
            <CardDescription>
              {tr("Things that affected the result", "Perkara yang mempengaruhi keputusan ini")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {result.factors.map((factor, index) => (
                <li key={index} className="flex items-start gap-3">
                  {getImpactIcon(factor.impact)}
                  <span className="text-sm">{factor.factor}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Disclaimer */}
      <div className="p-4 border border-muted rounded-lg bg-muted/30">
        <div className="flex items-start gap-3">
          <Info className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
          <div className="text-sm text-muted-foreground">
            <p className="font-medium mb-1">{tr("Keep in mind", "Perlu diingat")}</p>
            <p>
              {tr("This is based on what people have reported — it's not proof by itself. Be careful, and check with your bank or the police if you're unsure.", "Ini berdasarkan apa yang dilaporkan orang ramai, dan bukan bukti dengan sendirinya. Berhati-hati, dan semak dengan bank anda atau polis jika anda tidak pasti.")}
            </p>
            <p className="mt-2 text-xs">
              {tr("Also check", "Semak juga")}{" "}
              <a href="https://semakmule.rmp.gov.my/" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">PDRM SemakMule</a>
              {" "}{tr("or", "atau")}{" "}
              <a href="https://www.bnm.gov.my/financial-consumer-alert-list" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">{tr("BNM Financial Consumer Alert List", "Senarai Amaran Pengguna Kewangan BNM")}</a>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
