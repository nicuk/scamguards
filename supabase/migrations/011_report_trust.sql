-- ============================================
-- MIGRATION 011: Report trust (count separate sources, not submissions)
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent)
--
-- Apply order:
--   1. 011_report_trust.sql            (this file; safe while the current
--                                       production code still runs)
--   2. deploy the app code that calls submit_report, file_dispute,
--      admin_resolve_dispute, admin_delete_report and reads
--      get_identifier_trust
--   3. 012_lock_report_writes.sql      (removes the anon key's write access)
--   4. optional_reset_auto_verified.sql (optional, owner's call)
--
-- Do steps 1-3 close together: a report the OLD code writes after this file
-- is applied has no report_sources row and is not in the legacy snapshot, so
-- it counts only as the single shared source 'unsourced' (see 2 and 3).
--
-- What it adds or changes:
--
-- 1. report_sources: one row per report, written only through submit_report
--    (5) with the service role. source_hash is the salted hash of the
--    submitter's network: the IPv4 address or the IPv6 /64 (lib/ip.ts,
--    lib/rate-limit.ts hashIdentifier); template_hash fingerprints the
--    description for spam checks. It is a separate table so the public
--    reports table (readable with the anon key) never exposes either hash.
--    RLS on, no policies, no grants to anon/authenticated.
--
-- 2. Legacy snapshot. The FIRST time this file runs, it copies the id of
--    every report that exists into report_trust_legacy and writes the
--    one-row marker report_trust_cutoff, both in one statement. Later runs
--    see the marker and add nothing, so a report written after the first
--    run never becomes legacy, whatever its created_at says. Both tables
--    are service role only; a legacy row goes when its report is deleted.
--
-- 3. get_identifier_trust(type, normalized_value): the single source of truth
--    for "how many separate sources reported this exact identifier", plus
--    evidence / moderator-verified / disputed counts and the heat level.
--    Counts only, never hashes. Heat thresholds 3 / 5 / 10 separate sources
--    -> MEDIUM / HIGH / CRITICAL, the same numbers as lib/trust.ts
--    (HEAT_THRESHOLDS); supabase/tests/report_trust.sql asserts the SQL side
--    and lib/__tests__/trust.test.ts the TypeScript side.
--
--    A report's source is its report_sources.source_hash; else, for a
--    report in the legacy snapshot, coalesce(reporter_hash, report id);
--    else the single shared source 'unsourced'. Skipping report_sources (or
--    backdating created_at) can never mint sources.
--
--    disputed_reports counts reports.is_disputed, which from this change on
--    means "a moderator upheld a dispute" (see 6).
--
-- 4. reports.status CHECK: the app writes 'pending' (low-credibility
--    submissions) but the CHECK in 001/FULL_SCHEMA allows only active /
--    under_review / removed. Every CHECK on reports that is purely a status
--    allow-list (status = ANY (ARRAY[...]) or status = '...', as Postgres
--    prints them) is replaced by one named constraint,
--    reports_status_allowed: active, pending, under_review, removed. Any
--    OTHER check that mentions status is left alone and named in a NOTICE.
--    If a row holds a status outside the four, the block raises an error
--    before touching any constraint.
--
-- 5. submit_report(...): writes a report, its report_sources row and its
--    data points in one transaction and returns the report id. Service role
--    only (/api/submit).
--
-- 6. Disputes are pending records until a moderator decides.
--    - The on_dispute_created trigger is dropped (its function stays): a new
--      dispute no longer sets reports.is_disputed. Flags already set are
--      left as they are; a moderator can clear them in the dashboard.
--    - disputes gets disputed_info, resolved_at, resolved_by; report_id may
--      be NULL (a dispute that matched no report). The existing status
--      column is reused: pending, resolved (= upheld), rejected.
--    - The disputes -> reports foreign key becomes ON DELETE SET NULL, so
--      deleting a report keeps its disputes.
--    - dispute_sources: the network hash of whoever filed each dispute, for
--      tracing abuse. Service role only.
--    - file_dispute(...): stores a dispute against every report with an
--      exactly matching identifier, or one unmatched dispute. Service role
--      only (/api/dispute).
--    - admin_resolve_dispute(...): uphold (report is_disputed = true) or
--      reject (is_disputed = false unless another upheld dispute remains).
--      Service role only (/api/admin/disputes).
--
-- 7. admin_delete_report(id): deletes a report and its data points in one
--    transaction, keeping its disputes (report_id set to NULL). Service role
--    only (/api/admin/reports).
--
-- Nothing existing is dropped other than the status allow-list CHECK in 4,
-- the trigger in 6 and the re-created foreign key in 6.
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
-- 2. LEGACY SNAPSHOT (reports that existed when this file first ran)
-- ============================================

CREATE TABLE IF NOT EXISTS public.report_trust_cutoff (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),   -- at most one row
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.report_trust_legacy (
  report_id UUID PRIMARY KEY REFERENCES public.reports(id) ON DELETE CASCADE
);

ALTER TABLE public.report_trust_cutoff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_trust_legacy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.report_trust_cutoff FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.report_trust_legacy FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.report_trust_cutoff TO service_role;
GRANT SELECT ON public.report_trust_legacy TO service_role;

-- One statement, so the marker and the snapshot are written together or
-- not at all. The marker row makes every later run a no-op.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.report_trust_cutoff) THEN
    INSERT INTO public.report_trust_legacy (report_id)
    SELECT id FROM public.reports
    ON CONFLICT (report_id) DO NOTHING;
    INSERT INTO public.report_trust_cutoff (id) VALUES (TRUE);
  END IF;
END $$;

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
        -- in the legacy snapshot: browser fingerprint, else its own id
        WHEN lg.report_id IS NOT NULL THEN COALESCE(r.reporter_hash, r.id::TEXT)
        -- anything else without a report_sources row: ONE shared source
        ELSE 'unsourced'
      END AS source_key
    FROM public.data_points dp
    JOIN public.reports r ON r.id = dp.report_id
    LEFT JOIN public.report_sources rs ON rs.report_id = r.id
    LEFT JOIN public.report_trust_legacy lg ON lg.report_id = r.id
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
-- Constraint names differ between databases, so look at what each CHECK
-- says rather than at its name. Only a pure status allow-list is replaced,
-- in the forms Postgres prints for CHECK (status IN (...)) on a text or
-- varchar column:
--   CHECK ((status = ANY (ARRAY['active'::text, ...])))
--   CHECK (((status)::text = ANY ((ARRAY['a'::character varying, ...])::text[])))
--   CHECK ((status = 'active'::text))

DO $$
DECLARE
  v_con RECORD;
  v_bad TEXT;
  v_allow_list CONSTANT TEXT :=
    '^CHECK \(\(\(?status\)?(::text)? = ANY \(\(?ARRAY\[(''[^'']*''::[a-z ]+(, )?)+\]\)?(::text\[\])?\)\)\)( NOT VALID)?$';
  v_single CONSTANT TEXT :=
    '^CHECK \(\(\(?status\)?(::text)? = ''[^'']*''::[a-z ]+\)\)( NOT VALID)?$';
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
    SELECT con.conname, pg_get_constraintdef(con.oid) AS def
      FROM pg_constraint con
     WHERE con.conrelid = 'public.reports'::regclass
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%status%'
       AND con.conname <> 'reports_status_allowed'
  LOOP
    IF v_con.def ~ v_allow_list OR v_con.def ~ v_single THEN
      EXECUTE format('ALTER TABLE public.reports DROP CONSTRAINT %I', v_con.conname);
      RAISE NOTICE '011: replaced status allow-list CHECK % (%)', v_con.conname, v_con.def;
    ELSE
      RAISE NOTICE '011: left CHECK % alone; it mentions status but is not a plain allow-list: %', v_con.conname, v_con.def;
    END IF;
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
-- {"type", "value", "normalized_value"} objects.
--
-- What it checks itself: status is 'active' or 'pending'; the source hash is
-- not blank or whitespace; there is at least one data point; a (type, normalized_value)
-- pair listed twice is stored once (the first value kept). Everything else
-- (scam type, data point types, lengths) is validated by /api/submit and by
-- the table's own constraints; a constraint failure rolls back the whole
-- report, including its report_sources row.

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
  IF p_source_hash IS NULL OR p_source_hash !~ '[^[:space:]]' THEN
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
  SELECT DISTINCT ON (e.dp ->> 'type', e.dp ->> 'normalized_value')
         v_id, e.dp ->> 'type', e.dp ->> 'value', e.dp ->> 'normalized_value'
    FROM jsonb_array_elements(p_data_points) WITH ORDINALITY AS e(dp, n)
   ORDER BY e.dp ->> 'type', e.dp ->> 'normalized_value', e.n;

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
-- 6. DISPUTES: pending until a moderator decides
-- ============================================

-- A new dispute no longer flags the report by itself. The function
-- update_report_disputed_status() is left in place, unused.
DROP TRIGGER IF EXISTS on_dispute_created ON public.disputes;

-- Lifecycle columns. status already exists (001: pending / resolved /
-- rejected); resolved is used for "upheld". No-ops where already present.
ALTER TABLE public.disputes ALTER COLUMN report_id DROP NOT NULL;
ALTER TABLE public.disputes ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending';
ALTER TABLE public.disputes ADD COLUMN IF NOT EXISTS disputed_info TEXT;
ALTER TABLE public.disputes ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE public.disputes ADD COLUMN IF NOT EXISTS resolved_by TEXT;

-- Deleting a report keeps its disputes: re-create the foreign key to
-- reports as ON DELETE SET NULL (001 made it ON DELETE CASCADE; the
-- constraint name is looked up, not assumed).
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT conname
      FROM pg_constraint
     WHERE conrelid = 'public.disputes'::regclass
       AND contype = 'f'
       AND confrelid = 'public.reports'::regclass
       AND confdeltype <> 'n'
  LOOP
    EXECUTE format('ALTER TABLE public.disputes DROP CONSTRAINT %I', v_con.conname);
    RAISE NOTICE '011: dropped disputes foreign key % (re-created as ON DELETE SET NULL)', v_con.conname;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.disputes'::regclass
       AND contype = 'f'
       AND confrelid = 'public.reports'::regclass
  ) THEN
    ALTER TABLE public.disputes
      ADD CONSTRAINT disputes_report_id_fkey
      FOREIGN KEY (report_id) REFERENCES public.reports(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Who filed each dispute (network hash, own "dispute-source:" prefix).
CREATE TABLE IF NOT EXISTS public.dispute_sources (
  dispute_id UUID PRIMARY KEY REFERENCES public.disputes(id) ON DELETE CASCADE,
  source_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.dispute_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dispute_sources FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.dispute_sources TO service_role;

-- File a dispute. p_candidates are the normalized forms the disputed text
-- would have as an identifier (lib/dispute.ts exactMatchCandidates); an
-- empty array stores one unmatched dispute. Exact matches only, on any
-- data point type, at most 50 reports. Returns how many reports the
-- dispute was attached to (0 = unmatched). Touches no report.
CREATE OR REPLACE FUNCTION public.file_dispute(
  p_disputed_info TEXT,
  p_candidates TEXT[],
  p_reason TEXT,
  p_contact_email TEXT,
  p_source_hash TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_report_ids UUID[];
  v_report_id UUID;
  v_dispute_id UUID;
BEGIN
  IF p_source_hash IS NULL OR p_source_hash !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'file_dispute: source hash is required' USING ERRCODE = '22023';
  END IF;
  IF p_disputed_info IS NULL OR p_disputed_info !~ '[^[:space:]]' THEN
    RAISE EXCEPTION 'file_dispute: disputed info is required' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(array_agg(m.report_id), '{}')
    INTO v_report_ids
    FROM (
      SELECT DISTINCT dp.report_id
        FROM public.data_points dp
       WHERE dp.report_id IS NOT NULL
         AND dp.normalized_value = ANY (COALESCE(p_candidates, '{}'::TEXT[]))
       ORDER BY dp.report_id
       LIMIT 50
    ) m;

  IF cardinality(v_report_ids) = 0 THEN
    v_report_ids := ARRAY[NULL::UUID];
  END IF;

  FOREACH v_report_id IN ARRAY v_report_ids LOOP
    INSERT INTO public.disputes (report_id, reason, contact_email, disputed_info, status)
    VALUES (v_report_id, p_reason, p_contact_email, p_disputed_info, 'pending')
    RETURNING id INTO v_dispute_id;
    INSERT INTO public.dispute_sources (dispute_id, source_hash)
    VALUES (v_dispute_id, p_source_hash);
  END LOOP;

  RETURN cardinality(array_remove(v_report_ids, NULL));
END;
$$;

REVOKE ALL ON FUNCTION public.file_dispute(TEXT, TEXT[], TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.file_dispute(TEXT, TEXT[], TEXT, TEXT, TEXT)
  TO service_role;

-- A moderator's decision. Uphold: dispute 'resolved', its report
-- is_disputed = true. Reject: dispute 'rejected', its report is_disputed =
-- false unless another upheld dispute on that report remains. Returns NULL
-- for an unknown dispute id.
CREATE OR REPLACE FUNCTION public.admin_resolve_dispute(
  p_dispute_id UUID,
  p_uphold BOOLEAN,
  p_admin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_report_id UUID;
  v_previous TEXT;
  v_status TEXT := CASE WHEN p_uphold THEN 'resolved' ELSE 'rejected' END;
  v_flag BOOLEAN;
BEGIN
  SELECT d.report_id, d.status
    INTO v_report_id, v_previous
    FROM public.disputes d
   WHERE d.id = p_dispute_id
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  UPDATE public.disputes
     SET status = v_status, resolved_at = NOW(), resolved_by = p_admin
   WHERE id = p_dispute_id;

  IF v_report_id IS NOT NULL THEN
    IF p_uphold THEN
      UPDATE public.reports SET is_disputed = TRUE WHERE id = v_report_id;
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.disputes
       WHERE report_id = v_report_id AND status = 'resolved' AND id <> p_dispute_id
    ) THEN
      UPDATE public.reports SET is_disputed = FALSE WHERE id = v_report_id;
    END IF;
    SELECT is_disputed INTO v_flag FROM public.reports WHERE id = v_report_id;
  END IF;

  RETURN jsonb_build_object(
    'dispute_id', p_dispute_id,
    'report_id', v_report_id,
    'previous_status', v_previous,
    'status', v_status,
    'report_is_disputed', v_flag
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_resolve_dispute(UUID, BOOLEAN, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_dispute(UUID, BOOLEAN, TEXT)
  TO service_role;

-- ============================================
-- 7. ADMIN DELETE
-- ============================================
-- Deletes the report and its data points in one transaction. Its disputes
-- stay, with report_id NULL and a note in disputed_info if they had none.
-- report_sources, report_trust_legacy and moderation_queue rows go by
-- their ON DELETE CASCADE. Returns what was deleted (the route removes the
-- evidence file from storage), or NULL for an unknown id.

CREATE OR REPLACE FUNCTION public.admin_delete_report(p_report_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_report JSONB;
BEGIN
  SELECT jsonb_build_object(
           'id', r.id, 'scam_type', r.scam_type, 'status', r.status,
           'is_verified', r.is_verified, 'is_disputed', r.is_disputed,
           'evidence_url', r.evidence_url, 'created_at', r.created_at)
    INTO v_report
    FROM public.reports r
   WHERE r.id = p_report_id
     FOR UPDATE;
  IF v_report IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.disputes
     SET report_id = NULL,
         disputed_info = COALESCE(disputed_info, 'deleted report ' || p_report_id::TEXT)
   WHERE report_id = p_report_id;
  DELETE FROM public.data_points WHERE report_id = p_report_id;
  DELETE FROM public.reports WHERE id = p_report_id;

  RETURN v_report;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_report(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_report(UUID) TO service_role;
