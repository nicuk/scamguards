"use client";

import { useLanguage } from "@/lib/language-context";
import { ANNUAL, ANNUAL_SOURCE, LOSS_INCREASE_2025_PERCENT, THREE_YEAR_LOSSES_BN } from "@/lib/scam-stats";

const LOST_2025 = ANNUAL[2025].lossesBn;

const stats = [
  { value: `RM${LOST_2025}B`, labelEn: "Lost to online scams (2025)", labelMs: "Kerugian scam dalam talian (2025)" },
  { value: ANNUAL[2025].cases.toLocaleString("en-MY"), labelEn: "Cases in 2025", labelMs: "Kes pada 2025" },
  { value: `+${LOSS_INCREASE_2025_PERCENT}%`, labelEn: "Losses vs 2024", labelMs: "Kerugian berbanding 2024" },
  { value: `RM${THREE_YEAR_LOSSES_BN}B`, labelEn: "Total lost 2023-2025", labelMs: "Jumlah kerugian 2023-2025" },
];

export function MalaysiaStatsStrip() {
  const { lang } = useLanguage();

  return (
    <section className="py-6 bg-destructive/5 border-y border-destructive/10">
      <div className="container mx-auto px-4">
        <p className="text-center text-sm font-medium text-muted-foreground mb-4">
          {lang === "ms"
            ? `Rakyat Malaysia kehilangan RM${LOST_2025} bilion akibat scam dalam talian pada 2025`
            : `Malaysians lost RM${LOST_2025} billion to online scams in 2025`}
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-3xl mx-auto">
          {stats.map((s) => (
            <div key={s.value} className="text-center">
              <p className="text-lg md:text-xl font-bold text-destructive">{s.value}</p>
              <p className="text-xs text-muted-foreground">{lang === "ms" ? s.labelMs : s.labelEn}</p>
            </div>
          ))}
        </div>
        <p className="text-center text-[11px] text-muted-foreground/60 mt-3">
          {lang === "ms" ? "Sumber" : "Source"}:{" "}
          <a
            href={ANNUAL_SOURCE.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-primary"
          >
            {lang === "ms" ? "Kementerian Dalam Negeri, melalui Malay Mail" : "Home Ministry, via Malay Mail"}
          </a>
        </p>
      </div>
    </section>
  );
}
