"use client";

import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language-context";
import { identifierHint } from "@/lib/report-identifier-hint";

const COPY = {
  en: {
    missing: {
      ask: "Do you have their phone number, bank account or email?",
      why: "Without one, this report will not be on the most-reported list or have a check page. You can still send it.",
    },
    whatsapp: {
      ask: "Is this also their phone number?",
      why: "A report with only a WhatsApp number will not be on the most-reported list or have a check page. You can still send it.",
    },
    addPhone: "Add it as a phone number",
  },
  ms: {
    missing: {
      ask: "Ada nombor telefon, akaun bank atau e-mel mereka?",
      why: "Tanpanya, laporan ini tidak akan masuk senarai paling banyak dilaporkan atau ada halaman semakan. Anda masih boleh menghantarnya.",
    },
    whatsapp: {
      ask: "Adakah ini juga nombor telefon mereka?",
      why: "Laporan dengan nombor WhatsApp sahaja tidak akan masuk senarai paling banyak dilaporkan atau ada halaman semakan. Anda masih boleh menghantarnya.",
    },
    addPhone: "Tambah sebagai nombor telefon",
  },
} as const;

interface IdentifierHintNoteProps {
  dataPoints: ReadonlyArray<{ type: string; value?: string | null }>;
  onAddPhone: (value: string) => void;
}

/** Asks for a phone number, bank account or email when a report has none (lib/report-identifier-hint.ts). */
export function IdentifierHintNote({ dataPoints, onAddPhone }: IdentifierHintNoteProps) {
  const { lang } = useLanguage();
  const copy = COPY[lang];
  const hint = identifierHint(dataPoints);

  // The live region stays mounted, so a screen reader announces the note
  // when it appears.
  return (
    <div role="status">
      {hint && (
        <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-700" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">{copy[hint.kind].ask}</p>
            <p>{copy[hint.kind].why}</p>
            {hint.kind === "whatsapp" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1 h-auto min-h-11 whitespace-normal bg-white"
                onClick={() => onAddPhone(hint.value)}
              >
                {copy.addPhone}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
