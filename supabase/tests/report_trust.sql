-- ============================================
-- TEST: report trust migrations (011, 012, optional reset)
-- ============================================
-- Runs against a THROWAWAY plain Postgres 17 database, never Supabase:
--   bash supabase/tests/run_report_trust.sh
-- (starts postgres:17 in Docker, copies supabase/ in, runs this file with
--  psql -v ON_ERROR_STOP=1, removes the container).
--
-- Every check raises an exception on failure, so the run stops at the first
-- failing check; each passing check prints "NOTICE:  PASS: ...".
--
-- What it stands in for:
--   - roles anon / authenticated / service_role (service_role BYPASSRLS) and
--     Supabase's default privileges (new public tables and functions granted
--     to all three), so 011 must revoke report_sources explicitly
--   - base schema: FULL_SCHEMA.sql (001-003 consolidated) + 004..010.
--     Skipped: storage.* (FULL_SCHEMA has none; 002's storage policies are
--     not applied) and the 001-003 files themselves (003's
--     idx_data_points_active uses a subquery in an index predicate, which
--     Postgres rejects).
--   - reports.status: the repo's CHECK allows active/under_review/removed,
--     but /api/submit and the admin dashboard write 'pending'. The test
--     records what the repo constraint does with 'pending', then widens it
--     to include 'pending' (assumed to match the live database).

\set ON_ERROR_STOP on
SET client_min_messages = notice;

-- ---------------------------------------------------------------------------
-- 0. Supabase stand-ins
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE FUNCTION pg_temp.check(label TEXT, ok BOOLEAN) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL: %', label;
  END IF;
  RAISE NOTICE 'PASS: %', label;
END $$;

-- ---------------------------------------------------------------------------
-- 1. Existing schema
-- ---------------------------------------------------------------------------
\ir ../FULL_SCHEMA.sql
\ir ../migrations/004_duplicate_detection.sql
\ir ../migrations/005_sponsors.sql
\ir ../migrations/006_rate_limit_rpc.sql
\ir ../migrations/007_sponsor_accent_color.sql
\ir ../migrations/008_site_activity.sql
\ir ../migrations/009_audience_window.sql
\ir ../migrations/010_indexnow_submissions.sql

-- What the repo's status constraint does with 'pending' (informational)
DO $$
BEGIN
  BEGIN
    INSERT INTO public.reports (scam_type, status) VALUES ('other', 'pending');
    RAISE NOTICE 'INFO: repo schema ACCEPTS status = pending';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'INFO: repo schema REJECTS status = pending (reports_status_check); the app writes it';
  END;
END $$;
ALTER TABLE public.reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE public.reports ADD CONSTRAINT reports_status_check
  CHECK (status IN ('active', 'under_review', 'removed', 'pending'));

-- ---------------------------------------------------------------------------
-- 2. The OLD insert path (anon key, as the current production /api/submit)
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE old_path_ids (phase TEXT, report_id UUID);
GRANT ALL ON old_path_ids TO anon;

SET ROLE anon;
WITH r AS (
  INSERT INTO public.reports (scam_type, status, is_verified, reporter_hash)
  VALUES ('other', 'active', TRUE, 'rh_00000000000000000000000000000001')
  RETURNING id
), dp AS (
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  SELECT id, 'phone', '0190000001', '60190000001' FROM r
)
INSERT INTO old_path_ids SELECT 'before_011', id FROM r;
RESET ROLE;
SELECT pg_temp.check('before 011: anon can insert a report + data point (old path)',
  (SELECT COUNT(*) FROM old_path_ids WHERE phase = 'before_011') = 1);

-- ---------------------------------------------------------------------------
-- 3. Apply 011 twice (idempotency)
-- ---------------------------------------------------------------------------
\ir ../migrations/011_report_trust.sql
\ir ../migrations/011_report_trust.sql
SELECT pg_temp.check('011 applied twice', to_regclass('public.report_sources') IS NOT NULL);

-- 011 must be safe while the OLD code still runs: the old path still works
SET ROLE anon;
WITH r AS (
  INSERT INTO public.reports (scam_type, status, reporter_hash)
  VALUES ('other', 'active', 'rh_00000000000000000000000000000002')
  RETURNING id
), dp AS (
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  SELECT id, 'phone', '0190000001', '60190000001' FROM r
)
INSERT INTO old_path_ids SELECT 'after_011', id FROM r;
UPDATE public.reports SET description = 'old code path update' WHERE FALSE;
RESET ROLE;
SELECT pg_temp.check('after 011, before 012: old anon insert path still works',
  (SELECT COUNT(*) FROM old_path_ids WHERE phase = 'after_011') = 1);
SELECT pg_temp.check('old-path rows (no report_sources) count by reporter_hash: 2 sources',
  (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60190000001')) = 2);

-- ---------------------------------------------------------------------------
-- 4. get_identifier_trust
-- ---------------------------------------------------------------------------
-- Test data is written as the superuser; the write path itself is checked
-- as service_role in section 5.
CREATE FUNCTION pg_temp.add_report(
  p_type TEXT,
  p_value TEXT,
  p_source TEXT,                       -- NULL = legacy row, no report_sources
  p_status TEXT DEFAULT 'active',
  p_reporter_hash TEXT DEFAULT NULL,
  p_evidence TEXT DEFAULT NULL,
  p_verified BOOLEAN DEFAULT FALSE,
  p_disputed BOOLEAN DEFAULT FALSE,
  p_created_at TIMESTAMPTZ DEFAULT NOW()
) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.reports
    (scam_type, status, reporter_hash, evidence_url, is_verified, is_disputed, created_at)
  VALUES
    ('other', p_status, p_reporter_hash, p_evidence, p_verified, p_disputed, p_created_at)
  RETURNING id INTO v_id;
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  VALUES (v_id, p_type, p_value, p_value);
  IF p_source IS NOT NULL THEN
    INSERT INTO public.report_sources (report_id, source_hash, template_hash)
    VALUES (v_id, p_source, NULL);
  END IF;
  RETURN v_id;
END $$;

-- (1) five reports from ONE source
SELECT pg_temp.add_report('phone', '60110000001', 'src_a') FROM generate_series(1, 5);
SELECT pg_temp.check('5 reports from one source -> 5 reports, 1 source, LOW',
  t.total_reports = 5 AND t.distinct_sources = 1 AND t.heat_level = 'LOW')
FROM public.get_identifier_trust('phone', '60110000001') t;

-- (2) heat boundaries on separate sources: 2/3/4/5/9/10, same as
--     lib/__tests__/trust.test.ts
DO $$
DECLARE
  n INTEGER;
  expected TEXT;
  got RECORD;
BEGIN
  FOREACH n IN ARRAY ARRAY[2, 3, 4, 5, 9, 10] LOOP
    FOR i IN 1..n LOOP
      PERFORM pg_temp.add_report('bank_account', 'acct' || n, 'src_' || n || '_' || i);
    END LOOP;
    -- a repeat from an existing source must not move the level
    PERFORM pg_temp.add_report('bank_account', 'acct' || n, 'src_' || n || '_1');
    expected := CASE WHEN n >= 10 THEN 'CRITICAL' WHEN n >= 5 THEN 'HIGH'
                     WHEN n >= 3 THEN 'MEDIUM' ELSE 'LOW' END;
    SELECT * INTO got FROM public.get_identifier_trust('bank_account', 'acct' || n);
    PERFORM pg_temp.check(
      format('%s sources (+1 repeat) -> %s reports, %s sources, %s', n, n + 1, n, expected),
      got.total_reports = n + 1 AND got.distinct_sources = n AND got.heat_level = expected);
  END LOOP;
END $$;

-- (3) only ACTIVE reports count
SELECT pg_temp.add_report('phone', '60110000003', 'src_p' || i)
  FROM generate_series(1, 2) i;
SELECT pg_temp.add_report('phone', '60110000003', 'src_q' || i, s)
  FROM generate_series(1, 4) i, unnest(ARRAY['pending', 'under_review', 'removed']) s;
SELECT pg_temp.check('pending / under_review / removed reports excluded -> 2 reports, 2 sources, LOW',
  t.total_reports = 2 AND t.distinct_sources = 2 AND t.heat_level = 'LOW')
FROM public.get_identifier_trust('phone', '60110000003') t;

-- (4) legacy rows (no report_sources): reporter_hash, else the report id
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL, 'active', 'rh_legacy');
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL, 'active', 'rh_legacy');
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL);
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL);
SELECT pg_temp.check('legacy: 2 same reporter_hash + 2 with none -> 3 sources, MEDIUM',
  t.total_reports = 4 AND t.distinct_sources = 3 AND t.heat_level = 'MEDIUM')
FROM public.get_identifier_trust('email', 'legacy@x.test') t;
-- a new report carrying a forged reporter_hash still counts by its source_hash
SELECT pg_temp.add_report('email', 'legacy@x.test', 'src_new', 'active', 'rh_legacy');
SELECT pg_temp.check('report_sources wins over reporter_hash -> 4 sources',
  (SELECT distinct_sources FROM public.get_identifier_trust('email', 'legacy@x.test')) = 4);
-- forged fingerprints from ONE source do not mint sources
SELECT pg_temp.add_report('email', 'forged@x.test', 'src_one', 'active', 'rh_fake_' || i)
  FROM generate_series(1, 6) i;
SELECT pg_temp.check('6 forged fingerprints from one source -> 1 source',
  (SELECT distinct_sources FROM public.get_identifier_trust('email', 'forged@x.test')) = 1);

-- (5) evidence, moderator-verified, disputed are separate counts
SELECT pg_temp.add_report('phone', '60110000005', 'src_e1', 'active', NULL,
  'https://x.test/e.png', FALSE, FALSE, '2026-01-01T00:00:00Z');
SELECT pg_temp.add_report('phone', '60110000005', 'src_e2', 'active', NULL,
  NULL, TRUE, FALSE, '2026-02-01T00:00:00Z');
SELECT pg_temp.add_report('phone', '60110000005', 'src_e3', 'active', NULL,
  NULL, FALSE, TRUE, '2026-03-01T00:00:00Z');
SELECT pg_temp.check('evidence 1, moderator-verified 1, disputed 1, first/last dates',
  t.evidence_reports = 1 AND t.moderator_verified_reports = 1 AND t.disputed_reports = 1
  AND t.first_reported = '2026-01-01T00:00:00Z' AND t.last_reported = '2026-03-01T00:00:00Z')
FROM public.get_identifier_trust('phone', '60110000005') t;

-- (6) exact type + value only; one report listing the identifier twice counts once
DO $$
DECLARE v UUID;
BEGIN
  v := pg_temp.add_report('phone', '60110000006', 'src_dup');
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  VALUES (v, 'phone', '+60110000006', '60110000006');
END $$;
SELECT pg_temp.check('duplicate data point in one report -> 1 report',
  (SELECT total_reports FROM public.get_identifier_trust('phone', '60110000006')) = 1);
SELECT pg_temp.check('other type with the same value -> 0 reports',
  (SELECT total_reports FROM public.get_identifier_trust('whatsapp', '60110000006')) = 0);
SELECT pg_temp.check('unknown identifier -> one row, zeros, LOW, NULL dates',
  t.total_reports = 0 AND t.distinct_sources = 0 AND t.heat_level = 'LOW'
  AND t.first_reported IS NULL)
FROM public.get_identifier_trust('phone', '60999999999') t;

-- (7) the function returns counts only, never hashes
SELECT pg_temp.check('function output columns are counts/dates/level only',
  (SELECT array_agg(a ORDER BY a)
     FROM unnest((SELECT proargnames FROM pg_proc
                   WHERE oid = 'public.get_identifier_trust(text, text)'::regprocedure)) a
    WHERE a NOT LIKE 'p\_%')
  = ARRAY['disputed_reports', 'distinct_sources', 'evidence_reports', 'first_reported',
          'heat_level', 'last_reported', 'moderator_verified_reports', 'total_reports']);
SELECT pg_temp.check('function is SECURITY DEFINER with an empty search_path',
  p.prosecdef AND p.proconfig = ARRAY['search_path=""'])
FROM pg_proc p WHERE p.oid = 'public.get_identifier_trust(text, text)'::regprocedure;

-- ---------------------------------------------------------------------------
-- 5. Who can touch what (after 011, before 012)
-- ---------------------------------------------------------------------------
SET ROLE anon;
DO $$
DECLARE n INTEGER;
BEGIN
  BEGIN
    PERFORM 1 FROM public.report_sources LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can read report_sources';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anon cannot read report_sources';
  END;
  BEGIN
    INSERT INTO public.report_sources (report_id, source_hash)
    SELECT id, 'forged' FROM public.reports LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can write report_sources';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anon cannot write report_sources';
  END;
  SELECT distinct_sources INTO n FROM public.get_identifier_trust('phone', '60110000001');
  PERFORM pg_temp.check('anon can execute get_identifier_trust', n = 1);
  SELECT COUNT(*) INTO n FROM public.reports;
  PERFORM pg_temp.check('anon can SELECT active reports', n > 0);
  PERFORM pg_temp.check('anon sees no non-active reports (RLS)',
    NOT EXISTS (SELECT 1 FROM public.reports WHERE status <> 'active'));
END $$;
RESET ROLE;

SET ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.report_sources LIMIT 1;
    RAISE EXCEPTION 'FAIL: authenticated can read report_sources';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: authenticated cannot read report_sources';
  END;
END $$;
RESET ROLE;

-- ---------------------------------------------------------------------------
-- 6. Apply 012 twice, then the anon key cannot write reports
-- ---------------------------------------------------------------------------
\ir ../migrations/012_lock_report_writes.sql
\ir ../migrations/012_lock_report_writes.sql

-- 012's STEP 0 query (copied from the file's header) parses and runs
SELECT 'policy' AS kind, tablename AS table_name, policyname AS name,
       array_to_string(roles, ',') AS roles_or_grantee, cmd AS privilege,
       qual AS using_expr, with_check AS check_expr
  FROM pg_policies
 WHERE schemaname = 'public' AND tablename IN ('reports', 'data_points')
UNION ALL
SELECT 'grant', table_name::TEXT, NULL, grantee::TEXT,
       privilege_type::TEXT, NULL, NULL
  FROM information_schema.role_table_grants
 WHERE table_schema = 'public' AND table_name IN ('reports', 'data_points')
ORDER BY 1, 2, 4, 5;

SELECT pg_temp.check('012 AFTER query: false, false, false, true, true',
  NOT has_table_privilege('anon', 'public.reports', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.reports', 'UPDATE')
  AND NOT has_table_privilege('anon', 'public.data_points', 'INSERT')
  AND has_table_privilege('anon', 'public.reports', 'SELECT')
  AND has_table_privilege('anon', 'public.data_points', 'SELECT'));
SELECT pg_temp.check('012 left authenticated grants alone',
  has_table_privilege('authenticated', 'public.reports', 'INSERT')
  AND has_table_privilege('authenticated', 'public.reports', 'UPDATE'));

SET ROLE anon;
DO $$
DECLARE n INTEGER;
BEGIN
  BEGIN
    INSERT INTO public.reports (scam_type, status, is_verified) VALUES ('other', 'active', TRUE);
    RAISE EXCEPTION 'FAIL: anon can still insert reports';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot INSERT into reports';
  END;
  BEGIN
    INSERT INTO public.data_points (report_id, type, value, normalized_value)
    SELECT id, 'phone', '1', '1' FROM public.reports LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can still insert data_points';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot INSERT into data_points';
  END;
  BEGIN
    UPDATE public.reports SET is_verified = TRUE;
    RAISE EXCEPTION 'FAIL: anon can still update reports';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot UPDATE reports';
  END;
  SELECT COUNT(*) INTO n FROM public.reports;
  PERFORM pg_temp.check('after 012 anon can still SELECT active reports', n > 0);
  SELECT COUNT(*) INTO n FROM public.data_points;
  PERFORM pg_temp.check('after 012 anon can still SELECT data_points', n > 0);
  SELECT distinct_sources INTO n FROM public.get_identifier_trust('bank_account', 'acct10');
  PERFORM pg_temp.check('after 012 anon can still execute get_identifier_trust', n = 10);
END $$;
RESET ROLE;

-- The new server path (service role) still writes everything
SET ROLE service_role;
DO $$
DECLARE v UUID;
BEGIN
  INSERT INTO public.reports (scam_type, status, is_verified)
  VALUES ('other', 'active', FALSE) RETURNING id INTO v;
  INSERT INTO public.report_sources (report_id, source_hash, template_hash)
  VALUES (v, 'src_service', 'tmpl');
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  VALUES (v, 'phone', '0110000009', '60110000009');
  INSERT INTO public.audit_logs (action, ip_hash, metadata)
  VALUES ('submit', 'src_service', '{}'::jsonb);
  PERFORM pg_temp.check('service_role writes report + report_sources + data point + audit log',
    (SELECT COUNT(*) FROM public.report_sources WHERE source_hash = 'src_service') = 1);
  PERFORM pg_temp.check('service_role reads template history',
    (SELECT COUNT(*) FROM public.report_sources
      WHERE template_hash = 'tmpl' AND created_at > NOW() - INTERVAL '1 hour') = 1);
END $$;
RESET ROLE;

-- Deleting a report removes its report_sources row
DO $$
DECLARE v UUID;
BEGIN
  SELECT report_id INTO v FROM public.report_sources WHERE source_hash = 'src_service';
  DELETE FROM public.reports WHERE id = v;
  PERFORM pg_temp.check('report delete cascades to report_sources',
    NOT EXISTS (SELECT 1 FROM public.report_sources WHERE report_id = v));
END $$;

-- ---------------------------------------------------------------------------
-- 7. optional_reset_auto_verified.sql
-- ---------------------------------------------------------------------------
UPDATE public.reports SET is_verified = FALSE;
CREATE TEMP TABLE reset_case (label TEXT, report_id UUID);
INSERT INTO reset_case VALUES
  ('moderator_metadata', pg_temp.add_report('phone', '60120000001', 'src_r1', 'active', NULL, NULL, TRUE)),
  ('auto_with_evidence', pg_temp.add_report('phone', '60120000002', 'src_r2', 'active', NULL, 'https://x.test/a.png', TRUE)),
  ('auto_no_evidence',   pg_temp.add_report('phone', '60120000003', 'src_r3', 'active', NULL, NULL, TRUE));
INSERT INTO public.audit_logs (action, metadata)
SELECT 'admin_verify', jsonb_build_object('report_id', report_id, 'verified', TRUE)
  FROM reset_case WHERE label = 'moderator_metadata';
-- an unverify record must not protect anything
INSERT INTO public.audit_logs (action, metadata)
SELECT 'admin_unverify', jsonb_build_object('report_id', report_id)
  FROM reset_case WHERE label = 'auto_no_evidence';

\ir ../migrations/optional_reset_auto_verified.sql

SELECT pg_temp.check('reset keeps the moderator-verified report',
  (SELECT is_verified FROM public.reports r JOIN reset_case c ON c.report_id = r.id
    WHERE c.label = 'moderator_metadata'));
SELECT pg_temp.check('reset clears auto-verified reports, keeps their evidence',
  (SELECT bool_and(NOT r.is_verified) FROM public.reports r JOIN reset_case c ON c.report_id = r.id
    WHERE c.label LIKE 'auto_%')
  AND (SELECT evidence_url FROM public.reports r JOIN reset_case c ON c.report_id = r.id
    WHERE c.label = 'auto_with_evidence') IS NOT NULL);

-- the old dashboard shape (entity_id column), if the live table has it
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS entity_id TEXT;
INSERT INTO reset_case VALUES
  ('moderator_entity_id', pg_temp.add_report('phone', '60120000004', 'src_r4', 'active', NULL, NULL, TRUE));
INSERT INTO public.audit_logs (action, entity_id)
SELECT 'admin_verify', report_id::TEXT FROM reset_case WHERE label = 'moderator_entity_id';

\ir ../migrations/optional_reset_auto_verified.sql

SELECT pg_temp.check('reset also recognises the old entity_id shape; earlier keep still kept',
  (SELECT bool_and(r.is_verified) FROM public.reports r JOIN reset_case c ON c.report_id = r.id
    WHERE c.label IN ('moderator_entity_id', 'moderator_metadata')));

SELECT 'ALL REPORT TRUST CHECKS PASSED' AS result;
