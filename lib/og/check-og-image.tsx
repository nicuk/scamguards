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
 */

import { checkPageRobots, loadCheckAggregate } from "@/lib/check-page-data";
import { keepCheckPageShortLived } from "@/lib/check-page-cache";
import { identifierHeadline, publicScamTypes, typeNoun } from "@/lib/check-page-seo";
import { scamTypeShortLabel } from "@/lib/scam-type-labels";
import { NOT_VERIFIED_LINE, reportersPhrase } from "@/lib/share";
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
}

type Loader = typeof loadCheckAggregate;

/** The card's facts, or null for the generic image. Never throws. */
export async function checkOgSubject(
  rawType: string,
  rawId: string,
  load: Loader = loadCheckAggregate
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
      distinctSources: aggregate.distinctSources,
      scamTypes: publicScamTypes(aggregate.reports.map((r) => r.scam_type)),
    };
  } catch (error) {
    console.error("check share image: read failed, serving the generic image:", error instanceof Error ? error.message : error);
    await keepCheckPageShortLived("a failed share image read");
    return null;
  }
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Font size for the identifier, by length, so it fits in at most two lines. */
export function headlineFontSize(text: string): number {
  const n = Array.from(text).length;
  if (n <= 14) return 112;
  if (n <= 18) return 96;
  if (n <= 24) return 80;
  if (n <= 32) return 64;
  return 52;
}

/** Very long emails: keep both ends, cut the middle. */
export function fitHeadline(text: string, max = 72): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const keep = Math.floor((max - 1) / 2);
  return chars.slice(0, keep).join("") + "…" + chars.slice(chars.length - keep).join("");
}

const INK = "#0f172a";
const RULE = "#1e293b";
const MUTED = "#94a3b8";
const SOFT = "#cbd5e1";
const BLUE = "#3b82f6";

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
  const headline = fitHeadline(subject.headline);
  const size = headlineFontSize(headline);
  const reportersEn = reportersPhrase(subject.distinctSources, "en") ?? "Reported on ScamGuards";
  const reportersMs = reportersPhrase(subject.distinctSources, "ms") ?? "Dilaporkan di ScamGuards";
  const types = subject.scamTypes.slice(0, 3).map((k) => scamTypeShortLabel(k, "en"));
  const more = subject.scamTypes.length - types.length;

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
        padding: "40px 64px 34px",
        borderTop: `10px solid ${BLUE}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <Shield size={56} />
          <div style={{ display: "flex", marginLeft: 16, fontSize: 36, color: "white", textShadow: heavy("white", 1) }}>
            ScamGuards Malaysia
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: MUTED }}>scamguards.app</div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: 28, color: MUTED, letterSpacing: 3, textTransform: "uppercase" }}>
          {`${typeNoun(subject.type, "en")} · ${typeNoun(subject.type, "ms")}`}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 6,
            fontSize: size,
            lineHeight: 1.08,
            color: "white",
            textShadow: heavy("white", Math.max(1.5, Math.round(size / 36))),
            wordBreak: "break-all",
            maxWidth: 1072,
          }}
        >
          {headline}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", marginTop: 20 }}>
          <div
            style={{
              display: "flex",
              flexShrink: 0,
              whiteSpace: "nowrap",
              padding: "6px 24px 8px",
              borderRadius: 999,
              backgroundColor: "rgba(245, 158, 11, 0.16)",
              border: "2px solid rgba(251, 191, 36, 0.75)",
              color: "#fde68a",
              fontSize: 40,
              textShadow: heavy("#fde68a", 1),
            }}
          >
            {reportersEn}
          </div>
          <div style={{ display: "flex", marginTop: 6, marginLeft: 26, fontSize: 26, color: SOFT }}>{reportersMs}</div>
        </div>
        {types.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", marginTop: 16 }}>
            {types.map((t) => (
              <div
                key={t}
                style={{
                  display: "flex",
                  marginRight: 12,
                  padding: "4px 18px 6px",
                  borderRadius: 999,
                  backgroundColor: "#1e3a8a",
                  color: "#dbeafe",
                  fontSize: 26,
                }}
              >
                {t}
              </div>
            ))}
            {more > 0 && (
              <div style={{ display: "flex", padding: "4px 6px", color: MUTED, fontSize: 26 }}>{`+${more} more`}</div>
            )}
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", borderTop: `2px solid ${RULE}`, paddingTop: 16 }}>
        <div style={{ display: "flex", fontSize: 32, color: "white", textShadow: heavy("white", 0.75) }}>
          {`${NOT_VERIFIED_LINE.en}. Check before you pay.`}
        </div>
        <div style={{ display: "flex", fontSize: 26, color: MUTED, marginTop: 2 }}>
          {`${capitalise(NOT_VERIFIED_LINE.ms)}. Semak dulu sebelum bayar.`}
        </div>
      </div>
    </div>
  );
}
