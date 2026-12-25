import { LandingView, landingMetadata } from "@/app/(landing)/_components/landing-view";

const SLUG = "semak-akaun-bank-scammer";

// It lists reported accounts, so it is at most 5 minutes old; a moderator's
// change clears it at once (refreshAllCheckPages).
export const revalidate = 300;

export const metadata = landingMetadata(SLUG);

export default function SemakAkaunBankScammerPage() {
  return <LandingView slug={SLUG} />;
}
