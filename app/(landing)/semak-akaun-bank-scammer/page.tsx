import { LandingView, landingMetadata } from "@/app/(landing)/_components/landing-view";

const SLUG = "semak-akaun-bank-scammer";

export const metadata = landingMetadata(SLUG);

export default function SemakAkaunBankScammerPage() {
  return <LandingView slug={SLUG} />;
}
