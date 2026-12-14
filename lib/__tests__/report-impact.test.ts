import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildReportImpact, impactMessage, shareMessage, whatsappShareUrl } from "@/lib/report-impact";
import { SITE_URL } from "@/lib/seo-config";

const phone = (over: Record<string, unknown> = {}) => ({
  type: "phone",
  normalizedValue: "60123456789",
  sourceCount: 3,
  sourcesKnown: true,
  isNew: false,
  ...over,
});

describe("buildReportImpact", () => {
  it("reads separate reporters for an active report", () => {
    const impact = buildReportImpact([phone()], { pending: false })!;
    expect(impact).toMatchObject({
      checkType: "phone",
      display: "+60 12-345 6789",
      separateReporters: 3,
      first: false,
      shareUrl: `${SITE_URL}/check/phone/60123456789`,
    });
    expect(impactMessage(impact, "en")).toBe(
      "Thank you. This number has now been reported by 3 separate reporters. Your report will warn anyone who checks it."
    );
    expect(impactMessage(impact, "ms")).toContain("3 pelapor berasingan");
  });

  it("says first published only when the server confirmed no other published report", () => {
    const impact = buildReportImpact([phone({ sourceCount: 1, isNew: true, firstReport: true })], { pending: false })!;
    expect(impact.first).toBe(true);
    expect(impactMessage(impact, "en")).toContain("Yours is the first published report about this number");
    expect(impactMessage(impact, "ms")).toContain("laporan pertama yang diterbitkan");
    // Another published report exists, or the lookup failed: not "first".
    for (const firstReport of [false, undefined]) {
      const other = buildReportImpact([phone({ sourceCount: 1, isNew: true, firstReport })], { pending: false })!;
      expect(other.first).toBe(false);
      expect(impactMessage(other, "en")).not.toContain("first");
      expect(impactMessage(other, "en")).toContain("reported by 1 separate reporter.");
    }
    // Pending reports are never "first".
    expect(buildReportImpact([phone({ firstReport: true })], { pending: true })!.first).toBe(false);
  });

  it("gives a WhatsApp number the neutral thank-you and a search link", () => {
    const impact = buildReportImpact(
      [{ type: "whatsapp", normalizedValue: "60123456789", sourceCount: 4, sourcesKnown: true, firstReport: true }],
      { pending: false }
    )!;
    expect(impact).toMatchObject({ separateReporters: null, first: false, shareUrl: `${SITE_URL}/search` });
    expect(impactMessage(impact, "en")).toBe("Thank you. Your report will warn anyone who checks this number.");
    expect(buildReportImpact([{ type: "whatsapp", normalizedValue: "abc" }], { pending: false })).toBeNull();
  });

  it("states no count when the trust lookup failed", () => {
    for (const dp of [phone({ sourcesKnown: false }), phone({ sourcesKnown: undefined }), phone({ sourceCount: 0 })]) {
      const impact = buildReportImpact([dp], { pending: false })!;
      expect(impact.separateReporters).toBeNull();
      const msg = impactMessage(impact, "en");
      expect(msg).not.toMatch(/\d/);
      expect(msg).not.toMatch(/first/);
    }
  });

  it("does not count a pending report, and does not share a page with nothing on it", () => {
    const fresh = buildReportImpact([phone({ sourceCount: 0, isNew: true })], { pending: true })!;
    expect(fresh.first).toBe(false);
    expect(fresh.shareUrl).toBe(`${SITE_URL}/search`);
    expect(impactMessage(fresh, "en")).toBe("Thank you. Your report will be added once it has been checked.");

    const existing = buildReportImpact([phone({ sourceCount: 2, isNew: false })], { pending: true })!;
    expect(existing.shareUrl).toBe(`${SITE_URL}/check/phone/60123456789`);
    expect(impactMessage(existing, "en")).toContain("already has reports from 2 separate reporters");
  });

  it("prefers the pre-filled detail, then the first one with a check page", () => {
    const points = [
      { type: "name", normalizedValue: "ali" },
      { type: "bank_account", normalizedValue: "564123456789", sourceCount: 1, sourcesKnown: true, isNew: true },
      phone(),
    ];
    expect(buildReportImpact(points, { pending: false })!.checkType).toBe("account");
    expect(buildReportImpact(points, { pending: false, preferCanonical: "60123456789" })!.checkType).toBe("phone");
  });

  it("returns null with nothing to point at", () => {
    expect(buildReportImpact(undefined, { pending: false })).toBeNull();
    expect(buildReportImpact([{ type: "name", normalizedValue: "ali" }], { pending: false })).toBeNull();
    expect(buildReportImpact([{ type: "phone", normalizedValue: "<script>" }], { pending: false })).toBeNull();
    expect(buildReportImpact([{ type: "__proto__", normalizedValue: "60123456789" }], { pending: false })).toBeNull();
  });
});

describe("shareMessage", () => {
  it("is short, bilingual, hedged and ends with the link", () => {
    const impact = buildReportImpact([phone()], { pending: false })!;
    const msg = shareMessage(impact, "ms");
    const lines = msg.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/^Saya telah laporkan/);
    expect(lines[1]).toMatch(/^I reported/);
    expect(lines[2]).toBe(impact.shareUrl);
    expect(msg).toMatch(/possible scam/);
    expect(msg).not.toMatch(/verified|confirmed|disahkan/i);
    expect(msg.length).toBeLessThan(300);
    expect(whatsappShareUrl(msg)).toBe(`https://wa.me/?text=${encodeURIComponent(msg)}`);
  });
});

describe("the WhatsApp share is not a link GA can record", () => {
  // GA4 Enhanced measurement's outbound-click tracking sends the full href of
  // any link to another site; the share URL contains the reported detail.
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const src = readFileSync(join(root, "components/submit/report-impact.tsx"), "utf8");

  it("is a button that opens the share URL from script", () => {
    expect(src).not.toMatch(/<a[\s>]/);
    expect(src).not.toMatch(/href=/);
    expect(src).toMatch(/<button\s+type="button"/);
    expect(src).toContain('window.open(whatsappShareUrl(shareMessage(impact, lang)), "_blank", "noopener,noreferrer")');
    expect(src).toContain('trackEvent("report_shared"');
    expect(src).toContain("focus-visible:ring-2");
  });

  it("no page or component links to wa.me or another share host", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".tsx")) files.push(p);
      }
    };
    walk(join(root, "app"));
    walk(join(root, "components"));
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/href=[^>]*(wa\.me|api\.whatsapp|t\.me\/share|facebook\.com\/(sharer|dialog)|m\.facebook\.com|fb\.com|fb\.me|twitter\.com\/intent|x\.com\/intent)/);
      // nor an href built from a share-URL helper (lib/share.ts, lib/report-impact.ts)
      expect(text, f).not.toMatch(/href=\{[^}]*(whatsappShareUrl|facebookShareUrl|shareUrlFor|shareText)/);
    }
  });
});
