"use client";

import { MessageCircle } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { trackEvent } from "@/lib/analytics";
import {
  impactMessage,
  shareMessage,
  whatsappShareUrl,
  type ReportImpact as Impact,
} from "@/lib/report-impact";

const COPY = {
  en: { share: "Warn your friends on WhatsApp" },
  ms: { share: "Beri amaran kepada kawan di WhatsApp" },
} as const;

/** The thank-you line with the separate-reporter count, and a WhatsApp share button. */
export function ReportImpact({ impact }: { impact: Impact }) {
  const { lang } = useLanguage();
  const href = whatsappShareUrl(shareMessage(impact, lang));

  return (
    <div className="mb-8 max-w-md mx-auto">
      <p className="text-base font-medium mb-4">{impactMessage(impact, lang)}</p>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => trackEvent("report_shared", { channel: "whatsapp" })}
        className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-md bg-[#25D366] px-5 py-2 text-sm font-medium text-black hover:bg-[#1ebe5a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <MessageCircle className="h-4 w-4 flex-shrink-0" />
        <span>{COPY[lang].share}</span>
      </a>
    </div>
  );
}
