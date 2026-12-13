"use client";

import { Suspense, useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";
import { scrubbedPageFields } from "@/lib/analytics-url";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };

/** gtag's queue, defined here so it exists before gtag.js has loaded. */
function gtag(...args: unknown[]) {
  const w = window as GtagWindow;
  w.dataLayer = w.dataLayer || [];
  if (!w.gtag) {
    w.gtag = function () {
      // gtag.js reads the Arguments object, not an array.
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
  }
  w.gtag(...args);
}

/**
 * One page_view per navigation (path or query change), sent by hand so the
 * URL, referrer and title are scrubbed first (lib/analytics-url.ts): no
 * query string, no hash, no identifier from a check page path. The
 * automatic page_view is off (send_page_view: false), and 'set' makes every
 * later event (lib/analytics.ts) carry the same scrubbed fields.
 *
 * GA4's Enhanced measurement can also send its own page_view on browser
 * history changes, with the full URL. Turn that off in GA4: Admin > Data
 * streams > the web stream > Enhanced measurement > Page views > Show
 * advanced settings > untick "Page changes based on browser history events".
 */
function GaPageViews({ gaId }: { gaId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const configured = useRef(false);
  const previous = useRef<string | null>(null);

  useEffect(() => {
    const fields = scrubbedPageFields(window.location, document.title, document.referrer);
    // After the first page the referrer is the page we came from on this site.
    if (previous.current !== null) fields.page_referrer = previous.current;
    previous.current = fields.page_location;

    gtag("set", fields);
    if (!configured.current) {
      configured.current = true;
      gtag("js", new Date());
      gtag("config", gaId, { send_page_view: false, ...fields });
    }
    gtag("event", "page_view", fields);
  }, [gaId, pathname, searchParams]);

  return null;
}

export function GoogleAnalytics() {
  if (!GA_ID) return null;

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Suspense fallback={null}>
        <GaPageViews gaId={GA_ID} />
      </Suspense>
    </>
  );
}
