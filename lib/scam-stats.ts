/**
 * Malaysia's online-scam figures, in one place, each with its period and source.
 *
 * Two sets, which must not be mixed:
 * - ANNUAL: the Home Ministry's written reply to Parliament, November 2026.
 *   It supersedes the January 2026 reply (RM2.77 billion for 2025).
 * - BY_TYPE: the police breakdown for January to November 2025, released on
 *   8 December 2025. The site used to label these numbers "2024".
 *   A full-year breakdown with cases for every type was not published in the
 *   reports we read, so say "January to November 2025" next to any of them.
 *
 * lib/__tests__/scam-claims.test.ts fails if the old labels come back.
 */

export const ANNUAL_SOURCE = {
  label: "Home Ministry reply to Parliament, reported by Malay Mail (Nov 2026)",
  url: "https://www.malaymail.com/news/malaysia/2026/11/17/malaysians-lost-rm695b-to-online-scams-since-2023-home-ministry-says/243564",
};

export const BY_TYPE_SOURCE = {
  label: "PDRM figures for January to November 2025, reported by The Vibes (Dec 2025)",
  url: "https://www.thevibes.com/articles/news/116658/malaysia-hit-with-over-67000-online-crime-cases-in-11-months-losses-surpass-rm2.7-billion",
};

/** Losses in RM billion and cases recorded by the police, by full year. */
export const ANNUAL = {
  2023: { lossesBn: 1.22, cases: 34495 },
  2024: { lossesBn: 1.57, cases: 35368 },
  2025: { lossesBn: 2.97, cases: 66204 },
} as const;

/** January to August 2026, from the same reply. */
export const YEAR_TO_DATE = { period: "January to August 2026", lossesBn: 1.18, cases: 45683 } as const;

/** Police breakdown, January to November 2025. Losses in RM million. */
export const BY_TYPE = {
  investment: { cases: 9296, lossesM: 1370 },
  telecom: { cases: 28698, lossesM: 715.7 },
  eFinance: { cases: 5853, lossesM: 458.1 },
  ecommerce: { cases: 14881, lossesM: 123.7 },
  loan: { cases: 8029, lossesM: 59.1 },
  love: { cases: 978, lossesM: 43.7 },
} as const;

/** Rise in losses from 2024 to 2025, in whole percent. */
export const LOSS_INCREASE_2025_PERCENT = Math.round(
  (ANNUAL[2025].lossesBn / ANNUAL[2024].lossesBn - 1) * 100
);

export const THREE_YEAR_LOSSES_BN = Number(
  (ANNUAL[2023].lossesBn + ANNUAL[2024].lossesBn + ANNUAL[2025].lossesBn).toFixed(2)
);
