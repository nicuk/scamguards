/**
 * The one list of bank lines to call after a scam. Every guide prints it from
 * here (bankHotlineList), so a number cannot be right in one guide and wrong
 * in another: in Dec 2026 six guides gave a Public Bank number that is not on
 * Public Bank's own contact page.
 *
 * Only a number the bank itself publishes goes in, with the page it was read
 * on and the date. `allDay` is set only when that page says 24 hours. A bank
 * whose number could not be confirmed (Affin Bank, Dec 2026) is left out, and
 * the list tells its customers where to find the number instead.
 * Pinned by lib/__tests__/bank-hotlines.test.ts.
 */
export interface BankHotline {
  bank: string;
  number: string;
  allDay: boolean;
  source: string;
  checked: string;
}

export const BANK_HOTLINES: readonly BankHotline[] = [
  {
    bank: "Maybank",
    number: "03-5891 4744",
    allDay: true,
    source: "https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/security_alert/new-scam-alert.page",
    checked: "2026-12-15",
  },
  {
    bank: "CIMB",
    number: "03-6204 7788",
    allDay: true,
    source:
      "https://www.cimb.com.my/en/personal/help-support/security-and-fraud/security-and-fraud-awareness/reporting-instructions-personal.html",
    checked: "2026-12-15",
  },
  {
    bank: "Public Bank",
    number: "03-2177 3555",
    allDay: true,
    source: "https://www.pbebank.com/en/contact-us/",
    checked: "2026-12-15",
  },
  {
    bank: "RHB",
    number: "03-9206 8118",
    allDay: true,
    source: "https://www.rhbgroup.com/others/contact-us/index.html",
    checked: "2026-12-15",
  },
  {
    bank: "Hong Leong Bank",
    number: "03-7626 8899",
    allDay: true,
    source: "https://www.hlb.com.my/en/personal-banking/help-support/contact-us.html",
    checked: "2026-12-15",
  },
  {
    bank: "Bank Islam",
    number: "03-2690 0900",
    allDay: true,
    source: "https://www.bankislam.com/contact-us/",
    checked: "2026-12-15",
  },
  {
    bank: "AmBank",
    number: "03-2178 8888",
    allDay: false,
    source: "https://www.ambank.com.my/",
    checked: "2026-12-15",
  },
  {
    bank: "Bank Rakyat",
    number: "1300-80-5454",
    allDay: false,
    source: "https://www.bankrakyat.com.my/",
    checked: "2026-12-15",
  },
  {
    bank: "BSN",
    number: "03-2613 1900",
    allDay: false,
    source: "https://www.bsn.com.my/page/contact-us",
    checked: "2026-12-15",
  },
];

/** The list as article text (the blog's light markup): bullets, then where other banks' customers look. */
export function bankHotlineList(lang: "en" | "ms"): string {
  const bullets = BANK_HOTLINES.map(
    (h) => `- **${h.bank}**: ${h.number}${h.allDay ? (lang === "ms" ? " (24 jam)" : " (24 hours)") : ""}`
  ).join("\n");
  const others =
    lang === "ms"
      ? "Bank lain: guna nombor di belakang kad bank anda atau di laman web rasmi bank. Jangan guna nombor yang diberi dalam SMS atau oleh pemanggil."
      : "Another bank: use the number on the back of your card or on the bank's official website. Never use a number from an SMS or a caller.";
  return `${bullets}\n\n${others}`;
}
