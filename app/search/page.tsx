import { Suspense } from "react";
import { Metadata } from "next";
import { SearchForm } from "@/components/search/search-form";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import { Shield, Loader2 } from "lucide-react";
import { PAGE_SEO, SITE_URL, generateBreadcrumbSchema, SHARE_IMAGES } from "@/lib/seo-config";
import { T } from "@/components/i18n/t";
import { jsonLdScript } from "@/lib/json-ld";

export const metadata: Metadata = {
  title: PAGE_SEO.search.title,
  description: PAGE_SEO.search.description,
  keywords: PAGE_SEO.search.keywords,
  alternates: {
    canonical: `${SITE_URL}/search`,
  },
  openGraph: {
    images: SHARE_IMAGES,
    title: PAGE_SEO.search.title,
    description: PAGE_SEO.search.description,
    url: `${SITE_URL}/search`,
    type: "website",
  },
  twitter: {
    title: PAGE_SEO.search.title,
    description: PAGE_SEO.search.description,
  },
};

function BreadcrumbJsonLd() {
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Check Scammer", url: `${SITE_URL}/search` },
  ]);
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScript(breadcrumbSchema) }}
    />
  );
}

export default function SearchPage() {
  return (
    <>
      <BreadcrumbJsonLd />
      <div className="container mx-auto px-4 py-12">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 mb-4">
            <Shield className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-bold mb-2">
            <T en="Is This Person a Scammer?" ms="Adakah Dia Scammer?" />{" "}
            <span className="mt-2 block text-lg font-semibold text-foreground/80 md:text-xl">
              <T en="Check a phone number, email or bank account in Malaysia" ms="Semak nombor telefon, e-mel atau akaun bank di Malaysia" />
            </span>
          </h1>
          <p className="text-muted-foreground">
            <T en="Paste what they sent you and see if anyone has already reported it." ms="Tampal apa yang mereka hantar kepada anda dan lihat jika ada orang yang sudah melaporkannya." />
          </p>
        </div>

        {/* Search Form */}
        <Suspense fallback={<div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
          <SearchForm />
        </Suspense>

        <SponsoredProjectsSection placement="inline" className="mt-10" />
      </div>
    </div>
    </>
  );
}
