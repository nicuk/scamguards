"use client";

import { checkTypeLabel } from "@/lib/utils/check-url";
import Link from "next/link";
import { ArrowRight, ListOrdered } from "lucide-react";
import { HeatBadge } from "@/components/leaderboard/heat-badge";
import { IdentifierText } from "@/components/leaderboard/identifier-text";
import { EntryStory } from "@/components/leaderboard/entry-story";
import { ShareControl } from "@/components/leaderboard/share-control";
import { AgreedNameLine } from "@/components/leaderboard/agreed-name";
import { useLanguage } from "@/lib/language-context";
import { scamTypeList } from "@/components/leaderboard/leaderboard-list";
import type { LeaderboardEntry } from "@/lib/leaderboard";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

// Kept here rather than in lib/i18n.ts, so this section's wording lives in
// one file.
export const TOP10_COPY = {
  en: {
    title: "Top 10 most reported",
    intro: "Phone numbers, bank accounts and emails reported on ScamGuards, by separate sources, then the most recent. A source is a person who reported it here, or a public list or warning we copied it from. They appear automatically, and one can rest on a single user report that we have not checked. Not legal proof; anyone named can dispute an entry.",
    reporters: (n: number) => (n === 1 ? "1 source" : `${n} separate sources`),
    categories: "Reported as",
    seeAll: "See the full list",
    browseAll: "Browse every reported number, account and email",
    listLabel: "Top 10 most reported numbers, accounts and emails",
  },
  ms: {
    title: "10 paling banyak dilaporkan",
    intro: "Nombor telefon, akaun bank dan e-mel yang dilaporkan di ScamGuards, mengikut bilangan sumber berasingan, kemudian yang terbaru. Sumber ialah orang yang melaporkannya di sini, atau senarai atau amaran awam yang kami salin. Ia dipaparkan secara automatik, dan satu entri boleh berdasarkan satu laporan pengguna sahaja yang tidak kami semak. Bukan bukti undang-undang; sesiapa yang dinamakan boleh membuat pertikaian.",
    reporters: (n: number) => (n === 1 ? "1 sumber" : `${n} sumber berasingan`),
    categories: "Dilaporkan sebagai",
    seeAll: "Lihat senarai penuh",
    browseAll: "Lihat semua nombor, akaun dan e-mel yang dilaporkan",
    listLabel: "10 nombor, akaun dan e-mel paling banyak dilaporkan",
  },
} as const;

export function MostReportedTop10View({ entries }: { entries: LeaderboardEntry[] }) {
  const { lang } = useLanguage();
  const c = TOP10_COPY[lang];

  return (
    <section aria-labelledby="most-reported-top10" className="border-b py-12">
      <div className="container mx-auto px-4">
        <div className="mx-auto max-w-3xl">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="most-reported-top10" className="flex items-center gap-2 text-2xl font-bold">
                <ListOrdered className="h-6 w-6 flex-shrink-0 text-primary" aria-hidden="true" />
                {c.title}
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
          <ol aria-label={c.listLabel} className="divide-y rounded-lg border bg-card">
            {entries.map((e) => (
              <li key={`${e.checkType}:${e.canonical}`} className="flex items-start gap-3 p-3 sm:p-4">
                <span
                  aria-hidden="true"
                  className="w-6 flex-shrink-0 pt-0.5 text-sm font-bold tabular-nums text-muted-foreground"
                >
                  {e.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={e.path}
                    className={`[overflow-wrap:anywhere] rounded-sm font-semibold hover:text-primary hover:underline ${FOCUS}`}
                  >
                    <span className="sr-only">{e.rank}. </span>
                    <IdentifierText type={e.checkType} value={e.display} />
                  </Link>
                  <AgreedNameLine name={e.agreedName} className="mt-0.5" />
                  <p className="text-xs text-muted-foreground">
                    {checkTypeLabel(e.checkType, lang)} · {c.reporters(e.distinctSources)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {c.categories}: {scamTypeList(e.scamTypes, lang)}
                  </p>
                  <EntryStory story={e.story} className="mt-2" />
                </div>
                <div className="-my-1 -mr-1 flex flex-shrink-0 items-center gap-1 sm:-mr-2">
                  <HeatBadge level={e.heatLevel} lang={lang} className="hidden sm:inline-flex" />
                  <ShareControl
                    checkType={e.checkType}
                    canonical={e.canonical}
                    display={e.display}
                    distinctSources={e.distinctSources}
                    name={e.agreedName}
                    rank={e.rank}
                    surface="home_top10"
                  />
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-right">
            <Link
              href="/check"
              className={`inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary hover:underline ${FOCUS}`}
            >
              <span>{c.browseAll}</span>
              <ArrowRight className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
