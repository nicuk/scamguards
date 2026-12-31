"use client";

import { startTransition, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCw, Search } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { FOCUS_RING } from "@/components/leaderboard/leaderboard-list";

/**
 * Last resort for an unexpected error while this page runs in the browser
 * (a client component throwing, a failed client-side navigation). A failed
 * list or trends read does not land here: the page shows its own "could not
 * be loaded" notice (lib/leaderboard-data.ts never throws). On Next 14.2 an
 * error thrown while the server renders a static page is answered with
 * Next's bare 500 page, not with this boundary. Try again asks the server
 * for the page again.
 */
export default function MostReportedError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { tr } = useLanguage();
  const router = useRouter();
  useEffect(() => {
    console.error("most-reported page failed:", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        {tr("Most Reported Numbers, Accounts and Emails", "Nombor, Akaun dan E-mel Paling Banyak Dilaporkan")}
      </h1>
      <div role="alert" className="mt-6 rounded-lg border bg-muted/30 p-5 text-sm">
        <p className="font-medium">{tr("The list could not be loaded right now.", "Senarai tidak dapat dimuatkan sekarang.")}</p>
        <p className="mt-1 text-muted-foreground">
          {tr("This is usually brief. Try again in a moment, or check a number, account or email directly.", "Biasanya ia sekejap sahaja. Cuba lagi sebentar lagi, atau semak terus nombor, akaun atau e-mel.")}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
            className={`inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90 ${FOCUS_RING}`}
          >
            <RotateCw className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            <span>{tr("Try again", "Cuba lagi")}</span>
          </button>
          <Link
            href="/search"
            className={`inline-flex h-10 items-center gap-2 rounded-md border bg-background px-5 text-sm font-medium hover:bg-accent ${FOCUS_RING}`}
          >
            <Search className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            <span>{tr("Check a number or account", "Semak nombor atau akaun")}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
