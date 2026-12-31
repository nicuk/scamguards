"use client";

import { useState } from "react";
import { AlertCircle, Loader2, CheckCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  MAX_DISPUTED_INFO_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_REASON_LENGTH,
} from "@/lib/dispute";
import { errorMessage } from "@/lib/error-messages";
import { useLanguage } from "@/lib/language-context";

export default function DisputePage() {
  const { lang, tr } = useLanguage();
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [disputedInfo, setDisputedInfo] = useState("");
  const [reason, setReason] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (!disputedInfo.trim()) {
      setError(tr("Please specify what information you are disputing", "Sila nyatakan maklumat yang anda pertikaikan"));
      return;
    }
    if (!reason.trim()) {
      setError(tr("Please provide a reason for your dispute", "Sila beri sebab pertikaian anda"));
      return;
    }
    if (!contactEmail.trim() || !contactEmail.includes("@")) {
      setError(tr("Please provide a valid email address", "Sila masukkan alamat e-mel yang sah"));
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/dispute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          disputedInfo,
          reason,
          contactEmail,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to submit dispute");
      }

      setIsSubmitted(true);
    } catch (err) {
      setError(
        errorMessage(err instanceof Error ? err.message : "Failed to submit dispute", lang)
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-success/10 mb-6">
            <CheckCircle className="h-10 w-10 text-success" />
          </div>
          <h1 className="text-3xl font-bold mb-4">{tr("Dispute Submitted", "Pertikaian Dihantar")}</h1>
          <p className="text-muted-foreground mb-8">
            {tr("Thank you for bringing this to our attention. We will review your dispute and may contact you at the email address provided if we need additional information.", "Terima kasih kerana memaklumkan kepada kami. Kami akan menyemak pertikaian anda dan mungkin menghubungi anda melalui e-mel yang diberikan jika kami perlukan maklumat tambahan.")}
          </p>
          <Button asChild>
            <a href="/">{tr("Return Home", "Kembali ke Halaman Utama")}</a>
          </Button>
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
            <AlertCircle className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold mb-2">{tr("Dispute a Report", "Pertikaikan Laporan")}</h1>
          <p className="text-muted-foreground">
            {tr("If you believe you have been incorrectly reported, submit a dispute here", "Jika anda rasa anda dilaporkan dengan salah, hantar pertikaian di sini")}
          </p>
        </div>

        {/* Info */}
        <Alert className="mb-6">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{tr("How Disputes Work", "Cara Pertikaian Berfungsi")}</AlertTitle>
          <AlertDescription>
            {tr(
              'We take disputes seriously. A moderator reviews every dispute. If the moderator upholds it, the report is marked "disputed" and that is shown in search results. Submitting a dispute does not change a report by itself.',
              'Kami memandang serius setiap pertikaian. Moderator menyemak semuanya. Jika moderator menerimanya, laporan itu ditandakan "dipertikaikan" dan ini ditunjukkan dalam hasil carian. Menghantar pertikaian tidak mengubah laporan dengan sendirinya.'
            )}
          </AlertDescription>
        </Alert>

        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle as="h2">{tr("Dispute Details", "Butiran Pertikaian")}</CardTitle>
            <CardDescription>
              {tr("Please provide as much detail as possible to help us review your dispute.", "Sila beri sebanyak mungkin maklumat untuk membantu kami menyemak pertikaian anda.")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Disputed Information */}
              <div className="space-y-2">
                <Label htmlFor="disputedInfo">
                  {tr("Information Being Disputed", "Maklumat Yang Dipertikaikan")}{" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="disputedInfo"
                  value={disputedInfo}
                  onChange={(e) => setDisputedInfo(e.target.value)}
                  maxLength={MAX_DISPUTED_INFO_LENGTH}
                  placeholder={tr("e.g., Phone number 012-345 6789", "cth. Nombor telefon 012-345 6789")}
                />
                <p className="text-xs text-muted-foreground">
                  {tr("Enter the specific data point (phone, email, etc.) that you believe was incorrectly reported.", "Isi maklumat (telefon, e-mel dan sebagainya) yang anda rasa dilaporkan dengan salah.")}
                </p>
              </div>

              {/* Reason */}
              <div className="space-y-2">
                <Label htmlFor="reason">
                  {tr("Reason for Dispute", "Sebab Pertikaian")} <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={MAX_REASON_LENGTH}
                  placeholder={tr("Please explain why you believe this report is incorrect...", "Sila terangkan kenapa anda rasa laporan ini salah...")}
                  rows={5}
                />
              </div>

              {/* Contact Email */}
              <div className="space-y-2">
                <Label htmlFor="contactEmail">
                  {tr("Contact Email", "E-mel untuk Dihubungi")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="contactEmail"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  maxLength={MAX_EMAIL_LENGTH}
                  placeholder="your.email@example.com"
                />
                <p className="text-xs text-muted-foreground">
                  {tr("We may contact you if we need additional information to process your dispute.", "Kami mungkin menghubungi anda jika kami perlukan maklumat tambahan.")}
                </p>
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
                    <Send className="h-4 w-4 mr-2" />
                    {tr("Submit Dispute", "Hantar Pertikaian")}
                  </>
                )}
              </Button>

              <p className="text-xs text-muted-foreground text-center">
                {tr("By submitting, you confirm that the information provided is accurate and that you have a legitimate reason for this dispute.", "Dengan menghantar borang ini, anda mengesahkan maklumat yang diberikan adalah tepat dan anda mempunyai sebab yang munasabah.")}
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
