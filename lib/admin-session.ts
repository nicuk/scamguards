import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminEmailFor, parseAdminEmails } from "@/lib/admin-access";

/**
 * The signed-in user's email if it is confirmed and on ADMIN_EMAILS, else
 * null. Read from the session cookie on the server, never from the request
 * body. Every /api/admin route calls this before touching data.
 */
export async function getAdminEmail(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return adminEmailFor(user, parseAdminEmails(process.env.ADMIN_EMAILS));
}

export function notAuthorized() {
  return NextResponse.json({ error: "Not authorized" }, { status: 403 });
}
