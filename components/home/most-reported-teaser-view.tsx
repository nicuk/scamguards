"use client";

import Link from "next/link";
import { ArrowRight, ListOrdered } from "lucide-react";
import { HeatBadge } from "@/components/leaderboard/heat-badge";
import { useLanguage } from "@/lib/language-context";
import type { LeaderboardEntry, LeaderboardWindow } from "@/lib/leaderboard";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const COPY = {
  en: {
    title: { "7-days": "Most reported this week", "30-days": "Most reported this month" },
    intro:
      "Reported by at least 3 separate reporters, with evidence or a moderator check. Community reports, not legal proof.",
    reporters: (n: number) => `${n} separate reporters`,
    reports: (n: number) => (n === 1 ? "1 report" : `${n} reports`),
    seeAll: "See the full list",
  },
  ms: {
    title: { "7-days": "Paling banyak dilaporkan minggu ini", "30-days": "Paling banyak dilaporkan bulan ini" },
    intro:
      "Dilaporkan oleh sekurang-kurangnya 3 pelapor berasingan, dengan bukti atau semakan moderator. Laporan komuniti, bukan bukti undang-undang.",
    reporters: (n: number) => `${n} pelapor berasingan`,
    reports: (n: number) => `${n} laporan`,
    seeAll: "Lihat senarai penuh",
  },
} as const;

export function MostReportedTeaserView({
  period,
  entries,
}: {
  period: Exclude<LeaderboardWindow, "all-time">;
  entries: LeaderboardEntry[];
}) {
  const { lang } = useLanguage();
  const c = COPY[lang];

  return (
    <section aria-labelledby="most-reported-teaser" className="border-b py-12">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-3xl">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="most-reported-teaser" className="flex items-center gap-2 text-2xl font-bold">
                <ListOrdered className="h-6 w-6 flex-shrink-0 text-primary" aria-hidden="true" />
                {c.title[period]}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{c.intro}</p>
            </div>
            <Link
              href="/most-reported"
              className={`inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline ${FOCUS}`}
            >
              <span>{c.seeAll}</span>
              <ArrowRight className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            </Link>
          </div>
          <ol role="list" className="divide-y rounded-lg border bg-card">
            {entries.map((e) => (
              <li key={`${e.checkType}:${e.canonical}`} className="flex items-center gap-3 p-3 sm:p-4">
                <span aria-hidden="true" className="w-6 flex-shrink-0 text-sm font-bold tabular-nums text-muted-foreground">
                  {e.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={e.path}
                    className={`[overflow-wrap:anywhere] rounded-sm font-semibold hover:text-primary hover:underline ${FOCUS}`}
                  >
                    {e.display}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {e.typeLabel} · {c.reporters(e.distinctSources)} · {c.reports(e.totalReports)}
                  </p>
                </div>
                <HeatBadge level={e.heatLevel} className="hidden sm:inline-flex" />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
