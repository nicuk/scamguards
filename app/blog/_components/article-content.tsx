import type { ReactNode } from "react";
import { INLINE_LINK_CLASS, linkSitePaths } from "@/lib/inline-links";

/**
 * Inline formatting for authored article text: plain scamguards.app/submit
 * style mentions, **bold** and [label](url). Only site-relative and https URLs
 * become links, so no other scheme (e.g. javascript:) can ever render as one.
 * External links open in a new tab.
 *
 * Shared by blog posts and the landing pages in app/(landing). The text is
 * authored in the repo (lib/blog-data.ts, lib/landing-pages.ts), never
 * user-submitted.
 */
export function renderInline(text: string): string {
  return linkSitePaths(text)
    .replace(/\*\*(.*?)\*\*/g, '<strong class="text-foreground">$1</strong>')
    .replace(/\[([^\]]+)\]\(((?:\/|https:\/\/)[^)\s]+)\)/g, (_match, label, href) => {
      const external = href.startsWith("https://");
      return `<a href="${href}" class="${INLINE_LINK_CLASS}"${
        external ? ' target="_blank" rel="noopener noreferrer"' : ""
      }>${label}</a>`;
    });
}

export const BODY_TEXT = "text-[17px] leading-relaxed text-foreground/80 md:text-lg";

/**
 * Renders one section's authored text. Blank lines separate blocks; inside a
 * block, lines starting "- " become a bulleted list and lines starting "1. "
 * a numbered list, and any other line is a paragraph. Without this, list lines
 * ran together into one paragraph, which is hard to read on a phone.
 */
export function renderContent(content: string) {
  const nodes: ReactNode[] = [];
  content.split("\n\n").forEach((block, b) => {
    const pending: { list: { ordered: boolean; items: string[] } | null } = { list: null };
    const flush = (key: string) => {
      const list = pending.list;
      if (!list) return;
      const Tag = list.ordered ? "ol" : "ul";
      nodes.push(
        <Tag
          key={key}
          className={`${BODY_TEXT} mb-5 space-y-2 pl-6 ${list.ordered ? "list-decimal" : "list-disc"} marker:text-primary`}
        >
          {list.items.map((item, i) => (
            <li key={i} className="pl-1" dangerouslySetInnerHTML={{ __html: renderInline(item) }} />
          ))}
        </Tag>
      );
      pending.list = null;
    };

    block.split("\n").forEach((rawLine, l) => {
      const line = rawLine.trim();
      if (!line) return;
      const bullet = line.match(/^- (.*)$/);
      const numbered = line.match(/^\d+\. (.*)$/);
      const item = bullet ?? numbered;
      if (item) {
        const ordered = Boolean(numbered);
        if (pending.list && pending.list.ordered !== ordered) flush(`${b}-${l}-list`);
        if (!pending.list) pending.list = { ordered, items: [] };
        pending.list.items.push(item[1]);
        return;
      }
      flush(`${b}-${l}-list`);
      nodes.push(
        <p
          key={`${b}-${l}`}
          className={`${BODY_TEXT} mb-4`}
          dangerouslySetInnerHTML={{ __html: renderInline(line) }}
        />
      );
    });
    flush(`${b}-end`);
  });
  return nodes;
}
