import { T } from "@/components/i18n/t";
import { formatDay } from "@/lib/format-day";

/**
 * A day in the language being shown. For server components: the text is made
 * on the server, so the visitor's own time zone cannot move it by a day.
 */
export function DateText({ iso }: { iso: string }) {
  return (
    <time dateTime={iso}>
      <T en={formatDay(iso, "en")} ms={formatDay(iso, "ms")} />
    </time>
  );
}
