import {
  TRENDS_PRIVACY_FLOOR,
  describeChange,
  formatRinggit,
  type ScamTrends,
  type TrendBucket,
  type TrendChange,
} from "@/lib/leaderboard";
import type { Loaded } from "@/lib/leaderboard-data";

function Change({ change }: { change: TrendChange }) {
  const text = describeChange(change);
  if (!text) return null;
  const tone =
    change.kind === "up" || change.kind === "new"
      ? "text-orange-700"
      : change.kind === "down"
      ? "text-green-700"
      : "text-muted-foreground";
  return <span className={`text-xs font-medium ${tone}`}>{text}</span>;
}

function TrendStat({
  label,
  value,
  change,
  note,
}: {
  label: string;
  value: string;
  change?: TrendChange;
  note?: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {change && <Change change={change} />}
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
    </div>
  );
}

function shown(n: number | null): string {
  return n === null ? `fewer than ${TRENDS_PRIVACY_FLOOR}` : n.toLocaleString("en-MY");
}

function BucketTable({
  caption,
  firstColumn,
  buckets,
  windowDays,
}: {
  caption: string;
  firstColumn: string;
  buckets: TrendBucket[];
  windowDays: number;
}) {
  return (
    <div>
      <h3 className="mb-2 text-base font-semibold">{caption}</h3>
      {buckets.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reports in this period yet.</p>
      ) : (
        <table className="w-full text-sm">
          <caption className="sr-only">
            {caption}, last {windowDays} days compared with the {windowDays} days before
          </caption>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-2 font-medium">{firstColumn}</th>
              <th scope="col" className="py-2 pr-2 text-right font-medium">Reports</th>
              <th scope="col" className="py-2 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.key} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-2 text-left font-normal">{b.label}</th>
                <td className="py-2 pr-2 text-right tabular-nums">{shown(b.current)}</td>
                <td className="py-2 text-right">
                  <Change change={b.change} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/**
 * Aggregate counts only, nothing that identifies a report. Shown whether or
 * not anything meets the bar for the list above.
 */
export function TrendsSection({ trends, windowDays }: { trends: Loaded<ScamTrends>; windowDays: number }) {
  return (
    <section aria-labelledby="trends-heading" className="mb-10">
      <h2 id="trends-heading" className="mb-2 text-xl font-semibold">
        Scam trends on ScamGuards, last {windowDays} days
      </h2>
      {!trends.ok ? (
        <p className="text-sm text-muted-foreground">
          The trends could not be loaded right now. Please try again later.
        </p>
      ) : (
        <TrendsBody t={trends.value} />
      )}
    </section>
  );
}

function TrendsBody({ t }: { t: ScamTrends }) {
  const days = t.windowDays;
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">
        Active reports made on ScamGuards in the last {days} days, compared with the {days} days
        before. These are reports to this site, not national crime figures. A scam type or
        platform with fewer than {TRENDS_PRIVACY_FLOOR} reports is grouped under &ldquo;Other&rdquo;.
      </p>
      {t.reports.current === 0 && t.reports.previous === 0 ? (
        <p className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
          No reports in the last {days * 2} days yet.
        </p>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3">
            <TrendStat
              label="Reports"
              value={t.reports.current.toLocaleString("en-MY")}
              change={t.reports.change}
            />
            <TrendStat
              label="Separate reporters"
              value={t.sources.current.toLocaleString("en-MY")}
              change={t.sources.change}
            />
            <TrendStat
              label="Losses reported"
              value={t.amountTotal.current === null ? "Not shown" : formatRinggit(t.amountTotal.current)}
              change={t.amountTotal.current === null ? undefined : t.amountTotal.change}
              note={
                t.amountTotal.current === null
                  ? `fewer than ${TRENDS_PRIVACY_FLOOR} reports gave an amount`
                  : `from ${t.amountReports.current} reports, self-reported in RM`
              }
            />
            <TrendStat
              label="Median loss"
              value={t.amountMedian.current === null ? "Not shown" : formatRinggit(t.amountMedian.current)}
              note={t.amountMedian.current === null ? undefined : "per report that gave an amount"}
            />
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <BucketTable
              caption="Scam types"
              firstColumn="Scam type"
              buckets={t.scamTypes}
              windowDays={days}
            />
            <BucketTable
              caption="Where it happened"
              firstColumn="Platform"
              buckets={t.platforms}
              windowDays={days}
            />
          </div>
        </>
      )}
    </>
  );
}
