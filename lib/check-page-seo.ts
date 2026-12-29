import { copiedKind, type CopiedKind } from "@/lib/report-origin";
import { PLATFORMS, SCAM_TYPES as SCAM_TYPE_KEYS } from "@/lib/constants";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import { formatIdentifierDisplay, type CheckType } from "@/lib/utils/check-url";

/**
 * Words for a /check page, built only from that page's own data: the
 * identifier, the active reports (scam types, platforms, dates) and the
 * separate-reporter count from get_identifier_trust. Nothing here may claim a
 * report was verified: reports are user-submitted and not individually
 * verified, and the copy says so.
 */

export type Lang = "en" | "ms";

export interface CheckPageFacts {
  type: CheckType;
  canonical: string;
  totalReports: number;
  distinctSources: number;
  /** False when the trust lookup failed and distinctSources is a fallback. */
  sourcesKnown: boolean;
  /** Scam type keys from the reports, newest report first. */
  scamTypes: string[];
  /** Platform values from the reports, newest report first. */
  platforms: (string | null)[];
  firstReported: string;
  lastReported: string;
  /**
   * A moderator upheld a dispute on at least one report naming this
   * identifier (reports.is_disputed, any status). The page then says so,
   * and is not indexed.
   */
  disputeUpheld?: boolean;
  /**
   * The lists or warnings its entries were copied from (lib/report-origin.ts),
   * and whether every entry was. Such an entry is not a user report, and
   * the page must not call it one.
   */
  listSources?: string[];
  fromListsOnly?: boolean;
}

const COPIED_FROM: Record<Lang, Record<CopiedKind, string>> = {
  en: { list: "a public list", warning: "a published warning", both: "public lists and published warnings" },
  ms: { list: "senarai awam", warning: "amaran yang diterbitkan", both: "senarai awam dan amaran yang diterbitkan" },
};

/**
 * The date sentence for a page made only of copied entries. A list entry is
 * dated by when it was added here, a warning by when it was published, so a
 * page with both gets no sentence.
 */
function copiedDateSentence(facts: CheckPageFacts, lang: Lang): string {
  const first = formatMonthYear(facts.firstReported, lang);
  const kind = copiedKind(facts.listSources ?? []);
  if (kind === "both") return "";
  if (kind === "warning") return lang === "ms" ? `Amaran diterbitkan pada ${first}.` : `Warning published in ${first}.`;
  return lang === "ms" ? `Dimasukkan ke ScamGuards pada ${first}.` : `Added to ScamGuards in ${first}.`;
}

/** Where the reports came from, and that nobody verified them. */
function originSentence(facts: CheckPageFacts, lang: Lang): string {
  const lists = facts.listSources ?? [];
  if (lists.length === 0) {
    return lang === "ms"
      ? "Laporan ini dihantar oleh pengguna dan tidak disahkan satu per satu."
      : "Reports are user-submitted and not individually verified.";
  }
  const names = listJoin(lists, lang);
  const from = COPIED_FROM[lang][copiedKind(lists) ?? "list"];
  if (facts.fromListsOnly) {
    return lang === "ms"
      ? `Maklumat ini disalin daripada ${from} (${names}), bukan dihantar oleh pengguna ScamGuards, dan ScamGuards tidak mengesahkannya.`
      : `This was copied from ${from} (${names}), not sent in by a ScamGuards user, and ScamGuards has not verified it.`;
  }
  return lang === "ms"
    ? `Sebahagian laporan dihantar oleh pengguna dan sebahagian disalin daripada ${from} (${names}). Semuanya tidak disahkan satu per satu.`
    : `Some reports are user-submitted and some were copied from ${from} (${names}). None is individually verified.`;
}

const DISPUTE_UPHELD: Record<Lang, string> = {
  ms: "Moderator telah menerima pertikaian (dispute) terhadap sekurang-kurangnya satu laporan mengenai",
  en: "A moderator has upheld a dispute on at least one report about",
};

/** "A moderator has upheld a dispute on at least one report about this phone number." */
function disputeSentence(facts: CheckPageFacts, lang: Lang): string {
  return `${DISPUTE_UPHELD[lang]} ${lang === "ms" ? `${typeNoun(facts.type, "ms")} ini` : `this ${typeNoun(facts.type, "en")}`}.`;
}

const MONTHS: Record<Lang, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  ms: ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"],
};

// Malaysia is UTC+8 all year (no daylight saving).
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** "Nov 2026" / "Ogo 2026", in Malaysia time. Empty for an unreadable date. */
export function formatMonthYear(iso: string, lang: Lang): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "";
  const d = new Date(time + MYT_OFFSET_MS);
  return `${MONTHS[lang][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * A Malaysian number the way people type it: 60123456789 -> 012-345 6789,
 * 601112345678 -> 011-1234 5678, 60321234567 -> 03-2123 4567.
 */
export function localPhoneDisplay(canonical: string): string {
  if (!/^60\d+$/.test(canonical)) return canonical;
  const local = `0${canonical.slice(2)}`;
  const prefixLength = local.startsWith("01") || local.startsWith("08") ? 3 : 2;
  const prefix = local.slice(0, prefixLength);
  const rest = local.slice(prefixLength);
  if (rest.length === 7) return `${prefix}-${rest.slice(0, 3)} ${rest.slice(3)}`;
  if (rest.length === 8) return `${prefix}-${rest.slice(0, 4)} ${rest.slice(4)}`;
  return `${prefix}-${rest}`;
}

/** The identifier as shown in titles and headings. */
export function identifierHeadline(type: CheckType, canonical: string): string {
  return type === "phone"
    ? localPhoneDisplay(canonical)
    : formatIdentifierDisplay(type, canonical);
}

/**
 * Other ways people write the same identifier, so a search for any of them
 * matches text on the page. Excludes the headline form.
 */
export function identifierAlternateForms(type: CheckType, canonical: string): string[] {
  const headline = identifierHeadline(type, canonical);
  const forms =
    type === "phone"
      ? [`0${canonical.slice(2)}`, `+${canonical}`, formatIdentifierDisplay(type, canonical)]
      : type === "account"
      ? [canonical]
      : [];
  return Array.from(new Set(forms)).filter((f) => f !== headline);
}

const TYPE_NOUN: Record<CheckType, Record<Lang, string>> = {
  phone: { en: "phone number", ms: "nombor telefon" },
  account: { en: "bank account", ms: "akaun bank" },
  email: { en: "email address", ms: "alamat e-mel" },
};

export function typeNoun(type: CheckType, lang: Lang): string {
  return TYPE_NOUN[type][lang];
}

/** Known scam types in first-seen order, without "other". */
export function publicScamTypes(keys: (string | null)[]): string[] {
  const out: string[] = [];
  for (const key of keys) {
    if (!key || key === "other") continue;
    if (!Object.prototype.hasOwnProperty.call(SCAM_TYPE_KEYS, key)) continue;
    if (!out.includes(key)) out.push(key);
  }
  return out;
}

/**
 * Platforms from the reports, matched to the fixed PLATFORMS list
 * (case-insensitive) so free text typed into a report never reaches a title
 * or description. "Other" and unknown values are dropped.
 */
export function publicPlatforms(values: (string | null)[]): string[] {
  const out: string[] = [];
  for (const raw of values) {
    if (!raw) continue;
    const match = PLATFORMS.find((p) => p.toLowerCase() === raw.trim().toLowerCase());
    if (!match || match === "Other") continue;
    if (!out.includes(match)) out.push(match);
  }
  return out;
}

function listJoin(items: string[], lang: Lang): string {
  if (items.length <= 1) return items.join("");
  const and = lang === "ms" ? "dan" : "and";
  return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

/** "reported 3 times by 2 separate reporters" and its Malay twin. */
export function reportCountPhrase(facts: CheckPageFacts, lang: Lang): string {
  const { totalReports: n, distinctSources: k, sourcesKnown } = facts;
  if (facts.fromListsOnly) {
    if (lang === "ms") return n <= 1 ? "disenaraikan sekali" : `disenaraikan ${n} kali`;
    return n <= 1 ? "listed once" : `listed ${n} times`;
  }
  if (lang === "ms") {
    if (n <= 1) return "dilaporkan sekali";
    if (k >= 2) return `dilaporkan ${n} kali oleh ${k} pelapor berasingan`;
    return sourcesKnown
      ? `dilaporkan ${n} kali, belum oleh lebih daripada seorang pelapor`
      : `dilaporkan ${n} kali`;
  }
  if (n <= 1) return "reported once";
  if (k >= 2) return `reported ${n} times by ${k} separate reporters`;
  return sourcesKnown
    ? `reported ${n} times, not yet by more than one reporter`
    : `reported ${n} times`;
}

/**
 * Malay question first, English check second, about 60 characters for a
 * typical identifier so search results show it whole. Accounts use the bare
 * digits, which is how people paste them into a search box.
 */
export function checkPageTitle(type: CheckType, canonical: string): string {
  switch (type) {
    case "phone":
      return `Adakah ${identifierHeadline(type, canonical)} Scammer? Number Check | ScamGuards`;
    case "account":
      return `Akaun ${canonical} Scammer? Bank Account Check | ScamGuards`;
    case "email":
      return `Adakah ${canonical} Scammer? Email Check | ScamGuards`;
  }
}

/** Longest og:title / twitter:title before it falls back to fewer words. */
export const SHARE_TITLE_MAX = 70;

/**
 * The title a shared link shows in bold (og:title, twitter:title). Not the
 * SEO <title>, which asks "… Scammer?": under a link pasted into a chat that
 * reads as an accusation. Same facts, neutral: reported, not verified, both
 * languages when it fits in SHARE_TITLE_MAX characters, else English only.
 */
export function checkShareTitle(type: CheckType, canonical: string): string {
  const id = identifierHeadline(type, canonical);
  const both = `${id}: reported on ScamGuards, not verified · dilaporkan, tidak disahkan`;
  if (both.length <= SHARE_TITLE_MAX) return both;
  const en = `${id}: reported on ScamGuards, not verified`;
  if (en.length <= SHARE_TITLE_MAX) return en;
  return `${id}: reported, not verified`;
}

/** The on-page question, used for the H1. */
export function checkPageQuestion(type: CheckType, canonical: string, lang: Lang): string {
  const id = identifierHeadline(type, canonical);
  if (lang === "ms") {
    return type === "account" ? `Adakah akaun ${id} milik scammer?` : `Adakah ${id} scammer?`;
  }
  return `Is ${id} a scammer?`;
}

function typesAndPlatforms(facts: CheckPageFacts, lang: Lang): string {
  const types = publicScamTypes(facts.scamTypes).map((k) => scamTypeShortLabel(k, lang));
  const platforms = publicPlatforms(facts.platforms);
  const parts = [...types.slice(0, 2), ...platforms.slice(0, 2)];
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}

export function checkPageDescription(facts: CheckPageFacts): string {
  const id = identifierHeadline(facts.type, facts.canonical);
  const latestMs = formatMonthYear(facts.lastReported, "ms");
  const latestEn = formatMonthYear(facts.lastReported, "en");
  const ms = `${id} ${reportCountPhrase(facts, "ms")} di ScamGuards${typesAndPlatforms(facts, "ms")}${latestMs ? `, terkini ${latestMs}` : ""}.`;
  const en = `${capitalise(reportCountPhrase(facts, "en"))}${latestEn ? `, latest ${latestEn}` : ""}. ${
    facts.fromListsOnly
      ? `Copied from ${COPIED_FROM.en[copiedKind(facts.listSources ?? []) ?? "list"]}, not verified by ScamGuards.`
      : "User-submitted, not individually verified."
  }`;
  if (facts.disputeUpheld) {
    return `${ms} ${disputeSentence(facts, "ms")} ${en} ${disputeSentence(facts, "en")}`;
  }
  return `${ms} ${en}`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** One short factual paragraph per language for the page's summary block. */
export function checkPageSummary(facts: CheckPageFacts, lang: Lang): string {
  const id = identifierHeadline(facts.type, facts.canonical);
  const noun = typeNoun(facts.type, lang);
  const types = publicScamTypes(facts.scamTypes).map((k) => scamTypeShortLabel(k, lang));
  const platforms = publicPlatforms(facts.platforms);
  const first = formatMonthYear(facts.firstReported, lang);
  const last = formatMonthYear(facts.lastReported, lang);
  const sentences: string[] = [];

  if (lang === "ms") {
    sentences.push(`${capitalise(noun)} ${id} telah ${reportCountPhrase(facts, "ms")} di ScamGuards.`);
    if (types.length > 0) sentences.push(`Jenis penipuan yang dilaporkan: ${listJoin(types, "ms")}.`);
    if (platforms.length > 0) sentences.push(`Platform yang disebut dalam laporan: ${listJoin(platforms, "ms")}.`);
    if (first && last) {
      sentences.push(
        facts.fromListsOnly
          ? copiedDateSentence(facts, "ms")
          : first === last
          ? `Laporan dibuat pada ${first}.`
          : `Laporan pertama pada ${first}, laporan terkini pada ${last}.`
      );
    }
    sentences.push(originSentence(facts, "ms"));
    if (facts.disputeUpheld) sentences.push(disputeSentence(facts, "ms"));
  } else {
    sentences.push(`The ${noun} ${id} has been ${reportCountPhrase(facts, "en")} on ScamGuards.`);
    if (types.length > 0) sentences.push(`Scam types reported: ${listJoin(types, "en")}.`);
    if (platforms.length > 0) sentences.push(`Platforms named in the reports: ${listJoin(platforms, "en")}.`);
    if (first && last) {
      sentences.push(
        facts.fromListsOnly
          ? copiedDateSentence(facts, "en")
          : first === last
          ? `Reported in ${first}.`
          : `First reported in ${first}, most recently in ${last}.`
      );
    }
    sentences.push(originSentence(facts, "en"));
    if (facts.disputeUpheld) sentences.push(disputeSentence(facts, "en"));
  }
  return sentences.filter(Boolean).join(" ");
}

export interface CheckPageFaq {
  question: string;
  answer: string;
  lang: Lang;
}

/**
 * Questions people actually ask about a number or account, answered only from
 * the page's data and from official channels the rest of the site already
 * names (NSRC 997, PDRM Semak Mule, the dispute form).
 */
export function checkPageFaqs(facts: CheckPageFacts): CheckPageFaq[] {
  const id = identifierHeadline(facts.type, facts.canonical);
  const typesEn = publicScamTypes(facts.scamTypes).map((k) => scamTypeShortLabel(k, "en"));
  const typesMs = publicScamTypes(facts.scamTypes).map((k) => scamTypeShortLabel(k, "ms"));
  const nounEn = typeNoun(facts.type, "en");
  const nounMs = typeNoun(facts.type, "ms");

  const faqs: CheckPageFaq[] = [
    {
      lang: "ms",
      question: checkPageQuestion(facts.type, facts.canonical, "ms"),
      answer:
        `${capitalise(nounMs)} ini telah ${reportCountPhrase(facts, "ms")} di ScamGuards` +
        (typesMs.length > 0 ? `, berkaitan ${listJoin(typesMs, "ms").toLowerCase()}` : "") +
        (facts.listSources?.length
          ? `. ${originSentence(facts, "ms")} Anggap ia tanda amaran, bukan bukti.`
          : ". Laporan dihantar oleh pengguna dan tidak disahkan satu per satu, jadi ia tanda amaran, bukan bukti.") +
        (facts.disputeUpheld ? ` ${disputeSentence(facts, "ms")}` : "") +
        " Jangan buat sebarang bayaran sehingga anda pasti.",
    },
    {
      lang: "en",
      question: checkPageQuestion(facts.type, facts.canonical, "en"),
      answer:
        `This ${nounEn} has been ${reportCountPhrase(facts, "en")} on ScamGuards` +
        (typesEn.length > 0 ? `, in connection with ${listJoin(typesEn, "en").toLowerCase()}` : "") +
        (facts.listSources?.length
          ? `. ${originSentence(facts, "en")} Treat it as a warning sign, not proof.`
          : ". Reports are user-submitted and not individually verified, so treat them as a warning sign, not proof.") +
        (facts.disputeUpheld ? ` ${disputeSentence(facts, "en")}` : "") +
        " Do not send money until you are sure.",
    },
    {
      lang: "en",
      question: `What should I do if ${id} contacted me or I already paid?`,
      answer:
        "Do not transfer money or share any banking code (TAC or OTP). If you have already paid, call your bank's fraud line and the National Scam Response Centre on 997 straight away, because a quick report gives the best chance of the money being held. Then add your own report so the next person sees it.",
    },
  ];

  if (facts.type === "phone" || facts.type === "account") {
    faqs.push({
      lang: "en",
      question: `Where else can I check this ${nounEn}?`,
      answer:
        "The Royal Malaysia Police (PDRM) Commercial Crime Investigation Department runs Semak Mule (semakmule.rmp.gov.my), which checks phone numbers, bank accounts and company names against police reports. No record there or here does not prove a number or account is safe.",
    });
  }

  faqs.push({
    lang: "en",
    question: `I own this ${nounEn}. What if a report is wrong?`,
    answer:
      "Anyone who believes a report about them is mistaken can file a dispute on ScamGuards. A moderator reviews it, and a dispute that is upheld is shown on this page." +
      (facts.disputeUpheld ? ` ${disputeSentence(facts, "en")}` : ""),
  });

  return faqs;
}
