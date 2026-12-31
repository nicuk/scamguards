"use client";

import { useEffect, useMemo, useRef, useState, Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Search, FileText, ArrowLeft, Loader2, AlertCircle, Phone, Mail, CreditCard, MessageCircle, Globe, User, Building2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ResultCard } from "@/components/results/result-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { AnalysisResult } from "@/lib/ai/analyze";
import { ReportInvite } from "@/components/results/report-invite";
import { buildReportInvite } from "@/lib/report-invite";
import { searchIdType, trackEvent } from "@/lib/analytics";
import { dataPointLabel } from "@/lib/labels";
import { useLanguage } from "@/lib/language-context";

const TYPE_ICONS: Record<string, typeof Phone> = {
  phone: Phone,
  email: Mail,
  bank_account: CreditCard,
  whatsapp: MessageCircle,
  telegram: MessageCircle,
  ewallet: Wallet,
  social_media: Globe,
  website: Globe,
  crypto_wallet: Wallet,
  name: User,
  company: Building2,
};

interface SearchResult {
  analysis: AnalysisResult;
  reportCount: number;
  dateRange?: { earliest: string; latest: string };
  evidenceCount?: number;
  moderatorVerifiedCount?: number;
  disputedCount?: number;
  uniqueReporters?: number;
  identifierCount?: number;
}

function ResultsContent({ sponsorSlot }: { sponsorSlot?: ReactNode }) {
  const { lang, tr, ready } = useLanguage();
  const searchParams = useSearchParams();
  const [result, setResult] = useState<SearchResult | null>(null);
  const [searchedInputs, setSearchedInputs] = useState<{ type: string; value: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // [English, Malay], so the message follows the language button
  const [error, setError] = useState<[string, string] | null>(null);
  // One "search" event per search, not per re-render or re-fetch.
  const trackedSearch = useRef<string | null>(null);

  useEffect(() => {
    // Wait for the saved language, so the results are asked for only once
    if (!ready) return;
    let stale = false;
    const fetchResults = async () => {
      try {
        setIsLoading(true);
        setError(null);

        // Build the search inputs from URL params
        const count = parseInt(searchParams.get("count") || "0");
        if (count === 0) {
          setError(["We couldn't load your search. Go back and try again.", "Carian anda tidak dapat dimuatkan. Kembali dan cuba lagi."]);
          setIsLoading(false);
          return;
        }

        const inputs: { type: string; value: string }[] = [];
        for (let i = 0; i < count; i++) {
          const type = searchParams.get(`type_${i}`);
          const value = searchParams.get(`value_${i}`);
          if (type && value) {
            inputs.push({ type, value });
          }
        }

        if (inputs.length === 0) {
          setError(["We couldn't read what you searched for. Please try the search page again.", "Kami tidak dapat membaca apa yang anda cari. Sila cuba semula di halaman semakan."]);
          setIsLoading(false);
          return;
        }

        setSearchedInputs(inputs);

        // Call the search API
        const response = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ inputs, lang }),
        });

        if (!response.ok) {
          throw new Error("We couldn't load your results.");
        }

        const data = await response.json();
        if (stale) return;
        setResult(data);

        const key = searchParams.toString();
        if (trackedSearch.current !== key) {
          trackedSearch.current = key;
          // Never the searched value: only whether anything was found, how
          // many details and of which kind.
          trackEvent("search", {
            result: Number(data?.reportCount) > 0 ? "found" : "none",
            input_count: inputs.length,
            id_type: searchIdType(inputs.map((i) => i.type)),
          });
        }
      } catch (err) {
        console.error("Search error:", err);
        if (stale) return;
        setError(["Something went wrong. Please try again.", "Ada masalah. Sila cuba lagi."]);
      } finally {
        if (!stale) setIsLoading(false);
      }
    };

    fetchResults();
    return () => {
      stale = true;
    };
    // The summary is written on the server, so a change of language asks again
  }, [searchParams, lang, ready]);

  const invite = useMemo(
    () => (result ? buildReportInvite(searchedInputs, result.reportCount) : null),
    [result, searchedInputs]
  );

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
        <p className="text-muted-foreground">{tr("Checking for matches...", "Sedang mencari laporan...")}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{tr("Something went wrong", "Ada masalah")}</AlertTitle>
          <AlertDescription>{tr(...error)}</AlertDescription>
        </Alert>
        <div className="mt-6 flex justify-center">
          <Button asChild>
            <Link href="/search" className="inline-flex items-center gap-2">
              <ArrowLeft className="h-4 w-4 flex-shrink-0" />
              <span>{tr("Back to search", "Kembali ke semakan")}</span>
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">{tr("Nothing to show here yet.", "Belum ada apa-apa untuk ditunjukkan.")}</p>
        <Button asChild className="mt-4">
          <Link href="/search">{tr("Check someone", "Semak seseorang")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* What you searched for */}
      {searchedInputs.length > 0 && (
        <div className="mb-6 p-4 rounded-xl bg-muted/50 border border-border/50">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">{tr("You searched for", "Anda menyemak")}</p>
          <div className="flex flex-wrap gap-2">
            {searchedInputs.map((input, i) => {
              const Icon = TYPE_ICONS[input.type] ?? Search;
              return (
                <div key={i} className="inline-flex items-center gap-2 bg-background border rounded-lg px-3 py-2">
                  <Icon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs text-muted-foreground">{dataPointLabel(input.type, lang)}</span>
                    <p className="font-medium text-sm truncate">{input.value}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Nothing found: the invitation to report comes first */}
      {invite?.prominent && <ReportInvite invite={invite} className="mb-6" />}

      <ResultCard
        result={result.analysis}
        reportCount={result.reportCount}
        dateRange={result.dateRange}
        evidenceCount={result.evidenceCount}
        moderatorVerifiedCount={result.moderatorVerifiedCount}
        disputedCount={result.disputedCount}
        uniqueReporters={result.uniqueReporters}
        identifierCount={result.identifierCount}
      />

      {invite && !invite.prominent && <ReportInvite invite={invite} />}

      {/* Actions */}
      <div className="grid grid-cols-2 gap-4 mt-8">
        <Link
          href="/search"
          className="flex items-center justify-center gap-2 h-11 px-6 rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground text-sm font-medium transition-colors"
        >
          <Search className="h-4 w-4 flex-shrink-0" />
          <span>{tr("Check another", "Semak yang lain")}</span>
        </Link>
        <Link
          href={invite?.links[0].href ?? "/submit"}
          rel="nofollow"
          onClick={() => invite && trackEvent("report_invite_click", { result: invite.result })}
          className="flex items-center justify-center gap-2 h-11 px-6 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-medium transition-colors"
        >
          <FileText className="h-4 w-4 flex-shrink-0" />
          <span>{tr("Report this scammer", "Lapor scammer ini")}</span>
        </Link>
      </div>

      {/* Dispute Link */}
      {result.analysis.status === "suspicious" && (
        <div className="mt-6 text-center">
          <p className="text-sm text-muted-foreground">
            {tr("Think this is wrong?", "Rasa ini salah?")}{" "}
            <Link href="/dispute" className="text-primary hover:underline">
              {tr("Let us know", "Beritahu kami")}
            </Link>
          </p>
        </div>
      )}

      {/* Rendered only alongside a finished result, so it never appears under
          the loading state and then gets shoved down when the result arrives */}
      {sponsorSlot && <div className="mt-10">{sponsorSlot}</div>}
    </div>
  );
}

export function ResultsView({ sponsorSlot }: { sponsorSlot?: ReactNode }) {
  const { tr } = useLanguage();
  return (
    <div className="container mx-auto px-4 py-12">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold mb-2">{tr("Here's What We Found", "Ini Hasil Semakan Anda")}</h1>
        <p className="text-muted-foreground">
          {tr("Based on what people in the community have reported", "Berdasarkan apa yang dilaporkan oleh komuniti")}
        </p>
      </div>

      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
            <p className="text-muted-foreground">{tr("Getting your results...", "Sedang mendapatkan keputusan...")}</p>
          </div>
        }
      >
        <ResultsContent sponsorSlot={sponsorSlot} />
      </Suspense>
    </div>
  );
}
