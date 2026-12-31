import { EnglishOnlyNote } from "@/components/i18n/t";
import { Metadata } from "next";
import { AlertTriangle, Shield, FileText, Mail } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PAGE_SEO, SITE_URL, generateBreadcrumbSchema, SHARE_IMAGES } from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";

export const metadata: Metadata = {
  title: PAGE_SEO.disclaimer.title,
  description: PAGE_SEO.disclaimer.description,
  keywords: PAGE_SEO.disclaimer.keywords,
  alternates: {
    canonical: `${SITE_URL}/disclaimer`,
  },
  openGraph: {
    images: SHARE_IMAGES,
    title: PAGE_SEO.disclaimer.title,
    description: PAGE_SEO.disclaimer.description,
    url: `${SITE_URL}/disclaimer`,
  },
};

function BreadcrumbJsonLd() {
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Legal Disclaimer", url: `${SITE_URL}/disclaimer` },
  ]);
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbSchema) }}
    />
  );
}

export default function DisclaimerPage() {
  return (
    <>
      <BreadcrumbJsonLd />
      <div className="container mx-auto px-4 py-12">
      <div className="max-w-3xl mx-auto" lang="en-MY">
        <EnglishOnlyNote />
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <FileText className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold mb-4">Legal Disclaimer</h1>
          <p className="text-muted-foreground">
            Please read this disclaimer carefully before using ScamGuards
          </p>
        </div>

        <div className="space-y-8">
          {/* Main Disclaimer */}
          <Card>
            <CardHeader>
              <CardTitle as="h2" className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-warning" />
                Important Notice
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-muted-foreground">
              <p>
                ScamGuards is a community-driven platform that aggregates
                user-submitted reports about suspected scam activity. The
                information provided through this service is for informational
                purposes only and should not be treated as definitive proof of
                fraud or criminal activity.
              </p>
              <p>
                <strong>ScamGuards does not:</strong>
              </p>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li>Verify the accuracy of user-submitted reports</li>
                <li>Confirm or deny that any individual or entity is engaged in fraud</li>
                <li>Replace official law enforcement or financial institution verification</li>
                <li>Guarantee the safety of any transaction</li>
              </ul>
              <p>
                Results showing &quot;suspicious&quot; activity indicate that matching
                reports exist in our database, not that fraud has been proven.
                Results showing &quot;clear&quot; or &quot;no known information&quot; do not
                guarantee safety.
              </p>
            </CardContent>
          </Card>

          {/* User-Submitted Data */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">User-Submitted Data</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-muted-foreground">
              <p>
                Reports on ScamGuards are submitted by users, apart from entries{" "}
                <a href="/about#sources" className="text-primary hover:underline">
                  copied from public lists and published warnings
                </a>
                . By submitting a report, you confirm that:
              </p>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li>The information provided is accurate to the best of your knowledge</li>
                <li>You have a genuine belief that scam activity occurred</li>
                <li>You understand that false reports may harm innocent parties</li>
                <li>You accept responsibility for the accuracy of your submission</li>
              </ul>
              <p>
                ScamGuards reserves the right to remove or modify reports that
                appear to be false, malicious, or in violation of our terms.
              </p>
            </CardContent>
          </Card>

          {/* Privacy: the policy has its own page; the id keeps old links working */}
          <Card id="privacy">
            <CardHeader>
              <CardTitle as="h2" className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Privacy
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground">
              <p>
                What we collect, what becomes public and who processes it is in the{" "}
                <a href="/privacy" className="text-primary hover:underline">
                  privacy policy
                </a>
                .
              </p>
            </CardContent>
          </Card>

          {/* Dispute & Takedown */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Dispute & Takedown Requests</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-muted-foreground">
              <p>
                If you believe you have been incorrectly reported on ScamGuards,
                you can submit a dispute through our{" "}
                <a href="/dispute" className="text-primary hover:underline">
                  dispute form
                </a>
                .
              </p>
              <p>When submitting a dispute, please provide:</p>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li>The specific information you are disputing</li>
                <li>Your reason for believing the report is incorrect</li>
                <li>Any evidence supporting your claim</li>
                <li>A valid email address for communication</li>
              </ul>
              <p>
                We will review all disputes and may remove or modify reports
                that are found to be inaccurate or malicious.
              </p>
            </CardContent>
          </Card>

          {/* Limitation of Liability */}
          <Card>
            <CardHeader>
              <CardTitle as="h2">Limitation of Liability</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-muted-foreground">
              <p>
                To the fullest extent permitted by law, ScamGuards and its
                operators shall not be liable for:
              </p>
              <ul className="list-disc list-inside space-y-1 ml-4">
                <li>Any decisions made based on information from this service</li>
                <li>Financial losses resulting from reliance on our assessments</li>
                <li>Damages arising from inaccurate or incomplete data</li>
                <li>Any harm caused by user-submitted reports</li>
              </ul>
              <p>
                Users are advised to verify all information through official
                channels before making important decisions.
              </p>
            </CardContent>
          </Card>

          {/* Contact */}
          <Card>
            <CardHeader>
              <CardTitle as="h2" className="flex items-center gap-2">
                <Mail className="h-5 w-5" />
                Contact Us
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground">
              <p>
                To challenge a report, use the{" "}
                <a href="/dispute" className="text-primary hover:underline">
                  dispute form
                </a>
                . For anything else, see the{" "}
                <a href="/contact" className="text-primary hover:underline">
                  contact page
                </a>
                .
              </p>
            </CardContent>
          </Card>

          {/* The date this text last changed, not today's date */}
          <p className="text-sm text-muted-foreground text-center">
            Last updated: 15 December 2026
          </p>
        </div>
      </div>
    </div>
    </>
  );
}
