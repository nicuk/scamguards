"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/lib/language-context";

/** One piece of text in the language being shown. Works inside server components. */
export function T({ en, ms }: { en: ReactNode; ms: ReactNode }) {
  const { lang } = useLanguage();
  return <>{lang === "ms" ? ms : en}</>;
}

/** Above a page that exists in English only, for visitors reading in Malay. */
export function EnglishOnlyNote() {
  const { lang } = useLanguage();
  if (lang !== "ms") return null;
  return (
    <p lang="ms-MY" className="mb-8 rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
      Halaman ini hanya ada dalam bahasa Inggeris buat masa ini.
    </p>
  );
}
