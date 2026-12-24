import { LandingView, landingMetadata } from "@/app/(landing)/_components/landing-view";

const SLUG = "semak-mule-vs-scamguards";

export const metadata = landingMetadata(SLUG);

export default function SemakMuleVsScamguardsPage() {
  return <LandingView slug={SLUG} />;
}
