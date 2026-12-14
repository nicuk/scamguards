-- ============================================
-- MIGRATION 015: Names that separate reporters agree on; a moderator can
-- hide them
-- ============================================
-- Run this in Supabase SQL Editor, AFTER 014.
-- Safe to re-run (idempotent): it only adds one table and new functions
-- (CREATE ... IF NOT EXISTS / CREATE OR REPLACE, the same grants every
-- time) and writes no rows. ADDITIVE ONLY: nothing from 011-014 is changed,
-- dropped or re-granted, so the list, the check pages and the dashboard
-- keep working exactly as before while this is applied.
--
-- Apply order: the app code can deploy first. Until 015 is applied, its
-- read of get_reported_name_candidates fails as "function not found"; the
-- app then shows no names, logs that once, and nothing else changes
-- (lib/agreed-names-data.ts).
--
-- The owner's decision: a phone number, bank account or email on the public
-- list may show a reported name (a person's name or a company name) ONLY
-- when two or more SEPARATE reporters gave the same name for it. Reporters
-- name the person they paid; a scammer often uses a fake or stolen name, so
-- the site always says so next to it.
--
-- What it adds (all service_role only, all SECURITY INVOKER with an empty
-- search_path; nothing here is SECURITY DEFINER):
--
-- 1. hidden_reported_names (table, RLS on, no policies): one row per
--    identifier whose name a moderator hid: who, when, an optional note.
--    The identifier itself stays on the list.
--
-- 2. reported_name_candidates_for(types[], values[], max) (internal): for
--    up to max (type, value) pairs, every name / company data point given
--    alongside that identifier, one row per (report, name), with an opaque
--    source number (1, 2, 3 ... within each identifier) instead of the
--    source hash. The ONE place the counting rules below live. The app
--    (lib/agreed-names.ts) normalises the names and decides which one, if
--    any, at least two separate sources agree on. It returns NO rows at all
--    for an identifier that reported_name_allowed(type, value) (internal)
--    refuses, i.e. one that:
--      - is not a phone / bank account / email the check page accepts
--        (leaderboard_value_ok, 014);
--      - a moderator removed from the list (removed_identifiers, 014);
--      - a moderator hid the name of (hidden_reported_names, here);
--      - has a report of ANY status and age with is_disputed = true (an
--        upheld dispute), the same rule that keeps it off the list.
--    Counted reports: active, not disputed, with a known source. The
--    source is the report's report_sources.source_hash (the server's own
--    salted network hash, 011). A report without one is a pre-011 report:
--    ALL of an identifier's pre-011 reports are ONE source ('legacy'),
--    whether or not they carry a browser fingerprint (reporter_hash). That
--    fingerprint was supplied by the reporter's browser, so it is never
--    taken as a separate reporter here (stricter than the list's count in
--    014, which keeps one source per legacy fingerprint). Reports with no
--    known source at all (report_source_keys.has_source = false) count for
--    nothing, as on the list.
--    A name value is trimmed; empty values and values over 120 characters
--    are not returned. At most 200 rows per identifier, newest first.
--
--    get_reported_name_candidates(types[], values[]): the same for up to
--    100 pairs, as ONE row per identifier with its candidates in a JSONB
--    array (so PostgREST's max-rows cap can never cut an identifier's
--    candidates in half). The list, the check pages and the share card
--    read this.
--
--    get_named_identifier_candidates(limit): the same rows for every
--    identifier that could show a name (names on at least two active,
--    undisputed reports), newest first, at most 500 (default 200). The
--    dashboard reads it to list every identifier that shows a name, each
--    with Hide.
--
-- 3. admin_hide_reported_name(type, value, admin, note)
--        refused with SG422 for a blank moderator, a type or value the list
--        cannot show, or an identifier no report names; SG409 if its name
--        is already hidden. Writes its audit row
--        (admin_hide_reported_name) in the same transaction.
--    admin_restore_reported_name(type, value, admin)
--        NULL if its name was not hidden; otherwise deletes the row and
--        writes an admin_restore_reported_name audit row in the same
--        transaction.
--
-- Unchanged and not redefined: everything from 011, 012, 013 and 014.
--
-- AFTER APPLYING (read only): supabase/migrations/checks/015_agreed_names_verify.sql
-- prints one row per invariant with ok / FAIL (it says FAIL, rather than
-- erroring, when 015 is not applied). Expected: every row ok.
--
-- UNDO: supabase/migrations/undo/015_agreed_names_undo.sql removes
-- everything 015 added, in one transaction, including the moderators'
-- hidden-name decisions (their audit rows stay). Run it only to take 015
-- back out; the app shows no names without 015 and nothing else changes.
-- supabase/tests/agreed_names.sql runs it and checks 014 still works.

-- ============================================
-- PRECONDITION: 014 is applied
-- ============================================

DO $$
BEGIN
  IF to_regclass('public.removed_identifiers') IS NULL
     OR to_regclass('public.report_source_keys') IS NULL
     OR to_regclass('public.report_sources') IS NULL
     OR to_regprocedure('public.leaderboard_value_ok(text, text)') IS NULL THEN
    RAISE EXCEPTION '015: the public list objects from 014 are missing. Apply 014_public_top10.sql first.';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.audit_logs', 'INSERT') THEN
    RAISE EXCEPTION '015: service_role cannot insert into audit_logs, so hiding a name could not be recorded. Grant it first: GRANT INSERT ON public.audit_logs TO service_role;';
  END IF;
END $$;

-- ============================================
-- 1. NAMES A MODERATOR HID
-- ============================================

-- Written only by admin_hide_reported_name / admin_restore_reported_name,
-- through the service role. RLS on and no policies: nobody else reads it.
CREATE TABLE IF NOT EXISTS public.hidden_reported_names (
  type TEXT NOT NULL CHECK (type IN ('phone', 'email', 'bank_account')),
  normalized_value TEXT NOT NULL,
  hidden_by TEXT NOT NULL,
  hidden_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note TEXT,
  PRIMARY KEY (type, normalized_value)
);

ALTER TABLE public.hidden_reported_names ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hidden_reported_names FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON public.hidden_reported_names TO service_role;

-- ============================================
-- 2. NAME CANDIDATES (service role only)
-- ============================================

-- Whether an identifier may show a name at all: a value the check page
-- accepts, not removed by a moderator, its name not hidden, and no upheld
-- dispute on any report carrying it (any status, any age).
CREATE OR REPLACE FUNCTION public.reported_name_allowed(p_type TEXT, p_normalized_value TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT public.leaderboard_value_ok(p_type, p_normalized_value)
     AND NOT EXISTS (SELECT 1 FROM public.removed_identifiers ri
                      WHERE ri.type = p_type AND ri.normalized_value = p_normalized_value)
     AND NOT EXISTS (SELECT 1 FROM public.hidden_reported_names h
                      WHERE h.type = p_type AND h.normalized_value = p_normalized_value)
     AND NOT EXISTS (SELECT 1
                       FROM public.data_points dp
                       JOIN public.reports r ON r.id = dp.report_id
                      WHERE r.is_disputed
                        AND dp.type = p_type AND dp.normalized_value = p_normalized_value);
$$;

-- The counting rules, in one place: one row per (counted report, name) for
-- at most p_max (type, value) pairs (never more than 500).
CREATE OR REPLACE FUNCTION public.reported_name_candidates_for(
  p_types TEXT[],
  p_values TEXT[],
  p_max INTEGER
)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  name_type TEXT,
  name_value TEXT,
  source_no INTEGER,
  reported_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH
  wanted AS (
    SELECT DISTINCT w.type, w.normalized_value
    FROM unnest(COALESCE(p_types, ARRAY[]::TEXT[]), COALESCE(p_values, ARRAY[]::TEXT[]))
           WITH ORDINALITY AS w(type, normalized_value, ord)
    WHERE w.ord <= LEAST(GREATEST(COALESCE(p_max, 0), 0), 500)
  ),
  eligible AS (
    SELECT w.type, w.normalized_value
    FROM wanted w
    WHERE public.reported_name_allowed(w.type, w.normalized_value)
  ),
  counted AS (
    SELECT DISTINCT
      e.type,
      e.normalized_value,
      k.report_id,
      -- the server's own source hash, else ONE shared pre-011 source: a
      -- browser fingerprint is never a separate reporter here
      COALESCE(rs.source_hash, 'legacy') AS source_key,
      k.created_at
    FROM eligible e
    JOIN public.data_points dp
      ON dp.type = e.type AND dp.normalized_value = e.normalized_value
    JOIN public.report_source_keys k ON k.report_id = dp.report_id   -- active only
    LEFT JOIN public.report_sources rs ON rs.report_id = k.report_id
    WHERE k.has_source
      -- defence in depth: an identifier with any disputed report is already
      -- left out by reported_name_allowed, so this never removes a row today
      AND NOT k.is_disputed
  ),
  named AS (
    SELECT
      c.type,
      c.normalized_value,
      n.type AS name_type,
      btrim(n.value) AS name_value,
      c.source_key,
      c.created_at,
      row_number() OVER (PARTITION BY c.type, c.normalized_value
                         ORDER BY c.created_at DESC, c.report_id, n.id) AS rn
    FROM counted c
    JOIN public.data_points n
      ON n.report_id = c.report_id AND n.type IN ('name', 'company')
    WHERE btrim(n.value) <> ''
      AND length(btrim(n.value)) <= 120
  )
  SELECT
    x.type,
    x.normalized_value,
    x.name_type,
    x.name_value,
    -- an opaque number per source within the identifier: enough to count
    -- separate sources, without handing out the source hash
    dense_rank() OVER (PARTITION BY x.type, x.normalized_value ORDER BY x.source_key)::INTEGER,
    x.created_at
  FROM named x
  WHERE x.rn <= 200
  ORDER BY x.type, x.normalized_value, x.created_at DESC;
$$;

-- What the list, the check pages and the share card read: up to 100 pairs,
-- ONE row per identifier with its candidates as a JSONB array, so
-- PostgREST's max-rows cap can never drop an identifier or cut one short.
CREATE OR REPLACE FUNCTION public.get_reported_name_candidates(
  p_types TEXT[],
  p_values TEXT[]
)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  candidates JSONB
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT
    c.type,
    c.normalized_value,
    jsonb_agg(jsonb_build_object(
                'name_type', c.name_type,
                'name_value', c.name_value,
                'source_no', c.source_no,
                'reported_at', c.reported_at)
              ORDER BY c.reported_at DESC, c.source_no, c.name_value)
  FROM public.reported_name_candidates_for(p_types, p_values, 100) c
  GROUP BY c.type, c.normalized_value
  ORDER BY c.type, c.normalized_value;
$$;

-- What the dashboard reads: every identifier that could show a name (a
-- name or company on reports from at least two separate sources, counted
-- as above), newest first, at most p_limit (default 200, never over 500),
-- in the same shape. The app then keeps only those whose names agree.
CREATE OR REPLACE FUNCTION public.get_named_identifier_candidates(
  p_limit INTEGER DEFAULT 200
)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  candidates JSONB
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH
  named_reports AS (
    SELECT DISTINCT
      dp.type,
      dp.normalized_value,
      k.report_id,
      COALESCE(rs.source_hash, 'legacy') AS source_key,
      k.created_at
    FROM public.data_points dp
    JOIN public.report_source_keys k ON k.report_id = dp.report_id   -- active only
    LEFT JOIN public.report_sources rs ON rs.report_id = k.report_id
    WHERE dp.type IN ('phone', 'email', 'bank_account')
      AND k.has_source
      AND NOT k.is_disputed
      AND EXISTS (SELECT 1 FROM public.data_points n
                   WHERE n.report_id = dp.report_id
                     AND n.type IN ('name', 'company')
                     AND btrim(n.value) <> ''
                     AND length(btrim(n.value)) <= 120)
  ),
  pick AS (
    SELECT nr.type, nr.normalized_value, max(nr.created_at) AS latest
    FROM named_reports nr
    GROUP BY nr.type, nr.normalized_value
    HAVING count(DISTINCT nr.source_key) >= 2
       AND public.reported_name_allowed(nr.type, nr.normalized_value)
    ORDER BY max(nr.created_at) DESC, nr.type, nr.normalized_value
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500)
  ),
  arrays AS (
    SELECT array_agg(p.type ORDER BY p.latest DESC, p.type, p.normalized_value) AS types,
           array_agg(p.normalized_value ORDER BY p.latest DESC, p.type, p.normalized_value) AS vals
    FROM pick p
  )
  SELECT
    c.type,
    c.normalized_value,
    jsonb_agg(jsonb_build_object(
                'name_type', c.name_type,
                'name_value', c.name_value,
                'source_no', c.source_no,
                'reported_at', c.reported_at)
              ORDER BY c.reported_at DESC, c.source_no, c.name_value)
  FROM arrays a
  CROSS JOIN LATERAL public.reported_name_candidates_for(a.types, a.vals, 500) c
  GROUP BY c.type, c.normalized_value
  ORDER BY max(c.reported_at) DESC, c.type, c.normalized_value;
$$;

REVOKE ALL ON FUNCTION public.reported_name_allowed(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reported_name_candidates_for(TEXT[], TEXT[], INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_reported_name_candidates(TEXT[], TEXT[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_named_identifier_candidates(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reported_name_allowed(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.reported_name_candidates_for(TEXT[], TEXT[], INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_reported_name_candidates(TEXT[], TEXT[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_named_identifier_candidates(INTEGER) TO service_role;

-- ============================================
-- 3. MODERATOR: HIDE / RESTORE A NAME (service role only)
-- ============================================

-- Hides whatever name would show for one identifier (and any it gets
-- later) until restored. The identifier stays on the list. Refused with
-- SG422 for a blank moderator, a type or value the list cannot show, or an
-- identifier no report names; SG409 if its name is already hidden. The
-- audit row is written in the same transaction.
CREATE OR REPLACE FUNCTION public.admin_hide_reported_name(
  p_type TEXT,
  p_normalized_value TEXT,
  p_admin TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row public.hidden_reported_names;
  v_out JSONB;
BEGIN
  IF p_admin IS NULL OR btrim(p_admin) = '' THEN
    RAISE EXCEPTION 'a moderator is required to hide a name' USING ERRCODE = 'SG422';
  END IF;
  IF NOT public.leaderboard_value_ok(p_type, p_normalized_value) THEN
    RAISE EXCEPTION 'only a phone number, bank account or email the check page accepts can have its name hidden'
      USING ERRCODE = 'SG422';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.data_points dp
                  WHERE dp.type = p_type AND dp.normalized_value = p_normalized_value) THEN
    RAISE EXCEPTION 'no report names this identifier' USING ERRCODE = 'SG422';
  END IF;
  IF EXISTS (SELECT 1 FROM public.hidden_reported_names h
              WHERE h.type = p_type AND h.normalized_value = p_normalized_value) THEN
    RAISE EXCEPTION 'the name of this identifier is already hidden' USING ERRCODE = 'SG409';
  END IF;

  BEGIN
    INSERT INTO public.hidden_reported_names (type, normalized_value, hidden_by, note)
    VALUES (p_type, p_normalized_value, btrim(p_admin), NULLIF(btrim(COALESCE(p_note, '')), ''))
    RETURNING * INTO v_row;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'the name of this identifier is already hidden' USING ERRCODE = 'SG409';
  END;

  v_out := jsonb_build_object(
    'type', v_row.type,
    'normalized_value', v_row.normalized_value,
    'hidden_by', v_row.hidden_by,
    'hidden_at', v_row.hidden_at,
    'note', v_row.note);

  INSERT INTO public.audit_logs (action, metadata)
  VALUES ('admin_hide_reported_name', v_out || jsonb_build_object('admin', btrim(p_admin)));

  RETURN v_out;
END;
$$;

-- Shows the name again (whenever two separate reporters still agree on
-- one). NULL if it was not hidden. The audit row is written in the same
-- transaction.
CREATE OR REPLACE FUNCTION public.admin_restore_reported_name(
  p_type TEXT,
  p_normalized_value TEXT,
  p_admin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_row public.hidden_reported_names;
  v_out JSONB;
BEGIN
  IF p_admin IS NULL OR btrim(p_admin) = '' THEN
    RAISE EXCEPTION 'a moderator is required to restore a name' USING ERRCODE = 'SG422';
  END IF;
  DELETE FROM public.hidden_reported_names h
   WHERE h.type = p_type AND h.normalized_value = p_normalized_value
  RETURNING * INTO v_row;
  IF v_row.type IS NULL THEN
    RETURN NULL;
  END IF;

  v_out := jsonb_build_object(
    'type', v_row.type,
    'normalized_value', v_row.normalized_value,
    'hidden_by', v_row.hidden_by,
    'hidden_at', v_row.hidden_at,
    'note', v_row.note,
    'restored_by', btrim(p_admin));

  INSERT INTO public.audit_logs (action, metadata)
  VALUES ('admin_restore_reported_name', v_out || jsonb_build_object('admin', btrim(p_admin)));

  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_hide_reported_name(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_restore_reported_name(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_hide_reported_name(TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_restore_reported_name(TEXT, TEXT, TEXT) TO service_role;
