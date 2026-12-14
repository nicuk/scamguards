-- ============================================
-- MIGRATION 014: The public most-reported list fills itself; a moderator
-- removes
-- ============================================
-- Run this in Supabase SQL Editor, AFTER 013.
-- Safe to re-run (idempotent): it only adds a table and new functions
-- (CREATE ... IF NOT EXISTS / CREATE OR REPLACE, same grants every time)
-- and writes no rows.
--
-- ADDITIVE ONLY. 014 does not change, drop or re-grant anything 013 made:
-- leaderboard_bar, leaderboard_identifier_counts, get_most_reported,
-- get_leaderboard_candidates, admin_list_identifier, admin_unlist_identifier,
-- the unlist_on_upheld_dispute trigger and listed_identifiers keep working
-- exactly as before, so the site deployed today (whose copy says a
-- moderator confirmed every entry) shows the same rows after 014 is applied.
-- supabase/tests/public_top10.sql checks that. The new code reads only the
-- new names below. Once it is live, a later cleanup migration can drop
-- 013's leaderboard functions, the trigger and listed_identifiers.
--
-- Apply order: 014 first (nothing on the live site changes), then a preview
-- of the new code against the live database, then merge / deploy.
--
-- The owner's decision: any phone number, bank account or email that at
-- least ONE known source has reported appears on the public list by
-- itself, so an entry can rest on a single user report; a moderator can
-- take one off afterwards. No moderator confirms entries before they
-- appear. The list is ranked by separate sources, then by the most recent
-- report, so with most entries at 1 source it reads newest first.
-- (An earlier version of this file used a bar of 3 and ranked reports with
-- evidence second. Applying this version on top of it, or fresh, gives the
-- same result: every function is CREATE OR REPLACE with unchanged
-- signatures and return types, the table is CREATE IF NOT EXISTS, and
-- supabase/tests/public_top10.sql applies the old file and then this one.)
-- The bar is separate from the heat thresholds (MEDIUM from 3 separate
-- sources, trust_heat_level / lib/trust.ts), so a 1- or 2-source entry
-- shows as LOW, the same as on its check page; and from the trends privacy
-- floor (3 reports), which this file does not touch.
--
-- An identifier is on the new public list when ALL of these hold:
--   - its type is phone, email or bank_account and its value is one the
--     /check/[type]/[id] page accepts (leaderboard_value_ok below);
--   - at least 1 known source among its counted reports. Counted
--     reports: active, with a known source (has_source in
--     report_source_keys, 013), inside the window when one is given.
--     Reports from one source count once; reports without a known source
--     count for nothing (the same rule as 013);
--   - pre-011 (legacy) reports: 013's report_source_keys gives a legacy
--     report its browser fingerprint (reporter_hash) as its source, or, when
--     it has none, its own report id, so under 013 every fingerprint-less
--     legacy report was a separate source. 013's moderator listing step
--     covered that; 014 has no such step, so here ALL fingerprint-less
--     legacy reports of an identifier count as ONE source
--     ('legacy-no-fingerprint', in public_leaderboard_counts, which every
--     reader in 014 uses: the public list in every window, the dashboard and
--     the counts a removal records). Legacy reports that do carry a
--     reporter_hash keep counting once per hash (the planner's decision),
--     even though that pre-011 fingerprint was supplied by the reporter's
--     browser and is not something the server verified. 013's view and
--     functions are not changed;
--   - no report carrying it, of ANY status and in ANY window, has
--     is_disputed = true (a moderator upheld a dispute). Same rule as 013;
--   - a moderator has not removed it (removed_identifiers). A removed
--     identifier stays off however many reports arrive, until a moderator
--     restores it.
--
-- What it adds (all service_role only, all SECURITY INVOKER with an empty
-- search_path; nothing here is SECURITY DEFINER):
--
-- 1. public_leaderboard_bar()  THE NEW BAR, the one place it lives in SQL
--    (1 source, requires_listing = false). Mirrored by
--    LEADERBOARD_BAR in lib/leaderboard.ts; both sides are pinned.
--    get_public_leaderboard shows nothing if requires_listing is ever set
--    to true: no listing step exists on this path, so true fails closed.
--
-- 2. leaderboard_value_ok(type, value): "a value the check page accepts"
--    (013 has the same rule inline in leaderboard_identifier_counts).
--
-- 3. removed_identifiers (table, RLS on): one row per identifier a
--    moderator took off the list: who, when, an optional note.
--    admin_remove_identifier(type, value, admin, note)
--        refused with SG422 for a blank moderator, a type or value the list
--        cannot show, or an identifier no report names; SG409 if it is
--        already removed. Writes its audit row (admin_remove_identifier,
--        with the counts at that moment) in the same transaction.
--    admin_restore_identifier(type, value, admin)
--        NULL if it was not removed; otherwise deletes the row and writes an
--        admin_restore_identifier audit row in the same transaction.
--
-- 4. public_leaderboard_counts(days): per identifier with at least one
--    counted report: the counts, every scam type reported for it
--    (scam_types, most reported first; top_scam_type is its first), the
--    newest counted report ids, the ids of its disputed reports (any status)
--    and when it was removed. It does not filter disputed identifiers
--    itself, so the dashboard can show the ones a disputed flag is holding
--    back (reviewer note N3).
--
-- 5. get_public_leaderboard(days, type, limit): the new public list. Same
--    clamping as 013's get_most_reported (7 / 30 / all time, by report
--    date; 1..100, default 50). Order: separate sources, then the most
--    recent counted report, then type and value (stable). Plus scam_types;
--    no listing date.
--
-- 6. get_public_leaderboard_admin(limit): for the dashboard. Every
--    identifier with enough separate reporters that is not removed, as
--    'public' or 'disputed' (held back by a disputed flag, with each
--    disputed report's status and whether an upheld dispute is on record
--    for it: the pre-011 trigger set the flag on every anonymous dispute, so
--    a flag with no upheld dispute on record is probably stale and can be
--    cleared).
--
-- Unchanged and not redefined: everything from 011, 012 and 013, including
-- get_identifier_trust and get_scam_trends (and its privacy floor).
--
-- DAY-ONE PREVIEW (read only). Run right after applying 014, in the SQL
-- editor: one row per identifier the new public list would show, with how
-- many of its separate sources were recorded after 011 (report_sources).
-- post_011_sources = 0 means the entry rests on pre-011 data alone
-- (browser fingerprints the reporter's own browser supplied); look at those
-- first and remove any that do not hold up before the new code goes live.
--
--   SELECT l.type, l.normalized_value, l.distinct_sources,
--          (SELECT COUNT(DISTINCT rs.source_hash)
--             FROM public.data_points dp
--             JOIN public.reports r ON r.id = dp.report_id AND r.status = 'active'
--             JOIN public.report_sources rs ON rs.report_id = r.id
--            WHERE dp.type = l.type
--              AND dp.normalized_value = l.normalized_value) AS post_011_sources
--     FROM public.get_public_leaderboard(NULL, NULL, 100) l
--    ORDER BY post_011_sources, l.distinct_sources DESC, l.type, l.normalized_value;

-- ============================================
-- PRECONDITION: 013 is applied
-- ============================================

DO $$
BEGIN
  IF to_regclass('public.report_source_keys') IS NULL
     OR to_regclass('public.listed_identifiers') IS NULL
     OR to_regprocedure('public.leaderboard_bar()') IS NULL
     OR to_regprocedure('public.leaderboard_identifier_counts(integer)') IS NULL
     OR to_regprocedure('public.get_most_reported(integer, text, integer)') IS NULL
     OR to_regprocedure('public.trust_heat_level(integer)') IS NULL
     OR to_regprocedure('public.public_scam_type(text)') IS NULL THEN
    RAISE EXCEPTION '014: the most-reported objects from 013 are missing. Apply 013_leaderboard.sql first.';
  END IF;
  IF NOT has_table_privilege('service_role', 'public.audit_logs', 'INSERT') THEN
    RAISE EXCEPTION '014: service_role cannot insert into audit_logs, so a removal could not be recorded. Grant it first: GRANT INSERT ON public.audit_logs TO service_role;';
  END IF;
END $$;

-- ============================================
-- 1. THE BAR
-- ============================================

-- ---------------------------------------------------------------------------
-- THE NEW BAR. The only place it lives in SQL. Mirrored by LEADERBOARD_BAR
-- in lib/leaderboard.ts; supabase/tests/public_top10.sql and
-- lib/__tests__/leaderboard.test.ts pin both sides. (013's leaderboard_bar
-- is left as it is: the deployed code still reads it.)
CREATE OR REPLACE FUNCTION public.public_leaderboard_bar()
RETURNS TABLE(min_sources INTEGER, requires_listing BOOLEAN)
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT 1 AS min_sources, FALSE AS requires_listing;
$$;
-- ---------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.public_leaderboard_bar() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_leaderboard_bar() TO service_role;

-- A value the /check/[type]/[id] page accepts (isValidCanonicalIdentifier in
-- lib/utils/check-url.ts; the email pattern is EMAIL_PATTERN in
-- lib/utils/validation.ts, pinned by lib/__tests__/leaderboard.test.ts).
-- Any other type is FALSE.
CREATE OR REPLACE FUNCTION public.leaderboard_value_ok(p_type TEXT, p_value TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT COALESCE(
    CASE p_type
      WHEN 'phone' THEN p_value ~ '^60[0-9]{8,11}$'
      WHEN 'bank_account' THEN p_value ~ '^[0-9]{6,20}$'
      WHEN 'email' THEN p_value ~ '^[A-Za-z0-9.!#$&*+/=?^_~-]{1,64}@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$'
                        AND length(p_value) <= 254
                        AND p_value = lower(p_value)
      ELSE FALSE
    END,
    FALSE);
$$;

REVOKE ALL ON FUNCTION public.leaderboard_value_ok(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leaderboard_value_ok(TEXT, TEXT) TO service_role;

-- ============================================
-- 2. MODERATOR REMOVALS
-- ============================================

-- Identifiers a moderator took off the public list. Written only by
-- admin_remove_identifier / admin_restore_identifier, through the service
-- role.
CREATE TABLE IF NOT EXISTS public.removed_identifiers (
  type TEXT NOT NULL CHECK (type IN ('phone', 'email', 'bank_account')),
  normalized_value TEXT NOT NULL,
  removed_by TEXT NOT NULL,
  removed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note TEXT,
  PRIMARY KEY (type, normalized_value)
);

ALTER TABLE public.removed_identifiers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.removed_identifiers FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON public.removed_identifiers TO service_role;

-- ============================================
-- 3. SHARED COUNTS for the new list
-- ============================================

-- Per identifier with at least one counted report (active, known source,
-- inside the window when p_days is given; p_days is used as given, callers
-- clamp it). disputed_report_ids: every report carrying it, of ANY status
-- and age, with is_disputed = true (NULL if none). removed_at: when a
-- moderator removed it (NULL if not).
CREATE OR REPLACE FUNCTION public.public_leaderboard_counts(p_days INTEGER)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  total_reports INTEGER,
  distinct_sources INTEGER,
  evidence_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  top_scam_type TEXT,
  scam_types TEXT[],
  report_ids UUID[],
  disputed_report_ids UUID[],
  removed_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH
  counted AS (
    SELECT DISTINCT
      dp.type,
      dp.normalized_value,
      k.report_id,
      -- every fingerprint-less legacy report (013 keys it by its own id)
      -- is one shared source per identifier; see the header
      CASE WHEN k.source_key = k.report_id::TEXT THEN 'legacy-no-fingerprint'
           ELSE k.source_key END AS source_key,
      k.created_at,
      k.has_evidence,
      public.public_scam_type(k.scam_type) AS scam_type
    FROM public.data_points dp
    JOIN public.report_source_keys k ON k.report_id = dp.report_id
    WHERE dp.type IN ('phone', 'email', 'bank_account')
      AND public.leaderboard_value_ok(dp.type, dp.normalized_value)
      AND k.has_source
      AND (p_days IS NULL OR k.created_at > NOW() - make_interval(days => p_days))
  ),
  per_type AS (
    SELECT c.type, c.normalized_value, c.scam_type, COUNT(*) AS n
    FROM counted c
    GROUP BY c.type, c.normalized_value, c.scam_type
  ),
  types AS (
    SELECT p.type, p.normalized_value,
           array_agg(p.scam_type ORDER BY p.n DESC, p.scam_type) AS scam_types
    FROM per_type p
    GROUP BY p.type, p.normalized_value
  ),
  -- A moderator upheld a dispute on a report carrying the identifier: any
  -- status, any age (a hidden or removed report keeps its flag until a
  -- moderator clears it)
  upheld AS (
    SELECT dp.type, dp.normalized_value,
           array_agg(DISTINCT r.id ORDER BY r.id) AS report_ids
    FROM public.data_points dp
    JOIN public.reports r ON r.id = dp.report_id
    WHERE r.is_disputed
      AND dp.type IN ('phone', 'email', 'bank_account')
    GROUP BY dp.type, dp.normalized_value
  ),
  agg AS (
    SELECT
      c.type,
      c.normalized_value,
      COUNT(*)::INTEGER AS total_reports,
      COUNT(DISTINCT c.source_key)::INTEGER AS distinct_sources,
      COUNT(*) FILTER (WHERE c.has_evidence)::INTEGER AS evidence_reports,
      MIN(c.created_at) AS first_reported,
      MAX(c.created_at) AS last_reported,
      (array_agg(c.report_id ORDER BY c.created_at DESC, c.report_id))[1:10] AS report_ids
    FROM counted c
    GROUP BY c.type, c.normalized_value
  )
  SELECT
    a.type,
    a.normalized_value,
    a.total_reports,
    a.distinct_sources,
    a.evidence_reports,
    a.first_reported,
    a.last_reported,
    COALESCE(t.scam_types[1], 'other'),
    COALESCE(t.scam_types, ARRAY['other']),
    a.report_ids,
    u.report_ids,
    ri.removed_at
  FROM agg a
  LEFT JOIN types t
    ON t.type = a.type AND t.normalized_value = a.normalized_value
  LEFT JOIN upheld u
    ON u.type = a.type AND u.normalized_value = a.normalized_value
  LEFT JOIN public.removed_identifiers ri
    ON ri.type = a.type AND ri.normalized_value = a.normalized_value;
$$;

REVOKE ALL ON FUNCTION public.public_leaderboard_counts(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.public_leaderboard_counts(INTEGER) TO service_role;

-- ============================================
-- 4. THE NEW PUBLIC LIST (service role only)
-- ============================================

CREATE OR REPLACE FUNCTION public.get_public_leaderboard(
  p_days INTEGER DEFAULT NULL,
  p_type TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  value TEXT,
  distinct_sources INTEGER,
  total_reports INTEGER,
  evidence_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  top_scam_type TEXT,
  scam_types TEXT[],
  heat_level TEXT
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH params AS (
    SELECT
      CASE
        WHEN p_days IS NULL THEN NULL
        WHEN p_days <= 7 THEN 7
        WHEN p_days <= 30 THEN 30
        ELSE NULL
      END AS days,
      LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100) AS lim
  )
  SELECT
    c.type,
    c.normalized_value,
    c.normalized_value AS value,
    c.distinct_sources,
    c.total_reports,
    c.evidence_reports,
    c.first_reported,
    c.last_reported,
    c.top_scam_type,
    c.scam_types,
    public.trust_heat_level(c.distinct_sources)
  FROM params pa
  CROSS JOIN public.public_leaderboard_bar() b
  CROSS JOIN LATERAL public.public_leaderboard_counts(pa.days) c
  WHERE c.distinct_sources >= b.min_sources
    AND NOT b.requires_listing
    AND c.disputed_report_ids IS NULL
    AND c.removed_at IS NULL
    AND (p_type IS NULL OR c.type = p_type)
  ORDER BY c.distinct_sources DESC,
           c.last_reported DESC NULLS LAST,
           c.type,
           c.normalized_value
  LIMIT (SELECT lim FROM params);
$$;

REVOKE ALL ON FUNCTION public.get_public_leaderboard(INTEGER, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_leaderboard(INTEGER, TEXT, INTEGER) TO service_role;

-- ============================================
-- 5. FOR THE DASHBOARD (service role only)
-- ============================================
-- All time. state 'public': on the list now. state 'disputed': enough
-- separate reporters but held back by a disputed flag; disputed_reports
-- says, per report, its status and whether an upheld ('resolved') dispute
-- is on record. Removed identifiers are not here (the dashboard reads
-- removed_identifiers). Up to p_limit rows of each state.

CREATE OR REPLACE FUNCTION public.get_public_leaderboard_admin(p_limit INTEGER DEFAULT 100)
RETURNS TABLE(
  state TEXT,
  type TEXT,
  normalized_value TEXT,
  distinct_sources INTEGER,
  total_reports INTEGER,
  evidence_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  scam_types TEXT[],
  report_ids UUID[],
  disputed_reports JSONB
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH rows_in AS (
    SELECT
      CASE WHEN c.disputed_report_ids IS NULL THEN 'public' ELSE 'disputed' END AS state,
      c.*
    FROM public.public_leaderboard_bar() b
    CROSS JOIN LATERAL public.public_leaderboard_counts(NULL) c
    WHERE c.distinct_sources >= b.min_sources
      AND NOT b.requires_listing
      AND c.removed_at IS NULL
  ),
  ranked AS (
    SELECT r.*,
           row_number() OVER (
             PARTITION BY r.state
             ORDER BY r.distinct_sources DESC,
                      r.last_reported DESC NULLS LAST, r.type, r.normalized_value) AS rn
    FROM rows_in r
  )
  SELECT
    k.state,
    k.type,
    k.normalized_value,
    k.distinct_sources,
    k.total_reports,
    k.evidence_reports,
    k.first_reported,
    k.last_reported,
    k.scam_types,
    k.report_ids,
    CASE WHEN k.disputed_report_ids IS NULL THEN NULL ELSE (
      SELECT jsonb_agg(jsonb_build_object(
               'id', r.id,
               'status', r.status,
               'upheld_dispute_on_record', EXISTS (
                 SELECT 1 FROM public.disputes d
                  WHERE d.report_id = r.id AND d.status = 'resolved'))
             ORDER BY r.created_at DESC, r.id)
        FROM public.reports r
       WHERE r.id = ANY (k.disputed_report_ids)
    ) END
  FROM ranked k
  WHERE k.rn <= LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500)
  ORDER BY k.state DESC, k.rn;
$$;

REVOKE ALL ON FUNCTION public.get_public_leaderboard_admin(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_leaderboard_admin(INTEGER) TO service_role;

-- A moderator takes one identifier off the public list (and keeps it off
-- until restored). Refused with SG422 for a blank moderator, a type or value
-- the list cannot show, or an identifier no report names; SG409 if it is
-- already removed. The audit row (with the counts at this moment, all time)
-- is written in the same transaction.
CREATE OR REPLACE FUNCTION public.admin_remove_identifier(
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
  v_counts RECORD;
  v_row public.removed_identifiers;
  v_out JSONB;
BEGIN
  IF p_admin IS NULL OR btrim(p_admin) = '' THEN
    RAISE EXCEPTION 'a moderator is required to remove an identifier' USING ERRCODE = 'SG422';
  END IF;
  IF NOT public.leaderboard_value_ok(p_type, p_normalized_value) THEN
    RAISE EXCEPTION 'only a phone number, bank account or email the check page accepts can be removed'
      USING ERRCODE = 'SG422';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.data_points dp
                  WHERE dp.type = p_type AND dp.normalized_value = p_normalized_value) THEN
    RAISE EXCEPTION 'no report names this identifier' USING ERRCODE = 'SG422';
  END IF;
  IF EXISTS (SELECT 1 FROM public.removed_identifiers ri
              WHERE ri.type = p_type AND ri.normalized_value = p_normalized_value) THEN
    RAISE EXCEPTION 'this identifier is already removed' USING ERRCODE = 'SG409';
  END IF;

  SELECT c.distinct_sources, c.total_reports, c.evidence_reports, c.last_reported,
         c.disputed_report_ids IS NOT NULL AS disputed
    INTO v_counts
    FROM public.public_leaderboard_counts(NULL) c
   WHERE c.type = p_type AND c.normalized_value = p_normalized_value;

  BEGIN
    INSERT INTO public.removed_identifiers (type, normalized_value, removed_by, note)
    VALUES (p_type, p_normalized_value, btrim(p_admin), NULLIF(btrim(COALESCE(p_note, '')), ''))
    RETURNING * INTO v_row;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'this identifier is already removed' USING ERRCODE = 'SG409';
  END;

  v_out := jsonb_build_object(
    'type', v_row.type,
    'normalized_value', v_row.normalized_value,
    'removed_by', v_row.removed_by,
    'removed_at', v_row.removed_at,
    'note', v_row.note,
    'distinct_sources', COALESCE(v_counts.distinct_sources, 0),
    'total_reports', COALESCE(v_counts.total_reports, 0),
    'evidence_reports', COALESCE(v_counts.evidence_reports, 0),
    'last_reported', v_counts.last_reported,
    'was_public', COALESCE(v_counts.distinct_sources, 0) >= (SELECT min_sources FROM public.public_leaderboard_bar())
                  AND NOT COALESCE(v_counts.disputed, FALSE));

  INSERT INTO public.audit_logs (action, metadata)
  VALUES ('admin_remove_identifier', v_out || jsonb_build_object('admin', btrim(p_admin)));

  RETURN v_out;
END;
$$;

-- Puts a removed identifier back: it shows again whenever it meets the bar.
-- NULL if it was not removed. The audit row is written in the same
-- transaction.
CREATE OR REPLACE FUNCTION public.admin_restore_identifier(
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
  v_row public.removed_identifiers;
  v_out JSONB;
BEGIN
  IF p_admin IS NULL OR btrim(p_admin) = '' THEN
    RAISE EXCEPTION 'a moderator is required to restore an identifier' USING ERRCODE = 'SG422';
  END IF;
  DELETE FROM public.removed_identifiers ri
   WHERE ri.type = p_type AND ri.normalized_value = p_normalized_value
  RETURNING * INTO v_row;
  IF v_row.type IS NULL THEN
    RETURN NULL;
  END IF;

  v_out := jsonb_build_object(
    'type', v_row.type,
    'normalized_value', v_row.normalized_value,
    'removed_by', v_row.removed_by,
    'removed_at', v_row.removed_at,
    'note', v_row.note,
    'restored_by', btrim(p_admin));

  INSERT INTO public.audit_logs (action, metadata)
  VALUES ('admin_restore_identifier', v_out || jsonb_build_object('admin', btrim(p_admin)));

  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_remove_identifier(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_restore_identifier(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_identifier(TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_restore_identifier(TEXT, TEXT, TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- AFTER — expected: the first four false, the last three true
--
--   SELECT has_function_privilege('anon', 'public.get_public_leaderboard(integer, text, integer)', 'EXECUTE') AS anon_public_list,
--          has_function_privilege('anon', 'public.get_public_leaderboard_admin(integer)', 'EXECUTE')       AS anon_admin_view,
--          has_function_privilege('anon', 'public.admin_remove_identifier(text, text, text, text)', 'EXECUTE') AS anon_remove,
--          has_table_privilege('anon', 'public.removed_identifiers', 'SELECT')                             AS anon_removed_table,
--          has_function_privilege('service_role', 'public.get_public_leaderboard(integer, text, integer)', 'EXECUTE') AS service_public_list,
--          (SELECT requires_listing = FALSE FROM public.public_leaderboard_bar())                           AS new_bar_automatic,
--          (SELECT requires_listing = TRUE FROM public.leaderboard_bar())                                   AS old_bar_untouched;
-- ---------------------------------------------------------------------------
