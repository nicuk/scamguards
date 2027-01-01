"use client";

import { AlertTriangle, HelpCircle } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { otherKindNote, resultCounts, resultHeading, type SearchResult } from "@/lib/search-result";
import { cn } from "@/lib/utils";

/** Reported or not, and the counts. Never a score, and never "safe". */
export function ResultBanner({ result, searchedTypes }: { result: SearchResult; searchedTypes: string[] }) {
  const { lang } = useLanguage();
  const note = otherKindNote(result, searchedTypes, lang);
  const found = result.reportCount > 0;
  const Icon = found ? AlertTriangle : HelpCircle;
  const textColor = found ? "text-destructive" : "text-muted-foreground";

  return (
    <div
      className={cn(
        "flex items-center gap-4 rounded-lg border p-6",
        found ? "border-destructive/30 bg-destructive/10" : "border-muted-foreground/30 bg-muted"
      )}
    >
      <Icon className={cn("h-10 w-10 flex-shrink-0", textColor)} aria-hidden="true" />
      <div>
        <h2 className={cn("text-2xl font-bold", textColor)}>{resultHeading(result, lang)}</h2>
        <p className="mt-1 font-medium">{resultCounts(result, lang)}</p>
        {note && <p className="mt-1 text-sm">{note}</p>}
      </div>
    </div>
  );
}
