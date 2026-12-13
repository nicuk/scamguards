import type { Metadata } from "next";
import { CHECK_TYPES } from "@/lib/utils/check-url";
import { TypeIndexView, typeIndexMetadata } from "@/app/check/_components/type-index-view";

// Only /check/phone, /check/account and /check/email exist; middleware.ts
// answers 404 for any other type before this renders. At most 5 minutes old;
// pinned by lib/__tests__/check-page-routes.test.ts.
export const revalidate = 300;

export function generateStaticParams() {
  return CHECK_TYPES.map((type) => ({ type }));
}

export function generateMetadata({ params }: { params: { type: string } }): Promise<Metadata> {
  return typeIndexMetadata(params.type, 1);
}

export default function CheckTypeIndexPage({ params }: { params: { type: string } }) {
  return <TypeIndexView type={params.type} pageNumber={1} />;
}
