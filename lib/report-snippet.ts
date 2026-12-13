/**
 * Masking for the home page "Recent reports" strip.
 *
 * maskIdentifier is how the strip has always masked the reported detail.
 * buildReportSnippet turns a report's free-text description into a one-line
 * hint of what happened. Descriptions are written by victims and carry their
 * own names, phone numbers, bank accounts and emails, so before anything is
 * shown: markup and URLs are removed, every email is masked like the strip's
 * email, and every run of six or more digits (spaces, dashes, dots, brackets
 * and slashes allowed between them, + in front) is masked like a phone or an
 * account. Likely personal names are masked too (maskLikelyNames). Then
 * whitespace is collapsed and the text is cut at a word boundary.
 *
 * Name masking is a heuristic, not a guarantee: it catches capitalised names
 * mid-sentence, two-word names anywhere, names around bin/binti/a/l/a/p and
 * after "my name is" / "nama saya", but a single lower-case name or a
 * one-word name opening a sentence can get through. The full description is
 * already public on the check page; the strip shows at most
 * SNIPPET_MAX_CHARS of it.
 */

export const SNIPPET_MAX_CHARS = 90;
/** Below this many letters a "snippet" is mostly masks and punctuation: show none. */
const MIN_SNIPPET_LETTERS = 12;
/** Shortest digit run treated as a phone or account number. */
const MIN_MASKED_DIGITS = 6;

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
 * the digits are always hidden: short runs show fewer digits than the
 * strip's identifier format would.
 */
export function maskDigitRun(run: string): string {
  const digits = run.replace(/\D/g, "");
  const phoneLike = /^\s*\+/.test(run) || /^(0|60)1/.test(digits);
  const show = digits.length >= 10 ? 3 : digits.length >= 8 ? 2 : 1;
  const head = digits.slice(0, show);
  const tail = digits.slice(-show);
  return phoneLike ? `${head}-XXX-${tail}` : `${head}****${tail}`;
}

/** An email inside free text, masked like the strip's email (domain kept). */
export function maskEmailInText(email: string): string {
  return maskIdentifier("email", email.toLowerCase());
}

// Zero-width and bidi formatting characters, which could split a number so
// the digit pattern misses it. Stripped before anything else.
// Unicode property escapes need the u flag, which TypeScript's ES5 target
// refuses in a regex literal, so these use the constructor.
const FORMAT_CHARS = new RegExp(String.raw`[\p{Cf}]`, "gu");
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// Script and style blocks with their content, whole tags, then any stray
// angle bracket left by a broken one.
const SCRIPT_BLOCKS = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const TAGS = /<[^>]*>/g;
const ANGLES = /[<>]/g;
const ENTITIES = /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/gi;
const EMAIL = new RegExp(String.raw`[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+`, "gu");
// Links: with a scheme, starting www., or a domain followed by a path
// (bit.ly/abc, wa.me/60123...). Emails are masked before this runs.
const URLS = [
  /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi,
  /\bwww\.\S+/gi,
  /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/\S*/gi,
];
const DIGIT_RUN = new RegExp(
  `\\+?\\d(?:[\\s\\-.()/_]*\\d){${MIN_MASKED_DIGITS - 1},}`,
  "g"
);
// [text](link) keeps its text; brackets emptied by link removal go.
const MARKDOWN_LINK = /\[([^\]]*)\]\([^)]*\)/g;
const EMPTY_BRACKETS = /\(\s*\)|\[\s*\]|\(\s*$/g;

/**
 * "RM 12000.00" is an amount, not an account: a run written straight after a
 * currency, with at most MAX_AMOUNT_DIGITS digits, is left alone. Anything
 * longer is masked whatever comes before it.
 */
const MAX_AMOUNT_DIGITS = 9;
export function isMoneyAmount(run: string, before: string): boolean {
  if (run.trim().startsWith("+")) return false;
  if (run.replace(/\D/g, "").length > MAX_AMOUNT_DIGITS) return false;
  if (/[\s\-/_()]\d/.test(run.trim())) return false; // grouped like a phone or account
  return /(?:RM|MYR|USD|SGD|\$)\s?$/i.test(before);
}

/**
 * Capitalised words that are not names: platforms, banks, wallets, couriers,
 * agencies, places, days and months (English and Malay), and pronouns.
 * Lower case; anything else capitalised mid-sentence is treated as a name.
 */
const NOT_NAMES = new Set(
  `i i'm i've i'd i'll rm myr usd sgd ok otp tac pin ic mykad id
  whatsapp telegram facebook fb messenger instagram ig tiktok shopee lazada carousell mudah mudah.my
  wechat line twitter x google youtube gmail yahoo outlook hotmail email e-mail sms call phone iphone android
  samsung apple huawei amazon netflix microsoft paypal visa mastercard
  bank maybank maybank2u cimb rhb public hong leong hlb ambank bsn affin alliance ocbc uob hsbc islam rakyat
  muamalat agrobank standard chartered bank negara bnm
  tng touch 'n n go touch'n ewallet e-wallet boost grab grabpay shopeepay duitnow bigpay setel mae fpx jompay
  bitcoin btc usdt crypto binance luno ethereum
  pos laju poslaju dhl j&t jnt ninja van gdex citylink fedex ups lalamove
  pdrm polis police lhdn kwsp epf socso perkeso mcmc jpj nsrc sprm macc kastam customs mahkamah court
  kementerian ministry kerajaan government tnb telekom unifi celcom digi maxis umobile yes
  malaysia malaysian singapore thailand china chinese indonesia cambodia myanmar vietnam philippines
  hong kong taiwan dubai uk us usa kl kuala lumpur selangor johor penang pulau pinang perak kedah kelantan
  terengganu pahang melaka negeri sembilan sabah sarawak putrajaya labuan
  monday tuesday wednesday thursday friday saturday sunday isnin selasa rabu khamis jumaat sabtu ahad
  january february march april may june july august september october november december
  januari februari mac mei jun julai ogos oktober disember
  macau scam love parcel ai
  he she they we you it this that then after before when so but and or the a an my his her their our
  dia saya aku kami kita mereka anda awak beliau lepas selepas sebelum bila kemudian tapi dan atau
  encik en puan pn cik tuan dato datuk datin tan sri dr mr mrs ms miss sir madam`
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
const HONORIFICS = new Set(["encik", "en", "puan", "pn", "cik", "tuan", "dato", "datuk", "datin", "dr", "mr", "mrs", "ms", "miss", "madam"]);

const EDGE_PUNCTUATION = new RegExp(String.raw`^[^\p{L}\p{N}]+|[^\p{L}\p{N}/&']+$`, "gu");
const STARTS_UPPER = new RegExp(String.raw`^\p{Lu}`, "u");
const ACRONYM = new RegExp(String.raw`^\p{Lu}{2,5}$`, "u");
const HAS_LETTER = new RegExp(String.raw`\p{L}`, "u");
const ALL_LETTERS = new RegExp(String.raw`\p{L}`, "gu");
const LETTERS_ONLY = new RegExp(String.raw`^[\p{L}'’.-]+$`, "u");

function core(token: string): string {
  return token.replace(EDGE_PUNCTUATION, "");
}
function isCapitalised(word: string): boolean {
  return STARTS_UPPER.test(word);
}
function isAcronym(word: string): boolean {
  return ACRONYM.test(word);
}
function maskWord(token: string): string {
  const w = core(token);
  if (!w || !HAS_LETTER.test(w)) return token;
  const at = token.indexOf(w);
  return token.slice(0, at) + Array.from(w)[0] + "***" + token.slice(at + w.length);
}

/** Mask words that are probably people's names or street addresses. See the file comment for what it misses. */
export function maskLikelyNames(text: string): string {
  const tokens = text.split(" ");
  const words = tokens.map(core);
  const lower = words.map((w) => w.toLowerCase());
  const mask = new Array<boolean>(tokens.length).fill(false);

  const candidate = (i: number) => {
    const w = words[i];
    return (
      !!w &&
      LETTERS_ONLY.test(w) &&
      isCapitalised(w) &&
      !isAcronym(w) &&
      !NOT_NAMES.has(w.toLowerCase())
    );
  };
  const sentenceStart = (i: number) => i === 0 || /[.!?:;]$/.test(tokens[i - 1]);

  for (let i = 0; i < tokens.length; i++) {
    if (!candidate(i)) continue;
    // Opening a sentence a capital is expected: mask only when the next word
    // is a name too ("Siti Aminah called"), or the word follows a title.
    if (sentenceStart(i) && !candidate(i + 1)) continue;
    mask[i] = true;
  }
  for (let i = 0; i < tokens.length; i++) {
    if (NAME_JOINERS.has(lower[i])) {
      if (i > 0 && words[i - 1]) mask[i - 1] = true;
      if (i + 1 < tokens.length && words[i + 1]) mask[i + 1] = true;
    }
    if (HONORIFICS.has(lower[i]) && i + 1 < tokens.length && words[i + 1] && HAS_LETTER.test(words[i + 1])) {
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

/**
 * The one-line hint for the strip, or null when there is nothing safe and
 * useful to show.
 */
export function buildReportSnippet(
  description: unknown,
  max: number = SNIPPET_MAX_CHARS
): string | null {
  if (typeof description !== "string" || description.trim() === "") return null;

  // Fullwidth and other compatibility digits become ASCII, so ０１２… is a
  // digit run too.
  let text = description.normalize("NFKC");
  text = text.replace(FORMAT_CHARS, "").replace(CONTROL_CHARS, " ");
  text = text.replace(SCRIPT_BLOCKS, " ").replace(TAGS, " ").replace(ANGLES, " ").replace(ENTITIES, " ");

  // Emails first, so the URL patterns cannot eat half an address. The masked
  // form is protected from the later passes by a placeholder.
  const masked: string[] = [];
  const keep = (s: string) => {
    masked.push(s);
    return ` \u0001${masked.length - 1}\u0001 `;
  };
  text = text.replace(EMAIL, (m) => keep(maskEmailInText(m)));
  text = text.replace(MARKDOWN_LINK, " $1 ");
  for (const re of URLS) text = text.replace(re, " ");
  text = text.replace(DIGIT_RUN, (m: string, offset: number, whole: string) =>
    isMoneyAmount(m, whole.slice(Math.max(0, offset - 5), offset)) ? m : keep(maskDigitRun(m))
  );
  text = text.replace(EMPTY_BRACKETS, " ");
  text = text.replace(/\s+/g, " ").trim();
  text = maskLikelyNames(text);
  // Re-insert the masks, then drop the padding around them before punctuation.
  text = text
    .replace(/ ?\u0001(\d+)\u0001 ?/g, (_, i) => ` ${masked[Number(i)]} `)
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:!?])/g, "$1")
    .trim();

  const letters = (text.match(ALL_LETTERS) || []).length;
  if (letters < MIN_SNIPPET_LETTERS) return null;

  return cutAtWord(text, max);
}
