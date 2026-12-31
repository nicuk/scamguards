import type { Language } from "@/lib/i18n";

/**
 * Which pages are written in one language, and where their other version is.
 *
 * A scam guide or blog post is in English or in Malay, so the menu and buttons
 * around it follow the page. Every other page can show both, and follows the
 * visitor. This runs in the browser on every page, so it holds a short list of
 * slugs instead of importing the posts; lib/__tests__/page-language.test.ts
 * fails when the lists and lib/blog-data.ts disagree.
 */
export const MALAY_POST_SLUGS = [
  "cara-lapor-penipu-malaysia",
  "kena-tipu-online-apa-nak-buat",
  "scam-shopee-carousell-malaysia-bm",
  "semak-nombor-telefon-scammer-malaysia",
  "love-scam-malaysia",
  "cara-dedah-scammer-malaysia",
  "bantuan-mangsa-scam-malaysia",
  "scammer-homestay-malaysia",
  "whatsapp-kena-hack-apa-nak-buat",
  "akaun-bank-dibekukan-kerana-scammer",
  "cara-check-website-scammer",
];

/** English post to its Malay translation. */
export const POST_TRANSLATIONS: Record<string, string> = {
  "how-to-report-scammer-malaysia": "cara-lapor-penipu-malaysia",
  "expose-scammer-malaysia": "cara-dedah-scammer-malaysia",
  "scam-victim-help-malaysia": "bantuan-mangsa-scam-malaysia",
};

const isUnder = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

/** The language a page is written in, or null when it follows the visitor. */
export function pageLanguage(pathname: string | null | undefined): Language | null {
  if (!pathname) return null;
  if (isUnder(pathname, "/ms")) return "ms";
  if (isUnder(pathname, "/scams")) return "en";
  if (pathname.startsWith("/blog/")) {
    return MALAY_POST_SLUGS.includes(pathname.slice("/blog/".length)) ? "ms" : "en";
  }
  return null;
}

/** The guide address for a language; any other path is returned unchanged. */
export function localizedPath(path: string, lang: Language): string {
  if (lang === "ms" && isUnder(path, "/scams")) return `/ms${path}`;
  if (lang === "en" && isUnder(path, "/ms/scams")) return path.slice("/ms".length);
  return path;
}

/**
 * Where the language button goes from a page written in one language: its
 * other version, or the list of posts when a post has no translation.
 */
export function counterpartPath(pathname: string, lang: Language): string {
  if (pathname.startsWith("/blog/")) {
    const slug = pathname.slice("/blog/".length);
    const other =
      lang === "ms"
        ? POST_TRANSLATIONS[slug]
        : Object.keys(POST_TRANSLATIONS).find((en) => POST_TRANSLATIONS[en] === slug);
    return other ? `/blog/${other}` : "/blog";
  }
  return localizedPath(pathname, lang);
}
