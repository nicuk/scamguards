import { LandingView, landingMetadata } from "@/app/(landing)/_components/landing-view";

const SLUG = "nombor-tidak-dikenali";

export const metadata = landingMetadata(SLUG);

export default function NomborTidakDikenaliPage() {
  return <LandingView slug={SLUG} />;
}
