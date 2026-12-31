"use client";

import { useState } from "react";
import { Sparkles, Loader2, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { DataPointType } from "@/lib/constants";
import { errorMessage } from "@/lib/error-messages";
import { dataPointLabel } from "@/lib/labels";
import { useLanguage } from "@/lib/language-context";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";

interface ExtractedPoint {
  type: DataPointType;
  value: string;
  confidence: number;
}

interface SmartPasteProps {
  onExtracted: (dataPoints: { type: DataPointType; value: string }[]) => void;
  onScamTypeDetected?: (scamType: string) => void;
}

export function SmartPaste({ onExtracted, onScamTypeDetected }: SmartPasteProps) {
  const { lang, tr } = useLanguage();
  const [text, setText] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractedPoints, setExtractedPoints] = useState<ExtractedPoint[]>([]);
  const [suggestedScamType, setSuggestedScamType] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showResults, setShowResults] = useState(false);

  const handleExtract = async () => {
    if (!text.trim()) {
      setError(tr("Please paste a message first.", "Sila tampal mesej dahulu."));
      return;
    }

    setIsExtracting(true);
    setError(null);
    setExtractedPoints([]);
    setSuggestedScamType(null);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Extraction failed");
      }

      setExtractedPoints(data.dataPoints || []);
      setSuggestedScamType(data.suggestedScamType || null);
      setShowResults(true);

      if (data.suggestedScamType && onScamTypeDetected) {
        onScamTypeDetected(data.suggestedScamType);
      }
    } catch (err) {
      setError(errorMessage(err instanceof Error ? err.message : "Failed to extract data", lang));
    } finally {
      setIsExtracting(false);
    }
  };

  const handleConfirm = () => {
    const points = extractedPoints.map((ep) => ({
      type: ep.type,
      value: ep.value,
    }));
    onExtracted(points);
    setText("");
    setExtractedPoints([]);
    setShowResults(false);
  };

  const removePoint = (index: number) => {
    setExtractedPoints((prev) => prev.filter((_, i) => i !== index));
  };

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 85) return "bg-green-100 text-green-800";
    if (confidence >= 70) return "bg-yellow-100 text-yellow-800";
    return "bg-orange-100 text-orange-800";
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-2">
        <Sparkles className="h-5 w-5 text-primary" />
        <span className="font-medium">{tr("Paste a Message", "Tampal Mesej")}</span>
        <Badge variant="secondary" className="text-xs">{tr("AI-Powered", "Guna AI")}</Badge>
      </div>

      <p className="text-sm text-muted-foreground">
        {tr("Paste any suspicious message or chat. AI will find the phone numbers, emails, and bank accounts in it — then check if they've been reported as a scammer.", "Tampal mana-mana mesej atau chat yang mencurigakan. AI akan cari nombor telefon, e-mel dan akaun bank di dalamnya, kemudian anda boleh semak sama ada ia pernah dilaporkan.")}
      </p>

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={tr(
          `Paste the suspicious message here...

Example:
'Hello, I am selling One Piece cards. Please transfer RM500 to my Maybank account 1234567890. Contact me at 012-345 6789 or email me at seller@email.com'`,
          `Tampal mesej yang mencurigakan di sini...

Contoh:
'Hai, saya jual kad One Piece. Sila transfer RM500 ke akaun Maybank saya 1234567890. WhatsApp saya di 012-345 6789 atau e-mel seller@email.com'`
        )}
        rows={6}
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
        onClick={handleExtract}
        disabled={isExtracting || !text.trim()}
        className="w-full"
      >
        {isExtracting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            {tr("Scanning your message...", "Sedang membaca mesej anda...")}
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4 mr-2" />
            {tr("Scan This Message", "Baca Mesej Ini")}
          </>
        )}
      </Button>

      {/* Results */}
      {showResults && (
        <div className="border rounded-lg p-4 space-y-4 bg-muted/30">
          <div className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-success" />
            <span className="font-medium">
              {tr(
                `Found ${extractedPoints.length} contact detail${extractedPoints.length !== 1 ? "s" : ""}`,
                `${extractedPoints.length} maklumat dijumpai`
              )}
            </span>
          </div>

          {suggestedScamType && (
            <div className="text-sm">
              <span className="text-muted-foreground">{tr("Looks like:", "Nampak seperti:")} </span>
              <Badge variant="outline">{scamTypeShortLabel(suggestedScamType, lang)}</Badge>
            </div>
          )}

          {extractedPoints.length > 0 ? (
            <>
              <div className="space-y-2">
                {extractedPoints.map((point, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-3 bg-background rounded-md border"
                  >
                    <div className="flex items-center gap-3">
                      <Badge variant="secondary" className="capitalize">
                        {dataPointLabel(point.type, lang)}
                      </Badge>
                      <span className="font-mono text-sm">{point.value}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${getConfidenceColor(
                          point.confidence
                        )}`}
                      >
                        {point.confidence}%
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removePoint(index)}
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                        aria-label={tr("Remove", "Buang")}
                      >
                        ×
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <Button type="button" onClick={handleConfirm} className="flex-1">
                  <CheckCircle className="h-4 w-4 mr-2" />
                  {tr("Search for Reports", "Semak Laporan")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowResults(false)}
                >
                  {tr("Cancel", "Batal")}
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {tr("No contact details found in that message. Try pasting more of the conversation, or type them in yourself below.", "Tiada maklumat dijumpai dalam mesej itu. Cuba tampal lebih banyak perbualan, atau isi sendiri di bawah.")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
