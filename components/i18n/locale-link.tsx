"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useLanguage } from "@/lib/language-context";
import { localizedPath } from "@/lib/page-language";

/** A link that opens the Malay version of a guide when the page is shown in Malay. */
export function LocaleLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const { lang } = useLanguage();
  return <Link href={localizedPath(href, lang)} {...props} />;
}
