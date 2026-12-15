/**
 * The share preview card for /check/<type>/<id> (1200x630, next/og): what
 * WhatsApp and Facebook show when the link is pasted.
 *
 * Built to read at WhatsApp's thumbnail width (about 300 px, a quarter of
 * the image): the identifier is the largest thing on the card, the reporter
 * count sits in a high-contrast pill, and the "not verified" line is on
 * every card. next/og bundles one font (Noto Sans, regular weight only), so
 * emphasis comes from size, colour and a sideways text shadow (faux bold).
 *
 * checkOgSubject decides whether a card may show the identifier at all: only
 * for a valid identifier with an active report whose page is indexable. For
 * a page that is noindex (upheld dispute, moderator removal), not found, or
 * a read that failed, it returns null and the route serves the site's
 * generic image (lib/og/generic-og-image.tsx), with no identifier.
 *
 * A name that two or more separate reporters gave (lib/agreed-names.ts) is
 * one line under the identifier, smaller, with its qualifier on the line
 * below it ("Name given by 2 reporters · may be fake or stolen", and in
 * Malay). The identifier stays the headline. The name is never in the
 * image's alt text or in og:title.
 */

import { checkPageRobots, loadCheckAggregate } from "@/lib/check-page-data";
import { keepCheckPageShortLived } from "@/lib/check-page-cache";
import { getLeaderboardCount } from "@/lib/leaderboard-data";
import { identifierHeadline, publicScamTypes, typeNoun } from "@/lib/check-page-seo";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import { NOT_VERIFIED_LINE, reportersPhrase } from "@/lib/share";
import { AGREED_NAME_COPY, agreedNameQualifier, type AgreedName } from "@/lib/agreed-names";
import {
  canonicalizeIdentifier,
  isCheckType,
  isValidCanonicalIdentifier,
  type CheckType,
} from "@/lib/utils/check-url";

/**
 * next/og marks every image "immutable, max-age=31536000" unless told
 * otherwise, and Next serves a cached route's stored headers as they are:
 * a card could then outlive an upheld dispute for a year in a browser or
 * CDN. Same lifetime as the page instead.
 */
export const CHECK_OG_CACHE_CONTROL = "public, max-age=0, s-maxage=300, stale-while-revalidate=60";

export const CHECK_OG_ALT = "A number, account or email reported on ScamGuards Malaysia. Reports by the public, not verified.";

export interface CheckOgSubject {
  type: CheckType;
  /** As the check page's title shows it. */
  headline: string;
  distinctSources: number;
  /** Known scam type keys, first seen first. */
  scamTypes: string[];
  /** The agreed name, or null (always null when the page is noindex). */
  name: AgreedName | null;
}

type Loader = typeof loadCheckAggregate;
type Counter = typeof getLeaderboardCount;

/**
 * The card's facts, or null for the generic image. The count is the one the
 * public list shows (getLeaderboardCount), the check page's own when the
 * identifier is not on the list. Never throws.
 */
export async function checkOgSubject(
  rawType: string,
  rawId: string,
  load: Loader = loadCheckAggregate,
  listCount: Counter = getLeaderboardCount
): Promise<CheckOgSubject | null> {
  if (!isCheckType(rawType)) return null;
  let id = rawId;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    /* keep it as it came */
  }
  const canonical = canonicalizeIdentifier(rawType, id);
  if (!isValidCanonicalIdentifier(rawType, canonical)) return null;
  try {
    const aggregate = await load(rawType, canonical);
    if (!aggregate || checkPageRobots(aggregate)) return null;
    return {
      type: rawType,
      headline: identifierHeadline(rawType, canonical),
      distinctSources: (await listCount(rawType, canonical)) ?? aggregate.distinctSources,
      scamTypes: publicScamTypes(aggregate.reports.map((r) => r.scam_type)),
      name: aggregate.agreedName ?? null,
    };
  } catch (error) {
    console.error("check share image: read failed, serving the generic image:", error instanceof Error ? error.message : error);
    await keepCheckPageShortLived("a failed share image read");
    return null;
  }
}

/** Width of the identifier's column: the card's 1200 px less 64 px each side. */
export const HEADLINE_MAX_WIDTH = 1072;

// Advance widths of Noto Sans Regular (the one font next/og bundles), in em,
// for the characters identifiers are made of. Unknown characters count wide.
const ADVANCE: Record<string, number> = {
  " ": 0.26, "-": 0.322, ".": 0.268, "@": 0.899, "_": 0.457, "+": 0.572, "…": 0.9,
  a: 0.561, b: 0.615, c: 0.48, d: 0.615, e: 0.564, f: 0.344, g: 0.615, h: 0.618, i: 0.258, j: 0.258,
  k: 0.534, l: 0.258, m: 0.935, n: 0.618, o: 0.605, p: 0.615, q: 0.615, r: 0.413, s: 0.479, t: 0.361,
  u: 0.618, v: 0.508, w: 0.786, x: 0.529, y: 0.51, z: 0.47,
};

/** Estimated rendered width in px, with a margin for the faux bold. */
export function textWidth(text: string, fontSize: number): number {
  let em = 0;
  for (const ch of Array.from(text)) em += ADVANCE[ch] ?? (/\d/.test(ch) ? 0.572 : /[A-Z]/.test(ch) ? 0.68 : 0.62);
  return em * fontSize * 1.04 + boldOffset(fontSize);
}

const boldOffset = (fontSize: number) => Math.max(1.5, Math.round(fontSize / 36));

/** The largest size, at most max, at which every line fits. */
function fitSize(lines: string[], max: number): number {
  const widest = Math.max(...lines.map((l) => textWidth(l, 100) - boldOffset(100)));
  return Math.min(max, Math.floor((HEADLINE_MAX_WIDTH - 4) / (widest / 100)));
}

/** Cut the middle of a string until it fits the width at this size. */
function ellipsizeMiddle(text: string, fontSize: number, prefix = ""): string {
  const chars = Array.from(text);
  for (let keep = Math.floor(chars.length / 2); keep >= 2; keep--) {
    const cut = chars.slice(0, keep).join("") + "…" + chars.slice(chars.length - keep).join("");
    if (textWidth(prefix + cut, fontSize) <= HEADLINE_MAX_WIDTH) return cut;
  }
  return chars.slice(0, 2).join("") + "…";
}

export const HEADLINE_ONE_LINE_MAX = 104;
export const HEADLINE_TWO_LINE_MAX = 52;
export const HEADLINE_MIN = 40;
/**
 * With a name under it the identifier gives up height, so the card keeps
 * the same 64 px rhythm (brand row, then 56 px, then the block centred in
 * what is left) with or without a name.
 */
export const HEADLINE_ONE_LINE_MAX_NAMED = 60;
export const HEADLINE_TWO_LINE_MAX_NAMED = 34;
export const HEADLINE_MIN_NAMED = 32;

export interface HeadlineLayout {
  lines: string[];
  fontSize: number;
}

/**
 * How the identifier is set: one line as large as fits (up to 104 px), or,
 * when that would be smaller than 64 px, two lines (up to 52 px). Emails
 * break only before the "@" (local part, then "@domain"); bank accounts only
 * between their groups of four; phones never. If a line still overflows at
 * 40 px its middle is cut, the email's local part first. With a name: up to
 * 60 px on one line (two lines below 52 px), 34 px on two, 32 px at least.
 */
export function layoutHeadline(type: CheckType, headline: string, named = false): HeadlineLayout {
  const oneMax = named ? HEADLINE_ONE_LINE_MAX_NAMED : HEADLINE_ONE_LINE_MAX;
  const twoMax = named ? HEADLINE_TWO_LINE_MAX_NAMED : HEADLINE_TWO_LINE_MAX;
  const min = named ? HEADLINE_MIN_NAMED : HEADLINE_MIN;
  const one = fitSize([headline], oneMax);
  if (one >= (named ? 52 : 64) || type === "phone") return { lines: [headline], fontSize: Math.max(one, min) };

  if (type === "account") {
    const groups = headline.split(" ");
    const half = Math.ceil(groups.length / 2);
    const lines = [groups.slice(0, half).join(" "), groups.slice(half).join(" ")].filter(Boolean);
    return { lines, fontSize: Math.max(fitSize(lines, twoMax), min) };
  }

  const at = headline.lastIndexOf("@");
  if (at <= 0) {
    const size = Math.max(fitSize([headline], twoMax), min);
    return { lines: [textWidth(headline, size) <= HEADLINE_MAX_WIDTH ? headline : ellipsizeMiddle(headline, size)], fontSize: size };
  }
  let local = headline.slice(0, at);
  let domain = headline.slice(at + 1);
  const size = Math.max(fitSize([local, "@" + domain], twoMax), min);
  if (textWidth(local, size) > HEADLINE_MAX_WIDTH) local = ellipsizeMiddle(local, size);
  if (textWidth("@" + domain, size) > HEADLINE_MAX_WIDTH) domain = ellipsizeMiddle(domain, size, "@");
  return { lines: [local, "@" + domain], fontSize: size };
}

export const NAME_MAX = 26;
export const NAME_MIN = 20;
export const QUALIFIER_MAX = 17;
export const QUALIFIER_MIN = 14;
export const OTHERS_FONT = 17;

export interface NameLayout {
  text: string;
  fontSize: number;
  /** "+1 other name · +1 nama lain", or null. */
  others: string | null;
  qualifier: string;
  qualifierSize: number;
}

/** Cut the end of a name until it fits the width at this size. */
function ellipsizeEnd(text: string, fontSize: number, width: number): string {
  const chars = Array.from(text);
  for (let keep = chars.length - 1; keep >= 4; keep--) {
    const cut = chars.slice(0, keep).join("").trimEnd() + "…";
    if (textWidth(cut, fontSize) <= width) return cut;
  }
  return chars.slice(0, 4).join("") + "…";
}

/**
 * The name line under the identifier: as large as fits between 20 and
 * 26 px (cut at the end with "…" if it still does not), any "+N other names"
 * after it, and the bilingual qualifier on one line below, 14 to 17 px.
 */
export function layoutName(name: AgreedName): NameLayout {
  const others = name.otherNames > 0
    ? `${AGREED_NAME_COPY.en.others(name.otherNames)} · ${AGREED_NAME_COPY.ms.others(name.otherNames)}`
    : null;
  const room = HEADLINE_MAX_WIDTH - (others ? textWidth(others, OTHERS_FONT) + 14 : 0);
  let fontSize = NAME_MAX;
  while (fontSize > NAME_MIN && textWidth(name.display, fontSize) > room) fontSize--;
  const text = textWidth(name.display, fontSize) <= room ? name.display : ellipsizeEnd(name.display, fontSize, room);
  const qualifier = `${agreedNameQualifier(name, "en")}  /  ${agreedNameQualifier(name, "ms")}`;
  let qualifierSize = QUALIFIER_MAX;
  while (qualifierSize > QUALIFIER_MIN && textWidth(qualifier, qualifierSize) > HEADLINE_MAX_WIDTH) qualifierSize--;
  return { text, fontSize, others, qualifier, qualifierSize };
}

export const REPORTED_AS_LABEL = "Reported as · Dilaporkan sebagai";
const CHIP_FONT = 22;
const LABEL_FONT = 20;

/**
 * The scam-type chips that fit on one row after the "Reported as" label,
 * first seen first, and how many are left over for a "+N more" chip.
 */
export function fitTypeChips(labels: string[]): { shown: string[]; more: number } {
  const chip = (t: string) => textWidth(t, CHIP_FONT) - boldOffset(CHIP_FONT) + 32 + 10;
  const moreChip = (n: number) => textWidth(`+${n} more`, CHIP_FONT) + 12;
  let used = textWidth(REPORTED_AS_LABEL, LABEL_FONT) - boldOffset(LABEL_FONT) + 14;
  const shown: string[] = [];
  for (let i = 0; i < Math.min(labels.length, 3); i++) {
    const left = labels.length - i - 1;
    const need = chip(labels[i]) + (left > 0 ? moreChip(left) : 0);
    if (used + need > HEADLINE_MAX_WIDTH && shown.length > 0) break;
    shown.push(labels[i]);
    used += chip(labels[i]);
  }
  return { shown, more: labels.length - shown.length };
}

const INK = "#0f172a";
const RULE = "#1e293b";
const MUTED = "#94a3b8"; // 6.9:1 on INK
const SOFT = "#cbd5e1"; // 12:1 on INK
const BLUE = "#3b82f6";
const PAD = 64;

/** Faux bold for the one bundled (regular) font: the glyph drawn twice, a hair apart. */
function heavy(color: string, px: number): string {
  return `${px}px 0 0 ${color}`;
}

function Shield({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path d="M50 5 L90 20 L90 45 C90 70 70 90 50 95 C30 90 10 70 10 45 L10 20 Z" fill={BLUE} stroke="#60a5fa" strokeWidth="2" />
      <path d="M30 50 L45 65 L70 35" fill="none" stroke="white" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckOgImage({ subject }: { subject: CheckOgSubject }) {
  const named = subject.name !== null;
  const { lines, fontSize } = layoutHeadline(subject.type, subject.headline, named);
  const nameLayout = subject.name ? layoutName(subject.name) : null;
  const reportersEn = reportersPhrase(subject.distinctSources, "en") ?? "Reported on ScamGuards";
  const reportersMs = reportersPhrase(subject.distinctSources, "ms") ?? "Dilaporkan di ScamGuards";
  const { shown: types, more } = fitTypeChips(subject.scamTypes.map((k) => scamTypeShortLabel(k, "en")));

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: INK,
        backgroundImage: "radial-gradient(circle at 25px 25px, #1e293b 2%, transparent 0%), radial-gradient(circle at 75px 75px, #1e293b 2%, transparent 0%)",
        backgroundSize: "100px 100px",
        color: "white",
        // 64 px on every side; the 8 px brand bar counts toward the top.
        padding: `${PAD - 8}px ${PAD}px ${PAD}px`,
        borderTop: `8px solid ${BLUE}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 48 }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <Shield size={48} />
          <div style={{ display: "flex", marginLeft: 14, fontSize: 32, color: "white", textShadow: heavy("white", 1) }}>
            ScamGuards Malaysia
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: MUTED }}>scamguards.app</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", marginTop: 56, marginBottom: 20 }}>
        <div style={{ display: "flex", fontSize: 22, color: MUTED, letterSpacing: 3, textTransform: "uppercase" }}>
          {`${typeNoun(subject.type, "en")} · ${typeNoun(subject.type, "ms")}`}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 6 }}>
          {lines.map((line, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                whiteSpace: "nowrap",
                fontSize,
                lineHeight: 1.06,
                color: "white",
                textShadow: heavy("white", boldOffset(fontSize)),
              }}
            >
              {line}
            </div>
          ))}
        </div>
        {nameLayout && (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 6 }}>
            <div style={{ display: "flex", alignItems: "baseline", whiteSpace: "nowrap" }}>
              <div style={{ display: "flex", fontSize: nameLayout.fontSize, color: SOFT, textShadow: heavy(SOFT, 0.75) }}>
                {nameLayout.text}
              </div>
              {nameLayout.others && (
                <div style={{ display: "flex", marginLeft: 14, fontSize: OTHERS_FONT, color: MUTED }}>{nameLayout.others}</div>
              )}
            </div>
            <div style={{ display: "flex", whiteSpace: "nowrap", fontSize: nameLayout.qualifierSize, color: MUTED, marginTop: 2 }}>
              {nameLayout.qualifier}
            </div>
          </div>
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignSelf: "flex-start",
            marginTop: named ? 10 : 18,
            padding: named ? "4px 22px 6px" : "6px 22px 8px",
            borderRadius: 20,
            backgroundColor: "rgba(245, 158, 11, 0.16)",
            border: "2px solid rgba(251, 191, 36, 0.75)",
          }}
        >
          <div style={{ display: "flex", whiteSpace: "nowrap", color: "#fde68a", fontSize: named ? 30 : 34, textShadow: heavy("#fde68a", 1) }}>
            {reportersEn}
          </div>
          <div style={{ display: "flex", whiteSpace: "nowrap", color: "#fef3c7", fontSize: named ? 19 : 21, marginTop: 2 }}>{reportersMs}</div>
        </div>
        {types.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", marginTop: named ? 10 : 14 }}>
            <div style={{ display: "flex", fontSize: LABEL_FONT, color: SOFT, marginRight: 14 }}>{REPORTED_AS_LABEL}</div>
            {types.map((t) => (
              <div
                key={t}
                style={{
                  display: "flex",
                  marginRight: 10,
                  padding: "3px 16px 5px",
                  borderRadius: 999,
                  backgroundColor: "#1e3a8a",
                  color: "#dbeafe",
                  fontSize: CHIP_FONT,
                }}
              >
                {t}
              </div>
            ))}
            {more > 0 && (
              <div style={{ display: "flex", padding: "3px 6px", color: SOFT, fontSize: CHIP_FONT }}>{`+${more} more`}</div>
            )}
          </div>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", borderTop: `2px solid ${RULE}`, paddingTop: 18 }}>
        <div style={{ display: "flex", fontSize: 28, color: "white", textShadow: heavy("white", 0.75) }}>
          {NOT_VERIFIED_LINE.en}
        </div>
        <div style={{ display: "flex", fontSize: 28, color: MUTED, margin: "0 14px" }}>·</div>
        <div style={{ display: "flex", fontSize: 25, color: SOFT }}>{NOT_VERIFIED_LINE.ms}</div>
      </div>
    </div>
  );
}
