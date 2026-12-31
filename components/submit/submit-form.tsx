"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { generateReporterHash } from "@/lib/utils/fingerprint";
import {
  FileText,
  Loader2,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  Paperclip,
  Sparkles,
  List,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  DataPointInput,
  type DataPointEntry,
} from "@/components/search/data-point-input";
import { EvidenceUpload } from "@/components/submit/evidence-upload";
import { SmartReportPaste } from "@/components/submit/smart-report-paste";
import { SCAM_TYPES, PLATFORMS, COUNTRIES, ScamType, DataPointType } from "@/lib/constants";
import { MAX_DESCRIPTION_LENGTH } from "@/lib/submission";
import { parseReportPrefill, type ReportPrefill } from "@/lib/report-prefill";
import { normalizeDataPoint } from "@/lib/utils/normalize";
import { scoreReportDetail, type ReportDetail } from "@/lib/report-detail";
import { buildReportImpact, type ReportImpact as Impact } from "@/lib/report-impact";
import { reportEntryFrom, trackEvent, type ReportEntry } from "@/lib/analytics";
import { IdentifierHintNote } from "@/components/submit/identifier-hint";
import { addPhone } from "@/lib/report-identifier-hint";
import { ReportDetailMeter } from "@/components/submit/report-detail-meter";
import { ReportImpact } from "@/components/submit/report-impact";
import { ReportDetailBadge } from "@/components/submit/report-detail-badge";
import { CardGroupIntro } from "@/components/submit/card-group-intro";
import { CARD_SCAM_TYPE, cardLinkScamType } from "@/lib/card-groups";
import { errorMessage } from "@/lib/error-messages";
import { countryLabel, platformLabel, scamTypeLabel } from "@/lib/labels";
import { useLanguage } from "@/lib/language-context";
import { heatLabel, type HeatLevel } from "@/lib/trust";

type InputMode = "smart" | "manual";

interface ScammerEntry {
  id: string;
  primaryIdentifier: string;
  dataPoints: { type: DataPointType; value: string; confidence: number }[];
  scamType: ScamType | null;
  scamTypeConfidence: number;
  platform: string | null;
  amountLost: number | null;
  currency: string;
  summary: string;
  selected: boolean;
}

/**
 * The report form, on /submit and on the card group links (/kad/1, ...).
 * cardGroup starts it as a card scam and counts it as "card_group".
 */
export function SubmitForm({ cardGroup = false }: { cardGroup?: boolean }) {
  const startType = cardGroup ? CARD_SCAM_TYPE : "";
  const startEntry: ReportEntry = cardGroup ? "card_group" : "direct";
  const { lang, tr } = useLanguage();
  const [mode, setMode] = useState<InputMode>("smart");
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [hasEvidence, setHasEvidence] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [batchSubmitCount, setBatchSubmitCount] = useState(0);
  const [duplicateInfo, setDuplicateInfo] = useState<{
    hasExistingReports: boolean;
    totalPreviousReports: number;
    previousSources: number;
    heatLevel: HeatLevel;
  } | null>(null);

  const [scamType, setScamType] = useState<string>(startType);
  const [platform, setPlatform] = useState("");
  const [country, setCountry] = useState("MY"); // Default to Malaysia
  const [description, setDescription] = useState("");
  const [amountLost, setAmountLost] = useState("");
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [dataPoints, setDataPoints] = useState<DataPointEntry[]>([
    { id: crypto.randomUUID(), type: "phone", value: "" },
  ]);
  const [confirmed, setConfirmed] = useState(false);
  const [reporterHash, setReporterHash] = useState<string | null>(null);

  // "This happened to me too" on a check page opens /submit?type=..&value=..
  // with one exact canonical identifier. Read once on mount (not with
  // useSearchParams, which would take /submit out of static rendering);
  // anything invalid is ignored and the form starts empty as usual.
  const [prefill, setPrefill] = useState<ReportPrefill | null>(null);
  const [submittedAbout, setSubmittedAbout] = useState<ReportPrefill | null>(null);
  const [impact, setImpact] = useState<Impact | null>(null);
  const [submittedDetail, setSubmittedDetail] = useState<ReportDetail | null>(null);

  // Analytics only (lib/analytics.ts): where this visit came from, and
  // whether report_started has been sent for this form yet.
  const entry = useRef<ReportEntry>(startEntry);
  const started = useRef(false);
  const markStarted = () => {
    if (started.current) return;
    started.current = true;
    trackEvent("report_started", { entry: entry.current, prefilled: prefill !== null });
  };

  useEffect(() => {
    generateReporterHash().then(setReporterHash).catch(() => {});
  }, []);

  useEffect(() => {
    const p = parseReportPrefill(window.location.search);
    if (!cardGroup) entry.current = reportEntryFrom(window.location.search, p !== null);
    if (!p) return;
    setPrefill(p);
    setDataPoints([{ id: crypto.randomUUID(), type: p.dataType, value: p.canonical }]);
    setMode("manual");
  }, [cardGroup]);

  /** The pre-filled identifier, if it is still among the details sent. */
  const prefillStillIncluded = (points: DataPointEntry[]) =>
    prefill !== null &&
    points.some(
      (dp) =>
        dp.type === prefill.dataType &&
        normalizeDataPoint(dp.type, dp.value.trim()) === prefill.canonical
    );

  const scamTypeOptions = Object.keys(SCAM_TYPES).map((value) => ({
    value,
    label: scamTypeLabel(value, lang),
  }));

  // Completeness of what is in the form now. Shown to the reporter and sent
  // as a number with report_submitted; never used to rank or trust a report.
  const detail = useMemo(
    () =>
      scoreReportDetail({
        scamType,
        platform,
        description,
        amountLost,
        hasEvidence: evidenceFile !== null,
        dataPoints,
      }),
    [scamType, platform, description, amountLost, evidenceFile, dataPoints]
  );

  const platformOptions = PLATFORMS.map((p) => ({ value: p, label: platformLabel(p, lang) }));
  
  const countryOptions = Object.keys(COUNTRIES).map((value) => ({
    value,
    label: countryLabel(value, lang),
  }));

  // Handle AI-analyzed report data (single scammer)
  const handleAnalyzedReport = (result: {
    dataPoints: { type: DataPointType; value: string }[];
    scamType: ScamType | null;
    platform: string | null;
    amountLost: number | null;
    description: string;
  }) => {
    // Set data points
    if (result.dataPoints.length > 0) {
      setDataPoints(
        result.dataPoints.map((dp) => ({
          id: crypto.randomUUID(),
          type: dp.type,
          value: dp.value,
        }))
      );
    }

    // Set scam type
    if (result.scamType) {
      setScamType(result.scamType);
    }

    // Set platform
    if (result.platform) {
      setPlatform(result.platform);
    }

    // Set amount lost
    if (result.amountLost) {
      setAmountLost(result.amountLost.toString());
    }

    // Set description
    if (result.description) {
      setDescription(result.description);
    }

    // Switch to manual mode to show/edit the filled form
    setMode("manual");
    setError(null);
  };

  // Handle batch submission (multiple scammers)
  const handleBatchSubmit = async (scammers: ScammerEntry[]) => {
    markStarted();
    setIsLoading(true);
    setError(null);
    let successCount = 0;
    const errors: string[] = [];

    for (const scammer of scammers) {
      try {
        const response = await fetch("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scamType: scammer.scamType || "other",
            platform: scammer.platform || null,
            description: scammer.summary || `Scam report for ${scammer.primaryIdentifier}`,
            amountLost: scammer.amountLost,
            reporterHash,
            dataPoints: scammer.dataPoints.map((dp) => ({
              type: dp.type,
              value: dp.value,
            })),
          }),
        });

        if (response.ok) {
          successCount++;
          const result = await response.json().catch(() => null);
          trackEvent("report_submitted", {
            detail_score: scoreReportDetail({
              scamType: scammer.scamType || "other",
              platform: scammer.platform,
              description: scammer.summary,
              amountLost: scammer.amountLost,
              hasEvidence: false,
              dataPoints: scammer.dataPoints,
            }).score,
            detail_max: detail.max,
            has_evidence: false,
            pending: result?.isPending === true,
            entry: entry.current,
            batch: true,
          });
        } else {
          const data = await response.json();
          errors.push(`${scammer.primaryIdentifier}: ${data.error ? errorMessage(data.error, lang) : tr("Failed", "Gagal")}`);
        }
      } catch (err) {
        console.error("report not sent:", err);
        errors.push(`${scammer.primaryIdentifier}: ${tr("Network error", "Masalah sambungan internet")}`);
      }
    }

    setIsLoading(false);

    if (successCount > 0) {
      setBatchSubmitCount(successCount);
      setIsSubmitted(true);
    }

    if (errors.length > 0 && successCount < scammers.length) {
      const failed = errors.slice(0, 2).join(", ");
      setError(
        tr(
          `${successCount} submitted, ${errors.length} failed: ${failed}`,
          `${successCount} dihantar, ${errors.length} gagal: ${failed}`
        )
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (!scamType) {
      setError(tr("Please select a scam type", "Sila pilih jenis scam"));
      return;
    }

    const validPoints = dataPoints.filter((dp) => dp.value.trim());
    if (validPoints.length === 0) {
      setError(tr("Please provide at least one data point", "Sila isi sekurang-kurangnya satu maklumat scammer"));
      return;
    }

    if (!confirmed) {
      setError(tr("Please confirm that the information is accurate", "Sila sahkan bahawa maklumat ini benar"));
      return;
    }

    setIsLoading(true);

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let submitted: any = null;
      // Use FormData if there's a file, otherwise use JSON
      if (evidenceFile) {
        const formData = new FormData();
        formData.append("scamType", scamType);
        formData.append("platform", platform || "");
        formData.append("country", country);
        formData.append("description", description || "");
        formData.append("amountLost", amountLost || "");
        formData.append("dataPoints", JSON.stringify(validPoints.map((dp) => ({
          type: dp.type,
          value: dp.value,
        }))));
        formData.append("evidence", evidenceFile);
        if (reporterHash) formData.append("reporterHash", reporterHash);

        const response = await fetch("/api/submit", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to submit report");
        }

        submitted = await response.json();
      } else {
        const response = await fetch("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scamType,
            platform: platform || null,
            country,
            description: description || null,
            amountLost: amountLost ? parseFloat(amountLost) : null,
            reporterHash,
            dataPoints: validPoints.map((dp) => ({
              type: dp.type,
              value: dp.value,
            })),
          }),
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || "Failed to submit report");
        }

        submitted = await response.json();
      }

      const pending = submitted?.isPending === true;
      setHasEvidence(submitted?.hasEvidence === true);
      setIsPending(pending);
      if (submitted?.duplicateInfo) {
        setDuplicateInfo(submitted.duplicateInfo);
      }
      const about = prefillStillIncluded(validPoints) ? prefill : null;
      setSubmittedAbout(about);
      setImpact(
        buildReportImpact(submitted?.duplicateInfo?.dataPoints, {
          pending,
          preferCanonical: about?.canonical ?? null,
        })
      );
      setSubmittedDetail(detail);
      trackEvent("report_submitted", {
        detail_score: detail.score,
        detail_max: detail.max,
        has_evidence: submitted?.hasEvidence === true,
        pending,
        entry: entry.current,
        batch: false,
      });
      setIsSubmitted(true);
    } catch (err) {
      setError(
        errorMessage(err instanceof Error ? err.message : "Failed to submit report", lang)
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-green-100 mb-6">
            <CheckCircle className="h-10 w-10 text-green-600" />
          </div>
          <h1 className="text-3xl font-bold mb-4">
            {batchSubmitCount > 1 
              ? tr(`${batchSubmitCount} Reports Submitted`, `${batchSubmitCount} Laporan Dihantar`)
              : tr("Report Submitted", "Laporan Dihantar")}
          </h1>
          {batchSubmitCount > 1 && (
            <div className="inline-flex items-center gap-2 bg-blue-100 text-blue-800 px-4 py-2 rounded-full text-sm font-medium mb-4">
              <Users className="h-4 w-4" />
              {tr("Batch submission complete", "Semua laporan selesai dihantar")}
            </div>
          )}
          {isPending && (
            <div className="inline-flex items-center gap-2 bg-amber-100 text-amber-800 px-4 py-2 rounded-full text-sm font-medium mb-4">
              <AlertTriangle className="h-4 w-4" />
              {tr("Under review — will appear in search results once checked", "Sedang disemak. Ia akan muncul dalam carian selepas semakan selesai")}
            </div>
          )}
          {hasEvidence && (
            <div className="inline-flex items-center gap-2 bg-blue-100 text-blue-800 px-4 py-2 rounded-full text-sm font-medium mb-4">
              <Paperclip className="h-4 w-4" />
              {tr("Evidence attached — a moderator may review it", "Bukti dilampirkan. Moderator mungkin akan menyemaknya")}
            </div>
          )}
          
          {submittedDetail && batchSubmitCount <= 1 && (
            <p className="mb-4 text-sm text-muted-foreground">
              <ReportDetailBadge detail={submittedDetail} />
            </p>
          )}

          {impact && <ReportImpact impact={impact} />}

          {/* Duplicate Detection Info (when there is no single detail to talk about) */}
          {!impact && duplicateInfo && duplicateInfo.hasExistingReports && (
            <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg max-w-md mx-auto">
              <div className="mb-2">
                <Badge className={`${
                  duplicateInfo.heatLevel === "CRITICAL" ? "bg-red-500" :
                  duplicateInfo.heatLevel === "HIGH" ? "bg-orange-500" :
                  duplicateInfo.heatLevel === "MEDIUM" ? "bg-yellow-500" : "bg-gray-500"
                }`}>
                  {heatLabel(duplicateInfo.heatLevel, lang)}
                </Badge>
              </div>
              <p className="text-sm text-amber-800">
                {duplicateInfo.previousSources >= 2
                  ? tr(
                      `Already reported by ${duplicateInfo.previousSources} separate sources. Your report adds to the evidence.`,
                      `Sudah dilaporkan oleh ${duplicateInfo.previousSources} sumber berasingan. Laporan anda menambah bukti.`
                    )
                  : tr("Reported before. Your report adds to the evidence.", "Pernah dilaporkan sebelum ini. Laporan anda menambah bukti.")}
              </p>
              <p className="text-xs text-amber-800 mt-1">
                {tr("Multiple reports strengthen the case against this scammer.", "Lebih banyak laporan menguatkan kes terhadap scammer ini.")}
              </p>
            </div>
          )}
          
          {!impact && (
            <p className="text-muted-foreground mb-8">
              {tr(
                `Thank you for helping protect the community. Your report${batchSubmitCount > 1 ? "s have" : " has"} been recorded and will help others identify potential scams.`,
                "Terima kasih kerana membantu melindungi komuniti. Laporan anda sudah direkodkan dan akan membantu orang lain mengenali scam."
              )}
            </p>
          )}
          {submittedAbout && (
            <div className="mb-8 p-4 rounded-lg border bg-muted/30 max-w-md mx-auto text-sm">
              <p className="mb-3">
                {tr("Your report about", "Laporan anda tentang")} <strong className="inline-block [overflow-wrap:anywhere]">{submittedAbout.display}</strong>{" "}
                {isPending
                  ? tr("will be added once it has been checked.", "akan ditambah selepas disemak.")
                  : tr("has been added.", "sudah ditambah.")}
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Button asChild variant="outline" size="sm">
                  <a href={submittedAbout.checkPath}>{tr("See all reports about it", "Lihat semua laporan tentangnya")}</a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href="/most-reported">{tr("See the most reported list", "Lihat senarai paling dilaporkan")}</a>
                </Button>
              </div>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild>
              <a href="/search" className="inline-flex items-center gap-2">
                <span>{tr("Check Another", "Semak Yang Lain")}</span>
                <ArrowRight className="h-4 w-4 flex-shrink-0" />
              </a>
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setIsSubmitted(false);
                setHasEvidence(false);
                setIsPending(false);
                setBatchSubmitCount(0);
                setScamType(startType);
                setPlatform("");
                setCountry("MY");
                setDescription("");
                setAmountLost("");
                setEvidenceFile(null);
                setDataPoints([
                  { id: crypto.randomUUID(), type: "phone", value: "" },
                ]);
                setConfirmed(false);
                setDuplicateInfo(null);
                setPrefill(null);
                setSubmittedAbout(null);
                setImpact(null);
                setSubmittedDetail(null);
                started.current = false;
                entry.current = startEntry;
              }}
            >
              {tr("Submit Another Report", "Hantar Laporan Lain")}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <FileText className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold mb-2">{cardGroup ? tr("Report a Card Scam", "Lapor Scam Kad") : tr("Report a Scammer", "Lapor Scammer")}</h1>
          <p className="text-muted-foreground">
            {tr("Takes 2 minutes. Help warn others before they get scammed too.", "Ambil masa 2 minit. Bantu beri amaran sebelum orang lain pula kena scam.")}
          </p>
        </div>

        {cardGroup && <CardGroupIntro />}

        {prefill && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm"
          >
            <p>
              {tr("You are adding your report about", "Anda sedang menambah laporan tentang")}{" "}
              <strong className="inline-block [overflow-wrap:anywhere]">{prefill.display}</strong>. {tr("Fill in what happened to you below.", "Ceritakan apa yang berlaku kepada anda di bawah.")}
            </p>
            <a
              href={prefill.checkPath}
              className="mt-1 inline-block text-primary underline-offset-4 hover:underline"
            >
              {tr("See the reports already made about it", "Lihat laporan sedia ada tentangnya")}
            </a>
          </div>
        )}

        {/* Warning */}
        <Alert className="mb-6">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{tr("Please read first", "Sila baca dahulu")}</AlertTitle>
          <AlertDescription>
            {tr("Only report real scams. Making up a report could hurt someone who has done nothing wrong.", "Laporkan scam yang benar sahaja. Laporan palsu boleh menyusahkan orang yang tidak bersalah.")}
          </AlertDescription>
        </Alert>

        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle as="h2">{tr("Tell Us What Happened", "Ceritakan Apa Yang Berlaku")}</CardTitle>
            <CardDescription>
              {tr("Tell us your story. AI will read it and fill in the details for you.", "Ceritakan kepada kami. AI akan membacanya dan mengisi maklumat untuk anda.")}
            </CardDescription>
          </CardHeader>
          <CardContent onChangeCapture={markStarted} onInputCapture={markStarted}>
            {/* Mode Toggle */}
            <div className="flex gap-2 mb-6 p-1 bg-muted rounded-lg">
              <button
                type="button"
                onClick={() => setMode("smart")}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                  mode === "smart"
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Sparkles className="h-4 w-4" />
                {tr("Tell My Story", "Cerita Saya")}
              </button>
              <button
                type="button"
                onClick={() => setMode("manual")}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
                  mode === "manual"
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <List className="h-4 w-4" />
                {tr("Fill It In Myself", "Isi Sendiri")}
              </button>
            </div>

            {/* Smart Report Mode - always mounted to preserve state */}
            <div className={mode === "smart" ? "space-y-6" : "hidden"}>
              <SmartReportPaste 
                onAnalyzed={handleAnalyzedReport}
                onBatchAnalyzed={handleBatchSubmit}
                adjustScamType={cardGroup ? cardLinkScamType : undefined}
              />
              
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card px-2 text-muted-foreground">
                    {tr("or fill it in yourself below", "atau isi sendiri di bawah")}
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Only show form fields in manual mode or when data exists */}
              {(mode === "manual" || dataPoints.some(dp => dp.value)) && (
                <>
                  {/* Scam Type */}
                  <div className="space-y-2">
                    <Label htmlFor="scamType">
                      {tr("What kind of scam was it?", "Apakah jenis scam itu?")} <span className="text-destructive">*</span>
                    </Label>
                    <Select
                      id="scamType"
                      value={scamType}
                      onChange={(e) => setScamType(e.target.value)}
                      options={scamTypeOptions}
                      placeholder={tr("Pick the closest one", "Pilih yang paling hampir")}
                    />
                  </div>

                  {/* Platform */}
                  <div className="space-y-2">
                    <Label htmlFor="platform">{tr("Where did it happen? (Optional)", "Di mana ia berlaku? (Pilihan)")}</Label>
                    <Select
                      id="platform"
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value)}
                      options={platformOptions}
                      placeholder={tr("e.g. WhatsApp, Carousell, Facebook...", "cth. WhatsApp, Carousell, Facebook...")}
                    />
                  </div>

                  {/* Country */}
                  <div className="space-y-2">
                    <Label htmlFor="country">{tr("Country", "Negara")}</Label>
                    <Select
                      id="country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      options={countryOptions}
                      placeholder={tr("Select country", "Pilih negara")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {tr("Where the scammer is operating or where the victim is located.", "Tempat scammer beroperasi atau tempat mangsa berada.")}
                    </p>
                  </div>

                  {/* Data Points */}
                  <div className="space-y-2">
                    <DataPointInput
                      dataPoints={dataPoints}
                      onChange={setDataPoints}
                    />
                    <IdentifierHintNote
                      dataPoints={dataPoints}
                      onAddPhone={(value) => setDataPoints((points) => addPhone(points, value))}
                    />
                    <p className="text-xs text-muted-foreground">
                      {tr("Add the scammer's phone number, email, bank account, or username.", "Tambah nombor telefon, e-mel, akaun bank atau username scammer.")}
                    </p>
                  </div>

                  {/* Description */}
                  <div className="space-y-2">
                    <Label htmlFor="description">{tr("Tell us more (Optional)", "Cerita lagi (Pilihan)")}</Label>
                    <Textarea
                      id="description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={tr("How did they contact you? What did they ask for? The more you share, the more it helps others.", "Bagaimana mereka hubungi anda? Apa yang mereka minta? Lebih banyak anda cerita, lebih banyak ia membantu orang lain.")}
                      rows={4}
                      maxLength={MAX_DESCRIPTION_LENGTH}
                    />
                  </div>

                  {/* Amount Lost */}
                  <div className="space-y-2">
                    <Label htmlFor="amountLost">{tr("How much did you lose? (Optional)", "Berapa kerugian anda? (Pilihan)")}</Label>
                    <div className="flex gap-2">
                      <span className="flex items-center px-3 bg-muted rounded-l-md border border-r-0 text-sm text-muted-foreground">
                        RM
                      </span>
                      <Input
                        id="amountLost"
                        type="number"
                        value={amountLost}
                        onChange={(e) => setAmountLost(e.target.value)}
                        placeholder="0.00"
                        className="rounded-l-none"
                        min="0"
                        step="0.01"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {tr("If you lost money, enter the amount. It helps show how serious this scammer is.", "Jika anda rugi, isi jumlahnya. Ia membantu menunjukkan betapa seriusnya scammer ini.")}
                    </p>
                  </div>

                  {/* Evidence Upload */}
                  <EvidenceUpload
                    selectedFile={evidenceFile}
                    onFileSelect={setEvidenceFile}
                    isUploading={isLoading}
                  />

                  <ReportDetailMeter detail={detail} />

                  {/* Confirmation */}
                  <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-lg">
                    <input
                      type="checkbox"
                      id="confirmed"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                      className="mt-1"
                    />
                    <label htmlFor="confirmed" className="text-sm">
                      {tr("I promise this is true. I know that making up reports is wrong and could hurt innocent people.", "Saya mengaku maklumat ini benar. Saya faham laporan palsu adalah salah dan boleh menyusahkan orang yang tidak bersalah.")}
                    </label>
                  </div>

                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  <Button type="submit" className="w-full" disabled={isLoading}>
                    {isLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        {tr("Submitting...", "Sedang menghantar...")}
                      </>
                    ) : (
                      <>
                        <FileText className="h-4 w-4 mr-2" />
                        {tr("Submit Report", "Hantar Laporan")}
                      </>
                    )}
                  </Button>
                </>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
