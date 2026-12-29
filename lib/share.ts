/**
 * Sharing a reported number, account or email: the text, the share URLs and
 * the wording the share preview card uses. Pure functions, no browser APIs.
 *
 * The wording is factual and never accusing: an identifier "has been
 * reported" by people on ScamGuards, the reports are not verified, and the
 * reader should check before paying. It never says the owner is a scammer.
 * A reported name (lib/agreed-names.ts) is introduced by who gave it and
 * that it may be fake or stolen, before the name itself; never as the
 * subject of a sentence about scams.
 * Pinned by lib/__tests__/share.test.ts.
 *
 * Every share URL is opened from a <button> (window.open or the native share
 * sheet), never put in an <a href>: GA4's Enhanced measurement records the
 * full href of outbound links, and these URLs contain the identifier.
 */

import { whatsappShareUrl } from "@/lib/report-impact";
import { SITE_URL } from "@/lib/seo-config";
import { buildCheckPath, type CheckType } from "@/lib/utils/check-url";
import { AGREED_NAME_COPY, type AgreedName } from "@/lib/agreed-names";

export type ShareLang = "en" | "ms";

export { whatsappShareUrl };

/** The page every share points at: the identifier's own check page. */
export function shareUrlFor(type: CheckType, canonical: string): string {
  return `${SITE_URL}${buildCheckPath(type, canonical)}`;
}

export function facebookShareUrl(pageUrl: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`;
}

/**
 * "Reported by 1 source" / "Reported by 3 separate sources", and in Malay.
 * A source is a person who reported it here, or the public list or warning
 * it was copied from, so the phrase is true of both. Null when the count is
 * unknown (0), so nothing claims a number.
 */
export function reportersPhrase(n: number, lang: ShareLang): string | null {
  if (!Number.isInteger(n) || n < 1) return null;
  if (lang === "ms") return n === 1 ? "Dilaporkan oleh 1 sumber" : `Dilaporkan oleh ${n} sumber berasingan`;
  return n === 1 ? "Reported by 1 source" : `Reported by ${n} separate sources`;
}

export const NOT_VERIFIED_LINE = {
  en: "Not verified by ScamGuards",
  ms: "Tidak disahkan oleh ScamGuards",
} as const;

export interface ShareSubject {
  /** As the page shows it, e.g. "012-345 6789". */
  display: string;
  distinctSources: number;
  url: string;
  /** The agreed name, if any (shown with its qualifier). */
  name?: AgreedName | null;
}

/**
 * "Name given by 2 reporters, may be fake or stolen: Ahmad Faizal." and in
 * Malay, or "" without a name.
 */
export function shareNameSentence(name: AgreedName | null | undefined, lang: ShareLang): string {
  if (!name) return "";
  const c = AGREED_NAME_COPY[lang];
  return ` ${c.given(name.kind, name.sources)}, ${c.caveat}: ${name.display}.`;
}

/**
 * The WhatsApp message: both languages, the reader's first, then the link.
 * Short enough to read in a chat preview.
 */
export function shareText(subject: ShareSubject, lang: ShareLang): string {
  const n = subject.distinctSources;
  const en =
    n >= 1
      ? `${subject.display} has been reported by ${n === 1 ? "1 source" : `${n} separate sources`} on ScamGuards (reports not verified).${shareNameSentence(subject.name, "en")} Check before you pay:`
      : `${subject.display} has been reported on ScamGuards (reports not verified).${shareNameSentence(subject.name, "en")} Check before you pay:`;
  const ms =
    n >= 1
      ? `${subject.display} telah dilaporkan oleh ${n === 1 ? "1 sumber" : `${n} sumber berasingan`} di ScamGuards (laporan tidak disahkan).${shareNameSentence(subject.name, "ms")} Semak dulu sebelum bayar:`
      : `${subject.display} telah dilaporkan di ScamGuards (laporan tidak disahkan).${shareNameSentence(subject.name, "ms")} Semak dulu sebelum bayar:`;
  const lines = lang === "ms" ? [ms, en] : [en, ms];
  return `${lines.join("\n")}\n${subject.url}`;
}

/** The title the native share sheet shows. */
export function shareTitle(display: string, lang: ShareLang): string {
  return lang === "ms" ? `Semak ${display} di ScamGuards` : `Check ${display} on ScamGuards`;
}
