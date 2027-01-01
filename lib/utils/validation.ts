/**
 * Validate Malaysian phone number
 */
export function isValidMalaysianPhone(phone: string): boolean {
  // Remove all non-digit characters
  const digits = phone.replace(/\D/g, "");
  
  // Check for valid Malaysian mobile/landline patterns
  // Mobile: 01X-XXX XXXX (10-11 digits with country code = 11-12 digits)
  // With +60: 601X XXX XXXX
  
  // Without country code
  if (digits.startsWith("01")) {
    return digits.length >= 10 && digits.length <= 11;
  }
  
  // With country code
  if (digits.startsWith("60")) {
    return digits.length >= 11 && digits.length <= 12;
  }
  
  // Landline (less strict)
  if (digits.startsWith("03") || digits.startsWith("04") || 
      digits.startsWith("05") || digits.startsWith("06") || 
      digits.startsWith("07") || digits.startsWith("08") || 
      digits.startsWith("09")) {
    return digits.length >= 9 && digits.length <= 10;
  }
  
  return false;
}

/**
 * The one email shape ScamGuards stores and publishes: a plain address with
 * one @, letters/digits and . ! # $ & * + / = ? ^ _ ~ - before it, a
 * dotted host name after it and a letters-only top-level domain. No
 * whitespace, quotes, brackets, backslashes or < >, so a stored address can
 * never carry markup. Upper case is allowed here; stored values are lower
 * case (normalizeEmail). No % either: the check URL is decoded twice
 * (Next, then canonicalizeIdentifier), so a stored "a%41b@x.co" would open
 * the page of "aab@x.co" instead of its own.
 *
 * A string, not a RegExp, so the SQL side can be pinned against it: the
 * same pattern is used in supabase/migrations/013_leaderboard.sql.
 */
export const EMAIL_PATTERN =
  "^[A-Za-z0-9.!#$&*+/=?^_~-]{1,64}@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}$";
export const MAX_EMAIL_LENGTH = 254;
const EMAIL_RE = new RegExp(EMAIL_PATTERN);

export function isValidEmail(email: string): boolean {
  return email.length <= MAX_EMAIL_LENGTH && EMAIL_RE.test(email);
}

/**
 * Characters no identifier (phone, account, username, wallet, name...) may
 * contain: control characters, the Unicode line/paragraph separators, < or
 * > (what markup needs), and the invisible bidi and zero-width characters
 * (U+202A-U+202E, U+2066-U+2069, U+200B-U+200D, U+FEFF) that make one
 * value look like another. Identifiers are not prose.
 *
 * Collapse ordinary whitespace first (collapseWhitespace): a tab or line
 * break pasted into a detail is harmless and should not reject the report.
 */
const UNSAFE_IDENTIFIER_CHARS =
  /[\u0000-\u001f\u007f-\u009f\u200b-\u200d\u2028-\u202e\u2066-\u2069\ufeff<>]/;

export function hasUnsafeIdentifierChars(value: string): boolean {
  return UNSAFE_IDENTIFIER_CHARS.test(value);
}

/** Runs of ASCII whitespace (space, tab, CR, LF, FF, VT) become one space; trimmed. */
export function collapseWhitespace(value: string): string {
  return value.replace(/[ \t\r\n\f\v]+/g, " ").trim();
}

/**
 * Validate URL format
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate crypto wallet address (basic check)
 */
export function isValidCryptoWallet(wallet: string): boolean {
  // Ethereum/BSC
  if (/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
    return true;
  }
  // Bitcoin
  if (/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(wallet)) {
    return true;
  }
  // Bitcoin Bech32
  if (/^bc1[a-z0-9]{39,59}$/.test(wallet)) {
    return true;
  }
  return false;
}

/**
 * Validate Telegram username
 */
export function isValidTelegramUsername(username: string): boolean {
  // Remove @ if present
  const cleaned = username.startsWith("@") ? username.substring(1) : username;
  // Telegram usernames: 5-32 chars, alphanumeric + underscore
  return /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(cleaned);
}

/**
 * Auto-detect input type from raw user input.
 * Used by the hero search to skip the type selector.
 */
export function detectInputType(input: string): string {
  const trimmed = input.trim();

  if (trimmed.includes("@")) return "email";

  if (/^https?:\/\//i.test(trimmed)) return "website";

  if (/^0x[a-fA-F0-9]{40}$/.test(trimmed) || /^bc1[a-z0-9]{39,59}$/.test(trimmed)) {
    return "crypto_wallet";
  }

  if (trimmed.startsWith("@") && /^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(trimmed)) {
    return "telegram";
  }

  const digits = trimmed.replace(/\D/g, "");

  // Only a complete phone number counts: many bank accounts also start with 0
  // or 60. This is a guess for the label and the report form; the search looks
  // a number up as both (lookupsFor in lib/search.ts)
  if (trimmed.startsWith("+60") || isValidMalaysianPhone(trimmed)) {
    return "phone";
  }

  // Bank account: 10-16 digits (no leading 0 pattern that matches phone)
  if (/^\d[\d\s-]{8,18}\d$/.test(trimmed) && digits.length >= 10 && digits.length <= 16) {
    return "bank_account";
  }

  // Mostly digits = likely phone
  if (digits.length >= 7 && digits.length / trimmed.replace(/\s/g, "").length > 0.7) {
    return "phone";
  }

  // Mostly non-digit, non-symbol characters = likely a name
  // Covers ASCII, CJK, Malay/Latin-extended, accented characters
  const nonSpace = trimmed.replace(/\s/g, "");
  const digitAndSymbolCount = nonSpace.replace(/[^0-9@#$%^&*()_+=\[\]{}<>|\\\/~`]/g, "").length;
  if (nonSpace.length > 0 && digitAndSymbolCount / nonSpace.length < 0.3) {
    return "name";
  }

  return "phone";
}

/**
 * Validate data point based on type
 */
export function validateDataPoint(
  type: string,
  value: string
): { valid: boolean; error?: string } {
  if (!value || value.trim() === "") {
    return { valid: false, error: "Value is required" };
  }

  switch (type) {
    case "phone":
    case "whatsapp":
      if (!isValidMalaysianPhone(value)) {
        return { 
          valid: false, 
          error: "Please enter a valid Malaysian phone number" 
        };
      }
      break;
    case "email":
      if (!isValidEmail(value)) {
        return { valid: false, error: "Please enter a valid email address" };
      }
      break;
    case "website":
      if (!isValidUrl(value)) {
        return { valid: false, error: "Please enter a valid URL" };
      }
      break;
    case "crypto_wallet":
      if (!isValidCryptoWallet(value)) {
        return { 
          valid: false, 
          error: "Please enter a valid wallet address" 
        };
      }
      break;
    case "telegram":
      if (!isValidTelegramUsername(value)) {
        return { 
          valid: false, 
          error: "Please enter a valid Telegram username" 
        };
      }
      break;
  }

  return { valid: true };
}
