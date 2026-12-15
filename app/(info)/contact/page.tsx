import { SitePageView, sitePageMetadata } from "@/app/(info)/_components/site-page-view";

export const metadata = sitePageMetadata("contact");

export default function ContactPage() {
  return <SitePageView slug="contact" />;
}
