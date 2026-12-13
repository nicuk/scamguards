import { getTeaserEntries } from "@/lib/leaderboard-data";
import { MostReportedTeaserView } from "./most-reported-teaser-view";

/**
 * "Most reported this week" on the home page: the top 5 of the last 7 days,
 * else of the last 30 days. Renders nothing when neither has an entry that
 * meets the bar, or when the read fails (logged in lib/leaderboard-data.ts).
 * Cached, cookie-free read, so the home page stays static.
 */
export async function MostReportedTeaser() {
  const teaser = await getTeaserEntries();
  if (!teaser) return null;
  return <MostReportedTeaserView period={teaser.window} entries={teaser.entries} />;
}
