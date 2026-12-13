-- ============================================
-- MIGRATION 011: Report trust (count separate sources, not submissions)
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent)
--
-- Apply order:
--   1. 011_report_trust.sql            (this file; additive, safe while the
--                                       current production code still runs)
--   2. deploy the app code that writes report_sources and reads
--      get_identifier_trust
--   3. 012_lock_report_writes.sql      (removes the anon key's write access)
--   4. optional_reset_auto_verified.sql (optional, owner's call)
--
-- What it adds:
--
-- 1. report_sources: one row per report, written only by /api/submit with the
--    service role. source_hash is the salted hash of the submitter's IP
--    (lib/rate-limit.ts hashIdentifier); template_hash fingerprints the
--    description for spam checks. It is a separate table so the public
--    reports table (readable with the anon key) never exposes either hash.
--    RLS on, no policies, no grants to anon/authenticated.
--
-- 2. get_identifier_trust(type, normalized_value): the single source of truth
--    for "how many separate sources reported this exact identifier", plus
--    evidence / moderator-verified / disputed counts and the heat level.
--    Counts only, never hashes. Heat thresholds 3 / 5 / 10 separate sources
--    -> MEDIUM / HIGH / CRITICAL, the same numbers as lib/trust.ts
--    (HEAT_THRESHOLDS); supabase/tests/report_trust.sql asserts the SQL side
--    and lib/__tests__/trust.test.ts the TypeScript side.
--
--    A source is coalesce(report_sources.source_hash, reports.reporter_hash,
--    reports.id). Reports from before this migration have no report_sources
--    row: they fall back to the browser fingerprint, else count as their own
--    source. New reports always count by IP hash.
--
-- Nothing existing is altered or dropped. data_points.report_count stays in
-- place but is no longer written or read by the app.

-- ============================================
-- 1. REPORT SOURCES
-- ============================================

CREATE TABLE IF NOT EXISTS public.report_sources (
  report_id UUID PRIMARY KEY REFERENCES public.reports(id) ON DELETE CASCADE,
  source_hash TEXT NOT NULL,
  template_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Template spam check in /api/submit: same template in the last hour
CREATE INDEX IF NOT EXISTS idx_report_sources_template_recent
  ON public.report_sources (template_hash, created_at DESC)
  WHERE template_hash IS NOT NULL;

ALTER TABLE public.report_sources ENABLE ROW LEVEL SECURITY;

-- No policies on purpose. Supabase's default privileges grant new tables to
-- anon and authenticated, so take that back explicitly.
REVOKE ALL ON public.report_sources FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.report_sources TO service_role;

-- ============================================
-- 2. TRUST COUNTS FOR ONE IDENTIFIER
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
      r.id,
      r.created_at,
      r.evidence_url,
      r.is_verified,
      r.is_disputed,
      COALESCE(rs.source_hash, r.reporter_hash, r.id::TEXT) AS source_key
    FROM public.data_points dp
    JOIN public.reports r ON r.id = dp.report_id
    LEFT JOIN public.report_sources rs ON rs.report_id = r.id
    WHERE dp.type = p_type
      AND dp.normalized_value = p_normalized_value
      AND r.status = 'active'
  ),
  agg AS (
    SELECT
      COUNT(*)::INTEGER AS total_reports,
      COUNT(DISTINCT m.source_key)::INTEGER AS distinct_sources,
      COUNT(*) FILTER (WHERE m.evidence_url IS NOT NULL)::INTEGER AS evidence_reports,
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
    -- Same thresholds as HEAT_THRESHOLDS in lib/trust.ts
    CASE
      WHEN a.distinct_sources >= 10 THEN 'CRITICAL'
      WHEN a.distinct_sources >= 5 THEN 'HIGH'
      WHEN a.distinct_sources >= 3 THEN 'MEDIUM'
      ELSE 'LOW'
    END
  FROM agg a;
$$;

REVOKE ALL ON FUNCTION public.get_identifier_trust(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_identifier_trust(TEXT, TEXT)
  TO anon, authenticated, service_role;
