"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Facebook, Link2, MessageCircle, MoreHorizontal, Share2 } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { trackEvent, type EventParams } from "@/lib/analytics";
import {
  facebookShareUrl,
  shareText,
  shareTitle,
  shareUrlFor,
  whatsappShareUrl,
} from "@/lib/share";
import type { CheckType } from "@/lib/utils/check-url";
import type { AgreedName } from "@/lib/agreed-names";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export const SHARE_COPY = {
  en: {
    share: "Share",
    shareLabel: (d: string) => `Share ${d}`,
    menuLabel: (d: string) => `Share options for ${d}`,
    whatsapp: "WhatsApp",
    facebook: "Facebook",
    copy: "Copy link",
    copied: "Link copied",
    copyFailed: "Could not copy the link",
    more: "More options",
    newTab: "(opens in a new tab)",
  },
  ms: {
    share: "Kongsi",
    shareLabel: (d: string) => `Kongsi ${d}`,
    menuLabel: (d: string) => `Pilihan kongsi untuk ${d}`,
    whatsapp: "WhatsApp",
    facebook: "Facebook",
    copy: "Salin pautan",
    copied: "Pautan disalin",
    copyFailed: "Pautan tidak dapat disalin",
    more: "Pilihan lain",
    newTab: "(dibuka dalam tab baharu)",
  },
} as const;

type Channel = NonNullable<EventParams<"leaderboard_shared">["channel"]>;
type Surface = NonNullable<EventParams<"leaderboard_shared">["surface"]>;
const ID_TYPE: Record<CheckType, NonNullable<EventParams<"leaderboard_shared">["id_type"]>> = {
  phone: "phone",
  email: "email",
  account: "bank_account",
};

/**
 * Share one reported identifier's check page: WhatsApp, Facebook, copy link,
 * and the device's own share sheet where there is one (the first choice on
 * touch devices).
 *
 * Buttons only, never links: GA4's Enhanced measurement records the full
 * href of every outbound link, and these URLs carry the identifier.
 * Analytics gets the channel, the identifier's type, its rank and where the
 * share started, never the identifier and never a reported name
 * (lib/analytics.ts drops anything else). A name goes into the shared text
 * only, after its qualifier (lib/share.ts).
 * Pinned by lib/__tests__/share.test.ts.
 */
export function ShareControl({
  checkType,
  canonical,
  display,
  distinctSources,
  name = null,
  rank,
  surface,
  align = "end",
  labelAlways = false,
  className = "",
}: {
  checkType: CheckType;
  canonical: string;
  display: string;
  distinctSources: number;
  /** The agreed name, put in the shared text with its qualifier. */
  name?: AgreedName | null;
  rank?: number;
  surface: Surface;
  /** Which edge of the trigger the menu lines up with. */
  align?: "start" | "end";
  /** Show "Share" next to the icon on small screens too. */
  labelAlways?: boolean;
  className?: string;
}) {
  const { lang } = useLanguage();
  const c = SHARE_COPY[lang];
  const [open, setOpen] = useState(false);
  const [canNative, setCanNative] = useState(false);
  const [status, setStatus] = useState<"" | "copied" | "failed">("");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Feature checks after mount, so the server and first client render match.
  useEffect(() => {
    setCanNative(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const url = shareUrlFor(checkType, canonical);
  const text = shareText({ display, distinctSources, url, name }, lang);
  const track = (channel: Channel) =>
    trackEvent("leaderboard_shared", { channel, id_type: ID_TYPE[checkType], rank, surface });

  const native = async (): Promise<boolean> => {
    try {
      // The text already ends with the link; passing url as well would
      // print it twice in most apps.
      await navigator.share({ title: shareTitle(display, lang), text });
      track("native");
      return true;
    } catch (error) {
      // Dismissing the sheet rejects with AbortError: not a failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        console.error("Native share failed:", error);
      }
      return false;
    }
  };

  const onTrigger = async () => {
    const touch = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    if (canNative && touch) {
      await native();
      return;
    }
    setStatus("");
    setOpen((o) => !o);
  };

  const openWindow = (channel: Channel, target: string) => {
    track(channel);
    window.open(target, "_blank", "noopener,noreferrer");
    setOpen(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      track("copy");
      setStatus("copied");
    } catch (error) {
      console.error("Copying the share link failed:", error);
      setStatus("failed");
    }
  };

  const item = `flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm hover:bg-accent ${FOCUS}`;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={onTrigger}
        aria-label={c.shareLabel(display)}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground ${FOCUS}`}
      >
        <Share2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
        <span className={labelAlways ? "" : "hidden sm:inline"}>{c.share}</span>
      </button>
      {open && (
        <div
          id={menuId}
          role="group"
          aria-label={c.menuLabel(display)}
          className={`absolute ${align === "end" ? "right-0" : "left-0"} top-full z-30 mt-1 w-52 rounded-lg border bg-card p-1 text-card-foreground shadow-lg`}
        >
          <button type="button" className={item} onClick={() => openWindow("whatsapp", whatsappShareUrl(text))}>
            <MessageCircle className="h-4 w-4 flex-shrink-0 text-[#1a9e4b]" aria-hidden="true" />
            <span>{c.whatsapp}</span>
            <span className="sr-only"> {c.newTab}</span>
          </button>
          <button type="button" className={item} onClick={() => openWindow("facebook", facebookShareUrl(url))}>
            <Facebook className="h-4 w-4 flex-shrink-0 text-[#1877f2]" aria-hidden="true" />
            <span>{c.facebook}</span>
            <span className="sr-only"> {c.newTab}</span>
          </button>
          <button type="button" className={item} onClick={copy}>
            {status === "copied" ? (
              <Check className="h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <Link2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            )}
            <span>{status === "copied" ? c.copied : c.copy}</span>
          </button>
          {canNative && (
            <button
              type="button"
              className={item}
              onClick={async () => {
                if (await native()) setOpen(false);
              }}
            >
              <MoreHorizontal className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              <span>{c.more}</span>
            </button>
          )}
          <p role="status" aria-live="polite" className="sr-only">
            {status === "copied" ? c.copied : status === "failed" ? c.copyFailed : ""}
          </p>
          {status === "failed" && <p className="px-3 py-2 text-xs text-destructive">{c.copyFailed}</p>}
        </div>
      )}
    </div>
  );
}
