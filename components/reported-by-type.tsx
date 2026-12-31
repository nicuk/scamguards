import Link from "next/link";
import { CheckIndexList } from "@/app/check/_components/check-index";
import { keepCheckPageShortLived } from "@/lib/check-page-cache";
import { fetchIndexableCheckPages } from "@/lib/check-pages";
import { reportedListView } from "@/lib/reported-by-type";
import { SCAM_TYPES } from "@/lib/constants";
import type { Language } from "@/lib/i18n";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import type { CheckType } from "@/lib/utils/check-url";

/**
 * The newest identifiers reported under one scam type, on that scam's guide.
 * Same rules as the /check index: an active report, no upheld dispute, not
 * removed by a moderator. Hidden when the read fails (and the page is then
 * kept short-lived) or when there are fewer than MIN_REPORTED_TO_SHOW.
 */
export async function ReportedByType({
  scamType,
  lang,
}: {
  scamType: keyof typeof SCAM_TYPES;
  lang: Language;
}) {
  const pages = await fetchIndexableCheckPages(undefined, scamType);
  if (pages === null) await keepCheckPageShortLived(`a failed read of ${scamType} reports`);
  const view = reportedListView(pages);
  if (!view) return null;
  const shown = view.items.length;

  return (
    <section className="mb-12 scroll-mt-24" id="reported">
      {lang === "ms" ? (
        <>
          <h2 className="text-2xl font-bold mb-4">Nombor dan Akaun yang Baru Dilaporkan</h2>
          <p className="text-muted-foreground mb-4">
            {view.total} nombor telefon, akaun bank dan e-mel ada laporan aktif di bawah &quot;
            {scamTypeShortLabel(scamType, "ms")}&quot; di ScamGuards.
            {shown < view.total ? ` Ini ${shown} yang terbaru.` : ""} Buka satu untuk melihat apa yang dilaporkan.
          </p>
        </>
      ) : (
        <>
          <h2 className="text-2xl font-bold mb-4">Recently Reported Numbers and Accounts</h2>
          <p className="text-muted-foreground mb-4">
            {view.total} phone numbers, bank accounts and emails have an active report under
            &quot;{SCAM_TYPES[scamType]}&quot; on ScamGuards.
            {shown < view.total ? ` These are the ${shown} newest.` : ""} Open one
            to see what was reported.
          </p>
        </>
      )}
      <CheckIndexList items={view.items} />
      {lang === "ms" ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Laporan dihantar oleh pengguna atau disalin daripada senarai awam dan amaran yang diterbitkan, dan tidak disahkan
          satu per satu. Ia satu amaran, bukan bukti.{" "}
          <Link href="/dispute" className="underline hover:text-primary">
            Pertikaikan laporan
          </Link>
        </p>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Reports are user-submitted or copied from public lists and published warnings, and not individually verified. A
          listing is a warning, not proof.{" "}
          <Link href="/dispute" className="underline hover:text-primary">
            Dispute a report
          </Link>
        </p>
      )}
    </section>
  );
}

const NEWEST_COPY: Record<CheckType, { ms: string; en: string }> = {
  phone: { ms: "Nombor telefon terbaru yang dilaporkan", en: "Newest reported phone numbers" },
  account: { ms: "Akaun bank terbaru yang dilaporkan", en: "Newest reported bank accounts" },
  email: { ms: "E-mel terbaru yang dilaporkan", en: "Newest reported email addresses" },
};

/**
 * The newest reported identifiers of one kind, on a bilingual landing page
 * (reportedList in lib/landing-pages.ts). Same rules as ReportedByType.
 */
export async function NewestReported({ type }: { type: CheckType }) {
  const pages = await fetchIndexableCheckPages();
  if (pages === null) await keepCheckPageShortLived(`a failed read of ${type} reports`);
  const view = reportedListView(pages?.filter((p) => p.type === type) ?? null);
  if (!view) return null;
  const copy = NEWEST_COPY[type];

  return (
    <section className="my-10 scroll-mt-24" id="reported">
      <h2 className="text-2xl font-bold mb-4">
        <span lang="ms-MY">{copy.ms}</span>
        <span className="block mt-1 text-lg font-semibold text-muted-foreground">{copy.en}</span>
      </h2>
      <CheckIndexList items={view.items} />
      <p className="mt-4 text-sm">
        <Link href={`/check/${type}`} className="font-medium text-primary hover:underline">
          Lihat semua / See all {view.total}
        </Link>
      </p>
      <p lang="ms-MY" className="mt-3 text-sm text-muted-foreground">
        Laporan dihantar oleh pengguna atau disalin daripada senarai awam dan amaran yang diterbitkan, dan tidak disahkan satu
        per satu. Ia satu amaran, bukan bukti.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Reports are user-submitted or copied from public lists and published warnings, and not individually verified. A
        listing is a warning, not proof.{" "}
        <Link href="/dispute" className="underline hover:text-primary">
          Dispute a report
        </Link>
      </p>
    </section>
  );
}
