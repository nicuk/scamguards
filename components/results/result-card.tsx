"use client";

import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ResultBanner } from "./result-banner";
import { dataPointLabel } from "@/lib/labels";
import { useLanguage } from "@/lib/language-context";
import { resultSummary, type SearchResult } from "@/lib/search-result";
import {
  ArrowRight,
  Info,
  Shield,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Paperclip,
} from "lucide-react";

export function ResultCard({ result, searchedTypes }: { result: SearchResult; searchedTypes: string[] }) {
  const { lang, tr } = useLanguage();
  const {
    reportCount,
    uniqueReporters,
    evidenceCount,
    moderatorVerifiedCount,
    disputedCount,
    matchedTypes,
    pages,
  } = result;

  return (
    <div className="space-y-6">
      {/* Reported or not, and how many times */}
      <ResultBanner result={result} searchedTypes={searchedTypes} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            {tr("What We Found", "Apa Yang Kami Jumpa")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">{resultSummary(result, lang)}</p>

          {reportCount > 0 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {/* 0 means the sources could not be counted, not "nobody" */}
              {uniqueReporters === 1 && (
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
          )}

          {pages.length > 0 && (
            <ul className="mt-4 space-y-2">
              {pages.map((page) => (
                <li key={page.href}>
                  <Link href={page.href} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                    {tr("Read what was reported about", "Baca apa yang dilaporkan tentang")} {page.label}
                    <ArrowRight className="h-4 w-4 flex-shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Matched Fields */}
      {matchedTypes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{tr("What Matched", "Apa Yang Sepadan")}</CardTitle>
            <CardDescription>
              {tr("These contact details matched reports we already have", "Maklumat ini sepadan dengan laporan yang kami ada")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {matchedTypes.map((type) => (
                <Badge key={type} variant="secondary">
                  {dataPointLabel(type, lang)}
                </Badge>
              ))}
            </div>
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
              <a href="https://semakmule.rmp.gov.my/" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">{tr("PDRM's Semak Mule", "Semak Mule PDRM")}</a>
              {" "}{tr("or", "atau")}{" "}
              <a href="https://www.bnm.gov.my/financial-consumer-alert-list" target="_blank" rel="noopener noreferrer" className="underline hover:text-primary">{tr("BNM Financial Consumer Alert List", "Senarai Amaran Pengguna Kewangan BNM")}</a>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
