-- ============================================
-- MIGRATION 011: Report trust (count separate sources, not submissions)
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent)
--
-- Apply order:
--   1. 011_report_trust.sql            (this file; safe while the current
--                                       production code still runs)
--   2. deploy the app code that calls submit_report and reads
--      get_identifier_trust
--   3. 012_lock_report_writes.sql      (removes the anon key's write access)
--   4. optional_reset_auto_verified.sql (optional, owner's call)
--
-- Do steps 1-3 close together: a report the OLD code writes after this file
-- is applied has no report_sources row, so it counts only as the single
-- shared source 'unsourced' (see 3 below).
--
-- What it adds:
--
-- 1. report_sources: one row per report, written only through submit_report
--    (5) with the service role. source_hash is the salted hash of the
--    submitter's network: the IPv4 address or the IPv6 /64 (lib/ip.ts,
--    lib/rate-limit.ts hashIdentifier); template_hash fingerprints the
--    description for spam checks. It is a separate table so the public
--    reports table (readable with the anon key) never exposes either hash.
--    RLS on, no policies, no grants to anon/authenticated.
--
-- 2. report_trust_cutoff: one row holding the moment this file was FIRST
--    applied. Re-running the file does not move it. Service role only.
--
-- 3. get_identifier_trust(type, normalized_value): the single source of truth
--    for "how many separate sources reported this exact identifier", plus
--    evidence / moderator-verified / disputed counts and the heat level.
--    Counts only, never hashes. Heat thresholds 3 / 5 / 10 separate sources
--    -> MEDIUM / HIGH / CRITICAL, the same numbers as lib/trust.ts
--    (HEAT_THRESHOLDS); supabase/tests/report_trust.sql asserts the SQL side
--    and lib/__tests__/trust.test.ts the TypeScript side.
--
--    A report's source is its report_sources.source_hash. A report with no
--    report_sources row counts by coalesce(reporter_hash, report id) ONLY if
--    it was created before this file was first applied (the legacy rows);
--    any later report without one counts as the single shared source
--    'unsourced', so skipping report_sources can never mint sources.
--
-- 4. reports.status CHECK: the app writes 'pending' (low-credibility
--    submissions, unverified reports) but the CHECK in 001/FULL_SCHEMA
--    allows only active / under_review / removed. Every CHECK on reports
--    that mentions status is replaced by one named constraint,
--    reports_status_allowed: active, pending, under_review, removed. If a
--    row holds any other status, the block raises an error before touching
--    any constraint.
--
-- 5. submit_report(...): writes a report, its report_sources row and all its
--    data points in one transaction and returns the report id. /api/submit
--    calls it with the service role; anon and authenticated cannot.
--
-- 6. disputes: report_id may be NULL (a dispute that matched no report,
--    for a moderator to look into) and a disputed_info column records what
--    was disputed. The on_dispute_created trigger updates no report for a
--    NULL report_id.
--
-- Nothing existing is dropped other than the status CHECK in 4.
-- data_points.report_count stays in place but is no longer written or read
-- by the app.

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
-- 2. LEGACY CUTOFF (moment this file was first applied)
-- ============================================

CREATE TABLE IF NOT EXISTS public.report_trust_cutoff (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),   -- at most one row
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.report_trust_cutoff ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.report_trust_cutoff FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.report_trust_cutoff TO service_role;

-- First application records the moment; later runs leave it alone.
INSERT INTO public.report_trust_cutoff (id) VALUES (TRUE)
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- 3. TRUST COUNTS FOR ONE IDENTIFIER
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
      CASE
        WHEN rs.source_hash IS NOT NULL THEN rs.source_hash
        -- legacy rows only: created before 011 was first applied
        WHEN r.created_at < c.applied_at THEN COALESCE(r.reporter_hash, r.id::TEXT)
        -- anything newer without a report_sources row: ONE shared source
        ELSE 'unsourced'
      END AS source_key
    FROM public.data_points dp
    JOIN public.reports r ON r.id = dp.report_id
    LEFT JOIN public.report_sources rs ON rs.report_id = r.id
    LEFT JOIN public.report_trust_cutoff c ON TRUE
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

-- ============================================
-- 4. reports.status: allow 'pending'
-- ============================================
-- Constraint names differ between databases (reports_status_check from the
-- inline CHECK in 001, or whatever the live database has), so find every
-- CHECK on reports whose definition mentions status instead of assuming one.

DO $$
DECLARE
  v_con RECORD;
  v_bad TEXT;
BEGIN
  -- (NULL passes a CHECK, as it did before)
  SELECT string_agg(DISTINCT status, ', ')
    INTO v_bad
    FROM public.reports
   WHERE status NOT IN ('active', 'pending', 'under_review', 'removed');
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION '011: reports has status values outside active/pending/under_review/removed: %. Nothing was changed; decide what those rows should be first.', v_bad;
  END IF;

  FOR v_con IN
    SELECT con.conname
      FROM pg_constraint con
     WHERE con.conrelid = 'public.reports'::regclass
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%status%'
       AND con.conname <> 'reports_status_allowed'
  LOOP
    EXECUTE format('ALTER TABLE public.reports DROP CONSTRAINT %I', v_con.conname);
    RAISE NOTICE '011: dropped CHECK % on reports', v_con.conname;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.reports'::regclass
       AND conname = 'reports_status_allowed'
  ) THEN
    ALTER TABLE public.reports
      ADD CONSTRAINT reports_status_allowed
      CHECK (status IN ('active', 'pending', 'under_review', 'removed'));
  END IF;
END $$;

-- ============================================
-- 5. ONE-TRANSACTION SUBMIT
-- ============================================
-- SECURITY INVOKER: it runs with the caller's rights, and only service_role
-- may call it. p_data_points is a JSON array of
-- {"type", "value", "normalized_value"} objects. Any failure (a bad data
-- point, a constraint) rolls back the report and its report_sources row too.

CREATE OR REPLACE FUNCTION public.submit_report(
  p_scam_type TEXT,
  p_platform TEXT,
  p_country TEXT,
  p_description TEXT,
  p_evidence_url TEXT,
  p_amount_lost NUMERIC,
  p_currency TEXT,
  p_status TEXT,
  p_reporter_hash TEXT,
  p_source_hash TEXT,
  p_template_hash TEXT,
  p_data_points JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('active', 'pending') THEN
    RAISE EXCEPTION 'submit_report: status must be active or pending, got %', p_status
      USING ERRCODE = '22023';
  END IF;
  IF p_source_hash IS NULL OR p_source_hash = '' THEN
    RAISE EXCEPTION 'submit_report: source hash is required' USING ERRCODE = '22023';
  END IF;
  IF p_data_points IS NULL OR jsonb_typeof(p_data_points) <> 'array'
     OR jsonb_array_length(p_data_points) = 0 THEN
    RAISE EXCEPTION 'submit_report: at least one data point is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.reports (
    scam_type, platform, country, description, evidence_url,
    amount_lost, currency, is_verified, is_disputed, status, reporter_hash
  )
  VALUES (
    p_scam_type, p_platform, p_country, p_description, p_evidence_url,
    p_amount_lost, p_currency, FALSE, FALSE, p_status, p_reporter_hash
  )
  RETURNING id INTO v_id;

  INSERT INTO public.report_sources (report_id, source_hash, template_hash)
  VALUES (v_id, p_source_hash, p_template_hash);

  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  SELECT v_id, dp ->> 'type', dp ->> 'value', dp ->> 'normalized_value'
    FROM jsonb_array_elements(p_data_points) AS dp;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_report(
  TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_report(
  TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) TO service_role;

-- ============================================
-- 6. DISPUTES WITHOUT A MATCHING REPORT
-- ============================================
-- No-ops where already true. The trigger function
-- (update_report_disputed_status) runs UPDATE ... WHERE id = NEW.report_id,
-- which matches nothing for NULL.

ALTER TABLE public.disputes ALTER COLUMN report_id DROP NOT NULL;
ALTER TABLE public.disputes ADD COLUMN IF NOT EXISTS disputed_info TEXT;
