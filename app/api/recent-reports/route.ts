import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toRecentReportItem, type RecentReportRow } from "@/lib/recent-reports";

// Read per request (it uses cookies through the server client); never
// prerendered at build time, where the catch below would log a false error.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();

    // description is read only to build the masked snippet in
    // toRecentReportItem; it is never returned.
    const { data: reports, error } = await supabase
      .from("reports")
      .select("id, scam_type, created_at, status, is_disputed, description, data_points(type, value)")
      .eq("status", "active")
      // A report with an upheld dispute is not advertised on the home page.
      .eq("is_disputed", false)
      .order("created_at", { ascending: false })
      .limit(10);

    if (error || !reports) {
      if (error) console.error("Recent reports query failed:", error);
      return NextResponse.json({ reports: [] });
    }

    return NextResponse.json({
      reports: (reports as RecentReportRow[]).map(toRecentReportItem),
    });
  } catch (error) {
    console.error("Recent reports error:", error);
    return NextResponse.json({ reports: [] });
  }
}
