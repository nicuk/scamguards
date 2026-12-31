import { GuidesIndexView, guidesIndexMetadata } from "@/components/guides/guides-index-view";

export const metadata = guidesIndexMetadata("en");

export default function ScamsIndexPage() {
  return <GuidesIndexView lang="en" />;
}
