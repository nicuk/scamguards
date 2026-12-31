import type { Language } from "@/lib/i18n";

/**
 * Malay for the messages the forms can show: those the server sends back
 * (app/api/*, lib/submission.ts, lib/dispute.ts) and those the browser checks
 * find (lib/utils/validation.ts). lib/__tests__/error-messages.test.ts fails
 * when one of those files has a message that is missing here.
 */
const MALAY: Record<string, string> = {
  // Sending a report
  "Too many reports from here. Please try again later.": "Terlalu banyak laporan dihantar dari sini. Sila cuba lagi kemudian.",
  "Your screenshot could not be uploaded, so nothing was saved. Please try again.":
    "Tangkapan skrin anda tidak dapat dimuat naik, jadi tiada apa yang disimpan. Sila cuba lagi.",
  "Failed to create report": "Laporan tidak dapat dibuat. Sila cuba lagi.",
  "Internal server error": "Ada masalah pada pihak kami. Sila cuba lagi.",
  "At least one data point is required": "Sila isi sekurang-kurangnya satu maklumat",
  "Invalid data point": "Maklumat tidak sah",
  "Invalid data point type": "Jenis maklumat tidak sah",
  "Invalid data point value": "Maklumat tidak sah",
  "Details cannot contain < or >, control characters or invisible formatting characters":
    "Maklumat tidak boleh mengandungi < atau >, atau aksara yang tidak kelihatan",
  "Please enter a valid email address": "Sila masukkan alamat e-mel yang sah",
  "Invalid description": "Penerangan tidak sah",
  "Invalid request body": "Permintaan tidak sah",
  "Evidence file must be less than 5MB": "Fail bukti mesti kurang daripada 5MB",
  "Evidence must be an image file (JPEG, PNG, WebP, or GIF)": "Bukti mesti dalam bentuk gambar (JPEG, PNG, WebP atau GIF)",
  "Invalid data points": "Maklumat tidak sah",
  "Invalid scam type": "Jenis scam tidak sah",
  // Reading a pasted message or story
  "Text is required": "Sila tampal atau tulis sesuatu dahulu",
  "Text too short. Please provide more details.": "Teks terlalu pendek. Sila beri lebih banyak maklumat.",
  "Text too long. Maximum 10,000 characters.": "Teks terlalu panjang. Maksimum 10,000 aksara.",
  "Text too long. Maximum 15,000 characters.": "Teks terlalu panjang. Maksimum 15,000 aksara.",
  "Failed to extract data. Please try again or enter manually.":
    "Mesej itu tidak dapat dibaca. Sila cuba lagi atau isi sendiri.",
  "Please provide more details about the scam incident.": "Sila beri lebih banyak maklumat tentang apa yang berlaku.",
  "Failed to analyze report. Please try again or enter manually.":
    "Cerita anda tidak dapat dibaca. Sila cuba lagi atau isi sendiri.",
  // Disputes
  "Too many disputes from here. Please try again later.": "Terlalu banyak pertikaian dihantar dari sini. Sila cuba lagi kemudian.",
  "Too many disputes from here are waiting for review. Please try again later.":
    "Terlalu banyak pertikaian dari sini sedang menunggu semakan. Sila cuba lagi kemudian.",
  "Could not record the dispute": "Pertikaian tidak dapat direkodkan. Sila cuba lagi.",
  "Disputed information is required": "Sila nyatakan maklumat yang dipertikaikan",
  "Please enter what you are disputing": "Sila nyatakan apa yang anda pertikaikan",
  "Reason is required": "Sila beri sebab",
  "Valid email is required": "Sila masukkan alamat e-mel yang sah",
  // Sponsor enquiries
  "Too many enquiries from here. Please try again later, or email us directly.":
    "Terlalu banyak pertanyaan dihantar dari sini. Sila cuba lagi kemudian, atau e-mel kami terus.",
  "Name is required": "Sila isi nama anda",
  "Could not save your enquiry. Please try again.": "Pertanyaan anda tidak dapat disimpan. Sila cuba lagi.",
  // Searching
  "No search inputs provided": "Tiada maklumat untuk disemak",
  "Value is required": "Sila isi maklumat ini",
  "Please enter a valid Malaysian phone number": "Sila masukkan nombor telefon Malaysia yang sah",
  "Please enter a valid URL": "Sila masukkan alamat laman web yang sah",
  "Please enter a valid wallet address": "Sila masukkan alamat wallet yang sah",
  "Please enter a valid Telegram username": "Sila masukkan username Telegram yang sah",
};

/** Messages with a limit in them. */
const MALAY_PATTERNS: [RegExp, string][] = [
  [/^At most (\d+) data points per report$/, "Paling banyak $1 maklumat bagi setiap laporan"],
  [/^Each detail must be (\d+) characters or fewer$/, "Setiap maklumat mesti $1 aksara atau kurang"],
  [/^Description must be (\d+) characters or fewer$/, "Penerangan mesti $1 aksara atau kurang"],
  [/^Disputed information must be (\d+) characters or fewer$/, "Maklumat yang dipertikaikan mesti $1 aksara atau kurang"],
  [/^Bid must be at least \$(\d+)$/, "Bida mesti sekurang-kurangnya $$$1"],
  [/^Reason must be (\d+) characters or fewer$/, "Sebab mesti $1 aksara atau kurang"],
];

/** The Malay for a message, or null when it has none. */
export function malayErrorMessage(message: string): string | null {
  if (Object.prototype.hasOwnProperty.call(MALAY, message)) return MALAY[message];
  for (const [pattern, malay] of MALAY_PATTERNS) {
    if (pattern.test(message)) return message.replace(pattern, malay);
  }
  return null;
}

/** A message in the visitor's language; Malay falls back to a general one. */
export function errorMessage(message: string, lang: Language): string {
  if (lang !== "ms") return message;
  return malayErrorMessage(message) ?? "Ada masalah. Sila cuba lagi.";
}
