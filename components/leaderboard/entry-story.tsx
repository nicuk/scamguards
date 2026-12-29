"use client";

import { useLanguage } from "@/lib/language-context";
import { STORY_COPY, relativeDay, type Story } from "@/lib/leaderboard-story";

/**
 * The short story under a most-reported entry: a masked excerpt from its
 * newest usable report (lib/leaderboard-stories.ts), as a quiet quote under
 * the numbers. Renders nothing without a story.
 */
export function EntryStory({ story, className = "" }: { story: Story | null; className?: string }) {
  const { lang } = useLanguage();
  if (!story) return null;
  const when = relativeDay(story.reportedAt, Date.now(), lang);
  return (
    <figure className={`border-l-2 border-primary/25 pl-3 ${className}`}>
      <figcaption className="text-xs text-muted-foreground">
        {story.copiedFrom ? STORY_COPY[lang].copied(story.copiedFrom) : STORY_COPY[lang].wrote}
        {when && (
          <>
            {" · "}
            <time dateTime={story.reportedAt} suppressHydrationWarning>
              {when}
            </time>
          </>
        )}
      </figcaption>
      <blockquote className="mt-0.5 line-clamp-2 text-sm italic leading-snug text-muted-foreground [overflow-wrap:anywhere]">
        &ldquo;{story.text}&rdquo;
      </blockquote>
    </figure>
  );
}
