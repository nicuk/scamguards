"use client";

import { ListChecks } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import type { ReportDetail } from "@/lib/report-detail";

const COPY = {
  en: {
    label: "Detail",
    note: "How much the reporter filled in (what happened, where, money trail, screenshot). It does not mean anyone has checked that it is true.",
  },
  ms: {
    label: "Butiran",
    note: "Berapa banyak maklumat yang diisi oleh pelapor (apa berlaku, di mana, akaun wang, tangkapan skrin). Ini tidak bermaksud sesiapa telah menyemak bahawa ia benar.",
  },
} as const;

/**
 * "Detail: 5/7" on a report. Completeness only (lib/report-detail.ts): a
 * neutral outline style and wording that cannot be read as "verified", which
 * only a moderator can make a report.
 */
export function ReportDetailBadge({ detail, className = "" }: { detail: ReportDetail; className?: string }) {
  const { lang } = useLanguage();
  const copy = COPY[lang];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground ${className}`}
      title={copy.note}
    >
      <ListChecks className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
      <span>
        {copy.label}: {detail.score}/{detail.max}
      </span>
      <span className="sr-only">. {copy.note}</span>
    </span>
  );
}
