import type { ScamType } from "@/lib/constants";

/**
 * Short scam-type names for compact lists (recent reports strip, most-reported
 * list, trends). The long form for forms is SCAM_TYPES in lib/constants.ts.
 */
export const SCAM_TYPE_SHORT: Record<ScamType, { en: string; ms: string }> = {
  collectibles_scam: { en: "Collectibles scam", ms: "Penipuan koleksi" },
  precious_metals_scam: { en: "Gold/silver scam", ms: "Penipuan emas/perak" },
  ecommerce_scam: { en: "E-commerce scam", ms: "Penipuan e-dagang" },
  macau_scam: { en: "Phone scam", ms: "Macau scam" },
  love_scam: { en: "Love scam", ms: "Love scam" },
  investment_scam: { en: "Investment scam", ms: "Penipuan pelaburan" },
  parcel_scam: { en: "Parcel scam", ms: "Penipuan bungkusan" },
  job_scam: { en: "Job scam", ms: "Penipuan kerja" },
  loan_scam: { en: "Loan scam", ms: "Penipuan pinjaman" },
  mule_recruitment: { en: "Money mule", ms: "Keldai wang" },
  phishing: { en: "Phishing", ms: "Phishing" },
  other: { en: "Scam reported", ms: "Penipuan dilaporkan" },
};

/** Short label for a scam type key; unknown keys read as "other". */
export function scamTypeShortLabel(key: string | null | undefined, lang: "en" | "ms" = "en"): string {
  const entry =
    key && Object.prototype.hasOwnProperty.call(SCAM_TYPE_SHORT, key)
      ? SCAM_TYPE_SHORT[key as ScamType]
      : SCAM_TYPE_SHORT.other;
  return entry[lang];
}
