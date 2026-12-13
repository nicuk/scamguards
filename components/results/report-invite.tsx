"use client";

import Link from "next/link";
import { FileText, ArrowRight } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { trackEvent } from "@/lib/analytics";
import type { InviteKind, ReportInvite as Invite } from "@/lib/report-invite";

const NOUN: Record<"en" | "ms", Record<InviteKind, string>> = {
  en: { phone: "number", email: "email", account: "account", other: "person" },
  ms: { phone: "nombor", email: "e-mel", account: "akaun", other: "orang" },
};

const COPY = {
  en: {
    noneTitle: "No reports yet.",
    noneAsk: (noun: string) => `Did this ${noun} try to scam you?`,
    noneCta: "Report it in a minute",
    noneNote: "Your report is what warns the next person who checks it.",
    foundAsk: "Did this happen to you too?",
    foundCta: "Add your report",
  },
  ms: {
    noneTitle: "Belum ada laporan.",
    noneAsk: (noun: string) => `Adakah ${noun} ini cuba menipu anda?`,
    noneCta: "Laporkan dalam seminit",
    noneNote: "Laporan anda akan memberi amaran kepada orang seterusnya yang menyemaknya.",
    foundAsk: "Ini berlaku kepada anda juga?",
    foundCta: "Tambah laporan anda",
  },
} as const;

/** The results page invitation to report (lib/report-invite.ts decides what it links to). */
export function ReportInvite({ invite, className = "mt-6" }: { invite: Invite; className?: string }) {
  const { lang } = useLanguage();
  const copy = COPY[lang];
  const several = invite.links.length > 1;
  const onClick = () => trackEvent("report_invite_click", { result: invite.result });

  if (invite.prominent) {
    const noun = several ? NOUN[lang].other : NOUN[lang][invite.links[0].kind];
    return (
      <section
        aria-labelledby="report-invite-title"
        className={`${className} rounded-xl border-2 border-primary/30 bg-primary/5 p-5`}
      >
        <h2 id="report-invite-title" className="text-lg font-semibold">
          {copy.noneTitle} {copy.noneAsk(noun)}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{copy.noneNote}</p>
        <div className="mt-4 flex flex-col gap-2">
          {invite.links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              rel="nofollow"
              onClick={onClick}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <FileText className="h-4 w-4 flex-shrink-0" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {copy.noneCta}
                {several && link.display ? `: ${link.display}` : ""}
              </span>
              <ArrowRight className="h-4 w-4 flex-shrink-0" />
            </Link>
          ))}
        </div>
      </section>
    );
  }

  const link = invite.links[0];
  return (
    <p className={`${className} text-center text-sm text-muted-foreground`}>
      {copy.foundAsk}{" "}
      <Link
        href={link.href}
        rel="nofollow"
        onClick={onClick}
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        {copy.foundCta}
      </Link>
    </p>
  );
}
