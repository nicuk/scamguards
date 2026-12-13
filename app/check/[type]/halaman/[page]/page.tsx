import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TypeIndexView, typeIndexMetadata } from "@/app/check/_components/type-index-view";

// Page 2 onwards of an index, rendered on first request and cached.
export const revalidate = 3600;

interface Params {
  type: string;
  page: string;
}

function pageNumber(raw: string): number | null {
  // Only plain numbers from 2 up: page 1 lives at /check/<type>
  if (!/^[1-9]\d{0,3}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 2 ? n : null;
}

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
