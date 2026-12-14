/**
 * "Agreed names": the name (a person's or a company's) that at least two
 * SEPARATE reporters gave for the same phone number, bank account or email.
 *
 * The database (get_reported_name_candidates, migration 015) hands over
 * every name given with an identifier on a counted report, each with an
 * opaque source number: active, not disputed, known source; all pre-011
 * reports are one source, so a browser fingerprint never separates
 * reporters; nothing at all for an identifier a moderator removed or whose
 * name a moderator hid, or that has an upheld dispute. This file decides
 * which name, if any, is agreed. Pure functions, no I/O, safe in a client
 * bundle (the copy is used there).
 *
 * Matching only:
 *   - NFKC, case-folded, invisible / control characters dropped,
 *     punctuation removed, whitespace collapsed;
 *   - leading honorifics dropped (encik, puan, mr, dr, dato ...), and the
 *     particles that vary between reporters anywhere (bin, binti, b., bt.,
 *     a/l, a/p, s/o, d/o);
 *   - for a company, trailing suffixes dropped (sdn bhd, berhad,
 *     enterprise, ent, plt, (m) ...).
 * Not a name, never matched: 6 or more digits, an "@", a URL, a generic
 * word ("scammer", "penipu", "unknown", "tak tahu", "n/a" ...), an insult
 * ("bodoh", "babi", "idiot" ...) or an address word ("jalan", "taman",
 * "lot" ...) as any word, a bank or e-wallet name alone, or fewer than 2
 * words and 5 letters after the steps above ("Ali" alone never qualifies),
 * unless it has 2 or more Han characters ("陈伟" qualifies).
 *
 * Agreed: 2 or more separate sources gave the same matching form (person
 * and company names are kept apart). With several agreed names, the one with
 * the most sources is shown (tie: the most recently given, then
 * alphabetical), and the others only as a count. Shown with its qualifier
 * every time (agreedNameQualifier): it may be fake or stolen.
 *
 * The shown text is never one reporter's choice (displayName): only
 * letters, combining marks, spaces and ' . - / ( ) & , are kept; a spelling
 * is shown only when 2 or more separate sources typed it (ignoring case and
 * spacing), and its exact capitals only when 2 or more typed those too;
 * otherwise the matching form is shown, title-cased (so an honorific,
 * "bin" / "binti" or a company suffix one reporter added is not shown).
 * How often a source repeats itself never matters.
 */

export type NameKind = "person" | "company";

export interface AgreedName {
  kind: NameKind;
  /** What displayName chose: a spelling 2+ sources typed, else the matching form, title-cased. */
  display: string;
  /** Separate reporters who gave it (2 or more). */
  sources: number;
  /** Other names that also reached 2 sources: a count only, never listed. */
  otherNames: number;
}

/** One name given with an identifier on a counted report (migration 015). */
export interface NameCandidateJson {
  name_type: string;
  name_value: string;
  source_no: number;
  reported_at: string;
}

/**
 * One row of get_reported_name_candidates / get_named_identifier_candidates
 * (migration 015): one identifier, all its candidates (so PostgREST's
 * max-rows cap can never cut an identifier short).
 */
export interface NameCandidateRow {
  type: string;
  normalized_value: string;
  candidates: NameCandidateJson[];
}

/** The fewest separate sources that make a name agreed. */
export const MIN_AGREEING_SOURCES = 2;
/** A name shorter than this many letters needs at least two words. */
export const MIN_NAME_LETTERS = 5;
/** Longer spellings are not shown (the database already drops over 120). */
export const MAX_NAME_CHARS = 120;

// ---------------------------------------------------------------------------
// Normalising
// ---------------------------------------------------------------------------

// Unicode property escapes need the "u" flag, which the es5 target rejects
// in a literal (same as lib/report-snippet.ts).
const re = (source: string, flags: string) => new RegExp(source, flags);
const INVISIBLE = re(String.raw`[\p{Cc}\p{Cf}\p{Co}\p{Cn}]`, "gu");
const SPACES = re(String.raw`\s+`, "gu");
const DIGIT = re(String.raw`\p{Nd}`, "gu");
const LETTER = re(String.raw`\p{L}`, "gu");
const APOSTROPHES = re("['\u2019`]", "gu");
const NOT_WORD = re(String.raw`[^\p{L}\p{M}\p{N}\s]`, "gu");
const WORD_START = re(String.raw`(^|[-(])(\p{Ll})`, "gu");
const HAS_UPPER = re(String.raw`\p{Lu}`, "u");
const HAS_LOWER = re(String.raw`\p{Ll}`, "u");
const HAN = re(String.raw`\p{Script=Han}`, "gu");
// What a shown name may contain: letters, combining marks, spaces and
// ' . - / ( ) & , (anything else, digits and emoji included, is dropped)
const NOT_SHOWN = re(String.raw`[^\p{L}\p{M}\s'.\-/()&,]`, "gu");
const EDGE_PUNCT = re(String.raw`^[\s'.\-/&,]+|[\s'\-/&,]+$`, "gu");

/** NFKC, control / format / invisible characters dropped, whitespace collapsed. */
export function cleanSpelling(raw: string): string {
  return raw.normalize("NFKC").replace(INVISIBLE, "").replace(SPACES, " ").trim();
}

// Whole leading words, after punctuation is removed ("Dato'" -> "dato").
const HONORIFICS = new Set([
  "encik", "en", "puan", "pn", "cik", "tuan", "mr", "mrs", "ms", "miss", "mdm", "madam", "dr",
  "haji", "hj", "hajah", "hjh", "dato", "datuk", "datin", "tan sri", "puan sri", "sir",
]);
// Anywhere in a personal name: "bin", "binti", "b.", "bt.", "bte" ("a/l",
// "a/p", "s/o", "d/o" are handled before punctuation is removed).
const PARTICLES = new Set(["bin", "binti", "binte", "bte", "bt", "b"]);
const SLASH_PARTICLES = /(^|\s)(?:a\s*\/\s*[lp]|s\s*\/\s*o|d\s*\/\s*o)(?=\s|$)/g;
// Trailing words of a company name.
const COMPANY_SUFFIXES = new Set([
  "sdn", "bhd", "berhad", "sendirian", "enterprise", "enterprises", "ent", "plt", "ltd", "limited",
  "pte", "co", "m",
]);

// Not a name when any word is one of these: insults (Malay, English,
// romanised Chinese dialects) and address words.
const INSULTS = new Set([
  "bodoh", "babi", "sial", "bangsat", "anjing", "pukimak", "puki", "pukima", "lancau", "lanjiao", "lanjiau",
  "cibai", "chibai", "cipai", "kanina", "knn", "kninabeh", "nabeh", "celaka", "keparat", "sundal", "jahanam",
  "bangang", "bengap", "bebal", "bahlul", "sohai", "stupid", "idiot", "bastard", "moron", "dumb", "fuck",
  "fucker", "fucking", "fk", "shit", "bitch", "asshole", "jerk", "loser", "thief", "pencuri", "penyamun",
]);
const ADDRESS_WORDS = new Set([
  "jalan", "jln", "lorong", "lrg", "taman", "tmn", "kampung", "kampong", "kg", "blok", "no", "lot",
  "tingkat", "persiaran", "lebuh",
]);

// Values that are not a name. Matched as whole words in the matching form.
const GENERIC_PHRASES = [
  "scammer", "scammers", "scam", "penipu", "penipuan", "unknown", "tak tahu", "tidak tahu", "x tahu",
  "tak tau", "tidak pasti", "tak pasti", "not sure", "n a", "na", "nil", "none", "null", "no name",
  "tiada", "tiada nama", "tak ada", "takde", "anonymous", "anon", "unnamed", "test",
];
// A bank or e-wallet name alone: what is left after BANK_FILLER words go.
const BANK_FILLER = new Set(["bank", "berhad", "bhd", "islamic", "islam", "malaysia", "group", "the", "msia"]);
const BANK_NAMES = new Set([
  "", "maybank", "malayan banking", "cimb", "public", "pbb", "rhb", "hong leong", "hlb", "ambank", "am",
  "bsn", "simpanan nasional", "rakyat", "affin", "alliance", "ocbc", "hsbc", "uob", "standard chartered",
  "agro", "agrobank", "muamalat", "mbsb", "kfh", "kuwait finance house", "al rajhi", "citibank", "citi",
  "touch n go", "touch n go ewallet", "tng", "tng ewallet", "boost", "grabpay", "grab", "shopeepay",
  "bigpay", "mae", "duitnow", "gx", "aeon", "bank negara",
]);

const URL_LIKE = /(https?:|www\.|\.(?:com|net|org|my|io|co|xyz|shop|site|online|app|info|biz|me|link|top|store|ly)(?:\b|\/))/i;

function hasPhrase(tokens: string[], phrase: string): boolean {
  const words = phrase.split(" ");
  for (let i = 0; i + words.length <= tokens.length; i++) {
    if (words.every((w, j) => tokens[i + j] === w)) return true;
  }
  return false;
}

/**
 * The form two spellings must share to be the same name, or null when the
 * value is not a name this site will show.
 */
export function nameMatchKey(kind: NameKind, raw: string): string | null {
  if (typeof raw !== "string") return null;
  const clean = cleanSpelling(raw);
  if (clean === "" || Array.from(clean).length > MAX_NAME_CHARS) return null;
  if ((clean.match(DIGIT) ?? []).length >= 6) return null;
  if (clean.includes("@") || URL_LIKE.test(clean)) return null;

  const folded = clean.toLowerCase().replace(SLASH_PARTICLES, " ");
  let tokens = folded
    .replace(APOSTROPHES, "")
    .replace(NOT_WORD, " ")
    .split(SPACES)
    .filter(Boolean);

  if (GENERIC_PHRASES.some((p) => hasPhrase(tokens, p))) return null;
  if (tokens.some((t) => INSULTS.has(t) || ADDRESS_WORDS.has(t))) return null;
  const bankCore = tokens.filter((t) => !BANK_FILLER.has(t)).join(" ");
  if (BANK_NAMES.has(bankCore)) return null;

  // leading honorifics (one or two words: "tan sri", "puan sri")
  for (let changed = true; changed && tokens.length > 0; ) {
    changed = false;
    if (tokens.length > 1 && HONORIFICS.has(`${tokens[0]} ${tokens[1]}`)) {
      tokens = tokens.slice(2);
      changed = true;
    } else if (HONORIFICS.has(tokens[0])) {
      tokens = tokens.slice(1);
      changed = true;
    }
  }
  if (kind === "company") {
    while (tokens.length > 1 && COMPANY_SUFFIXES.has(tokens[tokens.length - 1])) tokens = tokens.slice(0, -1);
  } else {
    tokens = tokens.filter((t) => !PARTICLES.has(t));
  }
  if (tokens.length === 0) return null;
  const letters = (tokens.join("").match(LETTER) ?? []).length;
  if (letters === 0) return null;
  const han = (tokens.join("").match(HAN) ?? []).length;
  if (tokens.length < 2 && letters < MIN_NAME_LETTERS && han < 2) return null;
  return tokens.join(" ");
}

// ---------------------------------------------------------------------------
// The shown spelling
// ---------------------------------------------------------------------------

const LOWER_WORDS = new Set(["bin", "binti", "binte", "bte", "bt", "bt.", "b.", "a/l", "a/p", "s/o", "d/o", "@"]);
const UPPER_WORDS = new Set(["plt", "(m)", "llc", "pte"]);

function capitalise(word: string): string {
  return word.replace(WORD_START, (_m, pre: string, ch: string) => pre + ch.toUpperCase());
}

/**
 * A spelling typed all in capitals or all in small letters, title-cased:
 * "AHMAD FAIZAL BIN ISMAIL" -> "Ahmad Faizal bin Ismail", "maju jaya sdn
 * bhd" -> "Maju Jaya Sdn Bhd". A mixed-case spelling is kept as typed.
 */
export function titleCaseName(spelling: string): string {
  const hasUpper = HAS_UPPER.test(spelling);
  const hasLower = HAS_LOWER.test(spelling);
  if (hasUpper && hasLower) return spelling;
  return spelling
    .toLowerCase()
    .split(" ")
    .map((w, i) => (i > 0 && LOWER_WORDS.has(w) ? w : UPPER_WORDS.has(w) ? w.toUpperCase() : capitalise(w)))
    .join(" ");
}

// ---------------------------------------------------------------------------
// Agreeing
// ---------------------------------------------------------------------------

export interface NameCandidate {
  kind: NameKind;
  value: string;
  sourceNo: number;
  reportedAt: string;
}

const time = (iso: string) => {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
};

/**
 * A spelling as it may be shown: NFKC, invisible characters dropped, then
 * only letters, combining marks, spaces and ' . - / ( ) & , kept (digits,
 * emoji and other symbols dropped), whitespace collapsed, stray punctuation
 * trimmed from the ends.
 */
export function shownCharacters(raw: string): string {
  return cleanSpelling(raw).replace(NOT_SHOWN, " ").replace(SPACES, " ").replace(EDGE_PUNCT, "").trim();
}

type Tally = { sources: Set<number>; latest: number };
const tally = (): Tally => ({ sources: new Set(), latest: 0 });
const add = (t: Tally, sourceNo: number, at: number) => {
  t.sources.add(sourceNo);
  t.latest = Math.max(t.latest, at);
};
/** Most sources, then most recent, then alphabetical. Never how many rows. */
function best<T extends Tally>(entries: Array<[string, T]>, min: number): [string, T] | null {
  const ok = entries.filter(([, t]) => t.sources.size >= min);
  ok.sort(([aText, a], [bText, b]) => b.sources.size - a.sources.size || b.latest - a.latest || (aText < bText ? -1 : aText > bText ? 1 : 0));
  return ok[0] ?? null;
}

type SpellingGroup = Tally & { exact: Map<string, Tally> };

/**
 * The text shown for an agreed name: a spelling (case and spacing ignored)
 * that 2 or more of its sources typed, with the capitals 2 or more typed
 * if any did (title-cased otherwise); else the matching form, title-cased.
 */
function displayName(key: string, spellings: Map<string, SpellingGroup>): string {
  const spelling = best(Array.from(spellings.entries()), MIN_AGREEING_SOURCES);
  if (!spelling) return titleCaseName(key);
  const exact = best(Array.from(spelling[1].exact.entries()), MIN_AGREEING_SOURCES);
  return titleCaseName(exact ? exact[0] : spelling[0]);
}

/** The agreed name among one identifier's candidates, or null. */
export function agreeOnName(candidates: NameCandidate[]): AgreedName | null {
  type Group = Tally & { kind: NameKind; key: string; spellings: Map<string, SpellingGroup> };
  const groups = new Map<string, Group>();

  for (const c of candidates) {
    if (!Number.isInteger(c.sourceNo)) continue;
    const key = nameMatchKey(c.kind, c.value);
    if (!key) continue;
    const id = `${c.kind}\u0000${key}`;
    const at = time(c.reportedAt);
    let g = groups.get(id);
    if (!g) {
      g = { kind: c.kind, key, ...tally(), spellings: new Map() };
      groups.set(id, g);
    }
    add(g, c.sourceNo, at);
    const shown = shownCharacters(c.value);
    if (!shown) continue;
    const folded = shown.toLowerCase();
    let s = g.spellings.get(folded);
    if (!s) {
      s = { ...tally(), exact: new Map() };
      g.spellings.set(folded, s);
    }
    add(s, c.sourceNo, at);
    let e = s.exact.get(shown);
    if (!e) {
      e = tally();
      s.exact.set(shown, e);
    }
    add(e, c.sourceNo, at);
  }

  const agreed = Array.from(groups.values())
    .filter((g) => g.sources.size >= MIN_AGREEING_SOURCES)
    .sort((a, b) => b.sources.size - a.sources.size || b.latest - a.latest || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  if (agreed.length === 0) return null;

  const top = agreed[0];
  return {
    kind: top.kind,
    display: displayName(top.key, top.spellings),
    sources: top.sources.size,
    otherNames: agreed.length - 1,
  };
}

/**
 * Agreed names per identifier ("type:value", as storyKey) from the rows of
 * get_reported_name_candidates / get_named_identifier_candidates, in row
 * order. Rows and candidates of any other shape are skipped.
 */
export function agreedNamesFromRows(rows: unknown): Map<string, AgreedName> {
  const byKey = new Map<string, NameCandidate[]>();
  if (Array.isArray(rows)) {
    for (const row of rows as Partial<NameCandidateRow>[]) {
      if (!row || typeof row !== "object") continue;
      if (typeof row.type !== "string" || typeof row.normalized_value !== "string") continue;
      if (!Array.isArray(row.candidates)) continue;
      const key = nameKey(row.type, row.normalized_value);
      const list = byKey.get(key) ?? [];
      for (const raw of row.candidates as Partial<NameCandidateJson>[]) {
        if (!raw || typeof raw !== "object") continue;
        if (raw.name_type !== "name" && raw.name_type !== "company") continue;
        if (typeof raw.name_value !== "string" || typeof raw.reported_at !== "string") continue;
        const sourceNo = Number(raw.source_no);
        if (!Number.isInteger(sourceNo)) continue;
        list.push({
          kind: raw.name_type === "company" ? "company" : "person",
          value: raw.name_value,
          sourceNo,
          reportedAt: raw.reported_at,
        });
      }
      byKey.set(key, list);
    }
  }
  const out = new Map<string, AgreedName>();
  for (const [key, list] of Array.from(byKey.entries())) {
    const agreed = agreeOnName(list);
    if (agreed) out.set(key, agreed);
  }
  return out;
}

/** The database type and value of an identifier, as one map key. */
export function nameKey(dataType: string, normalizedValue: string): string {
  return `${dataType}:${normalizedValue}`;
}

/** What parseLeaderboardRows accepts from a (possibly cached) row: anything else is null. */
export function parseAgreedName(raw: unknown): AgreedName | null {
  if (!raw || typeof raw !== "object") return null;
  const { kind, display, sources, otherNames } = raw as Record<string, unknown>;
  if (kind !== "person" && kind !== "company") return null;
  if (typeof display !== "string" || display.trim() === "" || Array.from(display).length > MAX_NAME_CHARS) return null;
  if (typeof sources !== "number" || !Number.isInteger(sources) || sources < MIN_AGREEING_SOURCES) return null;
  if (typeof otherNames !== "number" || !Number.isInteger(otherNames) || otherNames < 0) return null;
  return { kind, display, sources, otherNames };
}

// ---------------------------------------------------------------------------
// Wording (EN / MS). Never says the identifier, or the person, is a scammer.
// ---------------------------------------------------------------------------

export const AGREED_NAME_COPY = {
  en: {
    given: (kind: NameKind, n: number) => `${kind === "company" ? "Company name" : "Name"} given by ${n} reporters`,
    caveat: "may be fake or stolen",
    others: (n: number) => (n === 1 ? "+1 other name" : `+${n} other names`),
  },
  ms: {
    given: (kind: NameKind, n: number) => `${kind === "company" ? "Nama syarikat" : "Nama"} diberi oleh ${n} pelapor`,
    caveat: "mungkin palsu atau dicuri",
    others: (n: number) => `+${n} nama lain`,
  },
} as const;

/** "Name given by 2 reporters · may be fake or stolen", and in Malay. */
export function agreedNameQualifier(name: Pick<AgreedName, "kind" | "sources">, lang: "en" | "ms"): string {
  const c = AGREED_NAME_COPY[lang];
  return `${c.given(name.kind, name.sources)} · ${c.caveat}`;
}
