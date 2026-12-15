import { SitePageView, sitePageMetadata } from "@/app/(info)/_components/site-page-view";

export const metadata = sitePageMetadata("privacy");

export default function PrivacyPage() {
  return <SitePageView slug="privacy" />;
}
