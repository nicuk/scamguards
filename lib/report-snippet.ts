/**
 * Masking for the home page "Recent reports" strip.
 *
 * maskIdentifier is how the strip has always masked the reported detail.
 * buildReportSnippet turns a report's free-text description into a one-line
 * hint of what happened. Descriptions are written by victims and carry their
 * own names, phone numbers, bank accounts and emails. Before anything is
 * shown:
 * - markup, links and bare domain names are removed, including spaced ones
 *   ("scam-shop . com", "t . me / x");
 * - emails, including "john at gmail dot com", "john[at]gmail[dot]com" and
 *   "john @ gmail.com", are masked like the strip's email;
 * - @handles, and handles after "telegram:", "tele:", "tg:", "ig:",
 *   "wechat:", "line:" and similar, are masked like the strip's usernames;
 * - digits in any script are read as digits, and every run of six or more
 *   (with up to three non-alphanumeric characters between digits: spaces,
 *   - . , : * · / brackets...) is masked like a phone or an account; when the
 *   text holds eight or more such digits in all, every run of three or more
 *   is masked too, so a number cannot be smuggled through in chunks
 *   ("012 -- 345 -- 6789");
 * - an amount written after a currency (RM, MYR, USD, SGD, $) is kept when it
 *   has at most seven whole digits;
 * - likely personal names are masked (maskLikelyNames).
 * Then whitespace is collapsed and the text is cut at a word boundary. No
 * snippet at all when more than a quarter of the words end up masked, or
 * the text is mostly Title Case or capitals (too name-like to show).
 *
 * What still gets through: name masking is a heuristic. A lower-case name
 * ("dia ali minta duit"), a single capitalised name opening a sentence
 * ("Ahmad called me"), names in scripts other than Latin and Chinese, and a
 * number spelled out in words are not caught. The full description is
 * already public on the check page; the strip shows at most
 * SNIPPET_MAX_CHARS of it.
 */

export const SNIPPET_MAX_CHARS = 90;
/** Below this many letters a "snippet" is mostly masks and punctuation: show none. */
const MIN_SNIPPET_LETTERS = 12;
/** A digit run this long is always masked. */
const MIN_MASKED_DIGITS = 6;
/** With this many digits in the text, shorter runs are masked too... */
const CHUNKED_TOTAL_DIGITS = 8;
/** ...down to runs of this many digits. */
const MIN_CHUNK_DIGITS = 3;
/** Most whole digits an amount after a currency may have and stay readable. */
const MAX_AMOUNT_DIGITS = 7;
/** No snippet when more than this share of its words are masked. */
const MAX_MASKED_SHARE = 0.25;
/** No snippet when more than this share of its words are capitalised. */
const MAX_CAPITALISED_SHARE = 0.6;

/** The strip's masking of the reported detail (unchanged from the route). */
export function maskIdentifier(type: string, value: string): string {
  if (!value) return "***";

  switch (type) {
    case "phone":
    case "whatsapp": {
      const digits = value.replace(/\D/g, "");
      if (digits.length >= 8) {
        return digits.slice(0, 3) + "-XXX-" + digits.slice(-3);
      }
      return value.slice(0, 3) + "***";
    }
    case "email": {
      const [local, domain] = value.split("@");
      if (local && domain) {
        return local.slice(0, 2) + "***@" + domain;
      }
      return "***@***.com";
    }
    case "bank_account": {
      const d = value.replace(/\D/g, "");
      if (d.length >= 6) {
        return d.slice(0, 3) + "****" + d.slice(-3);
      }
      return "***";
    }
    default:
      if (value.length > 4) {
        return value.slice(0, 2) + "***" + value.slice(-2);
      }
      return "***";
  }
}

/**
 * A run of digits inside free text, masked in the strip's style. Phone-like
 * runs (0…, 60…, +…) read "012-XXX-678", others "123****890". At least half
 * the digits are always hidden, and a run under six digits shows none.
 */
export function maskDigitRun(run: string): string {
  const digits = run.replace(/\D/g, "");
  const phoneLike = /^\s*\+/.test(run) || /^(0|60)1/.test(digits);
  const show = digits.length >= 10 ? 3 : digits.length >= 8 ? 2 : digits.length >= 6 ? 1 : 0;
  if (show === 0) return "****";
  const head = digits.slice(0, show);
  const tail = digits.slice(-show);
  return phoneLike ? `${head}-XXX-${tail}` : `${head}****${tail}`;
}

/** An email inside free text, masked like the strip's email (domain kept). */
export function maskEmailInText(email: string): string {
  return maskIdentifier("email", email.toLowerCase());
}

// Unicode property escapes need the u flag, which TypeScript's ES5 target
// refuses in a regex literal, so these use the constructor.
const re = (source: string, flags: string) => new RegExp(source, flags);

// Zero-width and bidi formatting characters, which could split a number so
// the digit pattern misses it, and private-use characters (the placeholders
// below), so input cannot plant one. Stripped before anything else.
const FORMAT_CHARS = re(String.raw`[\p{Cf}\uE000-\uF8FF]`, "gu");
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ANY_DIGIT = re(String.raw`\p{Nd}`, "gu");
const IS_DIGIT = re(String.raw`^\p{Nd}$`, "u");
// Script and style blocks with their content, whole tags, then any stray
// angle bracket left by a broken one.
const SCRIPT_BLOCKS = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const TAGS = /<[^>]*>/g;
const ANGLES = /[<>]/g;
const ENTITIES = /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/gi;
const EMAIL = re(String.raw`[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+`, "gu");
// "john at gmail dot com", "john[at]gmail[dot]com", "john @ gmail.com",
// "john.doe at gmail.com". A plain "." only counts between two characters
// with no space, so "met at Pavilion. Then" is not an address.
const AT = String.raw`(?:\s*(?:@|\[\s*at\s*\]|\(\s*at\s*\)|\{\s*at\s*\})\s*|\s+at\s+)`;
const DOT = String.raw`(?:\.(?=[\p{L}\p{N}])|\s*(?:\[\s*dot\s*\]|\(\s*dot\s*\)|\{\s*dot\s*\})\s*|\s+dot\s+)`;
const LABEL = String.raw`[\p{L}\p{N}-]+`;
const OBFUSCATED_EMAIL = re(String.raw`([\p{L}\p{N}._%+-]+)${AT}(${LABEL}(?:${DOT}${LABEL})+)`, "giu");
const HANDLE = re(String.raw`(^|[^\p{L}\p{N}_.])@([\p{L}\p{N}_.]{2,64})`, "gu");
// "telegram: ahmad88", "ig:ahmad.88", "wechat : ahmad_88" (no @).
const LABELLED_HANDLE = re(
  String.raw`\b(telegram|tele|tg|ig|insta|instagram|wechat|line|fb|facebook|tiktok|twitter|x)(\s*:\s*)@?([\p{L}\p{N}_.]{2,64})`,
  "giu"
);
// Links: with a scheme, starting www., a domain followed by a path
// (bit.ly/abc, wa.me/60123...), or a bare domain (scam-shop.com.my).
// Emails are masked before this runs.
const TLDS =
  "com|net|org|info|biz|xyz|top|online|site|shop|store|app|io|co|me|cc|vip|club|live|link|click|website|tech|asia|gov|edu|win|bet|cloud|pro|[a-z]{2}";
const URLS = [
  /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi,
  /\bwww\.\S+/gi,
  /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\s*\/\s*\S*/gi,
  new RegExp(String.raw`\b(?:[a-z0-9-]+\.)+(?:${TLDS})\b`, "gi"),
];
// A domain written with spaces before its dots: "scam-shop . com",
// "t . me / x". Only a space BEFORE a dot counts, so prose ("I paid. My
// money") is never read as a domain. Kept only if the last label is a TLD.
const SPACED_DOMAIN = new RegExp(String.raw`\b[a-z0-9-]+(?:\s+\.\s*[a-z0-9-]+)+(?:\s*\/\s*\S*)?`, "gi");
const TLD_ONLY = new RegExp(`^(?:${TLDS})$`, "i");

// Digits with up to three non-alphanumeric characters between them (never a
// placeholder character).
const DIGIT_RUN = re(String.raw`\+?\d(?:[^\p{L}\p{N}\uE000-\uF8FF]{0,3}\d)*`, "gu");
// [text](link) keeps its text; brackets emptied by link removal go.
const MARKDOWN_LINK = /\[([^\]]*)\]\([^)]*\)/g;
const EMPTY_BRACKETS = /\(\s*\)|\[\s*\]|\(\s*$/g;
// A Chinese name after 叫 / 名叫 / 姓 / 我是 ("called", "surname", "I am").
const HAN_NAME = re(String.raw`(名字是|名字叫|名字|名为|名叫|叫|姓|我是)\s*\p{Script=Han}{1,3}`, "gu");

/** Every decimal digit, in any script, as its ASCII digit. */
export function toAsciiDigits(text: string): string {
  return text.replace(ANY_DIGIT, (d) => {
    if (d >= "0" && d <= "9") return d;
    // Decimal digit blocks run 0-9 in order: count back to the block start.
    let cp = d.codePointAt(0)!;
    let value = 0;
    while (value < 9 && IS_DIGIT.test(String.fromCodePoint(cp - 1))) {
      cp--;
      value++;
    }
    return String(value);
  });
}

const CURRENCY_BEFORE = /(?:RM|MYR|USD|SGD|\$)\s?$/i;
const AMOUNT = /^(?:\d{1,3}(?:,\d{3}){1,2}|\d{1,7})(?:\.\d{1,2})?$/;

/**
 * "RM 12000.00" is an amount, not an account: a run right after a currency,
 * written like an amount, with at most MAX_AMOUNT_DIGITS whole digits.
 * "RM123456789" or "$ 123456789" are masked like any other number.
 */
export function isMoneyAmount(run: string, before: string): boolean {
  if (!CURRENCY_BEFORE.test(before)) return false;
  const r = run.trim();
  if (!AMOUNT.test(r)) return false;
  return r.split(".")[0].replace(/\D/g, "").length <= MAX_AMOUNT_DIGITS;
}

/**
 * Words that are not names when capitalised: platforms, banks, wallets,
 * couriers, agencies, places, days and months (English and Malay), known
 * acronyms and pronouns. Lower case. Words that are also common names (Tan,
 * Hong, May, Jun, Sri...) are deliberately left out, so "Tan Ah Kow" is
 * masked even if "Hong Leong Bank" is masked with it.
 */
const NOT_NAMES = new Set(
  `i i'm i've i'd i'll rm myr usd sgd ok otp tac pin ic mykad id atm cod pm dm url apk sdn bhd ltd hq hr ceo
  whatsapp telegram facebook fb messenger instagram ig tiktok shopee lazada carousell mudah mudah.my
  wechat twitter google youtube gmail yahoo outlook hotmail email e-mail sms call phone iphone android
  samsung apple huawei amazon netflix microsoft paypal visa mastercard
  bank maybank maybank2u cimb rhb hlb ambank bsn affin alliance ocbc uob hsbc rakyat
  muamalat agrobank chartered negara bnm
  tng touch 'n go touch'n ewallet e-wallet boost grabpay shopeepay duitnow bigpay setel mae fpx jompay
  bitcoin btc usdt crypto binance luno ethereum
  pos laju poslaju dhl j&t jnt gdex citylink fedex ups lalamove
  pdrm polis police lhdn kwsp epf socso perkeso mcmc jpj nsrc sprm macc kastam customs mahkamah court
  kementerian ministry kerajaan government tnb telekom unifi celcom digi maxis umobile
  malaysia malaysian singapore thailand china chinese indonesia cambodia myanmar vietnam philippines
  taiwan dubai uk us usa kl kuala lumpur selangor johor penang pulau pinang perak kedah kelantan
  terengganu pahang melaka negeri sembilan sabah sarawak putrajaya labuan
  monday tuesday wednesday thursday friday saturday sunday isnin selasa rabu khamis jumaat sabtu ahad
  january february march april june july august september october november december
  januari februari mac julai ogos oktober disember
  macau scam parcel ai
  he she they we you it this that then after before when so but and or the a an my his her their our
  dia saya aku kami kita mereka anda awak beliau lepas selepas sebelum bila kemudian tapi dan atau
  encik en puan pn cik tuan dato datuk datin dr mr mrs ms miss sir madam`
    .split(/\s+/)
    .filter(Boolean)
);
/** Words around which the neighbours are names, whatever their case. */
const NAME_JOINERS = new Set(["bin", "binti", "bt", "bte", "a/l", "a/p", "s/o", "d/o"]);
/** After these (lower case), the next one or two words are a name. */
const NAME_INTROS = [
  ["my", "name", "is"],
  ["name", "is"],
  ["name:"],
  ["nama", "saya"],
  ["nama:"],
  ["saya", "bernama"],
  ["i", "am", "called"],
];
const SHORT_TITLES = new Set(["en", "pn", "dr", "mr", "mrs", "ms"]);
const HONORIFICS = new Set(["encik", "en", "puan", "pn", "cik", "tuan", "dato", "datuk", "datin", "dr", "mr", "mrs", "ms", "miss", "madam"]);

const EDGE_PUNCTUATION = re(String.raw`^[^\p{L}\p{N}]+|[^\p{L}\p{N}/&']+$`, "gu");
const STARTS_UPPER = re(String.raw`^\p{Lu}`, "u");
const ALL_CAPS = re(String.raw`^\p{Lu}[\p{Lu}'’.-]+$`, "u");
const HAS_LETTER = re(String.raw`\p{L}`, "u");
const ALL_LETTERS = re(String.raw`\p{L}`, "gu");
const LETTERS_ONLY = re(String.raw`^[\p{L}'’.-]+$`, "u");

function core(token: string): string {
  return token.replace(EDGE_PUNCTUATION, "");
}
function maskWord(token: string): string {
  const w = core(token);
  if (!w || !HAS_LETTER.test(w)) return token;
  const at = token.indexOf(w);
  return token.slice(0, at) + Array.from(w)[0] + "***" + token.slice(at + w.length);
}

/** Mask words that are probably people's names or street addresses. See the file comment for what it misses. */
export function maskLikelyNames(text: string): string {
  text = text.replace(HAN_NAME, "$1***");
  const tokens = text.split(" ");
  const words = tokens.map(core);
  const lower = words.map((w) => w.toLowerCase());
  const mask = new Array<boolean>(tokens.length).fill(false);

  const candidate = (i: number) => {
    const w = words[i];
    return !!w && LETTERS_ONLY.test(w) && STARTS_UPPER.test(w) && !NOT_NAMES.has(w.toLowerCase());
  };
  const sentenceStart = (i: number) => i === 0 || /[.!?:;]$/.test(tokens[i - 1]);

  for (let i = 0; i < tokens.length; i++) {
    if (!candidate(i)) continue;
    // Opening a sentence a capital is expected: mask only when the next word
    // is a name too ("Siti Aminah called") or the word is in capitals (ALI).
    if (sentenceStart(i) && !candidate(i + 1) && !ALL_CAPS.test(words[i])) continue;
    mask[i] = true;
  }
  for (let i = 0; i < tokens.length; i++) {
    if (NAME_JOINERS.has(lower[i])) {
      if (i > 0 && words[i - 1]) mask[i - 1] = true;
      if (i + 1 < tokens.length && words[i + 1]) mask[i + 1] = true;
    }
    // After a title the next word is a name if it is capitalised ("Tuan
    // Hassan"), or always after a short title ("en ali"); "tuan rumah"
    // (landlord) is left alone.
    if (
      HONORIFICS.has(lower[i]) &&
      i + 1 < tokens.length &&
      words[i + 1] &&
      HAS_LETTER.test(words[i + 1]) &&
      (STARTS_UPPER.test(words[i + 1]) || SHORT_TITLES.has(lower[i]))
    ) {
      mask[i + 1] = true;
    }
    for (const intro of NAME_INTROS) {
      if (intro.every((w, k) => lower[i + k] === w)) {
        const after = i + intro.length;
        for (let k = after; k < Math.min(after + 2, tokens.length); k++) {
          if (!words[k] || !HAS_LETTER.test(words[k]) || NOT_NAMES.has(lower[k])) break;
          mask[k] = true;
          if (/[.,!?;:]$/.test(tokens[k])) break;
        }
      }
    }
  }
  return tokens.map((t, i) => (mask[i] ? maskWord(t) : t)).join(" ");
}

/** Trim to at most `max` characters, at a word boundary when there is one. */
export function cutAtWord(text: string, max: number): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const head = chars.slice(0, max - 1).join("");
  const lastSpace = head.lastIndexOf(" ");
  // A word boundary in the second half of the window; otherwise one very long
  // "word" is cut mid-way.
  const cut = lastSpace >= Math.floor(max / 2) ? head.slice(0, lastSpace) : head;
  return cut.replace(/[\s.,;:!?\-–—(]+$/, "") + "…";
}

/** Share of the words (with letters or masks) that are masked. */
export function maskedShare(text: string): number {
  const words = text.split(" ").filter((w) => HAS_LETTER.test(w) || w.includes("***") || w.includes("XXX"));
  if (words.length === 0) return 0;
  return words.filter((w) => w.includes("***") || w.includes("XXX")).length / words.length;
}

/** Share of the letter words that start with a capital (Title Case or CAPITALS). */
export function capitalisedShare(text: string): number {
  const words = text.split(" ").map(core).filter((w) => LETTERS_ONLY.test(w));
  if (words.length < 4) return 0;
  return words.filter((w) => STARTS_UPPER.test(w)).length / words.length;
}

/**
 * The one-line hint for the strip, or null when there is nothing safe and
 * useful to show.
 */
export function buildReportSnippet(
  description: unknown,
  max: number = SNIPPET_MAX_CHARS
): string | null {
  if (typeof description !== "string" || description.trim() === "") return null;

  // Fullwidth and other compatibility characters become plain ones, then
  // digits of every script become ASCII, so ０１２… and ٠١٢… are digits too.
  let text = description.normalize("NFKC");
  text = text.replace(FORMAT_CHARS, "").replace(CONTROL_CHARS, " ");
  text = toAsciiDigits(text);
  text = text.replace(SCRIPT_BLOCKS, " ").replace(TAGS, " ").replace(ANGLES, " ").replace(ENTITIES, " ");

  // Each mask is parked behind a private-use placeholder, so later passes
  // (digits, names) cannot touch or merge it.
  const masked: string[] = [];
  const keep = (s: string) => {
    masked.push(s);
    return ` \uE000${String.fromCharCode(0xe100 + masked.length - 1)}\uE000 `;
  };
  // Emails first, so the link patterns cannot eat half an address.
  text = text.replace(EMAIL, (m) => keep(maskEmailInText(m)));
  text = text.replace(OBFUSCATED_EMAIL, (m: string, local: string, domain: string) => {
    const labels = domain.split(re(DOT, "iu")).filter(Boolean);
    const tld = labels[labels.length - 1] ?? "";
    if (labels.length < 2 || !/^[a-z]{2,63}$/i.test(tld)) return m;
    return keep(maskEmailInText(`${local}@${labels.join(".")}`));
  });
  text = text.replace(HANDLE, (_m: string, lead: string, handle: string) => `${lead}${keep(maskIdentifier("telegram", `@${handle}`))}`);
  text = text.replace(MARKDOWN_LINK, " $1 ");
  text = text.replace(LABELLED_HANDLE, (_m: string, label: string, sep: string, handle: string) =>
    `${label}${sep}${keep(maskIdentifier("telegram", handle))}`
  );
  for (const pattern of URLS) text = text.replace(pattern, " ");
  text = text.replace(SPACED_DOMAIN, (m: string) => {
    const labels = m.split("/")[0].split(".").map((l) => l.trim());
    return labels.length >= 2 && TLD_ONLY.test(labels[labels.length - 1]) ? " " : m;
  });

  // Digits. Amounts after a currency stay; every other run of six or more
  // is masked; with eight or more such digits in the text, runs of four or
  // more are masked too.
  const runs: { money: boolean; digits: number }[] = [];
  text.replace(DIGIT_RUN, (m: string, offset: number, whole: string) => {
    runs.push({
      money: isMoneyAmount(m, whole.slice(Math.max(0, offset - 5), offset)),
      digits: m.replace(/\D/g, "").length,
    });
    return m;
  });
  const total = runs.filter((r) => !r.money).reduce((n, r) => n + r.digits, 0);
  const minDigits = total >= CHUNKED_TOTAL_DIGITS ? MIN_CHUNK_DIGITS : MIN_MASKED_DIGITS;
  let k = 0;
  text = text.replace(DIGIT_RUN, (m: string) => {
    const run = runs[k++];
    return !run.money && run.digits >= minDigits ? keep(maskDigitRun(m)) : m;
  });

  text = text.replace(EMPTY_BRACKETS, " ");
  text = text.replace(/\s+/g, " ").trim();
  const capitalised = capitalisedShare(text);
  text = maskLikelyNames(text);
  // Re-insert the masks, then drop the padding around them before punctuation.
  text = text
    .replace(/ ?\uE000([\uE100-\uF8FF])\uE000 ?/g, (_, c: string) => ` ${masked[c.charCodeAt(0) - 0xe100]} `)
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:!?])/g, "$1")
    .trim();

  const letters = (text.match(ALL_LETTERS) || []).length;
  if (letters < MIN_SNIPPET_LETTERS) return null;
  if (capitalised > MAX_CAPITALISED_SHARE) return null;

  const snippet = cutAtWord(text, max);
  if (maskedShare(snippet) > MAX_MASKED_SHARE) return null;
  return snippet;
}
