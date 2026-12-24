import { describe, expect, it } from "vitest";
import { BLOG_ANSWERS } from "@/lib/blog-answers";
import { BLOG_POSTS } from "@/lib/blog-data";

const OPENS_WITH_ANSWER = /^(quick answer|the short answer|jawapan ringkas)/i;

describe("blog answers", () => {
  it("covers every post and nothing else", () => {
    expect(Object.keys(BLOG_ANSWERS).sort()).toEqual(BLOG_POSTS.map((p) => p.slug).sort());
  });

  it.each(BLOG_POSTS.map((p) => [p.slug, p] as const))("%s: answer, FAQs and sources", (slug, post) => {
    const { answer, faqs, sources } = BLOG_ANSWERS[slug];
    // One short answer at the top: ours, or the one the post opens with
    expect(Boolean(answer), slug).toBe(!OPENS_WITH_ANSWER.test(post.sections[0].heading));
    if (answer) expect(answer.split(/\s+/).length, slug).toBeLessThanOrEqual(60);
    expect(faqs.length, slug).toBeGreaterThanOrEqual(2);
    expect(new Set(faqs.map((f) => f.question)).size, slug).toBe(faqs.length);
    expect(sources.length, slug).toBeGreaterThanOrEqual(2);
    for (const { url } of sources) expect(new URL(url).hostname, slug).toMatch(/\.gov\.my$|^www\.(bnm\.gov|sc\.com)\.my$/);
    // Rendered as plain text and sent as structured data: no markup
    for (const text of [answer ?? "", ...faqs.flatMap((f) => [f.question, f.answer])]) {
      expect(text, slug).not.toMatch(/\*\*|\]\(/);
    }
  });
});
