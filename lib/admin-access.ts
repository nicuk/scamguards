/**
 * Who counts as an admin. Pure, so it is unit-tested; lib/admin-session.ts
 * applies it to the signed-in Supabase user on the server.
 */

/** ADMIN_EMAILS: comma-separated, case and spaces ignored. */
export function parseAdminEmails(raw: string | undefined): string[] {
  return (raw || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export type SessionUser =
  | {
      email?: string | null;
      email_confirmed_at?: string | null;
    }
  | null
  | undefined;

/**
 * The user's email (lowercased) if email_confirmed_at is set and the address
 * is on the list, else null. An unconfirmed address proves nothing: with
 * email confirmation off, anyone could sign up as an admin's address. Only
 * email_confirmed_at counts (not confirmed_at, which a phone confirmation
 * also sets).
 */
export function adminEmailFor(user: SessionUser, adminEmails: string[]): string | null {
  if (!user?.email) return null;
  if (!user.email_confirmed_at) return null;
  const email = user.email.trim().toLowerCase();
  return adminEmails.includes(email) ? email : null;
}
