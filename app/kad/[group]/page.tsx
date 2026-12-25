import type { Metadata } from "next";
import { SubmitForm } from "@/components/submit/submit-form";
import { CARD_GROUP_IDS } from "@/lib/card-groups";
import { SHARE_IMAGES, SITE_URL } from "@/lib/seo-config";

// Only the numbers in lib/card-groups.ts exist; anything else is a 404
export const dynamicParams = false;

export function generateStaticParams() {
  return CARD_GROUP_IDS.map((group) => ({ group }));
}

const TITLE = "Kena Tipu Beli Kad? Report the Seller | ScamGuards";
const DESCRIPTION =
  "Scammed buying One Piece or Pokemon cards? Report the seller's phone number or bank account, so the next buyer is warned. Percuma, tanpa daftar.";

export function generateMetadata({ params }: { params: { group: string } }): Metadata {
  return {
    title: { absolute: TITLE },
    description: DESCRIPTION,
    // The same form as /submit, for people who were sent the link
    robots: { index: false, follow: true },
    alternates: { canonical: `${SITE_URL}/kad/${params.group}` },
    openGraph: {
      images: SHARE_IMAGES,
      title: TITLE,
      description: DESCRIPTION,
      url: `${SITE_URL}/kad/${params.group}`,
      type: "website",
    },
    twitter: { title: TITLE, description: DESCRIPTION },
  };
}

export default function CardGroupReportPage() {
  return <SubmitForm cardGroup />;
}
