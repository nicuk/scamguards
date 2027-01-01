import { Metadata } from "next";
import { HeroSection } from "@/components/home/hero-section";
import { MalaysiaStatsStrip } from "@/components/home/malaysia-stats-strip";
import { RecentReportsFeed } from "@/components/home/recent-reports-feed";
import { MostReportedTop10 } from "@/components/home/most-reported-top10";
import { HowItWorksSection } from "@/components/home/how-it-works-section";
import { FounderStorySection } from "@/components/home/founder-story-section";
import { ScamTypesSection } from "@/components/home/scam-types-section";
import { GuidesSection } from "@/components/home/guides-section";
import { TrustSection } from "@/components/home/trust-section";
import { SponsoredProjectsSection } from "@/components/home/sponsored-projects-section";
import { CtaSection } from "@/components/home/cta-section";
import { PlatformStats } from "@/components/stats/platform-stats";
import { PAGE_SEO, SITE_URL, generatePageGraphSchema, generateFAQSchema } from "@/lib/seo-config";
import { jsonLdScript } from "@/lib/json-ld";

// Sponsor bids and click counts refresh on this cadence.
export const revalidate = 300;

export const metadata: Metadata = {
  title: PAGE_SEO.home.title,
  description: PAGE_SEO.home.description,
  keywords: PAGE_SEO.home.keywords,
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    title: PAGE_SEO.home.title,
    description: PAGE_SEO.home.description,
    url: SITE_URL,
    type: "website",
  },
  twitter: {
    title: PAGE_SEO.home.title,
    description: PAGE_SEO.home.description,
  },
};

const homeFAQs = [
  {
    question: "How does the ScamGuards scam checker work?",
    answer:
      "Paste a phone number, email or bank account into ScamGuards. We search the reports people have sent in, plus entries copied from public lists and published warnings, and show you how many reports there are, how many separate sources they came from and the type of scam. If nothing is found, it only means nobody has reported it here yet, not that it is safe. AI is only used to pick out the numbers and accounts when you paste a whole message.",
  },
  {
    question: "Is ScamGuards free?",
    answer:
      "Yes. Checking and reporting are free, with no sign-up and no credit card. The site is supported by labelled sponsor slots and donations.",
  },
  {
    question: "How do I check if someone is a scammer in Malaysia?",
    answer:
      "Copy the phone number, email, bank account, or social media from the suspicious person. Paste it into ScamGuards' search box. Click 'Check Now' and you will see any reports about it. Check PDRM's Semak Mule as well, because it covers cases reported to the police.",
  },
  {
    question: "How do I report a scammer?",
    answer:
      "Click 'Report Scam', paste or type the scammer's details (phone, email, bank account), select the scam type, and submit. You can also paste your whole story and AI will pick out the details for you to check before you send it.",
  },
  {
    question: "What types of scams can I check or report on ScamGuards?",
    answer:
      "Any scam where you have a phone number, bank account or email. Reports cover Macau scams, love scams, trading card scams (Pokemon, One Piece), gold and silver scams, Shopee and Carousell sellers, job scams, loan scams and more.",
  },
  {
    question: "How much money do Malaysians lose to scams?",
    answer:
      "Malaysians lost RM2.97 billion to online scams in 2025, up 89% from RM1.57 billion in 2024, according to a Home Ministry reply to Parliament in November 2026. Police recorded 66,204 cases in 2025. Fake investment schemes cause the biggest losses, while phone scams (telecommunications fraud, including Macau scams) are the most common by number of cases.",
  },
  {
    question: "Can I get my money back after being scammed?",
    answer:
      "Act as fast as you can. Call your bank's fraud hotline immediately to request a fund recall, and call the National Scam Response Centre (NSRC) on 997 as soon as possible; the line is open daily, 24 hours. File a police report at your nearest balai polis. The faster you act, the higher the chance the receiving bank can freeze the scammer's account before the money is withdrawn. Recovery is never guaranteed.",
  },
  {
    question: "Is it safe to buy from WhatsApp groups in Malaysia?",
    answer:
      "Not without verification. Most WhatsApp groups have no real seller verification process, even if admins claim they 'filter scammers.' Always check the seller's phone number or bank account on ScamGuards before transferring money. Use COD or platform-protected payment whenever possible.",
  },
];

function HomeJsonLd() {
  const faqSchema = generateFAQSchema(homeFAQs);
  const pageGraph = generatePageGraphSchema(
    SITE_URL,
    PAGE_SEO.home.title,
    PAGE_SEO.home.description,
    [faqSchema],
    ["h1", "#how-it-works"]
  );
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: jsonLdScript(pageGraph) }}
    />
  );
}

export default function HomePage() {
  return (
    <>
      <HomeJsonLd />
      <div className="flex flex-col">
        <HeroSection />

        <SponsoredProjectsSection />

        <MalaysiaStatsStrip />

        <section className="py-12 bg-background border-b">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <PlatformStats />
            </div>
          </div>
        </section>

        <RecentReportsFeed />

        <MostReportedTop10 />

        <HowItWorksSection />

        <FounderStorySection />

        <ScamTypesSection />

        <GuidesSection />

        <TrustSection />

        <CtaSection />
      </div>
    </>
  );
}
