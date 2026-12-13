import { NextResponse } from "next/server";
import { getAdminEmail, notAuthorized } from "@/lib/admin-session";

export const dynamic = "force-dynamic";

/**
 * Is the SIGNED-IN user an admin? Read from the session cookie (confirmed
 * email on ADMIN_EMAILS), never from the request body, so it neither trusts
 * a posted email nor tells anyone whether some address is an admin. The
 * login page calls it right after signing in; the session cookie is already
 * set by then. Any request body is ignored.
 */
export async function POST() {
  try {
    if (!(await getAdminEmail())) return notAuthorized();
    return NextResponse.json({ authorized: true });
  } catch (error) {
    console.error("Check access error:", error);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
