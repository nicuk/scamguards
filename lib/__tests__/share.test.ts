import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  facebookShareUrl,
  reportersPhrase,
  shareText,
  shareTitle,
  shareUrlFor,
  whatsappShareUrl,
} from "@/lib/share";
import { EVENT_SPECS, sanitizeEventParams } from "@/lib/analytics";
import { CHECK_IMAGE_SEGMENTS, isPossibleCheckPath } from "@/lib/check-path-guard";

vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => unknown) => fn,
  revalidatePath: () => {},
}));

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), "utf8");
const URL_ = "https://scamguards.app/check/phone/60123456789";
// Words that would accuse the owner rather than report what people said.
const ACCUSING = /\bis a scam(mer)?\b|\bscammer\b|\bpenipu\b|\bfraudster\b|\bcriminal\b|\bconfirmed\b|\bdisahkan sebagai\b/i;

describe("share text", () => {
  it("is bilingual, the reader's language first, and ends with the link", () => {
    const en = shareText({ display: "012-345 6789", distinctSources: 3, url: URL_ }, "en").split("\n");
    expect(en).toHaveLength(3);
    expect(en[0]).toBe("012-345 6789 has been reported by 3 separate reporters on ScamGuards (reports not verified). Check before you pay:");
    expect(en[1]).toBe("012-345 6789 telah dilaporkan oleh 3 pelapor berasingan di ScamGuards (laporan tidak disahkan). Semak dulu sebelum bayar:");
    expect(en[2]).toBe(URL_);
    const ms = shareText({ display: "012-345 6789", distinctSources: 3, url: URL_ }, "ms").split("\n");
    expect(ms[0]).toMatch(/^012-345 6789 telah dilaporkan/);
    expect(ms[1]).toMatch(/^012-345 6789 has been reported/);
  });

  it("says 1 reporter / 1 pelapor for one, and claims no number when the count is unknown", () => {
    const one = shareText({ display: "a@b.co", distinctSources: 1, url: URL_ }, "en");
    expect(one).toContain("reported by 1 reporter on");
    expect(one).toContain("oleh 1 pelapor di");
    expect(one).not.toMatch(/1 separate|1 pelapor berasingan/);
    const none = shareText({ display: "a@b.co", distinctSources: 0, url: URL_ }, "en");
    expect(none).toContain("has been reported on ScamGuards");
    expect(none).not.toMatch(/\b0\b/);
    expect(reportersPhrase(1, "en")).toBe("Reported by 1 reporter");
    expect(reportersPhrase(2, "ms")).toBe("Dilaporkan oleh 2 pelapor berasingan");
    expect(reportersPhrase(1, "ms")).toBe("Dilaporkan oleh 1 pelapor");
    expect(reportersPhrase(2, "en")).toBe("Reported by 2 separate reporters");
    expect(reportersPhrase(0, "en")).toBeNull();
  });

  it("never accuses: it says reported, not verified, check first", () => {
    for (const n of [0, 1, 2, 9]) {
      for (const lang of ["en", "ms"] as const) {
        const text = shareText({ display: "012-345 6789", distinctSources: n, url: URL_ }, lang);
        expect(text, text).not.toMatch(ACCUSING);
        expect(text).toMatch(/not verified/);
        expect(text).toMatch(/tidak disahkan/);
        expect(text.length).toBeLessThan(400);
      }
    }
    expect(shareTitle("012-345 6789", "en")).not.toMatch(ACCUSING);
    expect(read("lib/og/check-og-image.tsx")).not.toMatch(ACCUSING);
  });

  it("shares the check page's canonical URL, encoded for each channel", () => {
    expect(shareUrlFor("phone", "60123456789")).toBe(URL_);
    expect(shareUrlFor("email", "a@b.co")).toBe("https://scamguards.app/check/email/a%40b.co");
    expect(facebookShareUrl(URL_)).toBe(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(URL_)}`);
    expect(whatsappShareUrl("x y")).toBe("https://wa.me/?text=x%20y");
  });
});

describe("the share control", () => {
  const src = read("components/leaderboard/share-control.tsx");

  it("uses buttons and window.open / the clipboard / the native sheet, never a link", () => {
    expect(src).not.toMatch(/<a[\s>]/);
    expect(src).not.toMatch(/href=/);
    expect(src).not.toMatch(/<Link\b/);
    expect(src).toContain('window.open(target, "_blank", "noopener,noreferrer")');
    expect(src).toContain("navigator.clipboard.writeText(url)");
    expect(src).toContain("navigator.share(");
    expect(src.match(/<button\b/g)!.length).toBeGreaterThanOrEqual(5);
    expect(src.match(/type="button"/g)!.length).toBe(src.match(/<button\b/g)!.length);
  });

  it("has 44px targets, a visible focus ring and labels in both languages", () => {
    expect(src).toContain("min-h-11 min-w-11");
    expect(src).toContain("min-h-11 w-full");
    expect(src).toContain("focus-visible:ring-2");
    expect(src).toMatch(/shareLabel: \(d: string\) => `Share \$\{d\}`/);
    expect(src).toMatch(/shareLabel: \(d: string\) => `Kongsi \$\{d\}`/);
    expect(src).toContain("aria-expanded={open}");
  });

  it("sends analytics with the channel, type, rank and surface only, never the identifier", () => {
    expect(src).toContain('trackEvent("leaderboard_shared", { channel, id_type: ID_TYPE[checkType], rank, surface })');
    expect(Object.keys(EVENT_SPECS.leaderboard_shared).sort()).toEqual(["channel", "id_type", "rank", "surface"]);
    const clean = sanitizeEventParams("leaderboard_shared", {
      channel: "whatsapp",
      id_type: "phone",
      rank: 3,
      surface: "home_top10",
      identifier: "60123456789",
      display: "012-345 6789",
      url: URL_,
      text: "012-345 6789 has been reported",
    });
    expect(clean).toEqual({ channel: "whatsapp", id_type: "phone", rank: 3, surface: "home_top10" });
    expect(JSON.stringify(clean)).not.toMatch(/6789|@|http/);
    // a channel or surface that is not one of the fixed words is dropped
    expect(sanitizeEventParams("leaderboard_shared", { channel: "60123456789", surface: "a@b.co" })).toEqual({});
  });

  it("is on the home Top 10, the most-reported list and the check page", () => {
    expect(read("components/home/most-reported-top10-view.tsx")).toContain('surface="home_top10"');
    expect(read("components/leaderboard/leaderboard-list.tsx")).toContain('surface="most_reported"');
    const page = read("app/check/[type]/[id]/page.tsx");
    expect(page).toContain('surface="check_page"');
    // the count shared from the page is the one the list shows (014), the page's own only off the list
    expect(page).toContain("const shareCount = (await getLeaderboardCount(type, canonical)) ?? aggregate.distinctSources;");
    expect(page).toContain("distinctSources={shareCount}");
    // not offered on a page a dispute or a moderator took out of search
    expect(page).toMatch(/\{!checkPageRobots\(aggregate\) && \(\s*<div className="mt-3">\s*<ShareControl/);
  });
});

describe("the share images are reachable", () => {
  it("lets /check/<type>/<id>/opengraph-image and twitter-image past the 404 guard, nothing else", () => {
    expect(CHECK_IMAGE_SEGMENTS).toEqual(["opengraph-image", "twitter-image"]);
    expect(isPossibleCheckPath("/check/phone/60123456789/opengraph-image")).toBe(true);
    expect(isPossibleCheckPath("/check/email/a%40b.co/twitter-image")).toBe(true);
    expect(isPossibleCheckPath("/check/phone/60123456789/other")).toBe(false);
    expect(isPossibleCheckPath("/check/phone/abc/opengraph-image")).toBe(false);
    expect(isPossibleCheckPath("/check/phone/60123456789/opengraph-image/x")).toBe(false);
  });
});
