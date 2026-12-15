import { SitePageView, sitePageMetadata } from "@/app/(info)/_components/site-page-view";

export const metadata = sitePageMetadata("about");

export default function AboutPage() {
  return <SitePageView slug="about" />;
}
