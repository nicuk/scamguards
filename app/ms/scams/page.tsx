import { GuidesIndexView, guidesIndexMetadata } from "@/components/guides/guides-index-view";

export const metadata = guidesIndexMetadata("ms");

export default function MalayGuidesIndexPage() {
  return <GuidesIndexView lang="ms" />;
}
