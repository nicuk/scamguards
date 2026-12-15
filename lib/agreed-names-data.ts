import { createAdminClient } from "@/lib/supabase/server";
import { agreedNamesFromRows, nameKey, type AgreedName } from "@/lib/agreed-names";
import { checkTypeToDataType, type CheckType } from "@/lib/utils/check-url";

// Reads the names reporters gave (get_reported_name_candidates, migration
// 015) and keeps only the agreed one per identifier (lib/agreed-names.ts).
//
// SERVER ONLY. The function is executable by service_role only, so this
// module uses the service key (createAdminClient; SUPABASE_SERVICE_ROLE_KEY
// has no public prefix, so Next never puts it in a browser bundle).
//
// NEVER THROWS, and fails closed: on any failure there are simply no names.
// Before 015 is applied the function does not exist; that is logged ONCE
// per server process (not on every page build) and the site carries on
// exactly as before, so the code can deploy ahead of the migration.

type RpcClient = Pick<ReturnType<typeof createAdminClient>, "rpc">;

export interface IdentifierKey {
  /** The database type: phone, email or bank_account. */
  type: string;
  normalized_value: string;
}

/** At most this many identifiers per read (the function reads 100). */
export const NAME_READ_LIMIT = 100;

let missingLogged = false;

/** Test hook: forget that the missing function was already logged. */
export function resetAgreedNamesLogForTests(): void {
  missingLogged = false;
}

/** PostgREST / Postgres "no such function": 015 is not applied yet. */
export function isMissingFunction(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "PGRST202" || error.code === "42883") return true;
  return /could not find the function|function .* does not exist/i.test(error.message ?? "");
}

/**
 * Agreed names by nameKey(type, value) for these identifiers. Empty on
 * any failure (logged). Never throws.
 */
export async function readAgreedNames(
  keys: IdentifierKey[],
  client?: RpcClient
): Promise<Map<string, AgreedName>> {
  const wanted = keys.slice(0, NAME_READ_LIMIT);
  if (wanted.length === 0) return new Map();
  try {
    const { data, error } = await (client ?? createAdminClient()).rpc("get_reported_name_candidates", {
      p_types: wanted.map((k) => k.type),
      p_values: wanted.map((k) => k.normalized_value),
    });
    if (error) {
      if (isMissingFunction(error)) {
        if (!missingLogged) {
          missingLogged = true;
          console.error(
            "agreed names: get_reported_name_candidates is not in the database (migration 015 not applied?); showing no names:",
            error.message
          );
        }
        return new Map();
      }
      console.error("agreed names read failed, showing no names:", error.message);
      return new Map();
    }
    return agreedNamesFromRows(data);
  } catch (error) {
    console.error("agreed names read failed, showing no names:", error instanceof Error ? error.message : error);
    return new Map();
  }
}

/** The agreed name for one check page identifier, or null. Never throws. */
export async function getAgreedName(type: CheckType, canonical: string): Promise<AgreedName | null> {
  const dataType = checkTypeToDataType(type);
  const names = await readAgreedNames([{ type: dataType, normalized_value: canonical }]);
  return names.get(nameKey(dataType, canonical)) ?? null;
}

// ---------------------------------------------------------------------------
// Admin: names a moderator hid (never cached)
// ---------------------------------------------------------------------------

export interface HiddenName {
  type: string;
  normalized_value: string;
  hidden_by: string;
  hidden_at: string;
  note: string | null;
}

export interface NamedIdentifier {
  /** The database type: phone, email or bank_account. */
  type: string;
  normalized_value: string;
  agreed_name: AgreedName;
}

/** At most this many identifiers in the dashboard's list of shown names. */
export const NAMED_LIST_LIMIT = 500;

/**
 * Every identifier that shows a name now (any identifier, not only the
 * list's top 100), newest report first, for the dashboard: each can have its
 * name hidden. Null when the function is not there yet (migration 015 not
 * applied). Throws on any other failure, like the dashboard's other reads.
 */
export async function getNamedIdentifiers(client?: RpcClient): Promise<NamedIdentifier[] | null> {
  const { data, error } = await (client ?? createAdminClient()).rpc("get_named_identifier_candidates", {
    p_limit: NAMED_LIST_LIMIT,
  });
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(`get_named_identifier_candidates: ${error.message}`);
  }
  const out: NamedIdentifier[] = [];
  const rows = Array.isArray(data) ? (data as Array<{ type?: unknown; normalized_value?: unknown }>) : [];
  const names = agreedNamesFromRows(rows);
  for (const row of rows) {
    if (typeof row?.type !== "string" || typeof row.normalized_value !== "string") continue;
    const name = names.get(nameKey(row.type, row.normalized_value));
    if (name) out.push({ type: row.type, normalized_value: row.normalized_value, agreed_name: name });
  }
  return out;
}

/** Postgres / PostgREST "no such table": 015 is not applied yet. */
function isMissingTable(error: { code?: string; message?: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || /could not find the table|relation .* does not exist/i.test(error.message ?? "");
}

/**
 * Every identifier whose name a moderator hid, newest first, or null when
 * the table is not there yet (migration 015 not applied). Throws on any
 * other failure, like the dashboard's other reads.
 */
export async function getHiddenNames(): Promise<HiddenName[] | null> {
  const { data, error } = await createAdminClient()
    .from("hidden_reported_names")
    .select("type, normalized_value, hidden_by, hidden_at, note")
    .order("hidden_at", { ascending: false })
    .limit(500);
  if (error) {
    if (isMissingTable(error)) return null;
    throw new Error(`hidden_reported_names: ${error.message}`);
  }
  return (data ?? []) as HiddenName[];
}
