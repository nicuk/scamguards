import { getHomeTopEntries } from "@/lib/leaderboard-data";
import { MostReportedTop10View } from "./most-reported-top10-view";

/**
 * "Top 10 most reported" on the home page: the first 10 rows of the
 * all-time public list (/most-reported). Renders nothing when the list is
 * empty or the read fails (logged in lib/leaderboard-data.ts, which never
 * throws). Cached, cookie-free read, so the home page stays static.
 */
export async function MostReportedTop10() {
  const entries = await getHomeTopEntries();
  if (!entries) return null;
  return <MostReportedTop10View entries={entries} />;
}
