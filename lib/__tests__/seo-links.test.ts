import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { indexNowVersion } from "@/lib/indexnow";
import {
  getCheckLinksForScam,
  getLandingLinksForBlog,
  getRelatedLinksForLanding,
  guidePathForScamTypeKey,
} from "@/lib/internal-links";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { SCAM_TYPES } from "@/lib/scam-data";
import { MALAY_GUIDES } from "@/lib/scam-data-ms";
import { BLOG_POSTS } from "@/lib/blog-data";
import { SCAM_TYPES as SCAM_TYPE_KEYS } from "@/lib/constants";

const sitePaths = new Set([
  "/search",
  "/submit",
  "/dispute",
  "/check",
  "/check/phone",
  "/check/account",
  "/check/email",
  ...SCAM_TYPES.map((s) => `/scams/${s.slug}`),
  ...MALAY_GUIDES.map((g) => `/ms/scams/${g.slug}`),
  ...BLOG_POSTS.map((p) => `/blog/${p.slug}`),
  ...LANDING_PAGES.map((p) => `/${p.slug}`),
]);

describe("indexNowVersion", () => {
  it("changes exactly when the sitemap lastModified changes", () => {
    expect(indexNowVersion({})).toBe("1");
    // Same value the cron stored for blog posts before (their updatedAt)
    expect(indexNowVersion({ lastModified: new Date("2026-04-14") })).toBe("2026-04-14");
    expect(indexNowVersion({ lastModified: "2026-04-14" })).toBe("2026-04-14");
    const a = indexNowVersion({ lastModified: new Date("2026-11-20T02:00:00Z") });
    const b = indexNowVersion({ lastModified: new Date("2026-11-21T09:15:00Z") });
    expect(a).toBe("2026-11-20T02:00:00.000Z");
    expect(a).not.toBe(b);
    expect(indexNowVersion({ lastModified: "garbage" })).toBe("1");
  });
});

describe("internal links", () => {
  it("send every report scam type with a guide to a page that exists", () => {
    for (const key of Object.keys(SCAM_TYPE_KEYS)) {
      const path = guidePathForScamTypeKey(key);
      if (path) expect(sitePaths.has(path), `${key} -> ${path}`).toBe(true);
    }
    expect(guidePathForScamTypeKey("loan_scam")).toBe("/scams/loan-scam");
    expect(guidePathForScamTypeKey("job_scam")).toBe("/scams/telegram-job-scam");
    expect(guidePathForScamTypeKey("other")).toBeNull();
    expect(guidePathForScamTypeKey("__proto__")).toBeNull();
  });

  it("link every guide, post and landing page to pages that exist", () => {
    const links = [
      ...SCAM_TYPES.flatMap((s) => [...getCheckLinksForScam(s.slug, "en"), ...getCheckLinksForScam(s.slug, "ms")]),
      ...BLOG_POSTS.flatMap((p) => getLandingLinksForBlog(p.slug)),
      ...LANDING_PAGES.flatMap((p) => [
        ...getRelatedLinksForLanding(p.slug, "en"),
        ...getRelatedLinksForLanding(p.slug, "ms"),
      ]),
    ];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(sitePaths.has(link.href), link.href).toBe(true);
  });

  it("only link to site pages that exist from landing-page text", () => {
    for (const page of LANDING_PAGES) {
      const text = [page.ms, page.en]
        .flatMap((l) => l.sections.map((s) => s.content))
        .join("\n");
      for (const [, href] of Array.from(text.matchAll(/\]\((\/[^)\s]*)\)/g))) {
        expect(sitePaths.has(href), `${page.slug}: ${href}`).toBe(true);
      }
    }
  });
});

describe("landing page content", () => {
  it("is bilingual and cites only official (gov.my) sources, or hosts the page declares", () => {
    for (const page of LANDING_PAGES) {
      expect(page.ms.sections.length).toBeGreaterThan(0);
      expect(page.en.sections.length).toBeGreaterThan(0);
      expect(page.ms.faqs.length).toBeGreaterThan(0);
      expect(page.en.faqs.length).toBeGreaterThan(0);
      const text = JSON.stringify(page);
      const external = Array.from(text.matchAll(/https:\/\/([^/"\s)]+)/g)).map((m) => m[1]);
      for (const host of external) {
        if (page.outsideHosts?.includes(host)) continue;
        expect(host, page.slug).toMatch(/\.gov\.my$/);
      }
      // A declared host nobody links to is a leftover
      for (const host of page.outsideHosts ?? []) expect(external, page.slug).toContain(host);
      // "verified" may only appear as "not individually verified"
      expect(text.replace(/not individually verified/gi, "")).not.toMatch(/verified/i);
    }
  });

  it("states no percentage or ringgit figure", () => {
    for (const page of LANDING_PAGES) {
      expect(JSON.stringify(page)).not.toMatch(/\d+(\.\d+)?\s?%|RM\s?\d/);
    }
  });

  it("gives every new guide and landing page a real date", () => {
    for (const item of [...SCAM_TYPES, ...LANDING_PAGES]) {
      expect(item.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(item.updatedAt))).toBe(false);
    }
  });
});

const REPO = join(__dirname, "..", "..");

/** Every .ts/.tsx file under a folder, as repo-relative paths. */
function sourceFilesUnder(dir: string): string[] {
  return readdirSync(join(REPO, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFilesUnder(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("facts a reviewer could not confirm stay out", () => {
  const corpus = JSON.stringify([SCAM_TYPES, MALAY_GUIDES, BLOG_POSTS, LANDING_PAGES]);

  it("has no unconfirmed figures, numbers or dead links", () => {
    for (const phrase of [
      "66,507",
      "209,990",
      "1-800-888-030",
      "sfrv2.rmp.gov.my",
      "2610 1559",
      "Local Government Development",
      "Pembangunan Kerajaan Tempatan",
      "unlawful transactions",
      "transaksi haram",
    ]) {
      expect(corpus, phrase).not.toContain(phrase);
    }
  });

  // The home page FAQ (rendered and in its JSON-LD) and llms.txt are written
  // outside the data files above, so they are read as text.
  it.each(["app/page.tsx", "public/llms.txt"])(
    "%s has no unconfirmed CCID number or unsourced deadline for 997",
    (file) => {
      const text = readFileSync(join(__dirname, "..", "..", file), "utf8");
      expect(text).not.toMatch(/2610[\s-]?1559/);
      expect(text).not.toMatch(/within 30 minutes|first hour/i);
      expect(text).toContain("997 as soon as possible");
    }
  );

  // No source gives a recovery deadline or odds by how fast you act. The only
  // time limits kept are attributed in the same passage (MyGOV's "within 24
  // hours" for 997, the Deputy Home Minister's "golden period"), and those
  // phrasings are not matched here.
  const UNSOURCED_RECOVERY_TIMING = [
    /30[\s-]?minute/i,
    /30 minit/i,
    /first hour/i,
    /jam pertama/i,
    /golden hour/i,
    /near zero/i,
    /hampir sifar/i,
    /within 1-3 hours|dalam 1-3 jam/i,
    /after 24 hours|selepas 24 jam/i,
    /(high|good|reasonable|moderate|low) chance (of|for) (full )?recovery/i,
    /peluang (tinggi|baik|sederhana) untuk (dapat balik|pulihan)/i,
    /14-30 (working days|hari bekerja)/i,
  ];

  const copy: [string, string][] = [
    ["guides, posts and landing pages", corpus],
    ...["public/llms.txt", "lib/i18n.ts", ...sourceFilesUnder("app"), ...sourceFilesUnder("components")].map(
      (file): [string, string] => [file, readFileSync(join(REPO, file), "utf8")]
    ),
  ];

  it.each(copy)("%s state no unsourced recovery deadline or odds", (_name, text) => {
    for (const pattern of UNSOURCED_RECOVERY_TIMING) expect(text, String(pattern)).not.toMatch(pattern);
  });

  it("gives the NSRC 997 line the same hours everywhere (24 hours, per MyGOV)", () => {
    expect(corpus).not.toMatch(/8am to 8pm|8 pagi hingga 8 malam/);
    expect(corpus).toContain("Ministry of Housing and Local Government");
  });
});
