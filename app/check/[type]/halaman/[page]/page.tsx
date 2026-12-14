import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseIndexPageNumber } from "@/lib/check-path-guard";
import { TypeIndexView, typeIndexMetadata } from "@/app/check/_components/type-index-view";

// Page 2 onwards of an index, rendered on first request and cached for at
// most 5 minutes (pinned by lib/__tests__/check-page-routes.test.ts).
// middleware.ts answers 404 for a page number that is not 2-9999.
export const revalidate = 300;

interface Params {
  type: string;
  page: string;
}

const pageNumber = parseIndexPageNumber;

export function generateStaticParams(): Params[] {
  return [];
}

export function generateMetadata({ params }: { params: Params }): Promise<Metadata> | Metadata {
  const n = pageNumber(params.page);
  if (n === null) return { robots: { index: false, follow: false } };
  return typeIndexMetadata(params.type, n);
}

export default function CheckTypeIndexPageN({ params }: { params: Params }) {
  const n = pageNumber(params.page);
  if (n === null) notFound();
  return <TypeIndexView type={params.type} pageNumber={n} />;
}
