import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config.mjs";
import { BLOG_POSTS } from "@/lib/blog-data";
import { LANDING_PAGES } from "@/lib/landing-pages";
import { GUIDES_LISTING_REPORTS } from "@/lib/check-page-cache";
import { buildReportInvite } from "@/lib/report-invite";
import { buildReportPrefillPath } from "@/lib/report-prefill";

const ROOT = path.resolve(__dirname, "../..");

describe("next config", () => {
  it("lives only in the file Next 14 loads", () => {
    // Next 15 adds next.config.ts support; until then it is silently ignored
    const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules/next/package.json"), "utf8"));
    if (Number(version.split(".")[0]) < 15) {
      expect(fs.existsSync(path.join(ROOT, "next.config.ts"))).toBe(false);
    }
  });

  it("redirects each merged post to a post that exists, and the old one is gone", async () => {
    const redirects = (await nextConfig.redirects!()).filter((r) => r.source.startsWith("/blog/"));
    expect(redirects.length).toBeGreaterThan(0);
    const posts = BLOG_POSTS.map((p) => `/blog/${p.slug}`);
    for (const r of redirects) {
      expect(posts, r.source).not.toContain(r.source);
      expect(posts, r.destination).toContain(r.destination);
      expect("permanent" in r && r.permanent, r.source).toBe(true);
      // Nothing on the site should still link to the old address
      const text = ["lib/blog-data.ts", "lib/scam-data.ts", "lib/landing-pages.ts", "lib/internal-links.ts", "public/llms.txt"]
        .map((f) => fs.readFileSync(path.join(ROOT, f), "utf8"))
        .join("\n");
      expect(text).not.toMatch(new RegExp(`(\\]\\(|scamguards\\.app)${r.source}`));
    }
  });
});

describe("report form links with details filled in", () => {
  it("keep every parameter the site puts on /submit out of search, and leave /submit alone", async () => {
    const rules = (await nextConfig.headers!()).filter((h) =>
      h.headers.some((x) => x.key === "X-Robots-Tag")
    );
    // Every rule needs a query match, so the plain page stays indexable
    for (const rule of rules) {
      expect(rule.source).toBe("/submit");
      expect(rule.has).toHaveLength(1);
      expect(rule.has![0].type).toBe("query");
    }
    const covered = rules.map((r) => (r.has![0] as { key: string }).key);
    const links = [
      buildReportPrefillPath("phone", "60123456789"),
      ...buildReportInvite([{ type: "phone", value: "0123456789" }], 0).links.map((l) => l.href),
      ...buildReportInvite([], 1).links.map((l) => l.href),
    ];
    for (const href of links) {
      const params = Array.from(new URL(href, "https://scamguards.app").searchParams.keys());
      expect(params.length, href).toBeGreaterThan(0);
      for (const key of params) expect(covered, href).toContain(key);
    }
  });
});

describe("landing pages with a live list", () => {
  it("are rebuilt on a timer and after a moderator's change", () => {
    const listing = LANDING_PAGES.filter((p) => p.reportedList);
    expect(listing.length).toBeGreaterThan(0);
    for (const page of listing) {
      const route = fs.readFileSync(path.join(ROOT, `app/(landing)/${page.slug}/page.tsx`), "utf8");
      expect(route, page.slug).toMatch(/^export const revalidate = \d+;/m);
      expect(GUIDES_LISTING_REPORTS).toContain(`/${page.slug}`);
    }
  });
});
