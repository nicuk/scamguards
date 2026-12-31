import Link from "next/link";
import { T } from "@/components/i18n/t";
import { HeatBadge } from "@/components/leaderboard/heat-badge";
import { IdentifierText } from "@/components/leaderboard/identifier-text";
import { EntryStory } from "@/components/leaderboard/entry-story";
import { ShareControl } from "@/components/leaderboard/share-control";
import { AgreedNameLine } from "@/components/leaderboard/agreed-name";
import { checkTypeLabel } from "@/lib/utils/check-url";
import {
  formatReportDate,
  scamTypeShortLabel,
  type LeaderboardEntry,
} from "@/lib/leaderboard";

/** "Job scam, Love scam, Other": every scam type reported, most reported first. */
export function scamTypeList(types: string[], lang: "en" | "ms" = "en"): string {
  const other = lang === "ms" ? "Lain-lain" : "Other";
  return types.map((t) => (t === "other" ? other : scamTypeShortLabel(t, lang))).join(", ");
}

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** The ranked list: an ordered list of cards, so it reads at 360px wide. */
export function LeaderboardList({
  entries,
  labelledBy,
}: {
  entries: LeaderboardEntry[];
  /** id of the heading that names the list. */
  labelledBy: string;
}) {
  return (
    <ol role="list" aria-labelledby={labelledBy} className="space-y-3">
      {entries.map((e) => (
        <li key={`${e.checkType}:${e.canonical}`} className="rounded-lg border bg-card p-4">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="w-8 flex-shrink-0 pt-0.5 text-lg font-bold tabular-nums text-muted-foreground"
            >
              {e.rank}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 pt-1.5">
                  <Link
                    href={e.path}
                    className={`[overflow-wrap:anywhere] rounded-sm text-base font-semibold underline-offset-4 hover:text-primary hover:underline ${FOCUS_RING}`}
                  >
                    <IdentifierText type={e.checkType} value={e.display} />
                  </Link>
                  <T en={<HeatBadge level={e.heatLevel} />} ms={<HeatBadge level={e.heatLevel} lang="ms" />} />
                </div>
                <ShareControl
                  checkType={e.checkType}
                  canonical={e.canonical}
                  display={e.display}
                  distinctSources={e.distinctSources}
                  name={e.agreedName}
                  rank={e.rank}
                  surface="most_reported"
                  className="-mr-2 flex-shrink-0"
                />
              </div>
              <AgreedNameLine name={e.agreedName} className="mt-1.5" />
              <p className="mt-1 text-xs text-muted-foreground">
                <T
                  en={`${e.typeLabel} · Reported as: ${scamTypeList(e.scamTypes)}`}
                  ms={`${checkTypeLabel(e.checkType, "ms")} · Dilaporkan sebagai: ${scamTypeList(e.scamTypes, "ms")}`}
                />
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground"><T en="Separate sources" ms="Sumber berasingan" /></dt>
                  <dd className="font-semibold tabular-nums">{e.distinctSources}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground"><T en="Reports" ms="Laporan" /></dt>
                  <dd className="font-semibold tabular-nums">{e.totalReports}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground"><T en="With evidence" ms="Ada bukti" /></dt>
                  <dd className="font-semibold tabular-nums">{e.evidenceReports}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground"><T en="Last reported" ms="Laporan terakhir" /></dt>
                  <dd className="font-semibold">
                    {e.lastReported ? (
                      <time dateTime={e.lastReported}>
                        <T en={formatReportDate(e.lastReported)} ms={formatReportDate(e.lastReported, "ms")} />
                      </time>
                    ) : (
                      <T en="Not known" ms="Tidak diketahui" />
                    )}
                  </dd>
                </div>
              </dl>
              <EntryStory story={e.story} className="mt-3" />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
