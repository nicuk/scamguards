import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SITE_PAGES } from "@/lib/site-pages";
import { PUBLIC_LIST_SOURCES, PUBLISHED_WARNING_SOURCES } from "@/lib/report-origin";
import { SITE_OWNER } from "@/lib/site-owner";
import { BLOG_POSTS } from "@/lib/blog-data";

const read = (p: string) => readFileSync(join(__dirname, "..", "..", p), "utf8");
const page = (slug: string) => SITE_PAGES.find((p) => p.slug === slug)!;
const both = (slug: string) => [page(slug).en, page(slug).ms].map((l) => JSON.stringify(l));

describe("about, contact and privacy", () => {
  it("say the same things in both languages", () => {
    for (const p of SITE_PAGES) {
      expect(p.ms.sections, p.slug).toHaveLength(p.en.sections.length);
      expect(p.metaTitle.length, p.slug).toBeLessThanOrEqual(60);
      expect(p.metaDescription.length, p.slug).toBeLessThanOrEqual(165);
    }
  });

  it("link only to pages that exist", () => {
    const paths = new Set([
      "/submit", "/dispute", "/donate", "/most-reported", "/about", "/contact", "/privacy",
      ...BLOG_POSTS.map((p) => `/blog/${p.slug}`),
    ]);
    for (const p of SITE_PAGES) {
      for (const [, href] of Array.from(JSON.stringify([p.en, p.ms]).matchAll(/\]\((\/[^)\s]*)\)/g))) {
        expect(paths.has(href), `${p.slug}: ${href}`).toBe(true);
      }
    }
  });

  // their sitemap entries are covered in sitemap.test.ts
  it("are linked from the footer of every page", () => {
    const footer = read("components/layout/footer.tsx");
    for (const p of SITE_PAGES) {
      expect(footer).toContain(`href="/${p.slug}"`);
    }
  });

  it("name every list and warning entries were copied from", () => {
    for (const text of both("about")) {
      for (const source of [...PUBLIC_LIST_SOURCES, ...PUBLISHED_WARNING_SOURCES]) expect(text).toContain(source);
    }
  });

  it("publish an owner name or email only when the owner gave one", () => {
    const text = JSON.stringify(SITE_PAGES);
    if (!SITE_OWNER.email) expect(text).not.toMatch(/[\w.]+@[\w-]+\.\w/);
    else expect(text).toContain(SITE_OWNER.email);
    if (SITE_OWNER.name) expect(text).toContain(SITE_OWNER.name);
  });
});

// Each row ties a sentence on /privacy to the code it describes. If the code
// changes, the row fails and the policy needs rewriting; if a service is
// dropped from the policy while the code still uses it, the row fails too.
describe("the privacy policy matches the code", () => {
  it.each([
    ["Alibaba Cloud", "lib/ai/extract.ts", /dashscope/],
    ["Alibaba Cloud", "lib/ai/analyze.ts", /\$\{i\.type\}: \$\{i\.value\}/],
    ["Google Analytics", "components/analytics.tsx", /googletagmanager/],
    ["Slack", "app/api/sponsors/enquiry/route.ts", /slack/i],
    ["**Vercel** ", "app/layout.tsx", /@vercel\/analytics/],
    ["Stripe", "app/donate/page.tsx", /stripe/i],
    ["sg_seen", "app/api/visit/route.ts", /sg_seen/],
    ["sg:visit-counted", "components/site-activity.tsx", /sg:visit-counted/],
  ])("%s is named because %s uses it", (name, file, pattern) => {
    expect(read(file)).toMatch(pattern);
    for (const text of both("privacy")) expect(text).toContain(name);
  });

  it("is right that a search is logged without what was searched for", () => {
    const source = read("app/api/search/route.ts");
    const log = source.slice(source.indexOf('from("audit_logs")'));
    expect(log.length).toBeGreaterThan(50);
    const insert = log.slice(0, log.indexOf("});") + 3);
    expect(insert).not.toMatch(/\.value|rawInput|normalized/);
  });
});
