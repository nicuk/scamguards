-- ============================================
-- MIGRATION 013: Most-reported list and scam trends
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent). Adds objects and replaces one function body;
-- it drops nothing and writes no rows.
--
-- Apply order: any time after 011_report_trust.sql, before or after the app
-- deploy and before or after 012_lock_report_writes.sql. It refuses to run
-- without 011. Re-running 011 later puts 011's own body of
-- get_identifier_trust back (same results); run 013 again afterwards so the
-- source rule lives in one place again.
--
-- What it adds or changes:
--
-- 1. report_source_keys (view, service role only): one row per ACTIVE
--    report with its source key. This is now the ONLY place that says what a
--    report's source is (011 had it inside get_identifier_trust):
--      report_sources.source_hash
--      else, for a report in the legacy snapshot, coalesce(reporter_hash, id)
--      else the single shared source 'unsourced'.
--    security_invoker, and no grants to anon / authenticated, so the anon key
--    can never read it; the SECURITY DEFINER functions below read it as
--    their owner.
--
-- 2. Internal helpers (service role only, called by the functions below):
--    trust_heat_level(sources)  the 3 / 5 / 10 heat thresholds, the same as
--                               HEAT_THRESHOLDS in lib/trust.ts
--    public_scam_type(text)     a known scam type, else 'other'
--    public_platform(text)      a known platform (PLATFORMS in
--                               lib/constants.ts), else 'Other'; NULL if blank
--    The two lists keep free text typed into a report out of anything public.
--
-- 3. get_identifier_trust(type, normalized_value): same signature and the
--    same results as 011, now read through report_source_keys and
--    trust_heat_level.
--
-- 4. get_most_reported(p_days, p_type, p_limit): the public "most reported"
--    list. Counts and public fields only, never hashes. An identifier is
--    listed only when ALL of these hold (THE BAR, one block below, mirrored
--    by LEADERBOARD_BAR in lib/leaderboard.ts):
--      - its type is phone, email or bank_account (the types a
--        /check/[type]/[id] page renders), and its value is one that page
--        accepts;
--      - at least 3 separate sources among the counted reports;
--      - at least 1 counted report has evidence or is moderator-verified;
--      - no ACTIVE report on it, in ANY window, has is_disputed = true (a
--        moderator upheld a dispute). Pending disputes do not count.
--    Counted reports: active, and, when p_days is given, created in the last
--    p_days days. p_days is clamped to 7 / 30 / 90 / NULL (all time), p_limit
--    to 1..100 (default 50).
--    Order: separate sources, then reports with evidence, then most recent.
--
-- 5. get_scam_trends(p_days): aggregate, non-identifying counts for the last
--    p_days days (clamped to 7 / 30 / 90, default 30) and the window of the
--    same length before it: reports, separate sources, reports per scam type,
--    reports per platform (top 6), and amounts lost in RM. PRIVACY FLOOR (3,
--    mirrored by TRENDS_PRIVACY_FLOOR in lib/leaderboard.ts):
--      - a scam type or platform is named only with at least 3 reports in the
--        current window; the rest are folded into 'other' / 'Other';
--      - any bucket count of 1 or 2 is returned as NULL ("fewer than 3");
--      - total and median amount are NULL unless at least 3 reports in that
--        window gave an amount.
--    The overall report, source and amount-report counts are not floored.
--
-- Grants: get_most_reported and get_scam_trends are SECURITY DEFINER and
-- executable by anon, authenticated and service_role (the page reads them
-- with the anon key). Everything else here is service role only.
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
  r.scam_type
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
-- 4. MOST REPORTED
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
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH
  -- ---------------------------------------------------------------
  -- THE BAR. The only place these numbers live in SQL. Mirrored by
  -- LEADERBOARD_BAR in lib/leaderboard.ts; supabase/tests/leaderboard.sql
  -- and lib/__tests__/leaderboard.test.ts pin both sides.
  bar AS (
    SELECT 3 AS min_sources,
           1 AS min_backed_reports
  ),
  -- ---------------------------------------------------------------
  params AS (
    SELECT
      CASE
        WHEN p_days IS NULL THEN NULL
        WHEN p_days <= 7 THEN 7
        WHEN p_days <= 30 THEN 30
        WHEN p_days <= 90 THEN 90
        ELSE NULL
      END AS days,
      LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100) AS lim
  ),
  -- Every active report on an eligible identifier, all time, flagged
  -- in_window when it falls inside the requested window
  reported AS (
    SELECT DISTINCT
      dp.type,
      dp.normalized_value,
      k.report_id,
      k.source_key,
      k.created_at,
      k.has_evidence,
      k.is_verified,
      k.is_disputed,
      public.public_scam_type(k.scam_type) AS scam_type,
      (pa.days IS NULL OR k.created_at > NOW() - make_interval(days => pa.days)) AS in_window
    FROM public.data_points dp
    JOIN public.report_source_keys k ON k.report_id = dp.report_id
    CROSS JOIN params pa
    WHERE dp.type IN ('phone', 'email', 'bank_account')
      AND (p_type IS NULL OR dp.type = p_type)
  ),
  agg AS (
    SELECT
      r.type,
      r.normalized_value,
      COUNT(*) FILTER (WHERE r.in_window)::INTEGER AS total_reports,
      COUNT(DISTINCT r.source_key) FILTER (WHERE r.in_window)::INTEGER AS distinct_sources,
      COUNT(*) FILTER (WHERE r.in_window AND r.has_evidence)::INTEGER AS evidence_reports,
      COUNT(*) FILTER (WHERE r.in_window AND r.is_verified)::INTEGER AS moderator_verified_reports,
      COUNT(*) FILTER (WHERE r.in_window AND (r.has_evidence OR r.is_verified))::INTEGER AS backed_reports,
      MIN(r.created_at) FILTER (WHERE r.in_window) AS first_reported,
      MAX(r.created_at) FILTER (WHERE r.in_window) AS last_reported,
      mode() WITHIN GROUP (ORDER BY r.scam_type) FILTER (WHERE r.in_window) AS top_scam_type,
      -- a moderator upheld a dispute on any active report, in any window
      COALESCE(bool_or(r.is_disputed), FALSE) AS upheld_dispute
    FROM reported r
    GROUP BY r.type, r.normalized_value
  )
  SELECT
    a.type,
    a.normalized_value,
    a.normalized_value AS value,
    a.distinct_sources,
    a.total_reports,
    a.evidence_reports,
    a.moderator_verified_reports,
    a.first_reported,
    a.last_reported,
    COALESCE(a.top_scam_type, 'other'),
    public.trust_heat_level(a.distinct_sources)
  FROM agg a
  CROSS JOIN bar b
  WHERE a.distinct_sources >= b.min_sources
    AND a.backed_reports >= b.min_backed_reports
    AND NOT a.upheld_dispute
    -- only values the /check/[type]/[id] page accepts
    -- (isValidCanonicalIdentifier in lib/utils/check-url.ts)
    AND CASE a.type
          WHEN 'phone' THEN a.normalized_value ~ '^60[0-9]{8,11}$'
          WHEN 'bank_account' THEN a.normalized_value ~ '^[0-9]{6,20}$'
          WHEN 'email' THEN a.normalized_value ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
                            AND length(a.normalized_value) <= 254
          ELSE FALSE
        END
  ORDER BY a.distinct_sources DESC,
           a.evidence_reports DESC,
           a.last_reported DESC NULLS LAST,
           a.type,
           a.normalized_value
  LIMIT (SELECT lim FROM params);
$$;

REVOKE ALL ON FUNCTION public.get_most_reported(INTEGER, TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_most_reported(INTEGER, TEXT, INTEGER)
  TO anon, authenticated, service_role;

-- ============================================
-- 5. SCAM TRENDS (aggregate, non-identifying)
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
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH
  -- ---------------------------------------------------------------
  -- PRIVACY FLOOR. Mirrored by TRENDS_PRIVACY_FLOOR in
  -- lib/leaderboard.ts; both sides are pinned by tests.
  privacy AS (
    SELECT 3 AS min_reports,
           6 AS top_platforms
  ),
  -- ---------------------------------------------------------------
  params AS (
    SELECT CASE
      WHEN p_days IS NULL THEN 30
      WHEN p_days <= 7 THEN 7
      WHEN p_days <= 30 THEN 30
      ELSE 90
    END AS days
  ),
  win AS (
    SELECT
      k.report_id,
      k.source_key,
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
      COUNT(DISTINCT w.source_key) FILTER (WHERE w.is_current) AS sources_cur,
      COUNT(DISTINCT w.source_key) FILTER (WHERE NOT w.is_current) AS sources_prev,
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
  type_folded AS (
    SELECT
      CASE WHEN t.cur >= pv.min_reports THEN t.bucket ELSE 'other' END AS bucket,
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
      row_number() OVER (ORDER BY (p.bucket = 'Other'), p.cur DESC, p.bucket) AS rn
    FROM by_platform p
  ),
  platform_folded AS (
    SELECT
      CASE
        WHEN p.bucket <> 'Other' AND p.cur >= pv.min_reports AND p.rn <= pv.top_platforms
          THEN p.bucket
        ELSE 'Other'
      END AS bucket,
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
    SELECT 3, 'sources', NULL, t.sources_cur, t.sources_prev FROM totals t
    UNION ALL
    SELECT 4, 'amount_reports', NULL, t.amount_n_cur, t.amount_n_prev FROM totals t
    UNION ALL
    SELECT 5, 'amount_total', NULL,
           CASE WHEN t.amount_n_cur >= pv.min_reports THEN t.amount_sum_cur END,
           CASE WHEN t.amount_n_prev >= pv.min_reports THEN t.amount_sum_prev END
      FROM totals t CROSS JOIN privacy pv
    UNION ALL
    SELECT 6, 'amount_median', NULL,
           CASE WHEN t.amount_n_cur >= pv.min_reports THEN round(t.amount_median_cur::NUMERIC, 2) END,
           CASE WHEN t.amount_n_prev >= pv.min_reports THEN round(t.amount_median_prev::NUMERIC, 2) END
      FROM totals t CROSS JOIN privacy pv
    UNION ALL
    SELECT 7, 'scam_type', f.bucket,
           CASE WHEN f.cur > 0 AND f.cur < pv.min_reports THEN NULL ELSE f.cur END,
           CASE WHEN f.prev > 0 AND f.prev < pv.min_reports THEN NULL ELSE f.prev END
      FROM type_folded f CROSS JOIN privacy pv
    UNION ALL
    SELECT 8, 'platform', f.bucket,
           CASE WHEN f.cur > 0 AND f.cur < pv.min_reports THEN NULL ELSE f.cur END,
           CASE WHEN f.prev > 0 AND f.prev < pv.min_reports THEN NULL ELSE f.prev END
      FROM platform_folded f CROSS JOIN privacy pv
  )
  SELECT o.metric, o.bucket, o.cur, o.prev
  FROM rows_out o
  ORDER BY o.ord, o.cur DESC NULLS LAST, o.bucket;
$$;

REVOKE ALL ON FUNCTION public.get_scam_trends(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_scam_trends(INTEGER)
  TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- AFTER — expected: true, true, false, false
--
--   SELECT has_function_privilege('anon', 'public.get_most_reported(integer, text, integer)', 'EXECUTE') AS anon_most_reported,
--          has_function_privilege('anon', 'public.get_scam_trends(integer)', 'EXECUTE')                 AS anon_trends,
--          has_table_privilege('anon', 'public.report_source_keys', 'SELECT')                          AS anon_source_keys,
--          has_function_privilege('anon', 'public.trust_heat_level(integer)', 'EXECUTE')                AS anon_heat_helper;
--
-- 012's STEP 0 (b) query then also lists get_most_reported and get_scam_trends.
-- ---------------------------------------------------------------------------
