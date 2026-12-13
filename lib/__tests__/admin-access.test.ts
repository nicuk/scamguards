import { describe, expect, it } from "vitest";
import { adminEmailFor, parseAdminEmails } from "@/lib/admin-access";

const admins = parseAdminEmails(" Boss@Example.com, ops@example.com ,,");
const confirmed = "2026-01-01T00:00:00Z";

describe("parseAdminEmails", () => {
  it("lowercases, trims and drops empty entries", () => {
    expect(admins).toEqual(["boss@example.com", "ops@example.com"]);
    expect(parseAdminEmails(undefined)).toEqual([]);
  });
});

describe("adminEmailFor", () => {
  it("accepts a confirmed listed email, in any case", () => {
    expect(adminEmailFor({ email: "BOSS@example.COM", email_confirmed_at: confirmed }, admins)).toBe(
      "boss@example.com"
    );
    expect(adminEmailFor({ email: "ops@example.com", email_confirmed_at: confirmed }, admins)).toBe(
      "ops@example.com"
    );
  });

  it("rejects an unconfirmed email even if it is listed", () => {
    expect(adminEmailFor({ email: "boss@example.com" }, admins)).toBeNull();
    expect(adminEmailFor({ email: "boss@example.com", email_confirmed_at: null }, admins)).toBeNull();
  });

  it("does not accept confirmed_at alone (a phone confirmation sets it too)", () => {
    const user = { email: "boss@example.com", confirmed_at: confirmed } as Parameters<typeof adminEmailFor>[0];
    expect(adminEmailFor(user, admins)).toBeNull();
  });

  it("rejects unlisted emails, no email and no user", () => {
    expect(adminEmailFor({ email: "someone@example.com", email_confirmed_at: confirmed }, admins)).toBeNull();
    expect(adminEmailFor({ email_confirmed_at: confirmed }, admins)).toBeNull();
    expect(adminEmailFor(null, admins)).toBeNull();
  });

  it("an empty ADMIN_EMAILS list admits nobody", () => {
    expect(adminEmailFor({ email: "boss@example.com", email_confirmed_at: confirmed }, [])).toBeNull();
  });
});
