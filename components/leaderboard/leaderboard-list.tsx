import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { HeatBadge } from "@/components/leaderboard/heat-badge";
import {
  formatReportDate,
  scamTypeShortLabel,
  type LeaderboardEntry,
} from "@/lib/leaderboard";

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** The ranked list: an ordered list of cards, so it reads at 360px wide. */
export function LeaderboardList({
  entries,
  label,
}: {
  entries: LeaderboardEntry[];
  label: string;
}) {
  return (
    <ol role="list" aria-label={label} className="space-y-3">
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
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Link
                  href={e.path}
                  className={`[overflow-wrap:anywhere] rounded-sm text-base font-semibold underline-offset-4 hover:text-primary hover:underline ${FOCUS_RING}`}
                >
                  {e.display}
                </Link>
                <HeatBadge level={e.heatLevel} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {e.typeLabel} · Most common scam type:{" "}
                {e.topScamType === "other" ? "Other" : scamTypeShortLabel(e.topScamType)}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Separate reporters</dt>
                  <dd className="font-semibold tabular-nums">{e.distinctSources}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Reports</dt>
                  <dd className="font-semibold tabular-nums">{e.totalReports}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">With evidence</dt>
                  <dd className="font-semibold tabular-nums">{e.evidenceReports}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Last reported</dt>
                  <dd className="font-semibold">
                    {e.lastReported ? (
                      <time dateTime={e.lastReported}>{formatReportDate(e.lastReported)}</time>
                    ) : (
                      "Not known"
                    )}
                  </dd>
                </div>
              </dl>
              {e.moderatorVerifiedReports > 0 && (
                <p className="mt-2 inline-flex items-center gap-1 text-xs text-green-700">
                  <ShieldCheck className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
                  {e.moderatorVerifiedReports === 1
                    ? "1 report verified by a moderator"
                    : `${e.moderatorVerifiedReports} reports verified by a moderator`}
                </p>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
