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
  en: { share: "Warn your friends on WhatsApp", newTab: "(opens WhatsApp in a new tab)" },
  ms: { share: "Beri amaran kepada kawan di WhatsApp", newTab: "(membuka WhatsApp dalam tab baharu)" },
} as const;

/**
 * The thank-you line with the separate-reporter count, and a WhatsApp share
 * button.
 *
 * A button, not a link: the share URL carries the reported detail, and GA4's
 * Enhanced measurement records every click on a link to another site with
 * its full href (outbound clicks). A button opened from script leaves no
 * href to record. Pinned by lib/__tests__/report-impact.test.ts.
 */
export function ReportImpact({ impact }: { impact: Impact }) {
  const { lang } = useLanguage();
  const copy = COPY[lang];

  const share = () => {
    trackEvent("report_shared", { channel: "whatsapp" });
    window.open(whatsappShareUrl(shareMessage(impact, lang)), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="mb-8 max-w-md mx-auto">
      <p className="text-base font-medium mb-4">{impactMessage(impact, lang)}</p>
      <button
        type="button"
        onClick={share}
        className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-md bg-[#25D366] px-5 py-2 text-sm font-medium text-black hover:bg-[#1ebe5a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <MessageCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
        <span>{copy.share}</span>
        <span className="sr-only"> {copy.newTab}</span>
      </button>
    </div>
  );
}
