-- ============================================
-- MIGRATION 013: Most-reported list and scam trends
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent). Adds objects, replaces one function body and
-- re-creates its own trigger; it drops nothing else and writes no rows.
--
-- Apply order (recommended):
--   011 -> deploy the report-trust code -> 012 -> 013 -> deploy the
--   leaderboard code.
-- 013 needs only 011 (it refuses to run without it) and works before or
-- after 012, but the leaderboard code reads these functions, so apply 013
-- before deploying that code (the page shows "could not be loaded" until
-- then). Re-running 011 later puts 011's own body of get_identifier_trust
-- back (same results); run 013 again afterwards so the source rule lives in
-- one place again.
--
-- What it adds or changes:
--
-- 1. report_source_keys (view, service role only): one row per ACTIVE
--    report with its source key. This is now the ONLY place that says what a
--    report's source is (011 had it inside get_identifier_trust):
--      report_sources.source_hash
--      else, for a report in the legacy snapshot, coalesce(reporter_hash, id)
--      else the single shared source 'unsourced' (has_source = false).
--    security_invoker, and no grants to anon / authenticated.
--
-- 2. Internal helpers (service role only):
--    trust_heat_level(sources)  the 3 / 5 / 10 heat thresholds, the same as
--                               HEAT_THRESHOLDS in lib/trust.ts
--    public_scam_type(text)     a known scam type, else 'other'
--    public_platform(text)      a known platform (PLATFORMS in
--                               lib/constants.ts), else 'Other'; NULL if blank
--
-- 3. get_identifier_trust(type, normalized_value): same signature and the
--    same results as 011, now read through report_source_keys and
--    trust_heat_level. Still anon-executable (the check page uses it).
--
-- 4. THE BAR and the moderator's decision:
--    leaderboard_bar()          THE BAR, the one place it lives in SQL
--                               (mirrored by LEADERBOARD_BAR in
--                               lib/leaderboard.ts)
--    listed_identifiers         (table, service role only, RLS on) one row
--                               per identifier a moderator confirmed for the
--                               public list: who, when, an optional note
--    leaderboard_identifier_counts(days)
--                               per-identifier counts for the list and the
--                               candidates (the one copy of which
--                               identifiers and reports count)
--    admin_list_identifier(type, value, admin, note)
--                               a moderator confirms one identifier; refused
--                               (SG422) unless it is a candidate right now,
--                               SG409 if it is already listed
--    admin_unlist_identifier(type, value, admin)
--    unlist_on_upheld_dispute   trigger on reports: when a report is marked
--                               disputed (a moderator upheld a dispute),
--                               every identifier it carries is unlisted at
--                               once, with an audit row. Clearing the
--                               dispute later does NOT relist: that is a new
--                               moderator decision.
--
--    An identifier is on the public list only when ALL of these hold:
--      - its type is phone, email or bank_account (the types a
--        /check/[type]/[id] page renders), and its value is one that page
--        accepts (for email: EMAIL_PATTERN in lib/utils/validation.ts);
--      - at least 3 separate sources among the counted reports;
--      - a moderator listed THIS identifier (listed_identifiers). A
--        moderator-verified REPORT does not list anything: one report can
--        name a scammer's phone and an innocent bank account, and legacy or
--        forged rows can carry is_verified = true;
--      - no report carrying it, of ANY status and in ANY window, has
--        is_disputed = true (a moderator upheld a dispute; hiding or
--        removing that report does not undo it). Pending disputes do not
--        count.
--    Counted reports: active, with a known source (reports without a
--    report_sources row outside the legacy snapshot count for nothing), and,
--    when p_days is given, created in the last p_days days.
--
-- 5. get_most_reported(p_days, p_type, p_limit): the public list. Counts,
--    the listing date and public fields only, never hashes or who listed it.
--    p_days is clamped to 7 / 30 / NULL (all time), p_limit to 1..100
--    (default 50). Order: separate sources, then reports with evidence,
--    then most recent. Reports that arrive after the listing are counted
--    but not checked one by one.
--
-- 6. get_leaderboard_candidates(p_limit): for moderators. Identifiers that
--    meet everything above (all time) except being listed, with the ids of
--    up to 10 counted reports, so a moderator can read them first.
--
-- 7. get_scam_trends(p_days): aggregate counts for the last p_days days
--    (7, else 30) and the window of the same length before it: reports,
--    reports per scam type, reports per platform (top 6), and amounts lost in
--    RM. PRIVACY FLOOR (3, mirrored by TRENDS_PRIVACY_FLOOR):
--      - a scam type or platform is named only when it has at least 3
--        reports in the current window AND either none or at least 3 in the
--        previous one; everything else is folded into 'other' / 'Other'.
--        Every count returned is exact and the buckets add up to the total,
--        so no hidden cell can be worked out by subtraction;
--      - total and median amount are NULL unless at least 3 reports in that
--        window gave an amount.
--    No count of separate sources is returned (it is derived from the
--    private source hashes).
--    Active report rows (scam type, platform, amount, date) are readable
--    through the anon key anyway (the check page reads them), so the floor
--    is about what this page presents, not a security boundary.
--
-- Grants: everything 013 adds is executable / readable by service_role
-- ONLY; the site reads it server-side with the service key
-- (lib/leaderboard-data.ts, the admin API). Nothing here is executable by
-- anon or authenticated except get_identifier_trust, which 011 already
-- granted.
--
-- Indexes: none added beyond listed_identifiers' primary key. EXPLAIN
-- ANALYZE on ~3,600 synthetic reports (the fixture at the end of
-- supabase/tests/leaderboard.sql), in-process Postgres: get_identifier_trust
-- still uses index scans only (the view is inlined; 0.2 ms);
-- get_most_reported is one hash-join pass over data_points / reports /
-- report_sources (~30 ms, grows with the table, read at most hourly by the
-- page cache); get_scam_trends reads its window through
-- idx_reports_created_at_desc (~25 ms).

-- ============================================
-- PRECONDITION: 011 is applied
-- ============================================

DO $$
BEGIN
  IF to_regclass('public.report_sources') IS NULL
     OR to_regclass('public.report_trust_legacy') IS NULL
     OR to_regclass('public.report_trust_legacy_snapshot') IS NULL THEN
    RAISE EXCEPTION '013: report_sources / report_trust_legacy is missing. Apply 011_report_trust.sql first.';
  END IF;
END $$;

-- ============================================
-- 1. SOURCE KEY PER ACTIVE REPORT (the only copy of this rule)
-- ============================================

CREATE OR REPLACE VIEW public.report_source_keys
WITH (security_invoker = true)
AS
SELECT
  r.id AS report_id,
  CASE
    WHEN rs.source_hash IS NOT NULL THEN rs.source_hash
    -- in the legacy snapshot: browser fingerprint, else its own id
    WHEN lg.report_id IS NOT NULL THEN COALESCE(r.reporter_hash, r.id::TEXT)
    -- anything else without a report_sources row: ONE shared source
    ELSE 'unsourced'
  END AS source_key,
  r.created_at,
  (r.evidence_url IS NOT NULL) AS has_evidence,
  r.is_verified,
  r.is_disputed,
  r.scam_type,
  -- false for the shared 'unsourced' source: such a report counts as one
  -- source in get_identifier_trust (011's rule) but for nothing at all in
  -- the most-reported list
  (rs.source_hash IS NOT NULL OR lg.report_id IS NOT NULL) AS has_source
FROM public.reports r
LEFT JOIN public.report_sources rs ON rs.report_id = r.id
LEFT JOIN public.report_trust_legacy lg ON lg.report_id = r.id
WHERE r.status = 'active';

REVOKE ALL ON public.report_source_keys FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.report_source_keys TO service_role;

-- ============================================
-- 2. INTERNAL HELPERS
-- ============================================

-- Same thresholds as HEAT_THRESHOLDS in lib/trust.ts
CREATE OR REPLACE FUNCTION public.trust_heat_level(p_distinct_sources INTEGER)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_distinct_sources >= 10 THEN 'CRITICAL'
    WHEN p_distinct_sources >= 5 THEN 'HIGH'
    WHEN p_distinct_sources >= 3 THEN 'MEDIUM'
    ELSE 'LOW'
  END;
$$;

-- SCAM_TYPES keys in lib/constants.ts (lib/__tests__/leaderboard.test.ts
-- compares the two lists)
CREATE OR REPLACE FUNCTION public.public_scam_type(p_scam_type TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_scam_type IN (
      'collectibles_scam', 'precious_metals_scam', 'ecommerce_scam',
      'macau_scam', 'love_scam', 'investment_scam', 'parcel_scam',
      'job_scam', 'loan_scam', 'mule_recruitment', 'phishing', 'other'
    ) THEN p_scam_type
    ELSE 'other'
  END;
$$;

-- PLATFORMS in lib/constants.ts (lib/__tests__/leaderboard.test.ts compares
-- the two lists). Matched case-insensitively; anything else is 'Other'.
CREATE OR REPLACE FUNCTION public.public_platform(p_platform TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_platform IS NULL OR btrim(p_platform) = '' THEN NULL
    ELSE COALESCE(
      (SELECT k.name
         FROM unnest(ARRAY[
           'WhatsApp', 'Telegram', 'Facebook', 'Instagram', 'TikTok',
           'Shopee', 'Lazada', 'Carousell', 'Mudah.my', 'Phone Call',
           'SMS', 'Email', 'Website', 'Other'
         ]) AS k(name)
        WHERE lower(k.name) = lower(btrim(p_platform))),
      'Other')
  END;
$$;

REVOKE ALL ON FUNCTION public.trust_heat_level(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.public_scam_type(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.public_platform(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.trust_heat_level(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.public_scam_type(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.public_platform(TEXT) TO service_role;

-- ============================================
-- 3. TRUST COUNTS FOR ONE IDENTIFIER (011's results, one source rule)
-- ============================================

CREATE OR REPLACE FUNCTION public.get_identifier_trust(
  p_type TEXT,
  p_normalized_value TEXT
)
RETURNS TABLE(
  total_reports INTEGER,
  distinct_sources INTEGER,
  evidence_reports INTEGER,
  moderator_verified_reports INTEGER,
  disputed_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  heat_level TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH matched AS (
    -- One row per ACTIVE report containing this exact identifier
    SELECT DISTINCT
      k.report_id,
      k.source_key,
      k.created_at,
      k.has_evidence,
      k.is_verified,
      k.is_disputed
    FROM public.data_points dp
    JOIN public.report_source_keys k ON k.report_id = dp.report_id
    WHERE dp.type = p_type
      AND dp.normalized_value = p_normalized_value
  ),
  agg AS (
    SELECT
      COUNT(*)::INTEGER AS total_reports,
      COUNT(DISTINCT m.source_key)::INTEGER AS distinct_sources,
      COUNT(*) FILTER (WHERE m.has_evidence)::INTEGER AS evidence_reports,
      COUNT(*) FILTER (WHERE m.is_verified)::INTEGER AS moderator_verified_reports,
      COUNT(*) FILTER (WHERE m.is_disputed)::INTEGER AS disputed_reports,
      MIN(m.created_at) AS first_reported,
      MAX(m.created_at) AS last_reported
    FROM matched m
  )
  SELECT
    a.total_reports,
    a.distinct_sources,
    a.evidence_reports,
    a.moderator_verified_reports,
    a.disputed_reports,
    a.first_reported,
    a.last_reported,
    public.trust_heat_level(a.distinct_sources)
  FROM agg a;
$$;

REVOKE ALL ON FUNCTION public.get_identifier_trust(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_identifier_trust(TEXT, TEXT)
  TO anon, authenticated, service_role;

-- ============================================
-- 4. THE BAR, THE MODERATOR'S LIST AND THE SHARED COUNTS
-- ============================================

-- ---------------------------------------------------------------------------
-- THE BAR. The only place it lives in SQL. Mirrored by LEADERBOARD_BAR in
-- lib/leaderboard.ts; supabase/tests/leaderboard.sql and
-- lib/__tests__/leaderboard.test.ts pin both sides.
CREATE OR REPLACE FUNCTION public.leaderboard_bar()
RETURNS TABLE(min_sources INTEGER, requires_listing BOOLEAN)
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT 3 AS min_sources, TRUE AS requires_listing;
$$;
-- ---------------------------------------------------------------------------

-- Identifiers a moderator confirmed for the public list. Written only by
-- admin_list_identifier / admin_unlist_identifier and the upheld-dispute
-- trigger below, all through the service role.
CREATE TABLE IF NOT EXISTS public.listed_identifiers (
  type TEXT NOT NULL CHECK (type IN ('phone', 'email', 'bank_account')),
  normalized_value TEXT NOT NULL,
  listed_by TEXT NOT NULL,
  listed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note TEXT,
  PRIMARY KEY (type, normalized_value)
);

ALTER TABLE public.listed_identifiers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listed_identifiers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.listed_identifiers TO service_role;

-- Per identifier: the counted reports (active, with a known source, inside
-- the window when p_days is given) of every listable identifier that has no
-- upheld dispute, and when a moderator listed it (NULL if not). p_days is
-- used as given; callers clamp it.
CREATE OR REPLACE FUNCTION public.leaderboard_identifier_counts(p_days INTEGER)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  total_reports INTEGER,
  distinct_sources INTEGER,
  evidence_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  top_scam_type TEXT,
  report_ids UUID[],
  listed_at TIMESTAMPTZ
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
      k.source_key,
      k.created_at,
      k.has_evidence,
      public.public_scam_type(k.scam_type) AS scam_type
    FROM public.data_points dp
    JOIN public.report_source_keys k ON k.report_id = dp.report_id
    WHERE dp.type IN ('phone', 'email', 'bank_account')
      AND k.has_source
      AND (p_days IS NULL OR k.created_at > NOW() - make_interval(days => p_days))
  ),
  -- A moderator upheld a dispute on a report carrying the identifier: any
  -- status, any age (a hidden or removed report keeps its flag until a
  -- moderator clears it)
  upheld AS (
    SELECT DISTINCT dp.type, dp.normalized_value
    FROM public.data_points dp
    JOIN public.reports r ON r.id = dp.report_id
    WHERE r.is_disputed
      AND dp.type IN ('phone', 'email', 'bank_account')
  )
  SELECT
    c.type,
    c.normalized_value,
    COUNT(*)::INTEGER,
    COUNT(DISTINCT c.source_key)::INTEGER,
    COUNT(*) FILTER (WHERE c.has_evidence)::INTEGER,
    MIN(c.created_at),
    MAX(c.created_at),
    COALESCE(mode() WITHIN GROUP (ORDER BY c.scam_type), 'other'),
    (array_agg(c.report_id ORDER BY c.created_at DESC, c.report_id))[1:10],
    MAX(li.listed_at)
  FROM counted c
  LEFT JOIN public.listed_identifiers li
    ON li.type = c.type AND li.normalized_value = c.normalized_value
  WHERE NOT EXISTS (
          SELECT 1 FROM upheld u
           WHERE u.type = c.type AND u.normalized_value = c.normalized_value)
    -- only values the /check/[type]/[id] page accepts
    -- (isValidCanonicalIdentifier in lib/utils/check-url.ts; the email
    -- pattern is EMAIL_PATTERN in lib/utils/validation.ts, pinned by
    -- lib/__tests__/leaderboard.test.ts)
    AND CASE c.type
          WHEN 'phone' THEN c.normalized_value ~ '^60[0-9]{8,11}$'
          WHEN 'bank_account' THEN c.normalized_value ~ '^[0-9]{6,20}$'
          WHEN 'email' THEN c.normalized_value ~ '^[A-Za-z0-9.!#$&*+/=?^_~-]{1,64}@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$'
                            AND length(c.normalized_value) <= 254
                            AND c.normalized_value = lower(c.normalized_value)
          ELSE FALSE
        END
  GROUP BY c.type, c.normalized_value;
$$;

REVOKE ALL ON FUNCTION public.leaderboard_bar() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leaderboard_identifier_counts(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leaderboard_bar() TO service_role;
GRANT EXECUTE ON FUNCTION public.leaderboard_identifier_counts(INTEGER) TO service_role;

-- A moderator confirms one identifier for the public list. Refused with
-- SQLSTATE SG422 unless it is a candidate right now (allowed type, a value
-- the check page accepts, enough separate sources, no upheld dispute), and
-- with SG409 if it is already listed. Returns the listing and the counts it
-- was decided on (the route writes them to audit_logs).
CREATE OR REPLACE FUNCTION public.admin_list_identifier(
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
  v_row public.listed_identifiers;
BEGIN
  IF p_admin IS NULL OR btrim(p_admin) = '' THEN
    RAISE EXCEPTION 'a moderator is required to list an identifier' USING ERRCODE = 'SG422';
  END IF;

  IF EXISTS (SELECT 1 FROM public.listed_identifiers li
              WHERE li.type = p_type AND li.normalized_value = p_normalized_value) THEN
    RAISE EXCEPTION 'this identifier is already listed' USING ERRCODE = 'SG409';
  END IF;

  SELECT c.distinct_sources, c.total_reports, c.evidence_reports, c.last_reported
    INTO v_counts
    FROM public.leaderboard_bar() b
    CROSS JOIN LATERAL public.leaderboard_identifier_counts(NULL) c
   WHERE c.type = p_type
     AND c.normalized_value = p_normalized_value
     AND c.distinct_sources >= b.min_sources;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not a candidate: it needs an allowed type and value, at least % separate reporters and no upheld dispute',
      (SELECT min_sources FROM public.leaderboard_bar())
      USING ERRCODE = 'SG422';
  END IF;

  BEGIN
    INSERT INTO public.listed_identifiers (type, normalized_value, listed_by, note)
    VALUES (p_type, p_normalized_value, btrim(p_admin), NULLIF(btrim(COALESCE(p_note, '')), ''))
    RETURNING * INTO v_row;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'this identifier is already listed' USING ERRCODE = 'SG409';
  END;

  RETURN jsonb_build_object(
    'type', v_row.type,
    'normalized_value', v_row.normalized_value,
    'listed_by', v_row.listed_by,
    'listed_at', v_row.listed_at,
    'note', v_row.note,
    'distinct_sources', v_counts.distinct_sources,
    'total_reports', v_counts.total_reports,
    'evidence_reports', v_counts.evidence_reports,
    'last_reported', v_counts.last_reported);
END;
$$;

-- Takes one identifier off the public list. Returns the removed listing, or
-- NULL if it was not listed.
CREATE OR REPLACE FUNCTION public.admin_unlist_identifier(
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
  v_row public.listed_identifiers;
BEGIN
  IF p_admin IS NULL OR btrim(p_admin) = '' THEN
    RAISE EXCEPTION 'a moderator is required to unlist an identifier' USING ERRCODE = 'SG422';
  END IF;
  DELETE FROM public.listed_identifiers li
   WHERE li.type = p_type AND li.normalized_value = p_normalized_value
  RETURNING * INTO v_row;
  IF v_row.type IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'type', v_row.type,
    'normalized_value', v_row.normalized_value,
    'listed_by', v_row.listed_by,
    'listed_at', v_row.listed_at,
    'note', v_row.note,
    'unlisted_by', btrim(p_admin));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_identifier(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_unlist_identifier(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_identifier(TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_unlist_identifier(TEXT, TEXT, TEXT) TO service_role;

-- An upheld dispute takes every identifier of that report off the list at
-- once and keeps it off. A trigger rather than a second copy of 011's
-- admin_resolve_dispute: it covers every path that marks a report disputed
-- (that function today, a dashboard or SQL editor update tomorrow), and
-- 011 stays the one definition of how disputes are resolved. While the
-- report stays disputed the identifier cannot be listed again
-- (admin_list_identifier refuses); once the dispute is cleared it shows up
-- as a candidate and needs a fresh moderator decision. SECURITY DEFINER so
-- the unlisting happens whoever marks the report (still only the service
-- role can, after 012); it writes one audit row per identifier unlisted.
CREATE OR REPLACE FUNCTION public.unlist_on_upheld_dispute()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  WITH gone AS (
    DELETE FROM public.listed_identifiers li
     USING public.data_points dp
     WHERE dp.report_id = NEW.id
       AND li.type = dp.type
       AND li.normalized_value = dp.normalized_value
    RETURNING li.type, li.normalized_value, li.listed_by, li.listed_at
  )
  INSERT INTO public.audit_logs (action, metadata)
  SELECT 'auto_unlist_identifier',
         jsonb_build_object('reason', 'upheld dispute', 'report_id', NEW.id,
                            'type', g.type, 'normalized_value', g.normalized_value,
                            'listed_by', g.listed_by, 'listed_at', g.listed_at)
    FROM gone g;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.unlist_on_upheld_dispute() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS unlist_on_upheld_dispute ON public.reports;
CREATE TRIGGER unlist_on_upheld_dispute
  AFTER UPDATE OF is_disputed ON public.reports
  FOR EACH ROW
  WHEN (NEW.is_disputed)
  EXECUTE FUNCTION public.unlist_on_upheld_dispute();

-- ============================================
-- 5. MOST REPORTED (service role only)
-- ============================================

CREATE OR REPLACE FUNCTION public.get_most_reported(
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
  heat_level TEXT,
  listed_at TIMESTAMPTZ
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
    public.trust_heat_level(c.distinct_sources),
    c.listed_at
  FROM params pa
  CROSS JOIN public.leaderboard_bar() b
  CROSS JOIN LATERAL public.leaderboard_identifier_counts(pa.days) c
  WHERE c.distinct_sources >= b.min_sources
    AND (NOT b.requires_listing OR c.listed_at IS NOT NULL)
    AND (p_type IS NULL OR c.type = p_type)
  ORDER BY c.distinct_sources DESC,
           c.evidence_reports DESC,
           c.last_reported DESC NULLS LAST,
           c.type,
           c.normalized_value
  LIMIT (SELECT lim FROM params);
$$;

REVOKE ALL ON FUNCTION public.get_most_reported(INTEGER, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_most_reported(INTEGER, TEXT, INTEGER) TO service_role;

-- ============================================
-- 6. CANDIDATES FOR A MODERATOR (service role only)
-- ============================================
-- Everything the list needs (all time) except being listed. report_ids: up
-- to 10 counted reports, newest first, for the moderator to read before
-- deciding.

CREATE OR REPLACE FUNCTION public.get_leaderboard_candidates(p_limit INTEGER DEFAULT 50)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  distinct_sources INTEGER,
  total_reports INTEGER,
  evidence_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  report_ids UUID[]
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT
    c.type,
    c.normalized_value,
    c.distinct_sources,
    c.total_reports,
    c.evidence_reports,
    c.first_reported,
    c.last_reported,
    c.report_ids
  FROM public.leaderboard_bar() b
  CROSS JOIN LATERAL public.leaderboard_identifier_counts(NULL) c
  WHERE c.distinct_sources >= b.min_sources
    AND c.listed_at IS NULL
  ORDER BY c.distinct_sources DESC,
           c.evidence_reports DESC,
           c.last_reported DESC NULLS LAST,
           c.type,
           c.normalized_value
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
$$;

REVOKE ALL ON FUNCTION public.get_leaderboard_candidates(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_candidates(INTEGER) TO service_role;

-- ============================================
-- 7. SCAM TRENDS (aggregate counts, service role only)
-- ============================================

CREATE OR REPLACE FUNCTION public.get_scam_trends(p_days INTEGER DEFAULT 30)
RETURNS TABLE(
  metric TEXT,
  bucket TEXT,
  current_value NUMERIC,
  previous_value NUMERIC
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH
  -- ---------------------------------------------------------------
  -- PRIVACY FLOOR. Mirrored by TRENDS_PRIVACY_FLOOR / TRENDS_TOP_PLATFORMS
  -- in lib/leaderboard.ts; both sides are pinned by tests. Presentation
  -- only: active report rows are readable through the anon key anyway.
  privacy AS (
    SELECT 3 AS min_reports,
           6 AS top_platforms
  ),
  -- ---------------------------------------------------------------
  params AS (
    SELECT CASE WHEN p_days IS NOT NULL AND p_days <= 7 THEN 7 ELSE 30 END AS days
  ),
  win AS (
    SELECT
      k.report_id,
      (k.created_at > NOW() - make_interval(days => pa.days)) AS is_current,
      public.public_scam_type(k.scam_type) AS scam_type,
      public.public_platform(r.platform) AS platform,
      CASE
        WHEN r.amount_lost > 0 AND COALESCE(r.currency, 'MYR') = 'MYR' THEN r.amount_lost
      END AS amount
    FROM public.report_source_keys k
    JOIN public.reports r ON r.id = k.report_id
    CROSS JOIN params pa
    WHERE k.created_at > NOW() - make_interval(days => 2 * pa.days)
  ),
  totals AS (
    SELECT
      COUNT(*) FILTER (WHERE w.is_current) AS reports_cur,
      COUNT(*) FILTER (WHERE NOT w.is_current) AS reports_prev,
      COUNT(w.amount) FILTER (WHERE w.is_current) AS amount_n_cur,
      COUNT(w.amount) FILTER (WHERE NOT w.is_current) AS amount_n_prev,
      SUM(w.amount) FILTER (WHERE w.is_current) AS amount_sum_cur,
      SUM(w.amount) FILTER (WHERE NOT w.is_current) AS amount_sum_prev,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY w.amount) FILTER (WHERE w.is_current) AS amount_median_cur,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY w.amount) FILTER (WHERE NOT w.is_current) AS amount_median_prev
    FROM win w
  ),
  by_type AS (
    SELECT
      w.scam_type AS bucket,
      COUNT(*) FILTER (WHERE w.is_current) AS cur,
      COUNT(*) FILTER (WHERE NOT w.is_current) AS prev
    FROM win w
    GROUP BY w.scam_type
  ),
  -- named only when BOTH windows are 0 or at least the floor (the current
  -- one at least the floor), so every number shown is exact and no named
  -- cell hides a 1 or 2 that total - others would give away
  type_folded AS (
    SELECT
      CASE
        WHEN t.bucket <> 'other'
         AND t.cur >= pv.min_reports
         AND (t.prev = 0 OR t.prev >= pv.min_reports)
          THEN t.bucket
        ELSE 'other'
      END AS bucket,
      SUM(t.cur) AS cur,
      SUM(t.prev) AS prev
    FROM by_type t
    CROSS JOIN privacy pv
    GROUP BY 1
  ),
  by_platform AS (
    SELECT
      w.platform AS bucket,
      COUNT(*) FILTER (WHERE w.is_current) AS cur,
      COUNT(*) FILTER (WHERE NOT w.is_current) AS prev
    FROM win w
    WHERE w.platform IS NOT NULL
    GROUP BY w.platform
  ),
  platform_ranked AS (
    SELECT
      p.*,
      row_number() OVER (
        ORDER BY (p.bucket <> 'Other'
                  AND p.cur >= pv.min_reports
                  AND (p.prev = 0 OR p.prev >= pv.min_reports)) DESC,
                 p.cur DESC, p.bucket) AS rn,
      (p.bucket <> 'Other'
       AND p.cur >= pv.min_reports
       AND (p.prev = 0 OR p.prev >= pv.min_reports)) AS nameable
    FROM by_platform p
    CROSS JOIN privacy pv
  ),
  platform_folded AS (
    SELECT
      CASE WHEN p.nameable AND p.rn <= pv.top_platforms THEN p.bucket ELSE 'Other' END AS bucket,
      SUM(p.cur) AS cur,
      SUM(p.prev) AS prev
    FROM platform_ranked p
    CROSS JOIN privacy pv
    GROUP BY 1
  ),
  rows_out AS (
    SELECT 1 AS ord, 'window_days' AS metric, NULL::TEXT AS bucket,
           pa.days::NUMERIC AS cur, pa.days::NUMERIC AS prev
      FROM params pa
    UNION ALL
    SELECT 2, 'reports', NULL, t.reports_cur, t.reports_prev FROM totals t
    UNION ALL
    SELECT 3, 'amount_reports', NULL, t.amount_n_cur, t.amount_n_prev FROM totals t
    UNION ALL
    SELECT 4, 'amount_total', NULL,
           CASE WHEN t.amount_n_cur >= pv.min_reports THEN t.amount_sum_cur END,
           CASE WHEN t.amount_n_prev >= pv.min_reports THEN t.amount_sum_prev END
      FROM totals t CROSS JOIN privacy pv
    UNION ALL
    SELECT 5, 'amount_median', NULL,
           CASE WHEN t.amount_n_cur >= pv.min_reports THEN round(t.amount_median_cur::NUMERIC, 2) END,
           CASE WHEN t.amount_n_prev >= pv.min_reports THEN round(t.amount_median_prev::NUMERIC, 2) END
      FROM totals t CROSS JOIN privacy pv
    UNION ALL
    SELECT 6, 'scam_type', f.bucket, f.cur, f.prev
      FROM type_folded f
     WHERE f.cur > 0 OR f.prev > 0
    UNION ALL
    SELECT 7, 'platform', f.bucket, f.cur, f.prev
      FROM platform_folded f
     WHERE f.cur > 0 OR f.prev > 0
  )
  SELECT o.metric, o.bucket, o.cur, o.prev
  FROM rows_out o
  ORDER BY o.ord, o.cur DESC NULLS LAST, o.bucket;
$$;

REVOKE ALL ON FUNCTION public.get_scam_trends(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_scam_trends(INTEGER) TO service_role;

-- ---------------------------------------------------------------------------
-- AFTER — expected: all false except the last (true)
--
--   SELECT has_function_privilege('anon', 'public.get_most_reported(integer, text, integer)', 'EXECUTE') AS anon_most_reported,
--          has_function_privilege('anon', 'public.get_scam_trends(integer)', 'EXECUTE')                 AS anon_trends,
--          has_function_privilege('anon', 'public.get_leaderboard_candidates(integer)', 'EXECUTE')      AS anon_candidates,
--          has_function_privilege('anon', 'public.admin_list_identifier(text, text, text, text)', 'EXECUTE') AS anon_list,
--          has_table_privilege('anon', 'public.listed_identifiers', 'SELECT')                          AS anon_listed_table,
--          has_table_privilege('anon', 'public.report_source_keys', 'SELECT')                          AS anon_source_keys,
--          has_function_privilege('anon', 'public.trust_heat_level(integer)', 'EXECUTE')                AS anon_heat_helper,
--          has_function_privilege('service_role', 'public.get_most_reported(integer, text, integer)', 'EXECUTE') AS service_most_reported;
--
-- 012's STEP 0 (b) list of anon-executable SECURITY DEFINER functions is
-- unchanged by 013 (none of its new functions is anon-executable; the one
-- SECURITY DEFINER function it adds, unlist_on_upheld_dispute, is a
-- trigger function nobody can execute directly).
-- ---------------------------------------------------------------------------
