import { BLOG_POSTS, type BlogPost } from "@/lib/blog-data";
import { SCAM_TYPES, type ScamType } from "@/lib/scam-data";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { malayGuideFor } from "@/lib/scam-data-ms";
import type { Language } from "@/lib/i18n";
import { POST_TRANSLATIONS } from "@/lib/page-language";
import { SCAM_TYPES as SCAM_TYPE_KEYS } from "@/lib/constants";

// Google had crawled most blog posts and scam guides without indexing them
// (Search Console, Sep 2026), and in Dec 2026 most unindexed URLs were
// "Discovered - currently not indexed": known from the sitemap but never
// crawled. These links give each page more internal paths from pages Google
// already crawls.

const SCAM_TO_BLOGS: Record<string, string[]> = {
  "macau-scam": [
    "semak-nombor-telefon-scammer-malaysia",
    "how-to-report-scammer-malaysia",
    "how-to-get-money-back-scammed-malaysia",
    "scam-victim-help-malaysia",
    "akaun-bank-dibekukan-kerana-scammer",
    "whatsapp-kena-hack-apa-nak-buat",
  ],
  "tcg-collectibles-scam": [
    "how-to-spot-tcg-scam-malaysia",
    "what-to-do-if-scammed-whatsapp-malaysia",
  ],
  "love-scam": [
    "love-scam-malaysia",
    "how-to-get-money-back-scammed-malaysia",
    "scam-victim-help-malaysia",
    "bantuan-mangsa-scam-malaysia",
  ],
  "investment-scam": [
    "malaysia-scam-statistics-2025",
    "how-to-get-money-back-scammed-malaysia",
    "cara-lapor-penipu-malaysia",
    "scam-victim-help-malaysia",
    "bantuan-mangsa-scam-malaysia",
    "cara-check-website-scammer",
  ],
  "ecommerce-scam": [
    "shopee-carousell-scams-malaysia",
    "scam-shopee-carousell-malaysia-bm",
    "kena-tipu-online-apa-nak-buat",
    "expose-scammer-malaysia",
    "cara-dedah-scammer-malaysia",
    "scammer-homestay-malaysia",
    "cara-check-website-scammer",
  ],
  "gold-silver-scam": [
    "what-to-do-if-scammed-whatsapp-malaysia",
    "how-to-report-scammer-malaysia",
  ],
  "loan-scam": [
    "scam-victim-help-malaysia",
    "bantuan-mangsa-scam-malaysia",
    "how-to-get-money-back-scammed-malaysia",
    "cara-lapor-penipu-malaysia",
  ],
  "telegram-job-scam": [
    "what-to-do-if-scammed-whatsapp-malaysia",
    "how-to-report-scammer-malaysia",
    "how-to-get-money-back-scammed-malaysia",
    "kena-tipu-online-apa-nak-buat",
    "akaun-bank-dibekukan-kerana-scammer",
  ],
};

/** Bahasa Melayu posts: the ones marked language "ms" in lib/blog-data.ts. */
export const BM_BLOG_SLUGS = new Set(
  BLOG_POSTS.filter((p) => p.language === "ms").map((p) => p.slug)
);

/**
 * Report scam_type keys (lib/constants.ts) to the guide that explains that
 * scam, for links from /check pages. Keys without a guide are left out.
 */
const SCAM_TYPE_KEY_TO_GUIDE: Record<string, string> = {
  macau_scam: "/scams/macau-scam",
  collectibles_scam: "/scams/tcg-collectibles-scam",
  love_scam: "/scams/love-scam",
  investment_scam: "/scams/investment-scam",
  ecommerce_scam: "/scams/ecommerce-scam",
  precious_metals_scam: "/scams/gold-silver-scam",
  loan_scam: "/scams/loan-scam",
  job_scam: "/scams/telegram-job-scam",
  mule_recruitment: "/semak-akaun-bank-scammer",
};

export interface InternalLink {
  href: string;
  title: string;
  description: string;
}

/** Index pages listing every reported identifier of one type. */
export const CHECK_INDEX_LINKS: Record<"phone" | "account" | "email", InternalLink> = {
  phone: {
    href: "/check/phone",
    title: "Reported phone numbers",
    description: "Every phone number with an active report on ScamGuards, newest first.",
  },
  account: {
    href: "/check/account",
    title: "Reported bank accounts",
    description: "Every bank account with an active report on ScamGuards, newest first.",
  },
  email: {
    href: "/check/email",
    title: "Reported email addresses",
    description: "Every email address with an active report on ScamGuards, newest first.",
  },
};

export const CHECK_INDEX_LINKS_MS: Record<"phone" | "account" | "email", InternalLink> = {
  phone: {
    href: "/check/phone",
    title: "Nombor telefon yang dilaporkan",
    description: "Setiap nombor telefon yang ada laporan aktif di ScamGuards, terbaru dahulu.",
  },
  account: {
    href: "/check/account",
    title: "Akaun bank yang dilaporkan",
    description: "Setiap akaun bank yang ada laporan aktif di ScamGuards, terbaru dahulu.",
  },
  email: {
    href: "/check/email",
    title: "E-mel yang dilaporkan",
    description: "Setiap alamat e-mel yang ada laporan aktif di ScamGuards, terbaru dahulu.",
  },
};

function checkIndexLink(type: "phone" | "account" | "email", lang: Language): InternalLink {
  return (lang === "ms" ? CHECK_INDEX_LINKS_MS : CHECK_INDEX_LINKS)[type];
}

function landingLink(slug: string, lang: Language): InternalLink {
  const page = LANDING_PAGES.find((p) => p.slug === slug);
  if (!page) throw new Error(`lib/internal-links.ts: unknown landing page "${slug}"`);
  return {
    href: `/${page.slug}`,
    title: page.linkTitle,
    description: lang === "ms" ? page.linkDescriptionMs : page.linkDescription,
  };
}

function guideLink(slug: string, lang: Language): InternalLink {
  const scam = SCAM_TYPES.find((s) => s.slug === slug);
  if (!scam) throw new Error(`lib/internal-links.ts: unknown scam guide "${slug}"`);
  const guide = lang === "ms" ? malayGuideFor(scam) : scam;
  return {
    href: `${lang === "ms" ? "/ms" : ""}/scams/${scam.slug}`,
    title: guide.title,
    description: guide.metaDescription,
  };
}

// Every slug and path above must exist. The lookups below skip unknown slugs,
// so a renamed post would otherwise drop these links with no error at all.
// Blog and scam guides are statically generated, so this fails `next build`
// rather than a page, and the data is static so it can never throw only in
// production.
const knownPaths = new Set([
  ...SCAM_TYPES.map((s) => `/scams/${s.slug}`),
  ...LANDING_PAGES.map((p) => `/${p.slug}`),
]);
const unknownSlugs = [
  ...Object.keys(SCAM_TO_BLOGS)
    .filter((slug) => !SCAM_TYPES.some((s) => s.slug === slug))
    .map((slug) => `scam "${slug}"`),
  ...Array.from(new Set(Object.values(SCAM_TO_BLOGS).flat()))
    .filter((slug) => !BLOG_POSTS.some((p) => p.slug === slug))
    .map((slug) => `blog "${slug}"`),
  ...Array.from(BM_BLOG_SLUGS)
    .filter((slug) => !BLOG_POSTS.some((p) => p.slug === slug))
    .map((slug) => `Bahasa Melayu blog "${slug}"`),
  ...Object.entries(SCAM_TYPE_KEY_TO_GUIDE)
    .filter(([, path]) => !knownPaths.has(path))
    .map(([key, path]) => `guide "${path}" for scam type "${key}"`),
  ...Object.keys(SCAM_TYPE_KEY_TO_GUIDE)
    .filter((key) => !Object.prototype.hasOwnProperty.call(SCAM_TYPE_KEYS, key))
    .map((key) => `scam type key "${key}"`),
];

if (unknownSlugs.length > 0) {
  throw new Error(
    `lib/internal-links.ts references slugs that do not exist: ${unknownSlugs.join(", ")}`
  );
}

/**
 * Posts about a scam, those in the reader's language first. A Malay reader
 * gets the Malay version of a post instead of the English one.
 */
export function getBlogsForScam(scamSlug: string, lang: Language): BlogPost[] {
  const slugs = (SCAM_TO_BLOGS[scamSlug] ?? []).map((slug) =>
    lang === "ms" ? POST_TRANSLATIONS[slug] ?? slug : slug
  );
  const posts = Array.from(new Set(slugs))
    .map((slug) => BLOG_POSTS.find((p) => p.slug === slug))
    .filter((p): p is BlogPost => Boolean(p));
  return postsInLanguageOrder(posts, lang);
}

/** The same posts, those in the given language first, otherwise in the same order. */
export function postsInLanguageOrder(posts: BlogPost[], lang: Language): BlogPost[] {
  const inLanguage = (p: BlogPost) => (p.language === "ms") === (lang === "ms");
  return [...posts.filter(inLanguage), ...posts.filter((p) => !inLanguage(p))];
}

export function getScamsForBlog(blogSlug: string): ScamType[] {
  return SCAM_TYPES.filter((s) => SCAM_TO_BLOGS[s.slug]?.includes(blogSlug));
}

/** Guide path for a report's scam_type key, or null when there is none. */
export function guidePathForScamTypeKey(key: string | null | undefined): string | null {
  if (!key || !Object.prototype.hasOwnProperty.call(SCAM_TYPE_KEY_TO_GUIDE, key)) return null;
  return SCAM_TYPE_KEY_TO_GUIDE[key];
}

/**
 * "Check before you pay" links for a scam guide: the bank-account and
 * unknown-caller pages, plus the index of reported identifiers most relevant
 * to that scam.
 */
export function getCheckLinksForScam(scamSlug: string, lang: Language): InternalLink[] {
  const phoneFirst = ["macau-scam", "telegram-job-scam", "love-scam"].includes(scamSlug);
  const links = phoneFirst
    ? [landingLink("nombor-tidak-dikenali", lang), landingLink("semak-akaun-bank-scammer", lang), checkIndexLink("phone", lang)]
    : [landingLink("semak-akaun-bank-scammer", lang), landingLink("nombor-tidak-dikenali", lang), checkIndexLink("account", lang)];
  return links;
}

// Blog posts whose subject maps to a specific scam guide or landing page
// beyond the default set.
const BLOG_EXTRA_LINKS: Record<string, string[]> = {
  "what-to-do-if-scammed-whatsapp-malaysia": ["/semak-mule-vs-scamguards", "/scams/telegram-job-scam"],
  "semak-nombor-telefon-scammer-malaysia": ["/semak-mule-vs-scamguards"],
  "shopee-carousell-scams-malaysia": ["/semak-mule-vs-scamguards"],
  "how-to-spot-tcg-scam-malaysia": ["/scams/tcg-collectibles-scam"],
  "scam-victim-help-malaysia": ["/scams/loan-scam"],
  "bantuan-mangsa-scam-malaysia": ["/scams/loan-scam"],
  "how-to-get-money-back-scammed-malaysia": ["/scams/loan-scam", "/scams/telegram-job-scam"],
  "kena-tipu-online-apa-nak-buat": ["/scams/telegram-job-scam"],
};

const unknownExtra = Object.entries(BLOG_EXTRA_LINKS).flatMap(([slug, paths]) => [
  ...(BLOG_POSTS.some((p) => p.slug === slug) ? [] : [`blog "${slug}"`]),
  ...paths.filter((p) => !knownPaths.has(p)).map((p) => `path "${p}"`),
]);
if (unknownExtra.length > 0) {
  throw new Error(`lib/internal-links.ts BLOG_EXTRA_LINKS: unknown ${unknownExtra.join(", ")}`);
}

/** The check tools every blog post links to, plus any post-specific guides, in the post's language. */
export function getLandingLinksForBlog(blogSlug: string): InternalLink[] {
  const lang: Language = BM_BLOG_SLUGS.has(blogSlug) ? "ms" : "en";
  const extras = (BLOG_EXTRA_LINKS[blogSlug] ?? []).map((path) =>
    path.startsWith("/scams/") ? guideLink(path.slice("/scams/".length), lang) : landingLink(path.slice(1), lang)
  );
  return [
    landingLink("nombor-tidak-dikenali", lang),
    landingLink("semak-akaun-bank-scammer", lang),
    checkIndexLink("phone", lang),
    ...extras,
  ];
}

/** Links from a landing page to the other landing page and related guides. */
export function getRelatedLinksForLanding(slug: string, lang: Language): InternalLink[] {
  const others = LANDING_PAGES.filter((p) => p.slug !== slug).map((p) => landingLink(p.slug, lang));
  const guides =
    slug === "nombor-tidak-dikenali"
      ? ["macau-scam", "telegram-job-scam", "love-scam"]
      : ["loan-scam", "telegram-job-scam", "ecommerce-scam"];
  return [...others, ...guides.map((g) => guideLink(g, lang))];
}
