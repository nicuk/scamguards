-- ============================================
-- MIGRATION 013: Most-reported list and scam trends
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent). Adds objects and replaces one function body;
-- it drops nothing and writes no rows.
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
--    leaderboard_bar()          THE BAR, the one place its numbers live
--    leaderboard_identifier_counts(days)
--                               per-identifier counts for the list and the
--                               moderator's candidate list (one copy of
--                               which identifiers and reports count)
--
-- 3. get_identifier_trust(type, normalized_value): same signature and the
--    same results as 011, now read through report_source_keys and
--    trust_heat_level. Still anon-executable (the check page uses it).
--
-- 4. get_most_reported(p_days, p_type, p_limit): the public "most reported"
--    list. Counts and public fields only, never hashes. An identifier is
--    listed only when ALL of these hold (THE BAR, mirrored by LEADERBOARD_BAR
--    in lib/leaderboard.ts):
--      - its type is phone, email or bank_account (the types a
--        /check/[type]/[id] page renders), and its value is one that page
--        accepts (for email: EMAIL_PATTERN in lib/utils/validation.ts);
--      - at least 3 separate sources among the counted reports;
--      - at least 1 counted report is moderator-verified (evidence alone
--        does not qualify);
--      - no report carrying it, of ANY status and in ANY window, has
--        is_disputed = true (a moderator upheld a dispute; hiding or
--        removing that report does not undo it, clearing the dispute does).
--        Pending disputes do not count.
--    Counted reports: active, with a known source (reports without a
--    report_sources row outside the legacy snapshot count for nothing:
--    no source, no verification, no evidence), and, when p_days is given,
--    created in the last p_days days. p_days is clamped to 7 / 30 / NULL
--    (all time), p_limit to 1..100 (default 50).
--    Order: separate sources, then reports with evidence, then most recent.
--
-- 5. get_leaderboard_candidates(p_limit): for moderators. Identifiers that
--    meet the source part of the bar (all time) and have no upheld dispute,
--    but no counted report verified yet, with the ids of their counted
--    reports, so a moderator can open them and verify (or not).
--
-- 6. get_scam_trends(p_days): aggregate counts for the last p_days days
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
-- Grants: get_most_reported, get_scam_trends and get_leaderboard_candidates
-- are SECURITY INVOKER and executable by service_role ONLY; the site reads
-- them server-side with the service key (lib/leaderboard-data.ts, the admin
-- API). Nothing here is executable by anon or authenticated except
-- get_identifier_trust, which 011 already granted.
--
-- Indexes: none added. EXPLAIN ANALYZE on ~3,600 synthetic reports (the
-- fixture at the end of supabase/tests/leaderboard.sql), in-process
-- Postgres: get_identifier_trust still uses index scans only (the view is
-- inlined; 0.2 ms); get_most_reported is one hash-join pass over
-- data_points / reports / report_sources (~30 ms, grows with the table, read
-- at most hourly by the page cache); get_scam_trends reads its window through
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
-- 4. THE BAR AND THE SHARED COUNTS (internal)
-- ============================================

-- ---------------------------------------------------------------------------
-- THE BAR. The only place these numbers live in SQL. Mirrored by
-- LEADERBOARD_BAR in lib/leaderboard.ts; supabase/tests/leaderboard.sql and
-- lib/__tests__/leaderboard.test.ts pin both sides.
CREATE OR REPLACE FUNCTION public.leaderboard_bar()
RETURNS TABLE(min_sources INTEGER, min_verified_reports INTEGER)
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT 3 AS min_sources, 1 AS min_verified_reports;
$$;
-- ---------------------------------------------------------------------------

-- Per identifier: the counted reports (active, with a known source, inside
-- the window when p_days is given) of every listable identifier that has no
-- upheld dispute. p_days is used as given; callers clamp it.
CREATE OR REPLACE FUNCTION public.leaderboard_identifier_counts(p_days INTEGER)
RETURNS TABLE(
  type TEXT,
  normalized_value TEXT,
  total_reports INTEGER,
  distinct_sources INTEGER,
  evidence_reports INTEGER,
  moderator_verified_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  top_scam_type TEXT,
  report_ids UUID[]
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
      k.is_verified,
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
    COUNT(*) FILTER (WHERE c.is_verified)::INTEGER,
    MIN(c.created_at),
    MAX(c.created_at),
    COALESCE(mode() WITHIN GROUP (ORDER BY c.scam_type), 'other'),
    (array_agg(c.report_id ORDER BY c.created_at DESC, c.report_id))[1:10]
  FROM counted c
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
          WHEN 'email' THEN c.normalized_value ~ '^[A-Za-z0-9.!#$%&*+/=?^_~-]{1,64}@([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$'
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
  moderator_verified_reports INTEGER,
  first_reported TIMESTAMPTZ,
  last_reported TIMESTAMPTZ,
  top_scam_type TEXT,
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
    c.moderator_verified_reports,
    c.first_reported,
    c.last_reported,
    c.top_scam_type,
    public.trust_heat_level(c.distinct_sources)
  FROM params pa
  CROSS JOIN public.leaderboard_bar() b
  CROSS JOIN LATERAL public.leaderboard_identifier_counts(pa.days) c
  WHERE c.distinct_sources >= b.min_sources
    AND c.moderator_verified_reports >= b.min_verified_reports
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
-- Enough separate sources for the list (all time), no upheld dispute, but
-- no counted report verified yet. report_ids: up to 10 counted reports,
-- newest first; verifying one of them (after reading it) lists the
-- identifier.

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
    AND c.moderator_verified_reports < b.min_verified_reports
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
--          has_table_privilege('anon', 'public.report_source_keys', 'SELECT')                          AS anon_source_keys,
--          has_function_privilege('anon', 'public.trust_heat_level(integer)', 'EXECUTE')                AS anon_heat_helper,
--          has_function_privilege('service_role', 'public.get_most_reported(integer, text, integer)', 'EXECUTE') AS service_most_reported;
--
-- 012's STEP 0 (b) list of anon-executable SECURITY DEFINER functions is
-- unchanged by 013 (none of its new functions is anon-executable).
-- ---------------------------------------------------------------------------
