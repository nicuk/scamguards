"use client";

import { Building2, UserRound } from "lucide-react";
import { useLanguage } from "@/lib/language-context";
import { AGREED_NAME_COPY, agreedNameQualifier, type AgreedName } from "@/lib/agreed-names";

/**
 * The name at least two separate reporters gave for a number, account or
 * email (lib/agreed-names.ts), under the identifier and smaller than it,
 * always with its qualifier: who gave it and that it may be fake or stolen.
 * Other agreed names are only counted, never listed. Renders nothing
 * without a name.
 */
export function AgreedNameLine({
  name,
  size = "sm",
  className = "",
}: {
  name: AgreedName | null;
  size?: "sm" | "lg";
  className?: string;
}) {
  const { lang } = useLanguage();
  if (!name) return null;
  const c = AGREED_NAME_COPY[lang];
  const Icon = name.kind === "company" ? Building2 : UserRound;
  return (
    <div className={`flex items-start gap-1.5 ${className}`}>
      <Icon
        aria-hidden="true"
        className={`flex-shrink-0 text-muted-foreground ${size === "lg" ? "mt-1 h-4 w-4" : "mt-0.5 h-3.5 w-3.5"}`}
      />
      <p className={`min-w-0 leading-snug ${size === "lg" ? "text-base" : "text-sm"}`}>
        <span className="font-medium text-foreground [overflow-wrap:anywhere]">{name.display}</span>
        {name.otherNames > 0 && (
          <span className="whitespace-nowrap text-xs text-muted-foreground"> {c.others(name.otherNames)}</span>
        )}
        <span className="mt-0.5 block text-xs text-muted-foreground">{agreedNameQualifier(name, lang)}</span>
      </p>
    </div>
  );
}
