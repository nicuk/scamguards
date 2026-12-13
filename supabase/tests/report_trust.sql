-- ============================================
-- TEST: report trust migrations (011, 013, 012, optional reset)
-- ============================================
-- 013 (most-reported list) is applied right after 011, so every
-- get_identifier_trust check below runs on 013's body; its own checks are in
-- leaderboard.sql, which the same runner executes in a fresh database.
-- Runs against a THROWAWAY plain Postgres 17 database, never Supabase:
--   bash supabase/tests/run_report_trust.sh
-- (starts postgres:17 in Docker, copies supabase/ in, writes the two files
--  under tests/generated/ from the commented RESET / UNDO blocks of
--  optional_reset_auto_verified.sql, runs this file with
--  psql -v ON_ERROR_STOP=1, removes the container).
--
-- Every check raises an exception on failure, so the run stops at the first
-- failing check; each passing check prints "NOTICE:  PASS: ...".
-- Two re-runs of 011 are EXPECTED to fail (a CHECK that still rejects
-- 'pending', and disputes pointing at missing reports): they run between
-- \set ON_ERROR_STOP off / on, and the next check reads psql's
-- :'LAST_ERROR_MESSAGE', so a re-run that does not fail fails the check.
--
-- What it stands in for:
--   - roles anon / authenticated / service_role (service_role BYPASSRLS) and
--     Supabase's default privileges (new public tables and functions granted
--     to all three), so the migrations must revoke explicitly
--   - base schema: FULL_SCHEMA.sql (001-003 consolidated) + 004..010 +
--     FIX_LINTER_WARNINGS.sql. Skipped: the 001-003 files themselves (003's
--     idx_data_points_active uses a subquery in an index predicate, which
--     Postgres rejects) and storage.* (no storage schema here, so 012's
--     evidence-bucket policy drop is NOT exercised by this test; it only
--     proves 012 applies cleanly without a storage schema).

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
\ir ../FIX_LINTER_WARNINGS.sql

-- Before 011 the repo's status CHECK rejects 'pending', which the app writes
DO $$
BEGIN
  BEGIN
    INSERT INTO public.reports (scam_type, status) VALUES ('other', 'pending');
    RAISE EXCEPTION 'FAIL: repo schema already accepts pending (test premise changed)';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: before 011 the status CHECK rejects pending';
  END;
END $$;

-- N3 fixtures: a second pure allow-list (must be replaced) and an unrelated
-- check that mentions status (must survive). The printed form of each is
-- kept, so the expectations below are about what Postgres actually prints
-- (001 and FULL_SCHEMA declare the same inline CHECK).
ALTER TABLE public.reports
  ADD CONSTRAINT reports_status_extra_list
  CHECK (status IN ('active', 'pending', 'under_review', 'removed', 'archived'));
ALTER TABLE public.reports
  ADD CONSTRAINT reports_removed_not_verified
  CHECK (status <> 'removed' OR NOT is_verified);
CREATE TEMP TABLE status_checks_before AS
SELECT conname::TEXT AS conname, pg_get_constraintdef(oid) AS def
  FROM pg_constraint
 WHERE conrelid = 'public.reports'::regclass AND contype = 'c'
   AND pg_get_constraintdef(oid) ILIKE '%status%';
SELECT conname, def FROM status_checks_before ORDER BY conname;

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
CREATE TEMP TABLE reports_before_011 AS SELECT id FROM public.reports;

-- F1 fixture: an earlier draft of 011 left a filled one-row marker table
-- report_trust_cutoff and no snapshot. The current 011 must still take the
-- snapshot.
CREATE TABLE public.report_trust_cutoff (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO public.report_trust_cutoff (id) VALUES (TRUE);

-- F3 fixture: a second trigger, under another name, that also flags
-- reports on a new dispute
CREATE TRIGGER zz_dashboard_made_dispute_flag
  AFTER INSERT ON public.disputes
  FOR EACH ROW EXECUTE FUNCTION public.update_report_disputed_status();

-- F6 fixture: another foreign key from disputes to reports, on a different
-- column; 011 must leave it alone
ALTER TABLE public.disputes
  ADD COLUMN related_report_id UUID REFERENCES public.reports(id) ON DELETE CASCADE;

-- 011's BEFORE query (copied from its header) parses and runs
CREATE TEMP TABLE triggers_before AS
SELECT c.relname AS table_name, t.tgname AS trigger_name,
       t.tgfoid::regprocedure AS function_name, t.tgenabled AS enabled,
       pg_get_triggerdef(t.oid) AS definition
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
 WHERE c.relnamespace = 'public'::regnamespace
   AND c.relname IN ('reports', 'disputes')
   AND NOT t.tgisinternal
 ORDER BY 1, 2;
SELECT pg_temp.check('011 BEFORE query lists both disputes triggers that flag reports',
  (SELECT array_agg(trigger_name::TEXT ORDER BY trigger_name) FROM triggers_before
    WHERE table_name = 'disputes' AND function_name::TEXT = 'update_report_disputed_status()')
  = ARRAY['on_dispute_created', 'zz_dashboard_made_dispute_flag']);

-- ---------------------------------------------------------------------------
-- 3. Apply 011 twice (idempotency); the snapshot does not grow
-- ---------------------------------------------------------------------------
\ir ../migrations/011_report_trust.sql
CREATE TEMP TABLE marker_first AS SELECT taken_at, report_count FROM public.report_trust_legacy_snapshot;
\ir ../migrations/011_report_trust.sql
SELECT pg_temp.check('011 applied twice', to_regclass('public.report_sources') IS NOT NULL);
SELECT pg_temp.check('re-applying 011 keeps one snapshot marker and does not move it',
  (SELECT COUNT(*) FROM public.report_trust_legacy_snapshot) = 1
  AND (SELECT (taken_at, report_count) FROM public.report_trust_legacy_snapshot)
      = (SELECT (taken_at, report_count) FROM marker_first));
SELECT pg_temp.check('legacy snapshot = exactly the reports that existed before 011, despite the old draft marker',
  (SELECT array_agg(report_id ORDER BY report_id) FROM public.report_trust_legacy)
  = (SELECT array_agg(id ORDER BY id) FROM reports_before_011)
  AND (SELECT COUNT(*) FROM reports_before_011) > 0
  AND (SELECT report_count FROM public.report_trust_legacy_snapshot) = (SELECT COUNT(*) FROM reports_before_011));
SELECT pg_temp.check('the earlier draft marker table report_trust_cutoff is gone',
  to_regclass('public.report_trust_cutoff') IS NULL);

-- reports.status (N3): pure allow-lists replaced by reports_status_allowed,
-- the unrelated check left alone
SELECT pg_temp.check('fixture: the FULL_SCHEMA / 001 status CHECK prints as a plain allow-list',
  (SELECT COUNT(*) FROM status_checks_before
    WHERE def = 'CHECK ((status = ANY (ARRAY[''active''::text, ''under_review''::text, ''removed''::text])))') = 1);
SELECT pg_temp.check('011 replaced both pure allow-lists and kept the unrelated status check',
  (SELECT array_agg(conname::TEXT ORDER BY conname) FROM pg_constraint
    WHERE conrelid = 'public.reports'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%')
  = ARRAY['reports_removed_not_verified', 'reports_status_allowed']);
SELECT pg_temp.check('the unrelated check is unchanged',
  (SELECT pg_get_constraintdef(oid) FROM pg_constraint
    WHERE conrelid = 'public.reports'::regclass AND conname = 'reports_removed_not_verified')
  = (SELECT def FROM status_checks_before WHERE conname = 'reports_removed_not_verified'));
DO $$
BEGIN
  BEGIN
    INSERT INTO public.reports (scam_type, status, is_verified) VALUES ('other', 'removed', TRUE);
    RAISE EXCEPTION 'FAIL: the unrelated status check no longer applies';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: the unrelated status check still rejects removed + verified';
  END;
END $$;
DO $$
DECLARE s TEXT;
BEGIN
  FOREACH s IN ARRAY ARRAY['active', 'pending', 'under_review', 'removed'] LOOP
    INSERT INTO public.reports (scam_type, status, description)
    VALUES ('other', s, 'status probe');
  END LOOP;
  DELETE FROM public.reports WHERE description = 'status probe';
  RAISE NOTICE 'PASS: status CHECK accepts active, pending, under_review, removed';
  BEGIN
    INSERT INTO public.reports (scam_type, status) VALUES ('other', 'bogus');
    RAISE EXCEPTION 'FAIL: status CHECK accepts bogus';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: status CHECK rejects other values';
  END;
END $$;
SELECT pg_temp.check('the status probe left no test report behind',
  NOT EXISTS (SELECT 1 FROM public.reports WHERE description LIKE '011 status probe%'));

-- F2: a CHECK that is not a plain allow-list but still rejects 'pending'
-- (the reviewer's case) makes 011 fail and name it. Run with
-- ON_ERROR_STOP off and read the error back.
ALTER TABLE public.reports
  ADD CONSTRAINT reports_status_and_type
  CHECK (status IN ('active', 'under_review', 'removed') AND scam_type IS NOT NULL) NOT VALID;
CREATE TEMP TABLE probe_reports_before AS SELECT COUNT(*) AS n FROM public.reports;
\set ON_ERROR_STOP off
\ir ../migrations/011_report_trust.sql
\set ON_ERROR_STOP on
SELECT pg_temp.check('011 fails, naming the remaining CHECK that rejects pending',
  :'LAST_ERROR_MESSAGE' LIKE '%CHECK constraint reports_status_and_type on reports still rejects status ''pending''%');
SELECT pg_temp.check('the failed probe left no test report behind and kept reports_status_allowed',
  (SELECT COUNT(*) FROM public.reports) = (SELECT n FROM probe_reports_before)
  AND EXISTS (SELECT 1 FROM pg_constraint
               WHERE conrelid = 'public.reports'::regclass AND conname = 'reports_status_allowed'));
ALTER TABLE public.reports DROP CONSTRAINT reports_status_and_type;

-- F6: disputes pointing at missing reports stop 011 with a message that
-- says how to list them (instead of a raw foreign key error)
ALTER TABLE public.disputes DROP CONSTRAINT disputes_report_id_fkey;
INSERT INTO public.disputes (report_id, reason, contact_email, disputed_info)
VALUES (gen_random_uuid(), 'orphan', 'orphan@x.test', 'orphan');
\set ON_ERROR_STOP off
\ir ../migrations/011_report_trust.sql
\set ON_ERROR_STOP on
SELECT pg_temp.check('orphaned disputes: 011 stops and says how to list them',
  :'LAST_ERROR_MESSAGE' LIKE '%1 disputes point at reports that no longer exist%'
  AND :'LAST_ERROR_MESSAGE' LIKE '%SELECT id, report_id, created_at, disputed_info FROM public.disputes d%');
UPDATE public.disputes SET report_id = NULL WHERE reason = 'orphan';
\ir ../migrations/011_report_trust.sql
SELECT pg_temp.check('after unlinking the orphan, 011 re-adds the key, validated, ON DELETE SET NULL',
  (SELECT convalidated AND confdeltype = 'n' FROM pg_constraint
    WHERE conrelid = 'public.disputes'::regclass AND conname = 'disputes_report_id_fkey'));
DELETE FROM public.disputes WHERE reason = 'orphan';

-- 013 (most-reported list) right after 011 and BEFORE 012: everything below
-- that reads get_identifier_trust reads 013's body (one source rule, in
-- report_source_keys). supabase/tests/leaderboard.sql applies 013 AFTER 012.
\ir ../migrations/013_leaderboard.sql
SELECT pg_temp.check('013 applied before 012: get_identifier_trust reads report_source_keys',
  pg_get_functiondef('public.get_identifier_trust(text, text)'::regprocedure) LIKE '%public.report_source_keys%');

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
SELECT pg_temp.check('old-path rows: legacy counts by reporter_hash, post-011 as unsourced -> 2 sources',
  (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60190000001')) = 2);

-- N2 repro: a direct writer backdates 10 reports with 10 fingerprints
-- between 011 and 012. Not in the snapshot, so they are ONE source.
SET ROLE anon;
WITH r AS (
  INSERT INTO public.reports (scam_type, status, reporter_hash, created_at)
  SELECT 'other', 'active', 'rh_backdated_' || i, TIMESTAMPTZ '2020-01-01'
    FROM generate_series(1, 10) i
  RETURNING id
)
INSERT INTO public.data_points (report_id, type, value, normalized_value)
SELECT id, 'phone', '0190000077', '60190000077' FROM r;
RESET ROLE;
SELECT pg_temp.check('10 backdated anon reports after 011 -> 10 reports, 1 source, LOW',
  g.total_reports = 10 AND g.distinct_sources = 1 AND g.heat_level = 'LOW')
FROM public.get_identifier_trust('phone', '60190000077') g;

-- ---------------------------------------------------------------------------
-- 4. get_identifier_trust
-- ---------------------------------------------------------------------------
-- Test data is written as the superuser; the write path itself is checked
-- as service_role in sections 5 and 7.
CREATE FUNCTION pg_temp.add_report(
  p_type TEXT,
  p_value TEXT,
  p_source TEXT,                       -- NULL = no report_sources row
  p_status TEXT DEFAULT 'active',
  p_reporter_hash TEXT DEFAULT NULL,
  p_evidence TEXT DEFAULT NULL,
  p_verified BOOLEAN DEFAULT FALSE,
  p_disputed BOOLEAN DEFAULT FALSE,
  p_created_at TIMESTAMPTZ DEFAULT NOW(),
  p_legacy BOOLEAN DEFAULT FALSE        -- stand in for a pre-011 report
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
  IF p_legacy THEN
    INSERT INTO public.report_trust_legacy (report_id) VALUES (v_id);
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

-- (4) no report_sources row: the reporter_hash / id fallback is for
--     members of the legacy snapshot only; created_at plays no part
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL, 'active', 'rh_legacy', p_legacy => TRUE);
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL, 'active', 'rh_legacy', p_legacy => TRUE);
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL, p_legacy => TRUE);
SELECT pg_temp.add_report('email', 'legacy@x.test', NULL, p_legacy => TRUE);
SELECT pg_temp.check('legacy: 2 same reporter_hash + 2 with none -> 3 sources, MEDIUM',
  g.total_reports = 4 AND g.distinct_sources = 3 AND g.heat_level = 'MEDIUM')
FROM public.get_identifier_trust('email', 'legacy@x.test') g;
-- a new report carrying a forged reporter_hash still counts by its source_hash
SELECT pg_temp.add_report('email', 'legacy@x.test', 'src_new', 'active', 'rh_legacy');
SELECT pg_temp.check('report_sources wins over reporter_hash -> 4 sources',
  (SELECT distinct_sources FROM public.get_identifier_trust('email', 'legacy@x.test')) = 4);
-- forged fingerprints from ONE source do not mint sources
SELECT pg_temp.add_report('email', 'forged@x.test', 'src_one', 'active', 'rh_fake_' || i)
  FROM generate_series(1, 6) i;
SELECT pg_temp.check('6 forged fingerprints from one source -> 1 source',
  (SELECT distinct_sources FROM public.get_identifier_trust('email', 'forged@x.test')) = 1);
-- not legacy, no report_sources row: the shared 'unsourced', however old
SELECT pg_temp.add_report('email', 'late@x.test', NULL, 'active', 'rh_late_' || i,
                          p_created_at => TIMESTAMPTZ '2019-06-01')
  FROM generate_series(1, 4) i;
SELECT pg_temp.add_report('email', 'late@x.test', NULL);
SELECT pg_temp.check('non-legacy: 5 unsourced reports (4 backdated fingerprints, 1 none) -> 1 source',
  g.total_reports = 5 AND g.distinct_sources = 1)
FROM public.get_identifier_trust('email', 'late@x.test') g;
SELECT pg_temp.add_report('email', 'late@x.test', 'src_late');
SELECT pg_temp.check('unsourced + one sourced report -> 2 sources',
  (SELECT distinct_sources FROM public.get_identifier_trust('email', 'late@x.test')) = 2);
-- legacy and non-legacy on one identifier
SELECT pg_temp.add_report('email', 'edge@x.test', NULL, 'active', 'rh_edge_a', p_legacy => TRUE);
SELECT pg_temp.add_report('email', 'edge@x.test', NULL, 'active', 'rh_edge_b', p_legacy => TRUE);
SELECT pg_temp.add_report('email', 'edge@x.test', NULL, 'active', 'rh_edge_c');
SELECT pg_temp.add_report('email', 'edge@x.test', NULL, 'active', 'rh_edge_d');
SELECT pg_temp.check('2 legacy fingerprints + 2 non-legacy fingerprints -> 3 sources',
  (SELECT distinct_sources FROM public.get_identifier_trust('email', 'edge@x.test')) = 3);

-- Re-applying 011 now, with many post-011 reports in place, must not add
-- them to the snapshot (independent of the clock: the marker decides)
CREATE TEMP TABLE legacy_before_rerun AS SELECT report_id FROM public.report_trust_legacy;
\ir ../migrations/011_report_trust.sql
-- re-running 011 puts its own get_identifier_trust body back; 013 again
\ir ../migrations/013_leaderboard.sql
SELECT pg_temp.check('re-applying 011 after new reports exist adds none of them to the snapshot',
  (SELECT COUNT(*) FROM public.report_trust_legacy)
    = (SELECT COUNT(*) FROM legacy_before_rerun)
  AND NOT EXISTS (SELECT report_id FROM public.report_trust_legacy
                  EXCEPT SELECT report_id FROM legacy_before_rerun));
SELECT pg_temp.check('after the re-run the backdated and late reports are still 1 source each',
  (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60190000077')) = 1
  AND (SELECT distinct_sources FROM public.get_identifier_trust('email', 'late@x.test')) = 2);

-- (5) evidence, moderator-verified, disputed are separate counts
SELECT pg_temp.add_report('phone', '60110000005', 'src_e1', 'active', NULL,
  'https://x.test/e.png', FALSE, FALSE, '2026-01-01T00:00:00Z');
SELECT pg_temp.add_report('phone', '60110000005', 'src_e2', 'active', NULL,
  NULL, TRUE, FALSE, '2026-02-01T00:00:00Z');
SELECT pg_temp.add_report('phone', '60110000005', 'src_e3', 'active', NULL,
  NULL, FALSE, TRUE, '2026-03-01T00:00:00Z');
SELECT pg_temp.check('evidence 1, moderator-verified 1, disputed 1, first/last dates',
  g.evidence_reports = 1 AND g.moderator_verified_reports = 1 AND g.disputed_reports = 1
  AND g.first_reported = '2026-01-01T00:00:00Z' AND g.last_reported = '2026-03-01T00:00:00Z')
FROM public.get_identifier_trust('phone', '60110000005') g;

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
  g.total_reports = 0 AND g.distinct_sources = 0 AND g.heat_level = 'LOW'
  AND g.first_reported IS NULL)
FROM public.get_identifier_trust('phone', '60999999999') g;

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
-- 5. submit_report (011): one transaction, service role only
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.submit(
  p_status TEXT,
  p_source TEXT,
  p_points JSONB,
  p_reporter_hash TEXT DEFAULT NULL
) RETURNS UUID LANGUAGE sql AS $$
  SELECT public.submit_report('other', 'WhatsApp', 'MY', 'test description',
    NULL, NULL, NULL, p_status, p_reporter_hash, p_source, 'tmpl_' || p_source, p_points);
$$;
GRANT EXECUTE ON FUNCTION pg_temp.submit(TEXT, TEXT, JSONB, TEXT) TO anon, authenticated, service_role;

SET ROLE service_role;
DO $$
DECLARE
  v UUID;
  n_reports BIGINT;
BEGIN
  v := pg_temp.submit('active', 'src_sr1',
    '[{"type":"phone","value":"0130000001","normalized_value":"60130000001"},
      {"type":"email","value":"a@x.test","normalized_value":"a@x.test"}]');
  PERFORM pg_temp.check('submit_report writes report (not verified), source row and both data points',
    (SELECT status = 'active' AND NOT is_verified AND NOT is_disputed FROM public.reports WHERE id = v)
    AND (SELECT source_hash = 'src_sr1' AND template_hash = 'tmpl_src_sr1'
           FROM public.report_sources WHERE report_id = v)
    AND (SELECT COUNT(*) FROM public.data_points WHERE report_id = v) = 2);
  PERFORM pg_temp.submit('active', 'src_sr2',
    '[{"type":"phone","value":"0130000001","normalized_value":"60130000001"}]');
  PERFORM pg_temp.submit('active', 'src_sr2',
    '[{"type":"phone","value":"0130000001","normalized_value":"60130000001"}]');
  PERFORM pg_temp.check('submit_report: 3 reports from 2 sources -> 2 sources',
    (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60130000001')) = 2);

  -- low credibility -> 'pending' (the status the old CHECK rejected) and not counted
  v := pg_temp.submit('pending', 'src_sr3',
    '[{"type":"phone","value":"0130000001","normalized_value":"60130000001"}]');
  PERFORM pg_temp.check('low-credibility submit lands as pending',
    (SELECT status FROM public.reports WHERE id = v) = 'pending');
  PERFORM pg_temp.check('pending submission is excluded from the counts',
    (SELECT total_reports = 3 AND distinct_sources = 2
       FROM public.get_identifier_trust('phone', '60130000001')));

  -- all or nothing: a bad data point rolls back the report and its source row
  SELECT COUNT(*) INTO n_reports FROM public.reports;
  BEGIN
    PERFORM pg_temp.submit('active', 'src_sr_bad',
      '[{"type":"phone","value":"0130000009","normalized_value":"60130000009"},
        {"type":"phone","value":"missing normalized value"}]');
    RAISE EXCEPTION 'FAIL: submit_report accepted a data point without normalized_value';
  EXCEPTION WHEN not_null_violation THEN
    NULL;
  END;
  PERFORM pg_temp.check('failed submit_report leaves no report, source row or data point',
    (SELECT COUNT(*) FROM public.reports) = n_reports
    AND NOT EXISTS (SELECT 1 FROM public.report_sources WHERE source_hash = 'src_sr_bad')
    AND NOT EXISTS (SELECT 1 FROM public.data_points WHERE normalized_value = '60130000009'));

  BEGIN
    PERFORM pg_temp.submit('removed', 'src_sr4',
      '[{"type":"phone","value":"1","normalized_value":"1"}]');
    RAISE EXCEPTION 'FAIL: submit_report accepted status removed';
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE NOTICE 'PASS: submit_report accepts only active or pending';
  END;
  BEGIN
    PERFORM pg_temp.submit('active', 'src_sr5', '[]');
    RAISE EXCEPTION 'FAIL: submit_report accepted no data points';
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE NOTICE 'PASS: submit_report needs at least one data point';
  END;
  -- N7: a blank or whitespace-only source hash is refused
  BEGIN
    PERFORM pg_temp.submit('active', E' \t ',
      '[{"type":"phone","value":"1","normalized_value":"1"}]');
    RAISE EXCEPTION 'FAIL: submit_report accepted a whitespace source hash';
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE NOTICE 'PASS: submit_report refuses a whitespace-only source hash';
  END;
  -- N7: the same (type, normalized_value) twice is stored once, first value kept
  v := pg_temp.submit('active', 'src_sr6',
    '[{"type":"phone","value":"013-000 0042","normalized_value":"60130000042"},
      {"type":"phone","value":"+60130000042","normalized_value":"60130000042"},
      {"type":"whatsapp","value":"0130000042","normalized_value":"60130000042"}]');
  PERFORM pg_temp.check('submit_report stores a repeated (type, normalized_value) once, keeping the first value',
    (SELECT array_agg(type || '=' || value ORDER BY type) FROM public.data_points WHERE report_id = v)
    = ARRAY['phone=013-000 0042', 'whatsapp=0130000042']);
END $$;
RESET ROLE;

SELECT pg_temp.check('submit_report: SECURITY INVOKER, empty search_path, EXECUTE for service_role only',
  NOT p.prosecdef AND p.proconfig = ARRAY['search_path=""']
  AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE'))
FROM pg_proc p
WHERE p.oid = 'public.submit_report(text, text, text, text, text, numeric, text, text, text, text, text, jsonb)'::regprocedure;

DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET ROLE %I', r);
    BEGIN
      PERFORM pg_temp.submit('active', 'src_' || r,
        '[{"type":"phone","value":"1","normalized_value":"1"}]');
      RAISE EXCEPTION 'FAIL: % can execute submit_report', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute submit_report', r;
    END;
    RESET ROLE;
  END LOOP;
END $$;

-- disputes (011, N1): pending records; filing never flags a report
SELECT pg_temp.check('every disputes trigger running update_report_disputed_status is gone; the function is kept',
  NOT EXISTS (SELECT 1 FROM pg_trigger
               WHERE tgrelid = 'public.disputes'::regclass
                 AND tgfoid = 'public.update_report_disputed_status()'::regprocedure)
  AND to_regprocedure('public.update_report_disputed_status()') IS NOT NULL);
SELECT pg_temp.check('disputes has the lifecycle columns (status default pending, resolved_at, resolved_by, disputed_info)',
  (SELECT array_agg(column_name::TEXT ORDER BY column_name) FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'disputes'
      AND column_name IN ('status', 'resolved_at', 'resolved_by', 'disputed_info'))
  = ARRAY['disputed_info', 'resolved_at', 'resolved_by', 'status']
  AND (SELECT column_default FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'disputes' AND column_name = 'status') LIKE '%pending%'
  AND (SELECT is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'disputes' AND column_name = 'report_id') = 'YES');
SELECT pg_temp.check('disputes.report_id key is ON DELETE SET NULL and validated; the key on another column is untouched',
  (SELECT array_agg(a.attname::TEXT || '=' || c.confdeltype::TEXT || CASE WHEN c.convalidated THEN '+v' ELSE '' END
                    ORDER BY a.attname)
     FROM pg_constraint c
     JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.conrelid = 'public.disputes'::regclass AND c.contype = 'f'
      AND c.confrelid = 'public.reports'::regclass)
  = ARRAY['related_report_id=c+v', 'report_id=n+v']);

CREATE TEMP TABLE dispute_case (label TEXT, id UUID);
GRANT ALL ON dispute_case TO service_role;
SET ROLE service_role;
DO $$
DECLARE
  n_disputed BIGINT;
  v UUID;
  n INTEGER;
BEGIN
  SELECT COUNT(*) INTO n_disputed FROM public.reports WHERE is_disputed;

  -- a raw matched insert (what the old route and trigger did) flags nothing now
  SELECT report_id INTO v FROM public.report_sources WHERE source_hash = 'src_sr1';
  INSERT INTO public.disputes (report_id, reason, contact_email, disputed_info)
  VALUES (v, 'not mine', 'owner@x.test', '0130000001');
  PERFORM pg_temp.check('a dispute insert no longer sets is_disputed',
    NOT (SELECT is_disputed FROM public.reports WHERE id = v)
    AND (SELECT COUNT(*) FROM public.reports WHERE is_disputed) = n_disputed);

  -- file_dispute: exact match -> one pending dispute per matching report
  -- (3 active + 1 pending report carry 60130000001), with the filer's hash
  n := public.file_dispute('013-000 0001', ARRAY['0130000001', '60130000001'],
                           'this is my number', 'owner@x.test', 'dsrc_1');
  PERFORM pg_temp.check('file_dispute attaches to every exact match (4) and flags none',
    n = 4
    AND (SELECT COUNT(*) FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
          WHERE s.source_hash = 'dsrc_1' AND d.status = 'pending' AND d.report_id IS NOT NULL
            AND d.disputed_info = '013-000 0001') = 4
    AND (SELECT COUNT(*) FROM public.reports WHERE is_disputed) = n_disputed);

  -- no exact match (a prefix is not a match) -> ONE unmatched dispute
  n := public.file_dispute('6013000000', ARRAY['6013000000'], 'x', 'x@x.test', 'dsrc_2');
  PERFORM pg_temp.check('a partial value matches nothing -> one unmatched dispute (report_id NULL)',
    n = 0
    AND (SELECT COUNT(*) FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
          WHERE s.source_hash = 'dsrc_2') = 1
    AND (SELECT report_id IS NULL AND disputed_info = '6013000000' FROM public.disputes d
           JOIN public.dispute_sources s ON s.dispute_id = d.id WHERE s.source_hash = 'dsrc_2'));
  -- short text: the route sends no candidates -> stored unmatched
  n := public.file_dispute('Al', '{}', 'x', 'x@x.test', 'dsrc_3');
  PERFORM pg_temp.check('no candidates -> one unmatched dispute',
    n = 0 AND (SELECT COUNT(*) FROM public.dispute_sources WHERE source_hash = 'dsrc_3') = 1);
  BEGIN
    PERFORM public.file_dispute('x', '{}', 'x', 'x@x.test', '  ');
    RAISE EXCEPTION 'FAIL: file_dispute accepted a blank source hash';
  EXCEPTION WHEN invalid_parameter_value THEN
    RAISE NOTICE 'PASS: file_dispute refuses a blank source hash';
  END;

  INSERT INTO dispute_case
  SELECT 'a', d.id FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
   WHERE s.source_hash = 'dsrc_1' AND d.report_id = v;
  n := public.file_dispute('0130000001', ARRAY['60130000001'], 'again', 'owner@x.test', 'dsrc_4');
  INSERT INTO dispute_case
  SELECT 'b', d.id FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
   WHERE s.source_hash = 'dsrc_4' AND d.report_id = v;
  INSERT INTO dispute_case
  SELECT 'unmatched', d.id FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
   WHERE s.source_hash = 'dsrc_2';
  INSERT INTO dispute_case VALUES ('report', v);
END $$;

-- admin_resolve_dispute: uphold / reject semantics
DO $$
DECLARE
  v UUID := (SELECT id FROM dispute_case WHERE label = 'report');
  d_a UUID := (SELECT id FROM dispute_case WHERE label = 'a');
  d_b UUID := (SELECT id FROM dispute_case WHERE label = 'b');
  r JSONB;
  before_trust INTEGER;
BEGIN
  SELECT disputed_reports INTO before_trust FROM public.get_identifier_trust('phone', '60130000001');
  r := public.admin_resolve_dispute(d_a, TRUE, 'mod@x.test');
  PERFORM pg_temp.check('uphold: dispute resolved by the moderator, report is_disputed = true',
    (SELECT status = 'resolved' AND resolved_by = 'mod@x.test' AND resolved_at IS NOT NULL
       FROM public.disputes WHERE id = d_a)
    AND (SELECT is_disputed FROM public.reports WHERE id = v)
    AND (r ->> 'report_is_disputed')::BOOLEAN AND r ->> 'previous_status' = 'pending');
  PERFORM pg_temp.check('get_identifier_trust counts the upheld dispute',
    (SELECT disputed_reports FROM public.get_identifier_trust('phone', '60130000001')) = before_trust + 1);
  r := public.admin_resolve_dispute(d_b, FALSE, 'mod@x.test');
  PERFORM pg_temp.check('reject while another upheld dispute remains: report stays disputed',
    (SELECT status FROM public.disputes WHERE id = d_b) = 'rejected'
    AND (SELECT is_disputed FROM public.reports WHERE id = v));
  r := public.admin_resolve_dispute(d_a, FALSE, 'mod@x.test');
  PERFORM pg_temp.check('reject the last upheld dispute: report is_disputed = false',
    (SELECT status FROM public.disputes WHERE id = d_a) = 'rejected'
    AND NOT (SELECT is_disputed FROM public.reports WHERE id = v)
    AND r ->> 'previous_status' = 'resolved');
  r := public.admin_resolve_dispute((SELECT id FROM dispute_case WHERE label = 'unmatched'), TRUE, 'mod@x.test');
  PERFORM pg_temp.check('upholding an unmatched dispute records it and touches no report',
    r ->> 'report_id' IS NULL AND r ->> 'status' = 'resolved');
  PERFORM pg_temp.check('unknown dispute id -> NULL',
    public.admin_resolve_dispute(gen_random_uuid(), TRUE, 'mod@x.test') IS NULL);
END $$;
RESET ROLE;

-- F8: one network may have at most 10 pending dispute rows from the last
-- 24 hours; past that, file_dispute stores nothing and returns -1
SET ROLE service_role;
DO $$
DECLARE
  n INTEGER;
  rows_before BIGINT;
BEGIN
  -- 4 reports carry 60130000001 (3 active, 1 pending): 4 rows per filing
  n := public.file_dispute('0130000001', ARRAY['60130000001'], 'cap', 'cap@x.test', 'dsrc_cap');
  n := public.file_dispute('0130000001', ARRAY['60130000001'], 'cap', 'cap@x.test', 'dsrc_cap');
  PERFORM pg_temp.check('fixture: 8 pending rows for one source, still under the cap',
    n > 0 AND (SELECT COUNT(*) FROM public.dispute_sources WHERE source_hash = 'dsrc_cap') = 8);
  n := public.file_dispute('0130000001', ARRAY['60130000001'], 'cap', 'cap@x.test', 'dsrc_cap');
  PERFORM pg_temp.check('a filing that crosses 10 is still stored (the cap is checked before)',
    n > 0 AND (SELECT COUNT(*) FROM public.dispute_sources WHERE source_hash = 'dsrc_cap') = 12);
  SELECT COUNT(*) INTO rows_before FROM public.disputes;
  n := public.file_dispute('0130000001', ARRAY['60130000001'], 'cap', 'cap@x.test', 'dsrc_cap');
  PERFORM pg_temp.check('at 10+ pending rows in 24h the source is capped: -1, nothing stored',
    n = -1 AND (SELECT COUNT(*) FROM public.disputes) = rows_before);
  n := public.file_dispute('nothing matches', '{}', 'cap', 'cap@x.test', 'dsrc_cap');
  PERFORM pg_temp.check('the cap also applies to unmatched disputes',
    n = -1 AND (SELECT COUNT(*) FROM public.disputes) = rows_before);
  n := public.file_dispute('nothing matches', '{}', 'other', 'o@x.test', 'dsrc_other');
  PERFORM pg_temp.check('another source is not capped', n = 0);
  -- decided disputes do not count towards the cap
  UPDATE public.disputes SET status = 'rejected'
   WHERE id IN (SELECT dispute_id FROM public.dispute_sources WHERE source_hash = 'dsrc_cap');
  n := public.file_dispute('nothing matches', '{}', 'cap', 'cap@x.test', 'dsrc_cap');
  PERFORM pg_temp.check('once its disputes are decided the source can file again', n = 0);
  -- older than 24 hours does not count either
  UPDATE public.disputes SET status = 'pending'
   WHERE id IN (SELECT dispute_id FROM public.dispute_sources WHERE source_hash = 'dsrc_cap');
  UPDATE public.dispute_sources SET created_at = NOW() - INTERVAL '25 hours' WHERE source_hash = 'dsrc_cap';
  n := public.file_dispute('nothing matches', '{}', 'cap', 'cap@x.test', 'dsrc_cap');
  PERFORM pg_temp.check('pending rows older than 24 hours do not count', n = 0);
END $$;
RESET ROLE;

-- F7: clearing a report's disputed flag also rejects its upheld disputes
SET ROLE service_role;
DO $$
DECLARE
  v UUID;
  d1 UUID;
  d2 UUID;
  r JSONB;
BEGIN
  SELECT report_id INTO v FROM public.report_sources WHERE source_hash = 'src_sr2' LIMIT 1;
  PERFORM public.file_dispute('0130000001', ARRAY['60130000001'], 'clear-1', 'c@x.test', 'dsrc_clear1');
  PERFORM public.file_dispute('0130000001', ARRAY['60130000001'], 'clear-2', 'c@x.test', 'dsrc_clear2');
  SELECT d.id INTO d1 FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
   WHERE s.source_hash = 'dsrc_clear1' AND d.report_id = v;
  SELECT d.id INTO d2 FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
   WHERE s.source_hash = 'dsrc_clear2' AND d.report_id = v;
  PERFORM public.admin_resolve_dispute(d1, TRUE, 'mod@x.test');
  PERFORM pg_temp.check('fixture: report flagged by an upheld dispute, a second one pending',
    (SELECT is_disputed FROM public.reports WHERE id = v)
    AND (SELECT status FROM public.disputes WHERE id = d2) = 'pending');
  r := public.admin_clear_disputed(v, 'mod2@x.test');
  PERFORM pg_temp.check('admin_clear_disputed: flag false, upheld dispute rejected by the moderator, pending one untouched',
    NOT (SELECT is_disputed FROM public.reports WHERE id = v)
    AND NOT (r ->> 'is_disputed')::BOOLEAN AND r ->> 'id' = v::TEXT
    AND (SELECT status = 'rejected' AND resolved_by = 'mod2@x.test' FROM public.disputes WHERE id = d1)
    AND (SELECT status FROM public.disputes WHERE id = d2) = 'pending'
    AND NOT EXISTS (SELECT 1 FROM public.disputes WHERE report_id = v AND status = 'resolved'));
  -- rejecting the pending one later cannot bring the flag back
  PERFORM public.admin_resolve_dispute(d2, FALSE, 'mod@x.test');
  PERFORM pg_temp.check('a later reject leaves the cleared flag false',
    NOT (SELECT is_disputed FROM public.reports WHERE id = v));
  PERFORM pg_temp.check('admin_clear_disputed on an unknown id -> NULL',
    public.admin_clear_disputed(gen_random_uuid(), 'mod@x.test') IS NULL);
END $$;
RESET ROLE;

-- New tables and functions: service role only
DO $$
DECLARE
  v_fn TEXT;
  v_tbl TEXT;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY[
    'public.file_dispute(text, text[], text, text, text)',
    'public.admin_resolve_dispute(uuid, boolean, text)',
    'public.admin_delete_report(uuid)',
    'public.admin_clear_disputed(uuid, text)'
  ] LOOP
    PERFORM pg_temp.check(format('%s: SECURITY INVOKER, empty search_path, service_role only', v_fn),
      (SELECT NOT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc WHERE oid = v_fn::regprocedure)
      AND has_function_privilege('service_role', v_fn, 'EXECUTE')
      AND NOT has_function_privilege('anon', v_fn, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', v_fn, 'EXECUTE'));
  END LOOP;
  FOREACH v_tbl IN ARRAY ARRAY['public.dispute_sources', 'public.report_trust_legacy',
                               'public.report_trust_legacy_snapshot', 'public.report_sources'] LOOP
    PERFORM pg_temp.check(format('%s: no privilege at all for anon / authenticated, SELECT for service_role', v_tbl),
      NOT has_table_privilege('anon', v_tbl, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      AND NOT has_table_privilege('authenticated', v_tbl, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      AND has_table_privilege('service_role', v_tbl, 'SELECT'));
  END LOOP;
END $$;

DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET ROLE %I', r);
    BEGIN
      PERFORM public.file_dispute('x', '{}', 'x', 'x@x.test', 'h');
      RAISE EXCEPTION 'FAIL: % can execute file_dispute', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute file_dispute', r;
    END;
    BEGIN
      PERFORM 1 FROM public.dispute_sources LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can read dispute_sources', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot read dispute_sources', r;
    END;
    RESET ROLE;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 6. Who can touch what (after 011, before 012)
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
  BEGIN
    PERFORM 1 FROM public.report_trust_legacy_snapshot;
    RAISE EXCEPTION 'FAIL: anon can read report_trust_legacy_snapshot';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anon cannot read or move the snapshot marker';
  END;
  BEGIN
    INSERT INTO public.report_trust_legacy (report_id) SELECT id FROM public.reports LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can add reports to the legacy snapshot';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: anon cannot add reports to the legacy snapshot';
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

-- The B1 attack, reproduced before 012: anon attaches one number to OTHER
-- people's active reports (the six acct5 reports, five separate sources)
-- with upsert_data_point, and the number goes to HIGH with no report of its
-- own.
SET ROLE anon;
SELECT public.upsert_data_point(r.id, 'phone', '0199000001', '60199000001')
  FROM public.reports r
  JOIN public.data_points dp ON dp.report_id = r.id
 WHERE dp.normalized_value = 'acct5';
RESET ROLE;
SELECT pg_temp.check('before 012: upsert_data_point attack pushes an unreported number to HIGH (premise)',
  g.distinct_sources = 5 AND g.heat_level = 'HIGH')
FROM public.get_identifier_trust('phone', '60199000001') g;

-- ---------------------------------------------------------------------------
-- 7. Apply 012 twice
-- ---------------------------------------------------------------------------
-- Stand-ins for 002/003 functions FULL_SCHEMA does not carry but the live
-- database may: created like any public function (anon can execute them),
-- so 012 has to revoke them.
CREATE FUNCTION public.cleanup_rate_limits() RETURNS VOID LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.cleanup_old_rate_limits() RETURNS VOID LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION public.daily_maintenance() RETURNS VOID LANGUAGE sql AS $$ SELECT $$;
SELECT pg_temp.check('stand-ins start out executable by anon',
  has_function_privilege('anon', 'public.daily_maintenance()', 'EXECUTE'));

\ir ../migrations/012_lock_report_writes.sql
\ir ../migrations/012_lock_report_writes.sql

-- 012's STEP 0 queries (copied from the file's header) parse and run
SELECT 'policy' AS kind, tablename AS table_name, policyname AS name,
       array_to_string(roles, ',') AS roles_or_grantee, cmd AS privilege,
       qual AS using_expr, with_check AS check_expr
  FROM pg_policies
 WHERE schemaname = 'public'
   AND tablename IN ('reports', 'data_points', 'disputes', 'rate_limits',
                     'report_submissions', 'reporter_reputation',
                     'moderation_queue')
UNION ALL
SELECT 'grant', table_name::TEXT, NULL, grantee::TEXT,
       privilege_type::TEXT, NULL, NULL
  FROM information_schema.role_table_grants
 WHERE table_schema = 'public'
   AND grantee IN ('anon', 'authenticated', 'PUBLIC')
   AND table_name IN ('reports', 'data_points', 'disputes', 'rate_limits',
                      'report_submissions', 'reporter_reputation',
                      'moderation_queue')
ORDER BY 1, 2, 4, 5;

SELECT p.oid::regprocedure AS function_signature,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_too
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public'
   AND p.prosecdef
   AND has_function_privilege('anon', p.oid, 'EXECUTE')
 ORDER BY 1::TEXT;

SELECT policyname, cmd, array_to_string(roles, ',') AS roles,
       qual, with_check
  FROM pg_policies
 WHERE schemaname = 'storage' AND tablename = 'objects'
 ORDER BY policyname;

-- 012's AFTER query
SELECT pg_temp.check('012 AFTER query: all false except anon SELECT on reports / data_points',
  NOT has_table_privilege('anon', 'public.reports', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.reports', 'UPDATE')
  AND NOT has_table_privilege('anon', 'public.data_points', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.disputes', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.rate_limits', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.reporter_reputation', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.moderation_queue', 'SELECT')
  AND NOT has_function_privilege('anon', 'public.upsert_data_point(uuid, text, text, text)', 'EXECUTE')
  AND has_table_privilege('anon', 'public.reports', 'SELECT')
  AND has_table_privilege('anon', 'public.data_points', 'SELECT'));
SELECT pg_temp.check('012 left authenticated grants on reports alone',
  has_table_privilege('authenticated', 'public.reports', 'INSERT')
  AND has_table_privilege('authenticated', 'public.reports', 'UPDATE'));

-- B1: the attack no longer works
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM public.upsert_data_point(r.id, 'phone', '0199000002', '60199000002')
       FROM public.reports r
       JOIN public.data_points dp ON dp.report_id = r.id
      WHERE dp.normalized_value = 'acct5';
    RAISE EXCEPTION 'FAIL: anon can still execute upsert_data_point';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon gets insufficient_privilege on upsert_data_point';
  END;
END $$;
RESET ROLE;
SELECT pg_temp.check('after 012 the attach-to-foreign-report attack leaves get_identifier_trust unchanged',
  g.total_reports = 0 AND g.distinct_sources = 0 AND g.heat_level = 'LOW')
FROM public.get_identifier_trust('phone', '60199000002') g;

-- B1: every write/refresh function in the list is service-role only now
DO $$
DECLARE v_fn TEXT;
BEGIN
  FOREACH v_fn IN ARRAY ARRAY[
    'public.upsert_data_point(uuid, text, text, text)',
    'public.refresh_platform_stats()',
    'public.refresh_scammer_search_stats()',
    'public.cleanup_old_submissions()',
    'public.cleanup_rate_limits()',
    'public.cleanup_old_rate_limits()',
    'public.daily_maintenance()'
  ] LOOP
    PERFORM pg_temp.check(format('%s: no EXECUTE for anon / authenticated, kept for service_role', v_fn),
      NOT has_function_privilege('anon', v_fn, 'EXECUTE')
      AND NOT has_function_privilege('authenticated', v_fn, 'EXECUTE')
      AND has_function_privilege('service_role', v_fn, 'EXECUTE'));
  END LOOP;
END $$;

-- B1: the SECURITY DEFINER functions anon can still execute are exactly the
-- kept ones (app-called, read-only, trigger functions). A new definer
-- function that anon can execute fails this until it is reviewed.
SELECT pg_temp.check('anon-executable SECURITY DEFINER functions = the reviewed keep list',
  (SELECT array_agg(p.proname::TEXT ORDER BY p.proname COLLATE "C")
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
      AND has_function_privilege('anon', p.oid, 'EXECUTE'))
  = ARRAY['auto_flag_suspicious_report', 'check_duplicate_data_point',
          'check_rate_limit', 'get_identifier_trust',
          -- (013's get_most_reported / get_scam_trends / get_leaderboard_candidates
          -- are service_role only and must never appear here)
          'get_scammer_stats',
          'increment_sponsor_click', 'search_similar',
          'update_report_disputed_status', 'update_reporter_reputation',
          'update_updated_at_column']);

SET ROLE anon;
DO $$
DECLARE
  n INTEGER;
  rl JSONB;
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
  -- S5: disputes cannot be filed (or reports flagged) straight through REST
  BEGIN
    INSERT INTO public.disputes (report_id, reason, contact_email)
    SELECT id, 'x', 'x@x.test' FROM public.reports LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can still insert disputes';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot INSERT into disputes';
  END;
  -- S1: rate_limits, report_submissions, reporter_reputation, moderation_queue
  BEGIN
    PERFORM 1 FROM public.rate_limits LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can read rate_limits';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot read rate_limits';
  END;
  BEGIN
    DELETE FROM public.rate_limits;
    RAISE EXCEPTION 'FAIL: anon can delete rate_limits';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot delete rate_limits';
  END;
  BEGIN
    INSERT INTO public.rate_limits (identifier, identifier_type, action) VALUES ('x', 'ip_hash', 'x');
    RAISE EXCEPTION 'FAIL: anon can insert rate_limits';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot insert rate_limits';
  END;
  BEGIN
    PERFORM 1 FROM public.report_submissions LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can read report_submissions';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot read report_submissions';
  END;
  BEGIN
    INSERT INTO public.report_submissions (ip_hash, normalized_value) VALUES ('x', 'x');
    RAISE EXCEPTION 'FAIL: anon can insert report_submissions';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot insert report_submissions';
  END;
  BEGIN
    PERFORM 1 FROM public.reporter_reputation LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can read reporter_reputation';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot read reporter_reputation';
  END;
  BEGIN
    PERFORM 1 FROM public.moderation_queue LIMIT 1;
    RAISE EXCEPTION 'FAIL: anon can read moderation_queue';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 anon cannot read moderation_queue';
  END;
  -- the rate limiter still works for anon: check_rate_limit is SECURITY DEFINER
  rl := public.check_rate_limit('k_submit', 'ip_hash', 'report_submit', 5, 3600);
  PERFORM pg_temp.check('after 012 anon can still call check_rate_limit (allowed, count 1)',
    (rl ->> 'allowed')::BOOLEAN AND (rl ->> 'count')::INTEGER = 1);

  SELECT COUNT(*) INTO n FROM public.reports;
  PERFORM pg_temp.check('after 012 anon can still SELECT active reports', n > 0);
  SELECT COUNT(*) INTO n FROM public.data_points;
  PERFORM pg_temp.check('after 012 anon can still SELECT data_points', n > 0);
  SELECT distinct_sources INTO n FROM public.get_identifier_trust('bank_account', 'acct10');
  PERFORM pg_temp.check('after 012 anon can still execute get_identifier_trust', n = 10);
END $$;
RESET ROLE;

SELECT pg_temp.check('check_rate_limit wrote its row (as its owner) despite the anon lock',
  (SELECT COUNT(*) FROM public.rate_limits WHERE identifier = 'k_submit') = 1);

SET ROLE authenticated;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.rate_limits LIMIT 1;
    RAISE EXCEPTION 'FAIL: authenticated can read rate_limits';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 authenticated cannot read rate_limits';
  END;
  BEGIN
    PERFORM 1 FROM public.report_submissions LIMIT 1;
    RAISE EXCEPTION 'FAIL: authenticated can read report_submissions';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: after 012 authenticated cannot read report_submissions';
  END;
END $$;
RESET ROLE;
SELECT pg_temp.check('012 left authenticated on reporter_reputation / moderation_queue alone',
  has_table_privilege('authenticated', 'public.reporter_reputation', 'SELECT')
  AND has_table_privilege('authenticated', 'public.moderation_queue', 'SELECT'));
SELECT pg_temp.check('012 dropped the public-insert / allow-all policies it names',
  NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public'
       AND policyname IN ('Allow public insert of reports', 'Allow public insert of data_points',
                          'Allow public insert of disputes', 'Allow rate limit operations',
                          'Allow all rate limit operations', 'Allow all report_submissions')));

-- The new server path (service role) still writes everything, and the
-- SECURITY DEFINER triggers still maintain reporter_reputation.
SET ROLE service_role;
DO $$
DECLARE v UUID;
BEGIN
  v := pg_temp.submit('active', 'src_service',
    '[{"type":"phone","value":"0110000009","normalized_value":"60110000009"}]',
    'rh_00000000000000000000000000000009');
  INSERT INTO public.audit_logs (action, metadata)
  VALUES ('submit', jsonb_build_object('report_id', v));
  PERFORM public.file_dispute('0110000009', ARRAY['60110000009'], 'x', 'x@x.test', 'dsrc_service');
  PERFORM pg_temp.check('after 012 service_role writes report + source + data point + audit log + dispute',
    (SELECT COUNT(*) FROM public.report_sources WHERE source_hash = 'src_service') = 1
    AND (SELECT COUNT(*) FROM public.data_points WHERE report_id = v) = 1
    AND (SELECT COUNT(*) FROM public.disputes WHERE report_id = v) = 1);
  PERFORM pg_temp.check('service_role reads template history',
    (SELECT COUNT(*) FROM public.report_sources
      WHERE template_hash = 'tmpl_src_service' AND created_at > NOW() - INTERVAL '1 hour') = 1);
  PERFORM pg_temp.check('reputation trigger still runs for a service_role insert',
    EXISTS (SELECT 1 FROM public.reporter_reputation
             WHERE reporter_hash = 'rh_00000000000000000000000000000009'));
  PERFORM public.refresh_platform_stats();
  RAISE NOTICE 'PASS: service_role can still refresh platform stats';
END $$;
RESET ROLE;

-- N6: admin_delete_report removes the report and its data points in one
-- go and keeps its disputes, unattached
UPDATE public.reports SET evidence_url = 'https://x.test/storage/v1/object/public/evidence/1-a.png'
 WHERE id = (SELECT report_id FROM public.report_sources WHERE source_hash = 'src_service');
SET ROLE service_role;
DO $$
DECLARE
  v UUID;
  r JSONB;
BEGIN
  SELECT report_id INTO v FROM public.report_sources WHERE source_hash = 'src_service';
  r := public.admin_delete_report(v);
  PERFORM pg_temp.check('admin_delete_report returns what it deleted, including evidence_url',
    r ->> 'id' = v::TEXT
    AND r ->> 'evidence_url' = 'https://x.test/storage/v1/object/public/evidence/1-a.png');
  PERFORM pg_temp.check('admin_delete_report removed the report, its data points and its source row',
    NOT EXISTS (SELECT 1 FROM public.reports WHERE id = v)
    AND NOT EXISTS (SELECT 1 FROM public.data_points WHERE report_id = v)
    AND NOT EXISTS (SELECT 1 FROM public.report_sources WHERE report_id = v));
  PERFORM pg_temp.check('its dispute is kept, unattached, with disputed_info and filer hash intact',
    (SELECT d.report_id IS NULL AND d.disputed_info = '0110000009' AND d.status = 'pending'
       FROM public.disputes d JOIN public.dispute_sources s ON s.dispute_id = d.id
      WHERE s.source_hash = 'dsrc_service'));
  PERFORM pg_temp.check('admin_delete_report on an unknown id -> NULL',
    public.admin_delete_report(v) IS NULL);
END $$;
RESET ROLE;

-- N7: a report marked disputed cannot be deleted (SG409); hiding it or
-- clearing the dispute first still works
DO $$
DECLARE
  v UUID;
  r JSONB;
BEGIN
  INSERT INTO public.reports (scam_type, status, is_disputed)
  VALUES ('macau_scam', 'active', TRUE) RETURNING id INTO v;
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  VALUES (v, 'phone', '0110000777', '60110000777');
  SET LOCAL ROLE service_role;
  BEGIN
    PERFORM public.admin_delete_report(v);
    RAISE EXCEPTION 'FAIL: a disputed report was deleted';
  EXCEPTION WHEN SQLSTATE 'SG409' THEN
    RAISE NOTICE 'PASS: admin_delete_report refuses a disputed report with SG409 (%)', SQLERRM;
  END;
  PERFORM pg_temp.check('the refused delete left the report and its data points in place',
    EXISTS (SELECT 1 FROM public.reports WHERE id = v AND is_disputed)
    AND EXISTS (SELECT 1 FROM public.data_points WHERE report_id = v));
  UPDATE public.reports SET is_disputed = FALSE WHERE id = v;
  r := public.admin_delete_report(v);
  PERFORM pg_temp.check('once the dispute is cleared the report can be deleted',
    r ->> 'id' = v::TEXT AND NOT EXISTS (SELECT 1 FROM public.reports WHERE id = v));
  RESET ROLE;
END $$;

-- A plain delete keeps disputes too (FK ON DELETE SET NULL), and removes
-- the report's report_sources and legacy rows
DO $$
DECLARE
  v_legacy UUID := (SELECT report_id FROM old_path_ids WHERE phase = 'before_011');
  v_disputed UUID := (SELECT id FROM dispute_case WHERE label = 'report');
BEGIN
  PERFORM pg_temp.check('fixture: the pre-011 report is in the snapshot',
    EXISTS (SELECT 1 FROM public.report_trust_legacy WHERE report_id = v_legacy));
  DELETE FROM public.reports WHERE id IN (v_legacy, v_disputed);
  PERFORM pg_temp.check('report delete cascades to report_trust_legacy and report_sources',
    NOT EXISTS (SELECT 1 FROM public.report_trust_legacy WHERE report_id = v_legacy)
    AND NOT EXISTS (SELECT 1 FROM public.report_sources WHERE report_id = v_disputed));
  PERFORM pg_temp.check('report delete keeps its disputes with report_id NULL',
    (SELECT COUNT(*) FROM public.disputes d JOIN dispute_case c ON c.id = d.id
      WHERE c.label IN ('a', 'b') AND d.report_id IS NULL) = 2);
END $$;

-- ---------------------------------------------------------------------------
-- 8. optional_reset_auto_verified.sql
-- ---------------------------------------------------------------------------
UPDATE public.reports SET is_verified = FALSE;
CREATE TEMP TABLE reset_case (label TEXT, report_id UUID);
INSERT INTO reset_case VALUES
  ('verified_with_evidence', pg_temp.add_report('phone', '60120000001', 'src_r1', 'active', NULL, 'https://x.test/a.png', TRUE)),
  ('verified_no_evidence',   pg_temp.add_report('phone', '60120000002', 'src_r2', 'active', NULL, NULL, TRUE)),
  ('verified_pending',       pg_temp.add_report('phone', '60120000003', 'src_r3', 'pending', NULL, NULL, TRUE)),
  ('not_verified',           pg_temp.add_report('phone', '60120000004', 'src_r4', 'active', NULL, NULL, FALSE));

-- Running the whole file is harmless: preview only
\ir ../migrations/optional_reset_auto_verified.sql
SELECT pg_temp.check('running the reset file whole changes nothing (preview only)',
  (SELECT COUNT(*) FROM public.reports WHERE is_verified) = 3
  AND to_regclass('public.reports_verified_backup') IS NULL);

-- The commented RESET block, uncommented (generated by the runner)
\ir generated/reset_apply.sql
SELECT pg_temp.check('reset clears every verified flag and keeps evidence',
  NOT EXISTS (SELECT 1 FROM public.reports WHERE is_verified)
  AND (SELECT evidence_url FROM public.reports r JOIN reset_case c ON c.report_id = r.id
        WHERE c.label = 'verified_with_evidence') IS NOT NULL);
SELECT pg_temp.check('reset backed up exactly the 3 verified ids with their old value',
  (SELECT array_agg(c.label ORDER BY c.label)
     FROM public.reports_verified_backup b JOIN reset_case c ON c.report_id = b.report_id
    WHERE b.is_verified)
  = ARRAY['verified_no_evidence', 'verified_pending', 'verified_with_evidence']
  AND (SELECT COUNT(*) FROM public.reports_verified_backup) = 3);
SELECT pg_temp.check('reset left status alone',
  (SELECT status FROM public.reports r JOIN reset_case c ON c.report_id = r.id
    WHERE c.label = 'verified_pending') = 'pending');
SELECT pg_temp.check('backup table: service role only',
  NOT has_table_privilege('anon', 'public.reports_verified_backup', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.reports_verified_backup', 'SELECT')
  AND has_table_privilege('service_role', 'public.reports_verified_backup', 'SELECT'));

-- Running the reset again changes nothing and keeps the backup
\ir generated/reset_apply.sql
SELECT pg_temp.check('reset run twice: backup unchanged',
  (SELECT COUNT(*) FROM public.reports_verified_backup) = 3);

-- The commented UNDO block puts the flags back
\ir generated/reset_undo.sql
SELECT pg_temp.check('undo restores exactly the backed-up flags',
  (SELECT array_agg(c.label ORDER BY c.label)
     FROM public.reports r JOIN reset_case c ON c.report_id = r.id
    WHERE r.is_verified)
  = ARRAY['verified_no_evidence', 'verified_pending', 'verified_with_evidence']);

SELECT 'ALL REPORT TRUST CHECKS PASSED' AS result;
