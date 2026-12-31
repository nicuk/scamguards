import type { ReactNode } from "react";
import { T } from "@/components/i18n/t";
import { platformLabel } from "@/lib/labels";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import {
  TRENDS_PRIVACY_FLOOR,
  describeChange,
  hasNamedTrend,
  formatRinggit,
  type ScamTrends,
  type TrendBucket,
  type TrendChange,
} from "@/lib/leaderboard";
import type { Loaded } from "@/lib/leaderboard-data";

function Change({ change }: { change: TrendChange }) {
  if (!describeChange(change)) return null;
  // Neutral on purpose: fewer reports to this site is not good news by
  // itself, and more is not bad news.
  return <span className="text-xs font-medium text-muted-foreground"><T en={describeChange(change)} ms={describeChange(change, "ms")} /></span>;
}

function TrendStat({
  label,
  value,
  change,
  note,
}: {
  label: ReactNode;
  value: ReactNode;
  change?: TrendChange;
  note?: ReactNode;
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


function BucketTable({
  caption,
  firstColumn,
  buckets,
  bucketLabelMs,
  windowDays,
}: {
  caption: ReactNode;
  firstColumn: ReactNode;
  buckets: TrendBucket[];
  /** Malay name for a bucket key; the bucket carries its English label. */
  bucketLabelMs: (key: string) => string;
  windowDays: number;
}) {
  return (
    <div>
      <h3 className="mb-2 text-base font-semibold">{caption}</h3>
      {buckets.length === 0 ? (
        <p className="text-sm text-muted-foreground"><T en="No reports in this period yet." ms="Belum ada laporan dalam tempoh ini." /></p>
      ) : (
        <table className="w-full text-sm">
          <caption className="sr-only">
            {caption},{" "}
            <T
              en={`last ${windowDays} days compared with the ${windowDays} days before`}
              ms={`${windowDays} hari lepas berbanding ${windowDays} hari sebelumnya`}
            />
          </caption>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-2 font-medium">{firstColumn}</th>
              <th scope="col" className="py-2 pr-2 text-right font-medium"><T en="Reports" ms="Laporan" /></th>
              <th scope="col" className="py-2 text-right font-medium"><T en="Change" ms="Perubahan" /></th>
            </tr>
          </thead>
          <tbody>
            {buckets.map((b) => (
              <tr key={b.key} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  <T en={b.label} ms={bucketLabelMs(b.key)} />
                </th>
                <td className="py-2 pr-2 text-right tabular-nums">{b.current.toLocaleString("en-MY")}</td>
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
 * Aggregate counts only, nothing that identifies a report. Left out
 * entirely when it would name no scam type and no platform (hasNamedTrend):
 * a table of one "Other" row and "Not shown" figures reads as broken.
 */
export function TrendsSection({ trends, windowDays }: { trends: Loaded<ScamTrends>; windowDays: number }) {
  if (trends.ok && !hasNamedTrend(trends.value)) return null;
  return (
    <section aria-labelledby="trends-heading" className="mb-10">
      <h2 id="trends-heading" className="mb-2 text-xl font-semibold">
        <T
          en={`Scam trends on ScamGuards, last ${windowDays} days`}
          ms={`Trend scam di ScamGuards, ${windowDays} hari lepas`}
        />
      </h2>
      {!trends.ok ? (
        <p className="text-sm text-muted-foreground">
          <T en="The trends could not be loaded right now. Please try again later." ms="Trend tidak dapat dimuatkan sekarang. Sila cuba lagi kemudian." />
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
        <T
          en={`Active reports made on ScamGuards in the last ${days} days, compared with the ${days} days before. These are reports to this site, not national crime figures. A scam type or platform is named only when it has at least ${TRENDS_PRIVACY_FLOOR} reports in this period and either none or at least ${TRENDS_PRIVACY_FLOOR} in the one before; the rest are grouped under “Other”.`}
          ms={`Laporan aktif yang dibuat di ScamGuards dalam ${days} hari lepas, berbanding ${days} hari sebelumnya. Ini laporan kepada laman ini, bukan angka jenayah negara. Jenis scam atau platform hanya dinamakan jika ada sekurang-kurangnya ${TRENDS_PRIVACY_FLOOR} laporan dalam tempoh ini, dan tiada langsung atau sekurang-kurangnya ${TRENDS_PRIVACY_FLOOR} dalam tempoh sebelumnya; yang lain dikumpulkan di bawah “Lain-lain”.`}
        />
      </p>
      {t.reports.current === 0 && t.reports.previous === 0 ? (
        <p className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
          <T
            en={`No reports in the last ${days * 2} days yet.`}
            ms={`Belum ada laporan dalam ${days * 2} hari lepas.`}
          />
        </p>
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <TrendStat
              label={<T en="Reports" ms="Laporan" />}
              value={t.reports.current.toLocaleString("en-MY")}
              change={t.reports.change}
            />
            <TrendStat
              label={<T en="Losses reported" ms="Kerugian dilaporkan" />}
              value={t.amountTotal.current === null ? <T en="Not shown" ms="Tidak ditunjukkan" /> : formatRinggit(t.amountTotal.current)}
              change={t.amountTotal.current === null ? undefined : t.amountTotal.change}
              note={
                t.amountTotal.current === null
                  ? (
                    <T
                      en={`fewer than ${TRENDS_PRIVACY_FLOOR} reports gave an amount`}
                      ms={`kurang daripada ${TRENDS_PRIVACY_FLOOR} laporan menyatakan jumlah`}
                    />
                  ) : (
                    <T
                      en={`from ${t.amountReports.current} reports, self-reported in RM`}
                      ms={`daripada ${t.amountReports.current} laporan, dinyatakan sendiri dalam RM`}
                    />
                  )
              }
            />
            <TrendStat
              label={<T en="Median loss" ms="Kerugian median" />}
              value={t.amountMedian.current === null ? <T en="Not shown" ms="Tidak ditunjukkan" /> : formatRinggit(t.amountMedian.current)}
              note={t.amountMedian.current === null ? undefined : <T en="per report that gave an amount" ms="bagi setiap laporan yang menyatakan jumlah" />}
            />
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <BucketTable
              caption={<T en="Scam types" ms="Jenis scam" />}
              firstColumn={<T en="Scam type" ms="Jenis scam" />}
              bucketLabelMs={(key) => (key === "other" ? "Lain-lain" : scamTypeShortLabel(key, "ms"))}
              buckets={t.scamTypes}
              windowDays={days}
            />
            <BucketTable
              caption={<T en="Where it happened" ms="Di mana ia berlaku" />}
              firstColumn="Platform"
              bucketLabelMs={(key) => platformLabel(key, "ms")}
              buckets={t.platforms}
              windowDays={days}
            />
          </div>
        </>
      )}
    </>
  );
}
