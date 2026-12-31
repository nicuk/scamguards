import type { Language } from "@/lib/i18n";
import {
  COUNTRIES,
  DATA_POINT_TYPES,
  PLATFORMS,
  SCAM_TYPES,
  type Country,
  type DataPointType,
  type ScamType,
} from "@/lib/constants";

/**
 * What a visitor reads for the values in lib/constants.ts. The values stored
 * and sent to the server are the same in both languages.
 */
const SCAM_TYPES_MS: Record<ScamType, string> = {
  collectibles_scam: "Scam koleksi (kad TCG/figura/One Piece/Pokemon)",
  precious_metals_scam: "Scam emas/perak/logam berharga",
  ecommerce_scam: "Scam beli barang online",
  macau_scam: "Macau scam (menyamar melalui telefon)",
  love_scam: "Love scam",
  investment_scam: "Scam pelaburan (forex/kripto)",
  parcel_scam: "Scam bungkusan/penghantaran",
  job_scam: "Scam kerja",
  loan_scam: "Scam pinjaman",
  mule_recruitment: "Mencari keldai akaun",
  phishing: "Phishing/laman web palsu",
  other: "Lain-lain",
};

const DATA_POINT_TYPES_MS: Record<DataPointType, string> = {
  phone: "Nombor telefon",
  email: "Alamat e-mel",
  bank_account: "Akaun bank",
  whatsapp: "Nombor WhatsApp",
  telegram: "Username Telegram",
  ewallet: "Akaun e-wallet",
  social_media: "Profil media sosial",
  website: "Laman web/URL",
  crypto_wallet: "Wallet kripto",
  name: "Nama/nama samaran",
  company: "Nama syarikat",
};

const COUNTRIES_MS: Record<Country, string> = {
  MY: "Malaysia",
  SG: "Singapura",
  ID: "Indonesia",
  BN: "Brunei",
  PH: "Filipina",
  TH: "Thailand",
  OTHER: "Lain-lain",
};

const PLATFORMS_MS: Partial<Record<(typeof PLATFORMS)[number], string>> = {
  "Phone Call": "Panggilan telefon",
  Email: "E-mel",
  Website: "Laman web",
  Other: "Lain-lain",
};

function look(en: Record<string, string>, ms: Record<string, string | undefined>, key: string, lang: Language): string {
  const own = (table: Record<string, string | undefined>) =>
    Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
  return (lang === "ms" ? own(ms) : undefined) ?? own(en) ?? key;
}

export const scamTypeLabel = (key: string, lang: Language) => look(SCAM_TYPES, SCAM_TYPES_MS, key, lang);
export const dataPointLabel = (key: string, lang: Language) => look(DATA_POINT_TYPES, DATA_POINT_TYPES_MS, key, lang);
export const countryLabel = (key: string, lang: Language) => look(COUNTRIES, COUNTRIES_MS, key, lang);
export const platformLabel = (name: string, lang: Language) => look({}, PLATFORMS_MS, name, lang);
