"use client";

import { Check, Circle } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { REPORT_DETAIL_ITEMS, type ReportDetail, type ReportDetailItem } from "@/lib/report-detail";

const COPY = {
  en: {
    title: "Report detail",
    complete: "Every detail is in. Thank you, this helps the next person most.",
    tipPrefix: "for one more tick",
    note: "This counts what you filled in, not whether it is true. It does not change how your report is ranked.",
    items: {
      scamType: { done: "Type of scam", tip: "Pick the type of scam" },
      description: { done: "What happened, in a couple of sentences", tip: "Say what happened in a couple of sentences" },
      platform: { done: "Where it happened", tip: "Pick where it happened (WhatsApp, Shopee...)" },
      moneyTrail: { done: "Bank account or e-wallet", tip: "Add the bank account or e-wallet you paid into" },
      amountLost: { done: "Amount lost", tip: "Add how much you lost, if you lost money" },
      evidence: { done: "Screenshot", tip: "Add a screenshot" },
      secondDetail: { done: "More than one detail", tip: "Add another detail (phone, account, email)" },
    } satisfies Record<ReportDetailItem, { done: string; tip: string }>,
  },
  ms: {
    title: "Butiran laporan",
    complete: "Semua butiran lengkap. Terima kasih, ini paling membantu orang seterusnya.",
    tipPrefix: "untuk satu tanda lagi",
    note: "Ini mengira apa yang anda isi, bukan sama ada ia benar. Ia tidak mengubah kedudukan laporan anda.",
    items: {
      scamType: { done: "Jenis penipuan", tip: "Pilih jenis penipuan" },
      description: { done: "Apa yang berlaku, dalam beberapa ayat", tip: "Ceritakan apa yang berlaku dalam beberapa ayat" },
      platform: { done: "Di mana ia berlaku", tip: "Pilih di mana ia berlaku (WhatsApp, Shopee...)" },
      moneyTrail: { done: "Akaun bank atau e-dompet", tip: "Tambah akaun bank atau e-dompet yang anda bayar" },
      amountLost: { done: "Jumlah kerugian", tip: "Tambah jumlah kerugian, jika anda rugi wang" },
      evidence: { done: "Tangkapan skrin", tip: "Tambah tangkapan skrin" },
      secondDetail: { done: "Lebih daripada satu butiran", tip: "Tambah butiran lain (telefon, akaun, e-mel)" },
    } satisfies Record<ReportDetailItem, { done: string; tip: string }>,
  },
} as const;

/**
 * Live checklist under the report form: "Report detail 4/7: add a
 * screenshot for one more tick". Completeness only (lib/report-detail.ts).
 */
export function ReportDetailMeter({ detail }: { detail: ReportDetail }) {
  const { lang } = useLanguage();
  const copy = COPY[lang];
  const tip = detail.next ? copy.items[detail.next].tip : null;

  return (
    <div className="rounded-lg border bg-muted/30 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-medium whitespace-nowrap" aria-live="polite" aria-atomic="true">
          {copy.title} {detail.score}/{detail.max}
        </p>
        <div className="flex gap-1" aria-hidden="true">
          {REPORT_DETAIL_ITEMS.map((item) => (
            <span
              key={item}
              className={`h-2 w-3 rounded-full ${detail.items[item] ? "bg-primary" : "bg-muted-foreground/25"}`}
            />
          ))}
        </div>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {tip ? (
          <>
            {tip} {copy.tipPrefix}.
          </>
        ) : (
          copy.complete
        )}
      </p>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
          {lang === "ms" ? "Lihat senarai" : "See the list"}
        </summary>
        <ul className="mt-2 space-y-1">
          {REPORT_DETAIL_ITEMS.map((item) => (
            <li key={item} className="flex items-start gap-2">
              {detail.items[item] ? (
                <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <Circle className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground/50" aria-hidden="true" />
              )}
              <span className={detail.items[item] ? "" : "text-muted-foreground"}>
                {copy.items[item].done}
                <span className="sr-only">
                  {detail.items[item] ? (lang === "ms" ? " (ada)" : " (done)") : (lang === "ms" ? " (belum)" : " (not yet)")}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">{copy.note}</p>
      </details>
    </div>
  );
}
