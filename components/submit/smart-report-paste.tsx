"use client";

import { useState } from "react";
import { Sparkles, Loader2, CheckCircle, AlertCircle, MessageSquare, Users, User, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { DataPointType, ScamType } from "@/lib/constants";
import { errorMessage } from "@/lib/error-messages";
import { dataPointLabel, platformLabel, scamTypeLabel } from "@/lib/labels";
import { useLanguage } from "@/lib/language-context";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import { identifierHint } from "@/lib/report-identifier-hint";

interface ExtractedPoint {
  type: DataPointType;
  value: string;
  confidence: number;
}

interface ScammerEntry {
  id: string;
  primaryIdentifier: string;
  dataPoints: ExtractedPoint[];
  scamType: ScamType | null;
  scamTypeConfidence: number;
  platform: string | null;
  amountLost: number | null;
  currency: string;
  summary: string;
  selected: boolean;
}

interface AnalysisResult {
  isMultiple: boolean;
  scammers: ScammerEntry[];
  // Legacy single-scammer fields
  dataPoints?: ExtractedPoint[];
  scamType?: ScamType | null;
  scamTypeConfidence?: number;
  platform?: string | null;
  amountLost?: number | null;
  currency?: string;
  summary?: string;
  keyDetails?: string[];
}

interface SmartReportPasteProps {
  onAnalyzed: (result: {
    dataPoints: { type: DataPointType; value: string }[];
    scamType: ScamType | null;
    platform: string | null;
    amountLost: number | null;
    description: string;
  }) => void;
  onBatchAnalyzed?: (scammers: ScammerEntry[]) => void;
  /** Changes the type the AI read, before it is shown (card group links). */
  adjustScamType?: (read: ScamType | null) => ScamType;
}

export function SmartReportPaste({ onAnalyzed, onBatchAnalyzed, adjustScamType }: SmartReportPasteProps) {
  const { lang, tr } = useLanguage();
  const [text, setText] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [expandedScammer, setExpandedScammer] = useState<string | null>(null);

  const handleAnalyze = async () => {
    if (!text.trim()) {
      setError(tr("Please paste a message or write what happened first.", "Sila tampal mesej atau tulis apa yang berlaku dahulu."));
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/analyze-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, detectMultiple: true }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Analysis failed");
      }

      if (adjustScamType && Array.isArray(data.scammers)) {
        data.scammers = data.scammers.map((s: ScammerEntry) => ({ ...s, scamType: adjustScamType(s.scamType) }));
      }
      setResult(data);
      setShowResults(true);
      
      // Auto-expand first scammer if multiple detected
      if (data.isMultiple && data.scammers?.length > 0) {
        setExpandedScammer(data.scammers[0].id);
      }
    } catch (err) {
      setError(errorMessage(err instanceof Error ? err.message : "Failed to analyze", lang));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const toggleScammerSelection = (id: string) => {
    if (!result) return;
    setResult({
      ...result,
      scammers: result.scammers.map(s =>
        s.id === id ? { ...s, selected: !s.selected } : s
      ),
    });
  };

  const removeDataPoint = (scammerId: string, pointIndex: number) => {
    if (!result) return;
    setResult({
      ...result,
      scammers: result.scammers.map(s =>
        s.id === scammerId
          ? { ...s, dataPoints: s.dataPoints.filter((_, i) => i !== pointIndex) }
          : s
      ),
    });
  };

  // Handle single scammer confirmation (legacy flow)
  const handleSingleConfirm = () => {
    if (!result || !result.scammers?.[0]) return;
    const scammer = result.scammers[0];

    onAnalyzed({
      dataPoints: scammer.dataPoints.map(dp => ({ type: dp.type, value: dp.value })),
      scamType: scammer.scamType,
      platform: scammer.platform,
      amountLost: scammer.amountLost,
      description: scammer.summary || text.slice(0, 1000),
    });

    resetForm();
  };

  // Handle batch confirmation (multiple scammers)
  const handleBatchConfirm = () => {
    if (!result) return;
    const selectedScammers = result.scammers.filter(s => s.selected);
    
    if (selectedScammers.length === 0) {
      setError(tr("Please select at least one scammer to report", "Sila pilih sekurang-kurangnya seorang scammer untuk dilaporkan"));
      return;
    }

    if (onBatchAnalyzed) {
      onBatchAnalyzed(selectedScammers);
    } else {
      // Fallback: submit first selected scammer
      const first = selectedScammers[0];
      onAnalyzed({
        dataPoints: first.dataPoints.map(dp => ({ type: dp.type, value: dp.value })),
        scamType: first.scamType,
        platform: first.platform,
        amountLost: first.amountLost,
        description: first.summary || text.slice(0, 1000),
      });
    }

    resetForm();
  };

  const resetForm = () => {
    setText("");
    setResult(null);
    setShowResults(false);
    setExpandedScammer(null);
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 85) return "bg-green-100 text-green-800";
    if (confidence >= 70) return "bg-yellow-100 text-yellow-800";
    return "bg-orange-100 text-orange-800";
  };

  const selectedCount = result?.scammers?.filter(s => s.selected).length || 0;
  const unlistedCount =
    result?.scammers?.filter(s => s.selected && identifierHint(s.dataPoints) !== null).length || 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Sparkles className="h-5 w-5 text-primary" />
        <span className="font-medium">{tr("Tell My Story", "Cerita Saya")}</span>
        <Badge variant="secondary" className="text-xs">{tr("AI-Powered", "Guna AI")}</Badge>
      </div>

      <p className="text-sm text-muted-foreground">
        {tr("Paste the chat, message, or just write what happened in your own words. AI will read it and pull out the important details for you — even if there are multiple scammers.", "Tampal chat atau mesej, atau tulis sahaja apa yang berlaku. AI akan membacanya dan mencari maklumat penting untuk anda, walaupun ada lebih daripada seorang scammer.")}
      </p>

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={tr(
          `Tell us what happened...

Single scammer example:
'I saw a One Piece card listing on Carousell from user @cardmaster. He asked me to pay RM800 to Maybank account 1234567890. After I transferred, he blocked me.'

Or paste a list of scammers:
'Melvin Chan - Telegram @melvin12 - Fake TCG listings
Nicky Chau - Facebook - Never delivers Pokemon cards
Yee Rong - Carousell - Labubu scam'`,
          `Ceritakan apa yang berlaku...

Contoh seorang scammer:
'Saya nampak kad One Piece dijual di Carousell oleh @cardmaster. Dia minta saya bayar RM800 ke akaun Maybank 1234567890. Selepas saya transfer, dia block saya.'

Atau tampal senarai scammer:
'Melvin Chan - Telegram @melvin12 - Jual kad TCG palsu
Nicky Chau - Facebook - Tak pernah hantar kad Pokemon
Yee Rong - Carousell - Scam Labubu'`
        )}
        rows={8}
        className="font-mono text-sm"
      />

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Button
        type="button"
        onClick={handleAnalyze}
        disabled={isAnalyzing || !text.trim()}
        className="w-full"
      >
        {isAnalyzing ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            {tr("Reading your story...", "Sedang membaca cerita anda...")}
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4 mr-2" />
            {tr("Read My Story", "Baca Cerita Saya")}
          </>
        )}
      </Button>

      {/* Analysis Results */}
      {showResults && result && (
        <div className="border rounded-lg p-4 space-y-4 bg-muted/30">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-500" />
              <span className="font-medium">{tr("Done! Here's what we found", "Siap! Ini yang kami jumpa")}</span>
            </div>
            {result.isMultiple && (
              <Badge className="bg-blue-100 text-blue-800">
                <Users className="h-3 w-3 mr-1" />
                {result.scammers.length} {tr("Scammers Found", "Scammer Dijumpai")}
              </Badge>
            )}
          </div>

          {/* Multiple Scammers View */}
          {result.isMultiple ? (
            <div className="space-y-3">
              <Alert className="bg-blue-50 border-blue-200">
                <Users className="h-4 w-4 text-blue-600" />
                <AlertDescription className="text-blue-800">
                  {tr("We found", "Kami jumpa")}{" "}
                  <strong>
                    {result.scammers.length} {tr("different scammers", "scammer berlainan")}
                  </strong>{" "}
                  {tr("in what you wrote. Tick the ones you want to report.", "dalam apa yang anda tulis. Tandakan yang anda mahu laporkan.")}
                </AlertDescription>
              </Alert>

              {/* Scammer Cards */}
              {result.scammers.map((scammer) => (
                <div
                  key={scammer.id}
                  className={`border rounded-lg overflow-hidden transition-all ${
                    scammer.selected ? "border-primary bg-primary/5" : "border-muted bg-background"
                  }`}
                >
                  {/* Scammer Header */}
                  <div
                    className="flex items-center justify-between p-3 cursor-pointer hover:bg-muted/50"
                    onClick={() => setExpandedScammer(expandedScammer === scammer.id ? null : scammer.id)}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={scammer.selected}
                        onChange={(e) => {
                          e.stopPropagation();
                          toggleScammerSelection(scammer.id);
                        }}
                        className="h-4 w-4 rounded border-gray-300"
                      />
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{scammer.primaryIdentifier}</span>
                      <Badge variant="outline" className="text-xs">
                        {scammer.dataPoints.length} {tr(scammer.dataPoints.length === 1 ? "contact detail" : "contact details", "maklumat")}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      {scammer.scamType && (
                        <Badge variant="secondary" className="text-xs">
                          {scamTypeShortLabel(scammer.scamType, lang)}
                        </Badge>
                      )}
                      {expandedScammer === scammer.id ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {expandedScammer === scammer.id && (
                    <div className="p-3 border-t bg-background space-y-3">
                      {/* Summary */}
                      {scammer.summary && (
                        <p className="text-sm text-muted-foreground">{scammer.summary}</p>
                      )}

                      {/* Platform & Scam Type */}
                      <div className="flex flex-wrap gap-2">
                        {scammer.platform && (
                          <Badge variant="outline">Platform: {platformLabel(scammer.platform, lang)}</Badge>
                        )}
                        {scammer.scamType && (
                          <Badge variant="outline">
                            {scamTypeLabel(scammer.scamType, lang)}
                            <span className={`ml-1 text-xs px-1 rounded ${getConfidenceColor(scammer.scamTypeConfidence)}`}>
                              {scammer.scamTypeConfidence}%
                            </span>
                          </Badge>
                        )}
                        {scammer.amountLost && (
                          <Badge variant="destructive">
                            {tr("Lost:", "Rugi:")} {scammer.currency} {scammer.amountLost.toLocaleString()}
                          </Badge>
                        )}
                      </div>

                      {/* Data Points */}
                      <div className="space-y-1">
                        {scammer.dataPoints.map((point, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between p-2 bg-muted/50 rounded text-sm"
                          >
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary" className="text-xs">
                                {dataPointLabel(point.type, lang)}
                              </Badge>
                              <span className="font-mono">{point.value}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className={`text-xs px-1.5 py-0.5 rounded ${getConfidenceColor(point.confidence)}`}>
                                {point.confidence}%
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeDataPoint(scammer.id, index);
                                }}
                                className="text-muted-foreground hover:text-destructive ml-1"
                                aria-label={tr("Remove", "Buang")}
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {unlistedCount > 0 && (
                <p className="text-sm text-muted-foreground">
                  {unlistedCount === 1
                    ? tr(
                        "1 of these has no phone number, bank account or email, so it will not be on the most-reported list.",
                        "1 daripadanya tiada nombor telefon, akaun bank atau e-mel, jadi ia tidak akan masuk senarai paling banyak dilaporkan."
                      )
                    : tr(
                        `${unlistedCount} of these have no phone number, bank account or email, so they will not be on the most-reported list.`,
                        `${unlistedCount} daripadanya tiada nombor telefon, akaun bank atau e-mel, jadi ia tidak akan masuk senarai paling banyak dilaporkan.`
                      )}
                </p>
              )}

              {/* Batch Actions */}
              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <Button
                  type="button"
                  onClick={handleBatchConfirm}
                  className="flex-1"
                  disabled={selectedCount === 0}
                >
                  <CheckCircle className="h-4 w-4 mr-2" />
                  {selectedCount > 0
                    ? tr(
                        `Report These ${selectedCount} Scammer${selectedCount !== 1 ? "s" : ""}`,
                        `Lapor ${selectedCount} Scammer Ini`
                      )
                    : tr("Report Selected Scammers", "Lapor Scammer Dipilih")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSingleConfirm}
                >
                  {tr("Edit Before Reporting", "Ubah Sebelum Lapor")}
                </Button>
              </div>
            </div>
          ) : (
            /* Single Scammer View (Legacy) */
            <div className="space-y-4">
              {result.scammers?.[0] && (
                <>
                  {/* Summary */}
                  {result.scammers[0].summary && (
                    <div className="p-3 bg-background rounded-md border">
                      <div className="flex items-center gap-2 mb-2 text-sm font-medium">
                        <MessageSquare className="h-4 w-4" />
                        {tr("AI Summary", "Ringkasan AI")}
                      </div>
                      <p className="text-sm text-muted-foreground">{result.scammers[0].summary}</p>
                    </div>
                  )}

                  {/* Detected Scam Type & Platform */}
                  <div className="flex flex-wrap gap-2">
                    {result.scammers[0].scamType && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">{tr("Scam Type:", "Jenis scam:")}</span>
                        <Badge variant="outline">
                          {scamTypeLabel(result.scammers[0].scamType, lang)}
                        </Badge>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${getConfidenceColor(result.scammers[0].scamTypeConfidence)}`}>
                          {result.scammers[0].scamTypeConfidence}%
                        </span>
                      </div>
                    )}
                    {result.scammers[0].platform && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">Platform:</span>
                        <Badge variant="secondary">{platformLabel(result.scammers[0].platform, lang)}</Badge>
                      </div>
                    )}
                    {result.scammers[0].amountLost && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">{tr("Amount Lost:", "Jumlah rugi:")}</span>
                        <Badge variant="destructive">
                          {result.scammers[0].currency} {result.scammers[0].amountLost.toLocaleString()}
                        </Badge>
                      </div>
                    )}
                  </div>

                  {/* Data Points */}
                  {result.scammers[0].dataPoints.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2">
                        {tr("Contact details found", "Maklumat dijumpai")} ({result.scammers[0].dataPoints.length}):
                      </p>
                      <div className="space-y-2">
                        {result.scammers[0].dataPoints.map((point, index) => (
                          <div
                            key={index}
                            className="flex items-center justify-between p-3 bg-background rounded-md border"
                          >
                            <div className="flex items-center gap-3">
                              <Badge variant="secondary" className="text-xs">
                                {dataPointLabel(point.type, lang)}
                              </Badge>
                              <span className="font-mono text-sm">{point.value}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`text-xs px-2 py-0.5 rounded ${getConfidenceColor(point.confidence)}`}>
                                {point.confidence}%
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeDataPoint(result.scammers[0].id, index)}
                                className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                                aria-label={tr("Remove", "Buang")}
                              >
                                ×
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Single Actions */}
              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <Button type="button" onClick={handleSingleConfirm} className="flex-1">
                  <CheckCircle className="h-4 w-4 mr-2" />
                  {tr("Report This Scammer", "Lapor Scammer Ini")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSingleConfirm}
                >
                  {tr("Edit Before Reporting", "Ubah Sebelum Lapor")}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
