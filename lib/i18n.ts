// Simple i18n for English/Malay
export type Language = "en" | "ms";

export const translations = {
  en: {
    // Header
    home: "Home",
    search: "Search",
    reportScam: "Report Scam",
    howItWorks: "How It Works",
    checkNow: "Check Now (Free)",
    
    // Hero
    tagline: "Free Scam Check for Malaysia",
    heroTitle: "Is This a Scammer?",
    heroTitleSub: "Check any phone number or bank account in Malaysia",
    heroDescription: "Paste a phone number, email or bank account to see if anyone has reported it as a scam.",
    
    // Buttons
    reportNow: "Report a Scammer",
    submitReport: "Submit Report",
    
    // Common Scams Section
    commonScamsTitle: "Common Scams in Malaysia",
    commonScamsDescription: "Be aware of these common fraud schemes targeting Malaysians",
    
    // Scam Types
    collectiblesScam: "TCG & Collectibles Scam",
    collectiblesDesc: "Fake sellers of One Piece, Pokemon cards, figurines on Carousell/Facebook",
    preciousMetalsScam: "Gold & Silver Scam",
    preciousMetalsDesc: "Fake precious metals dealers, investment schemes, non-delivery",
    macauScam: "Macau Scam",
    macauDesc: "Phone calls impersonating police, bank officers, or court officials",
    loveScam: "Love Scam",
    loveDesc: "Fake romantic relationships to manipulate victims for money",
    investmentScam: "Investment Scam",
    investmentDesc: "Forex, crypto, or other schemes promising unrealistic returns",
    ecommerceScam: "E-commerce Scam",
    ecommerceDesc: "Fake sellers on platforms like Shopee, Lazada, or Carousell",
    
    // Submit Page
    submitTitle: "Report a Scam",
    submitDescription: "Help protect others by sharing details about suspicious activity",
    scamType: "Scam Type",
    platform: "Platform",
    description: "Description",
    amountLost: "Amount Lost",
    evidence: "Evidence",
    
    // Footer
    disclaimer: "Disclaimer",
    privacy: "Privacy",
    
    // Misc
    selectLanguage: "Language",
    malaysiaTag: "Malaysia",
  },
  ms: {
    // Header
    home: "Utama",
    search: "Semak",
    reportScam: "Lapor Scam",
    howItWorks: "Cara Ia Berfungsi",
    checkNow: "Semak Sekarang (Percuma)",
    
    // Hero
    tagline: "Semakan Scam Percuma di Malaysia",
    heroTitle: "Ini Penipu Ke?",
    heroTitleSub: "Semak nombor telefon atau akaun bank di Malaysia",
    heroDescription: "Tampal nombor telefon, e-mel atau akaun bank untuk lihat sama ada ia pernah dilaporkan sebagai scam.",
    
    // Buttons
    reportNow: "Lapor Scammer",
    submitReport: "Hantar Laporan",
    
    // Common Scams Section
    commonScamsTitle: "Penipuan Biasa di Malaysia",
    commonScamsDescription: "Berhati-hati dengan skim penipuan biasa yang menyasarkan rakyat Malaysia",
    
    // Scam Types
    collectiblesScam: "Penipuan TCG & Koleksi",
    collectiblesDesc: "Penjual palsu One Piece, kad Pokemon, figurin di Carousell/Facebook",
    preciousMetalsScam: "Penipuan Emas & Perak",
    preciousMetalsDesc: "Peniaga logam berharga palsu, skim pelaburan, tidak hantar barang",
    macauScam: "Macau Scam",
    macauDesc: "Panggilan telefon menyamar sebagai polis, pegawai bank, atau mahkamah",
    loveScam: "Love Scam",
    loveDesc: "Hubungan romantik palsu untuk manipulasi mangsa untuk wang",
    investmentScam: "Penipuan Pelaburan",
    investmentDesc: "Forex, crypto, atau skim yang menjanjikan pulangan tidak realistik",
    ecommerceScam: "Penipuan E-dagang",
    ecommerceDesc: "Penjual palsu di platform seperti Shopee, Lazada, atau Carousell",
    
    // Submit Page
    submitTitle: "Lapor Penipuan",
    submitDescription: "Bantu lindungi orang lain dengan berkongsi butiran aktiviti mencurigakan",
    scamType: "Jenis Penipuan",
    platform: "Platform",
    description: "Penerangan",
    amountLost: "Jumlah Kerugian",
    evidence: "Bukti",
    
    // Footer
    disclaimer: "Penafian",
    privacy: "Privasi",
    
    // Misc
    selectLanguage: "Bahasa",
    malaysiaTag: "Malaysia",
  },
} as const;

/** Shown to everyone who has not chosen a language. */
export const DEFAULT_LANGUAGE: Language = "ms";

const STORAGE_KEY = "scamguard-lang";

/** The language picked with the language button, or null. */
export function savedLanguage(): Language | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "en" || stored === "ms" ? stored : null;
  } catch (error) {
    // Storage can be blocked by the browser; the default language still works
    console.warn("could not read the saved language:", error);
    return null;
  }
}

export function setLanguage(lang: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch (error) {
    console.warn("could not save the language:", error);
  }
}
