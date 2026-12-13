-- ============================================
-- TEST: most-reported list and scam trends (013)
-- ============================================
-- Runs against a THROWAWAY plain Postgres 17 database, never Supabase, in
-- its own database (run_report_trust.sh runs it after report_trust.sql):
--   bash supabase/tests/run_report_trust.sh
--
-- Order exercised here: 013 refused without 011 -> 011 -> fixtures ->
-- 012 -> 013 (first apply AFTER 012) -> 013 again. report_trust.sql applies
-- 013 BEFORE 012 and runs its whole get_identifier_trust suite on 013's body.
--
-- Every check raises an exception on failure; each passing check prints
-- "NOTICE:  PASS: ...".

\set ON_ERROR_STOP on
SET client_min_messages = notice;

-- ---------------------------------------------------------------------------
-- 0. Supabase stand-ins (same as report_trust.sql)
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

\ir ../FULL_SCHEMA.sql
\ir ../migrations/004_duplicate_detection.sql
\ir ../migrations/005_sponsors.sql
\ir ../migrations/006_rate_limit_rpc.sql
\ir ../migrations/007_sponsor_accent_color.sql
\ir ../migrations/008_site_activity.sql
\ir ../migrations/009_audience_window.sql
\ir ../migrations/010_indexnow_submissions.sql
\ir ../FIX_LINTER_WARNINGS.sql

-- ---------------------------------------------------------------------------
-- 1. 013 refuses to run without 011
-- ---------------------------------------------------------------------------
-- Run as one transaction, as the Supabase SQL editor runs a pasted file:
-- the precondition's error aborts it, so nothing from 013 is left behind.
-- (psql keeps going after an error, so its LAST_ERROR_MESSAGE is the
-- "transaction is aborted" one; the in-process runner stops at the first
-- statement and reports the precondition's own message.)
BEGIN;
\set ON_ERROR_STOP off
\ir ../migrations/013_leaderboard.sql
\set ON_ERROR_STOP on
ROLLBACK;
SELECT pg_temp.check('013 before 011: stops, and leaves none of its objects behind',
  (:'LAST_ERROR_MESSAGE' LIKE '%013: report_sources / report_trust_legacy is missing. Apply 011_report_trust.sql first.%'
   OR :'LAST_ERROR_MESSAGE' LIKE 'current transaction is aborted%')
  AND to_regprocedure('public.get_most_reported(integer, text, integer)') IS NULL
  AND to_regprocedure('public.trust_heat_level(integer)') IS NULL
  AND to_regclass('public.report_source_keys') IS NULL);


-- Pre-011 reports, so the legacy snapshot is not empty (one verified)
INSERT INTO public.reports (id, scam_type, status, reporter_hash, evidence_url, is_verified)
VALUES ('00000000-0000-0000-0000-00000000a001', 'macau_scam', 'active', 'rh_pre_1', 'https://x.test/e.png', TRUE),
       ('00000000-0000-0000-0000-00000000a002', 'macau_scam', 'active', 'rh_pre_2', NULL, FALSE),
       ('00000000-0000-0000-0000-00000000a003', 'macau_scam', 'active', 'rh_pre_3', NULL, FALSE);
INSERT INTO public.data_points (report_id, type, value, normalized_value)
SELECT id, 'phone', '0120000034', '60120000034' FROM public.reports;

\ir ../migrations/011_report_trust.sql

-- ---------------------------------------------------------------------------
-- 2. Fixtures (written as the superuser, before 013)
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.add(
  p_type TEXT,
  p_value TEXT,
  p_source TEXT,                       -- NULL = no report_sources row
  p_status TEXT DEFAULT 'active',
  p_evidence BOOLEAN DEFAULT FALSE,
  p_verified BOOLEAN DEFAULT FALSE,
  p_disputed BOOLEAN DEFAULT FALSE,
  p_age INTERVAL DEFAULT INTERVAL '1 hour',
  p_scam_type TEXT DEFAULT 'macau_scam',
  p_platform TEXT DEFAULT NULL,
  p_amount NUMERIC DEFAULT NULL,
  p_currency TEXT DEFAULT 'MYR',
  p_legacy BOOLEAN DEFAULT FALSE,
  p_reporter_hash TEXT DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.reports
    (scam_type, status, reporter_hash, evidence_url, is_verified, is_disputed,
     created_at, platform, amount_lost, currency)
  VALUES
    (p_scam_type, p_status, p_reporter_hash,
     CASE WHEN p_evidence THEN 'https://x.test/e.png' END,
     p_verified, p_disputed, NOW() - p_age, p_platform, p_amount, p_currency)
  RETURNING id INTO v_id;
  IF p_type IS NOT NULL THEN
    INSERT INTO public.data_points (report_id, type, value, normalized_value)
    VALUES (v_id, p_type, p_value, p_value);
  END IF;
  IF p_source IS NOT NULL THEN
    INSERT INTO public.report_sources (report_id, source_hash, template_hash)
    VALUES (v_id, p_source, NULL);
  END IF;
  IF p_legacy THEN
    INSERT INTO public.report_trust_legacy (report_id) VALUES (v_id);
  END IF;
  RETURN v_id;
END $$;

-- A: 2 separate sources, both verified with evidence -> not listed (2 vs 3)
SELECT pg_temp.add('phone', '60120000002', 'a_' || i, p_evidence => TRUE, p_verified => TRUE) FROM generate_series(1, 2) i;
-- B: 3 sources, one with evidence, none verified -> NOT listed (evidence
--    alone no longer qualifies); a moderator candidate
SELECT pg_temp.add('phone', '60120000003', 'b_' || i, p_evidence => i = 1) FROM generate_series(1, 3) i;
-- C: 3 sources, no evidence, none moderator-verified -> not listed; candidate
SELECT pg_temp.add('phone', '60120000004', 'c_' || i) FROM generate_series(1, 3) i;
-- D: 3 sources, one moderator-verified, no evidence -> listed
SELECT pg_temp.add('phone', '60120000005', 'd_' || i, p_verified => i = 2) FROM generate_series(1, 3) i;
-- E: 4 sources, verified, one report has an upheld dispute -> not listed
SELECT pg_temp.add('phone', '60120000006', 'e_' || i, p_evidence => TRUE, p_verified => i = 1, p_disputed => i = 4) FROM generate_series(1, 4) i;
-- E2: qualifies in the last 30 days, but an older report (40 days) has an
--     upheld dispute -> not listed in any window
SELECT pg_temp.add('phone', '60120000016', 'e2_' || i, p_verified => i = 1, p_age => INTERVAL '2 days') FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000016', 'e2_old', p_disputed => TRUE, p_age => INTERVAL '40 days');
-- F: 3 verified-backed sources and a PENDING dispute on each report -> listed
SELECT pg_temp.add('phone', '60120000007', 'f_' || i, p_verified => i = 1) FROM generate_series(1, 3) i;
INSERT INTO public.disputes (report_id, reason, contact_email, disputed_info, status)
SELECT dp.report_id, 'not me', 'f@x.test', '60120000007', 'pending'
  FROM public.data_points dp WHERE dp.normalized_value = '60120000007';
-- G: types that never appear, however strong (5 sources, evidence, verified)
SELECT pg_temp.add(t, v, 'g_' || t || '_' || i, p_evidence => TRUE, p_verified => TRUE)
  FROM generate_series(1, 5) i,
       (VALUES ('whatsapp', '60120000008'), ('name', 'ali bin abu'), ('company', 'abc sdn bhd'),
               ('telegram', '@g_handle'), ('ewallet', '60120000018'), ('social_media', 'fb.com/g'),
               ('website', 'g.test'), ('crypto_wallet', '0xg')) AS x(t, v);
-- H: only active reports count: 2 active sources + pending / under_review /
--    removed ones from 6 more sources, all verified -> not listed
SELECT pg_temp.add('phone', '60120000009', 'h_' || i, p_verified => TRUE) FROM generate_series(1, 2) i;
SELECT pg_temp.add('phone', '60120000009', 'h_' || s || i, s, p_verified => TRUE)
  FROM generate_series(1, 2) i, unnest(ARRAY['pending', 'under_review', 'removed']) s;
-- H2: 3 active sources; the only verified report is pending -> not listed;
--     a candidate
SELECT pg_temp.add('phone', '60120000010', 'h2_' || i) FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000010', 'h2_p', 'pending', p_verified => TRUE);
-- I: windows
--   I1: 3 sources 10 days ago, one verified -> all time, 30; not 7
SELECT pg_temp.add('phone', '60120000011', 'i1_' || i, p_verified => i = 1, p_age => INTERVAL '10 days') FROM generate_series(1, 3) i;
--   I2: 3 sources 40 days ago, one verified -> all time only
SELECT pg_temp.add('phone', '60120000012', 'i2_' || i, p_verified => i = 1, p_age => INTERVAL '40 days') FROM generate_series(1, 3) i;
--   I3: 2 sources 3 days ago + 1 source 20 days ago (verified, the old one)
--       -> 30 days yes; 7 days no
SELECT pg_temp.add('phone', '60120000013', 'i3_' || i, p_age => INTERVAL '3 days') FROM generate_series(1, 2) i;
SELECT pg_temp.add('phone', '60120000013', 'i3_old', p_verified => TRUE, p_age => INTERVAL '20 days');
--   I4: 3 sources in the last 7 days; the only verified report is 100 days
--       old -> all time yes, 7 / 30 days no
SELECT pg_temp.add('phone', '60120000014', 'i4_' || i, p_age => INTERVAL '1 day') FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000014', 'i4_old', p_verified => TRUE, p_age => INTERVAL '100 days');
-- K: ordering. K1 6 sources / 1 evidence; K2 6 / 2 recent; K3 6 / 2 older
SELECT pg_temp.add('phone', '60120000021', 'k1_' || i, p_evidence => i = 1, p_verified => i = 6, p_age => INTERVAL '1 hour') FROM generate_series(1, 6) i;
SELECT pg_temp.add('phone', '60120000022', 'k2_' || i, p_evidence => i <= 2, p_verified => i = 6, p_age => INTERVAL '2 hours') FROM generate_series(1, 6) i;
SELECT pg_temp.add('phone', '60120000023', 'k3_' || i, p_evidence => i <= 2, p_verified => i = 6, p_age => INTERVAL '3 days') FROM generate_series(1, 6) i;
-- L: five reports from ONE source, all verified -> never listed
SELECT pg_temp.add('phone', '60120000030', 'l_one', p_evidence => TRUE, p_verified => TRUE) FROM generate_series(1, 5) i;
-- M: 'unsourced' (not legacy, no report_sources row) counts for nothing here
--   M1: 6 unsourced reports with 6 fingerprints, verified -> not listed
SELECT pg_temp.add('phone', '60120000031', NULL, p_verified => TRUE, p_reporter_hash => 'rh_m1_' || i) FROM generate_series(1, 6) i;
--   M2: 4 unsourced + 1 sourced -> not listed
SELECT pg_temp.add('phone', '60120000032', NULL, p_verified => TRUE) FROM generate_series(1, 4) i;
SELECT pg_temp.add('phone', '60120000032', 'm2_1');
--   M3: 4 unsourced (verified) + 2 sourced -> 2 sources -> not listed
SELECT pg_temp.add('phone', '60120000033', NULL, p_verified => TRUE) FROM generate_series(1, 4) i;
SELECT pg_temp.add('phone', '60120000033', 'm3_' || i) FROM generate_series(1, 2) i;
--   M4 (the reviewer's case): 2 real sources + 1 unsourced verified report
--       -> not listed, and not a candidate (2 sources)
SELECT pg_temp.add('phone', '60120000037', 'm4_' || i) FROM generate_series(1, 2) i;
SELECT pg_temp.add('phone', '60120000037', NULL, p_verified => TRUE, p_evidence => TRUE);
--   M5: 3 real sources + 1 unsourced verified report -> not listed (its
--       verification does not count); a candidate
SELECT pg_temp.add('phone', '60120000038', 'm5_' || i) FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000038', NULL, p_verified => TRUE);
-- N: '60120000034' = the 3 pre-011 legacy reports (3 fingerprints, one
--    verified) -> listed
-- O: formats. Invalid values never listed; valid account / email listed
SELECT pg_temp.add(t, v, 'o_' || t || v || i, p_verified => i = 1)
  FROM generate_series(1, 3) i,
       (VALUES ('phone', '6012'), ('phone', '0120000040'), ('bank_account', '12345'),
               ('email', 'not-an-email'), ('bank_account', '1234567890'),
               ('email', 'seller@x.test'),
               ('email', '</script><script>alert(1)</script>@x.co'),
               ('email', 'Upper@x.test'), ('email', '"q"@x.test'),
               ('email', 'a b@x.test')) AS x(t, v);
-- T: most common scam type; a free-text scam type comes back as 'other'
SELECT pg_temp.add('phone', '60120000035', 't_' || i, p_verified => i = 1,
                   p_scam_type => CASE WHEN i <= 2 THEN 'love_scam' ELSE 'job_scam' END)
  FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000036', 't2_' || i, p_verified => i = 1,
                   p_scam_type => 'Call 0123 for refund') FROM generate_series(1, 3) i;
-- U: dispute lifecycle (section 5b): 4 sources, report 1 verified
SELECT pg_temp.add('phone', '60120000039', 'u_' || i, p_verified => i = 1) FROM generate_series(1, 4) i;
-- get_identifier_trust for every identifier (plus one nobody reported), as
-- 011 computes it
CREATE TEMP TABLE trust_before_013 AS
SELECT ids.type, ids.normalized_value, t.*
  FROM (SELECT DISTINCT type, normalized_value FROM public.data_points
        UNION SELECT 'phone', '60129999999') ids
  CROSS JOIN LATERAL public.get_identifier_trust(ids.type, ids.normalized_value) t;
SELECT pg_temp.check('fixture: snapshot covers every identifier',
  (SELECT COUNT(*) FROM trust_before_013) = 45);

-- ---------------------------------------------------------------------------
-- 3. 012, then 013 (first apply AFTER 012), then 013 again
-- ---------------------------------------------------------------------------
\ir ../migrations/012_lock_report_writes.sql
SELECT pg_temp.check('012 applies before 013 exists',
  to_regprocedure('public.get_most_reported(integer, text, integer)') IS NULL
  AND NOT has_table_privilege('anon', 'public.reports', 'INSERT'));
\ir ../migrations/013_leaderboard.sql
\ir ../migrations/013_leaderboard.sql
SELECT pg_temp.check('013 applied twice: one of each object',
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('get_most_reported', 'get_scam_trends', 'get_identifier_trust',
                        'get_leaderboard_candidates', 'leaderboard_bar',
                        'leaderboard_identifier_counts',
                        'trust_heat_level', 'public_scam_type', 'public_platform')) = 9
  AND to_regclass('public.report_source_keys') IS NOT NULL);
SELECT pg_temp.check('get_identifier_trust now reads report_source_keys and trust_heat_level',
  pg_get_functiondef('public.get_identifier_trust(text, text)'::regprocedure) LIKE '%public.report_source_keys%'
  AND pg_get_functiondef('public.get_identifier_trust(text, text)'::regprocedure) LIKE '%public.trust_heat_level%'
  AND pg_get_functiondef('public.get_identifier_trust(text, text)'::regprocedure) NOT LIKE '%unsourced%');
SELECT pg_temp.check('the source rule is written once: only report_source_keys says unsourced',
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosrc LIKE '%''unsourced''%') = 0
  AND pg_get_viewdef('public.report_source_keys'::regclass) LIKE '%unsourced%');
SELECT pg_temp.check('the bar is written once: only leaderboard_bar holds min_sources',
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosrc ~ '[0-9]+ AS min_sources') = 1
  AND (SELECT min_sources = 3 AND min_verified_reports = 1 FROM public.leaderboard_bar()));

-- ---------------------------------------------------------------------------
-- 4. get_identifier_trust: same results as 011 for every identifier
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE trust_after_013 AS
SELECT ids.type, ids.normalized_value, t.*
  FROM (SELECT type, normalized_value FROM trust_before_013) ids
  CROSS JOIN LATERAL public.get_identifier_trust(ids.type, ids.normalized_value) t;
SELECT pg_temp.check('get_identifier_trust after 013 = 011 for every identifier (all columns)',
  NOT EXISTS (SELECT * FROM trust_before_013 EXCEPT SELECT * FROM trust_after_013)
  AND NOT EXISTS (SELECT * FROM trust_after_013 EXCEPT SELECT * FROM trust_before_013)
  AND (SELECT COUNT(*) FROM trust_after_013) = (SELECT COUNT(*) FROM trust_before_013));
SELECT pg_temp.check('trust_heat_level: 0/2 LOW, 3/4 MEDIUM, 5/9 HIGH, 10 CRITICAL',
  (SELECT array_agg(public.trust_heat_level(n) ORDER BY n) FROM unnest(ARRAY[0, 2, 3, 4, 5, 9, 10, 250]) n)
  = ARRAY['LOW', 'LOW', 'MEDIUM', 'MEDIUM', 'HIGH', 'HIGH', 'CRITICAL', 'CRITICAL']);

-- ---------------------------------------------------------------------------
-- 5. get_most_reported: the bar
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.listed(p_value TEXT, p_days INTEGER DEFAULT NULL, p_type TEXT DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM public.get_most_reported(p_days, p_type, 100) m
                  WHERE m.normalized_value = p_value);
$$;
CREATE FUNCTION pg_temp.candidate(p_value TEXT)
RETURNS BOOLEAN LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM public.get_leaderboard_candidates(100) c
                  WHERE c.normalized_value = p_value);
$$;

SELECT pg_temp.check('bar: 2 separate sources, verified -> not listed', NOT pg_temp.listed('60120000002'));
SELECT pg_temp.check('bar: 3 separate sources with evidence but no moderator check -> not listed',
  NOT pg_temp.listed('60120000003'));
SELECT pg_temp.check('bar: 3 sources, nothing backed -> not listed', NOT pg_temp.listed('60120000004'));
SELECT pg_temp.check('bar: 3 sources, one moderator-verified -> listed', pg_temp.listed('60120000005'));
SELECT pg_temp.check('bar: an upheld dispute on one report removes the entry', NOT pg_temp.listed('60120000006'));
SELECT pg_temp.check('bar: an upheld dispute outside the window removes it from every window',
  NOT pg_temp.listed('60120000016') AND NOT pg_temp.listed('60120000016', 30)
  AND NOT pg_temp.listed('60120000016', 7)
  AND (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60120000016')) = 4);
SELECT pg_temp.check('bar: pending disputes do not remove the entry',
  pg_temp.listed('60120000007')
  AND (SELECT COUNT(*) FROM public.disputes WHERE disputed_info = '60120000007' AND status = 'pending') = 3);
SELECT pg_temp.check('excluded types never appear, in any window or type filter',
  NOT EXISTS (
    SELECT 1 FROM unnest(ARRAY[NULL, 7, 30]::INTEGER[]) d,
                  unnest(ARRAY[NULL, 'phone', 'email', 'bank_account', 'whatsapp', 'name', 'company']) t,
                  LATERAL public.get_most_reported(d, t, 100) m
     WHERE m.type NOT IN ('phone', 'email', 'bank_account')
        OR m.normalized_value IN ('ali bin abu', 'abc sdn bhd', '@g_handle', 'fb.com/g', 'g.test', '0xg')
        OR (m.normalized_value IN ('60120000008', '60120000018')))
  AND NOT EXISTS (SELECT 1 FROM public.get_most_reported(NULL, 'whatsapp', 100))
  AND NOT EXISTS (SELECT 1 FROM public.get_most_reported(NULL, 'name', 100)));
SELECT pg_temp.check('pending / under_review / removed reports never count',
  NOT pg_temp.listed('60120000009') AND NOT pg_temp.listed('60120000010'));
SELECT pg_temp.check('five reports from one source never qualify', NOT pg_temp.listed('60120000030'));
SELECT pg_temp.check('unsourced reports count for nothing: no source, no verification',
  NOT pg_temp.listed('60120000031') AND NOT pg_temp.listed('60120000032')
  AND NOT pg_temp.listed('60120000033')
  AND (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60120000031')) = 1
  AND (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60120000033')) = 3);
SELECT pg_temp.check('reviewer case: 2 real sources + 1 unsourced verified report -> not listed',
  NOT pg_temp.listed('60120000037')
  AND (SELECT distinct_sources = 3 AND moderator_verified_reports = 1
         FROM public.get_identifier_trust('phone', '60120000037')));
SELECT pg_temp.check('3 real sources + 1 unsourced verified report -> not listed (that verification does not count)',
  NOT pg_temp.listed('60120000038'));
SELECT pg_temp.check('legacy reports count by fingerprint -> listed',
  (SELECT distinct_sources FROM public.get_most_reported() WHERE normalized_value = '60120000034') = 3);
SELECT pg_temp.check('values a /check page would 404 on are never listed; valid account and email are',
  NOT pg_temp.listed('6012') AND NOT pg_temp.listed('0120000040') AND NOT pg_temp.listed('12345')
  AND NOT pg_temp.listed('not-an-email')
  AND pg_temp.listed('1234567890') AND pg_temp.listed('seller@x.test'));
SELECT pg_temp.check('emails with markup, quotes, spaces or upper case are never listed or candidates',
  NOT EXISTS (SELECT 1 FROM public.get_most_reported(NULL, 'email', 100)
               WHERE normalized_value <> 'seller@x.test')
  AND NOT EXISTS (SELECT 1 FROM public.leaderboard_identifier_counts(NULL)
                   WHERE normalized_value ~ '[<>"[:space:]A-Z]')
  AND (SELECT COUNT(*) FROM public.get_identifier_trust('email', '</script><script>alert(1)</script>@x.co')
        WHERE total_reports = 3) = 1);
SELECT pg_temp.check('type filter: bank_account / email return only that type',
  (SELECT array_agg(DISTINCT type) FROM public.get_most_reported(NULL, 'bank_account', 100)) = ARRAY['bank_account']
  AND (SELECT array_agg(normalized_value) FROM public.get_most_reported(NULL, 'email', 100)) = ARRAY['seller@x.test']);
SELECT pg_temp.check('most common scam type; free text comes back as other',
  (SELECT top_scam_type FROM public.get_most_reported() WHERE normalized_value = '60120000035') = 'love_scam'
  AND (SELECT top_scam_type FROM public.get_most_reported() WHERE normalized_value = '60120000036') = 'other');

-- windows
SELECT pg_temp.check('window: 10 days old -> all time and 30; not 7',
  pg_temp.listed('60120000011') AND pg_temp.listed('60120000011', 30)
  AND NOT pg_temp.listed('60120000011', 7));
SELECT pg_temp.check('window: 40 days old -> all time only',
  pg_temp.listed('60120000012')
  AND NOT pg_temp.listed('60120000012', 30) AND NOT pg_temp.listed('60120000012', 7));
SELECT pg_temp.check('window: sources are counted inside the window only (3 in 30 days, 2 in 7)',
  (SELECT distinct_sources = 3 AND total_reports = 3 AND moderator_verified_reports = 1
     FROM public.get_most_reported(30) WHERE normalized_value = '60120000013')
  AND NOT pg_temp.listed('60120000013', 7));
SELECT pg_temp.check('window: a verification outside the window does not back a recent entry',
  pg_temp.listed('60120000014') AND NOT pg_temp.listed('60120000014', 7)
  AND NOT pg_temp.listed('60120000014', 30));
SELECT pg_temp.check('window: first/last reported are from counted reports only',
  (SELECT first_reported > NOW() - INTERVAL '30 days'
     FROM public.get_most_reported(30) WHERE normalized_value = '60120000013')
  AND (SELECT first_reported < NOW() - INTERVAL '90 days'
     FROM public.get_most_reported() WHERE normalized_value = '60120000014'));
SELECT pg_temp.check('p_days is clamped to 7 / 30 / all time (no 90-day window)',
  (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(1))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(7))
  AND (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(-5))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(7))
  AND (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(14))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(30))
  AND (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(90))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(NULL))
  AND pg_temp.listed('60120000012', 60) AND NOT pg_temp.listed('60120000012', 14));

-- ordering
SELECT pg_temp.check('order: separate sources, then evidence, then most recent',
  (SELECT array_agg(normalized_value ORDER BY rn) FROM (
     SELECT normalized_value, row_number() OVER () AS rn
       FROM public.get_most_reported(NULL, 'phone', 3)) x)
  = ARRAY['60120000022', '60120000023', '60120000021']);
SELECT pg_temp.check('order holds for the whole list (non-increasing sources, then evidence)',
  NOT EXISTS (
    SELECT 1 FROM (
      SELECT distinct_sources, evidence_reports, last_reported,
             lag(distinct_sources) OVER (ORDER BY ord) AS ps,
             lag(evidence_reports) OVER (ORDER BY ord) AS pe,
             lag(last_reported) OVER (ORDER BY ord) AS pl
        FROM (SELECT m.*, row_number() OVER () AS ord FROM public.get_most_reported() m) q) z
     WHERE distinct_sources > ps
        OR (distinct_sources = ps AND evidence_reports > pe)
        OR (distinct_sources = ps AND evidence_reports = pe AND last_reported > pl)));

-- parity with get_identifier_trust (listed identifiers have no unsourced
-- reports in this fixture, so all-time counts match exactly)
SELECT pg_temp.check('parity: every all-time row equals get_identifier_trust for that identifier',
  (SELECT COUNT(*) FROM public.get_most_reported()) >= 10
  AND NOT EXISTS (
    SELECT 1 FROM public.get_most_reported(NULL, NULL, 100) m
    CROSS JOIN LATERAL public.get_identifier_trust(m.type, m.normalized_value) t
     WHERE (m.total_reports, m.distinct_sources, m.evidence_reports, m.moderator_verified_reports,
            m.first_reported, m.last_reported, m.heat_level)
           IS DISTINCT FROM
           (t.total_reports, t.distinct_sources, t.evidence_reports, t.moderator_verified_reports,
            t.first_reported, t.last_reported, t.heat_level)
        OR t.disputed_reports <> 0));
SELECT pg_temp.check('parity: windowed rows never exceed get_identifier_trust; heat follows windowed sources',
  NOT EXISTS (
    SELECT 1 FROM unnest(ARRAY[7, 30]) d
    CROSS JOIN LATERAL public.get_most_reported(d, NULL, 100) m
    CROSS JOIN LATERAL public.get_identifier_trust(m.type, m.normalized_value) t
     WHERE m.total_reports > t.total_reports OR m.distinct_sources > t.distinct_sources
        OR m.evidence_reports > t.evidence_reports
        OR m.moderator_verified_reports > t.moderator_verified_reports
        OR m.heat_level <> public.trust_heat_level(m.distinct_sources)
        OR t.disputed_reports <> 0));
SELECT pg_temp.check('value is the canonical value (no raw user text)',
  NOT EXISTS (SELECT 1 FROM public.get_most_reported() WHERE value IS DISTINCT FROM normalized_value));

-- candidates for a moderator
SELECT pg_temp.check('candidates: enough sources, nothing verified yet, no upheld dispute',
  pg_temp.candidate('60120000003') AND pg_temp.candidate('60120000004')
  AND pg_temp.candidate('60120000010') AND pg_temp.candidate('60120000038')
  AND NOT pg_temp.candidate('60120000005')      -- already listed
  AND NOT pg_temp.candidate('60120000002')      -- 2 sources
  AND NOT pg_temp.candidate('60120000037')      -- 2 real sources
  AND NOT pg_temp.candidate('60120000006')      -- upheld dispute
  AND NOT pg_temp.candidate('60120000030')      -- one source
  AND NOT pg_temp.candidate('60120000008'));    -- whatsapp
SELECT pg_temp.check('candidates and the list never overlap',
  NOT EXISTS (SELECT 1 FROM public.get_leaderboard_candidates(100) c
               JOIN public.get_most_reported(NULL, NULL, 100) m
                 ON m.type = c.type AND m.normalized_value = c.normalized_value));
SELECT pg_temp.check('candidate report_ids are its active, sourced reports, newest first',
  (SELECT c.report_ids FROM public.get_leaderboard_candidates(100) c WHERE c.normalized_value = '60120000038')
  = (SELECT array_agg(k.report_id ORDER BY k.created_at DESC, k.report_id)
       FROM public.data_points dp JOIN public.report_source_keys k ON k.report_id = dp.report_id
      WHERE dp.normalized_value = '60120000038' AND k.has_source)
  AND (SELECT cardinality(c.report_ids) FROM public.get_leaderboard_candidates(100) c
        WHERE c.normalized_value = '60120000010') = 3
  AND (SELECT evidence_reports FROM public.get_leaderboard_candidates(100) WHERE normalized_value = '60120000003') = 1);
-- a moderator verifies one of B's reports: B moves from candidates to the list
UPDATE public.reports SET is_verified = TRUE
 WHERE id = (SELECT c.report_ids[1] FROM public.get_leaderboard_candidates(100) c
              WHERE c.normalized_value = '60120000003');
SELECT pg_temp.check('verifying a candidate report lists the identifier',
  pg_temp.listed('60120000003') AND NOT pg_temp.candidate('60120000003'));

-- ---------------------------------------------------------------------------
-- 5b. An upheld dispute outlives hiding or removing the report; clearing it
--     lists the identifier again (the reviewer's sequence)
-- ---------------------------------------------------------------------------
SELECT pg_temp.check('U: listed before any dispute', pg_temp.listed('60120000039'));
INSERT INTO public.disputes (report_id, reason, contact_email, disputed_info, status)
SELECT dp.report_id, 'not me', 'u@x.test', '60120000039', 'pending'
  FROM public.data_points dp JOIN public.report_sources rs ON rs.report_id = dp.report_id
 WHERE dp.normalized_value = '60120000039' AND rs.source_hash = 'u_4';
SELECT public.admin_resolve_dispute(d.id, TRUE, 'mod@x.test')
  FROM public.disputes d WHERE d.disputed_info = '60120000039';
SELECT pg_temp.check('U: upheld -> not listed, not a candidate',
  NOT pg_temp.listed('60120000039') AND NOT pg_temp.candidate('60120000039'));
UPDATE public.reports SET status = 'removed'
 WHERE id = (SELECT d.report_id FROM public.disputes d WHERE d.disputed_info = '60120000039');
SELECT pg_temp.check('U: disputed report then removed -> still not listed (3 sources remain)',
  NOT pg_temp.listed('60120000039')
  AND (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60120000039')) = 3);
SELECT public.admin_clear_disputed(d.report_id, 'mod@x.test')
  FROM public.disputes d WHERE d.disputed_info = '60120000039';
SELECT pg_temp.check('U: dispute cleared -> listed again (3 sources, one verified)',
  pg_temp.listed('60120000039'));

-- output and hygiene
SELECT pg_temp.check('get_most_reported returns public fields only, never hashes',
  (SELECT array_agg(a ORDER BY a)
     FROM unnest((SELECT proargnames FROM pg_proc
                   WHERE oid = 'public.get_most_reported(integer, text, integer)'::regprocedure)) a
    WHERE a NOT LIKE 'p\_%')
  = ARRAY['distinct_sources', 'evidence_reports', 'first_reported', 'heat_level', 'last_reported',
          'moderator_verified_reports', 'normalized_value', 'top_scam_type', 'total_reports',
          'type', 'value']);
SELECT pg_temp.check('get_scam_trends returns metric / bucket / two values only',
  (SELECT array_agg(a ORDER BY a)
     FROM unnest((SELECT proargnames FROM pg_proc
                   WHERE oid = 'public.get_scam_trends(integer)'::regprocedure)) a
    WHERE a NOT LIKE 'p\_%')
  = ARRAY['bucket', 'current_value', 'metric', 'previous_value']);
SELECT pg_temp.check('get_identifier_trust: SECURITY DEFINER, STABLE, empty search_path, anon may execute',
  p.prosecdef AND p.provolatile = 's' AND p.proconfig = ARRAY['search_path=""']
  AND has_function_privilege('anon', p.oid, 'EXECUTE'))
FROM pg_proc p WHERE p.oid = 'public.get_identifier_trust(text, text)'::regprocedure;
SELECT pg_temp.check(format('%s: SECURITY INVOKER, empty search_path, service_role only', f),
  NOT p.prosecdef AND p.proconfig = ARRAY['search_path=""']
  AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE'))
FROM unnest(ARRAY['public.trust_heat_level(integer)', 'public.public_scam_type(text)',
                  'public.public_platform(text)', 'public.leaderboard_bar()',
                  'public.leaderboard_identifier_counts(integer)',
                  'public.get_most_reported(integer, text, integer)',
                  'public.get_scam_trends(integer)',
                  'public.get_leaderboard_candidates(integer)']) f
JOIN pg_proc p ON p.oid = f::regprocedure;
SELECT pg_temp.check('report_source_keys: security_invoker view, no privilege for anon / authenticated',
  (SELECT reloptions FROM pg_class WHERE oid = 'public.report_source_keys'::regclass)::TEXT LIKE '%security_invoker=true%'
  AND NOT has_table_privilege('anon', 'public.report_source_keys', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT has_table_privilege('authenticated', 'public.report_source_keys', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND has_table_privilege('service_role', 'public.report_source_keys', 'SELECT'));
SELECT pg_temp.check('public_platform / public_scam_type keep free text out',
  public.public_platform('  whatsapp ') = 'WhatsApp' AND public.public_platform('MUDAH.MY') = 'Mudah.my'
  AND public.public_platform('Ali 0123456789') = 'Other' AND public.public_platform('  ') IS NULL
  AND public.public_platform(NULL) IS NULL
  AND public.public_scam_type('job_scam') = 'job_scam' AND public.public_scam_type('Call me') = 'other');

-- limit
SELECT pg_temp.check('p_limit: 0 and negative -> 1 row, 2 -> 2 rows, NULL -> default',
  (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, 0)) = 1
  AND (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, -10)) = 1
  AND (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, 2)) = 2
  AND (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, NULL))
      = (SELECT COUNT(*) FROM public.get_most_reported())
  AND (SELECT COUNT(*) FROM public.get_leaderboard_candidates(1)) = 1);

-- ---------------------------------------------------------------------------
-- 6. Roles (after 012 and 013): only service_role reads the list
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r TEXT;
  n INTEGER;
BEGIN
  SET ROLE service_role;
  SELECT COUNT(*) INTO n FROM public.get_most_reported();
  PERFORM pg_temp.check(format('service_role can execute get_most_reported (%s rows)', n), n >= 10);
  SELECT COUNT(*) INTO n FROM public.get_leaderboard_candidates();
  PERFORM pg_temp.check(format('service_role can execute get_leaderboard_candidates (%s rows)', n), n = 3);
  SELECT COUNT(*) INTO n FROM public.get_scam_trends();
  PERFORM pg_temp.check('service_role can execute get_scam_trends', n >= 5);
  RESET ROLE;

  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET ROLE %I', r);
    BEGIN
      PERFORM 1 FROM public.get_most_reported() LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute get_most_reported', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute get_most_reported', r;
    END;
    BEGIN
      PERFORM 1 FROM public.get_scam_trends() LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute get_scam_trends', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute get_scam_trends', r;
    END;
    BEGIN
      PERFORM 1 FROM public.get_leaderboard_candidates() LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute get_leaderboard_candidates', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute get_leaderboard_candidates', r;
    END;
    BEGIN
      PERFORM 1 FROM public.report_source_keys LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can read report_source_keys', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot read report_source_keys', r;
    END;
    BEGIN
      PERFORM public.trust_heat_level(3);
      RAISE EXCEPTION 'FAIL: % can execute trust_heat_level', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute the internal helpers', r;
    END;
    BEGIN
      PERFORM 1 FROM public.leaderboard_identifier_counts(NULL) LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute leaderboard_identifier_counts', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute leaderboard_identifier_counts', r;
    END;
    SELECT COUNT(*) INTO n FROM public.get_identifier_trust('phone', '60120000005');
    PERFORM pg_temp.check(format('%s can still execute get_identifier_trust', r), n = 1);
    RESET ROLE;
  END LOOP;
END $$;

SELECT pg_temp.check('013 adds no function anon can execute',
  NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND has_function_privilege('anon', p.oid, 'EXECUTE')
       AND p.proname IN ('get_most_reported', 'get_scam_trends', 'get_leaderboard_candidates',
                         'leaderboard_bar', 'leaderboard_identifier_counts',
                         'trust_heat_level', 'public_scam_type', 'public_platform')));

-- ---------------------------------------------------------------------------
-- 7. get_scam_trends, isolated: every report is deleted and the trend
--    fixtures written inside a sub-block that always ends in an error, so
--    all of it is rolled back (one statement, so any runner isolates it)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v TEXT;
  i INTEGER;
  s TEXT;
BEGIN
  BEGIN
    DELETE FROM public.reports;

    SELECT string_agg(metric || '=' || COALESCE(current_value::TEXT, 'null') || '/'
                      || COALESCE(previous_value::TEXT, 'null'), ',' ORDER BY metric)
      INTO v FROM public.get_scam_trends(30);
    PERFORM pg_temp.check('trends with no reports: zero counts, no buckets, no amounts, no source count',
      v = 'amount_median=null/null,amount_reports=0/0,amount_total=null/null,'
          'reports=0/0,window_days=30/30');

    -- current window (last 30 days)
    FOR i IN 1..5 LOOP
      PERFORM pg_temp.add(NULL, NULL, CASE WHEN i <= 3 THEN 'tj_1' ELSE 'tj_2' END,
                          p_age => INTERVAL '2 days', p_scam_type => 'job_scam',
                          p_platform => 'telegram', p_amount => i * 100);
    END LOOP;
    FOR i IN 1..2 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'tl_' || i, p_age => INTERVAL '5 days', p_scam_type => 'love_scam',
                          p_platform => 'Facebook', p_amount => 999, p_currency => 'USD');
    END LOOP;
    PERFORM pg_temp.add(NULL, NULL, 'tx_1', p_age => INTERVAL '6 days', p_scam_type => 'xyz free text');
    FOR i IN 1..3 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'tm_' || i, p_age => INTERVAL '10 days', p_scam_type => 'macau_scam',
                          p_platform => 'John Tan 0123456789');
    END LOOP;
    -- the reviewer's case: 3 now, 1 before. Named, its 1 would be hidden
    -- but recoverable as total - the other buckets; so it is folded
    FOR i IN 1..3 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'tn_' || i, p_age => INTERVAL '3 days', p_scam_type => 'loan_scam');
    END LOOP;
    -- not counted: pending, removed, and older than both windows
    FOREACH s IN ARRAY ARRAY['pending', 'removed'] LOOP
      FOR i IN 1..2 LOOP
        PERFORM pg_temp.add(NULL, NULL, 'tp_' || s || i, s, p_age => INTERVAL '1 day',
                            p_scam_type => 'job_scam', p_platform => 'Telegram', p_amount => 1000000);
      END LOOP;
    END LOOP;
    PERFORM pg_temp.add(NULL, NULL, 'told', p_age => INTERVAL '70 days', p_scam_type => 'job_scam',
                        p_platform => 'Telegram', p_amount => 1000000);
    -- previous window (30-60 days ago)
    FOR i IN 1..3 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'pj_' || i, p_age => INTERVAL '35 days', p_scam_type => 'job_scam',
                          p_platform => 'Telegram', p_amount => 50);
    END LOOP;
    FOR i IN 1..4 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'pm_' || i, p_age => INTERVAL '40 days', p_scam_type => 'macau_scam',
                          p_platform => 'WhatsApp', p_amount => CASE WHEN i = 1 THEN 70 END);
    END LOOP;
    FOR i IN 1..3 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'pl_' || i, p_age => INTERVAL '45 days', p_scam_type => 'love_scam',
                          p_platform => 'Facebook');
    END LOOP;
    PERFORM pg_temp.add(NULL, NULL, 'pp_1', p_age => INTERVAL '50 days', p_scam_type => 'parcel_scam');
    PERFORM pg_temp.add(NULL, NULL, 'pn_1', p_age => INTERVAL '55 days', p_scam_type => 'loan_scam');

    CREATE TEMP TABLE trends_30 AS SELECT * FROM public.get_scam_trends(30);
    PERFORM pg_temp.check('trends: totals for both windows (active only), no separate-sources figure',
      (SELECT current_value = 14 AND previous_value = 12 FROM trends_30 WHERE metric = 'reports')
      AND (SELECT current_value = 30 AND previous_value = 30 FROM trends_30 WHERE metric = 'window_days')
      AND NOT EXISTS (SELECT 1 FROM trends_30 WHERE metric = 'sources'));
    PERFORM pg_temp.check('trends: RM amounts only; total and median, floored at 3 reports',
      (SELECT current_value = 5 AND previous_value = 4 FROM trends_30 WHERE metric = 'amount_reports')
      AND (SELECT current_value = 1500 AND previous_value = 220 FROM trends_30 WHERE metric = 'amount_total')
      AND (SELECT current_value = 300 AND previous_value = 50 FROM trends_30 WHERE metric = 'amount_median'));
    SELECT string_agg(bucket || '=' || COALESCE(current_value::TEXT, 'null') || '/'
                      || COALESCE(previous_value::TEXT, 'null'), ',' ORDER BY bucket)
      INTO v FROM trends_30 WHERE metric = 'scam_type';
    -- job 5/3 and macau 3/4 named; love 2/3 (current under 3), loan 3/1
    -- (previous 1-2), xyz 1/0 and parcel 0/1 folded: other = 2+3+1 / 3+1+1
    PERFORM pg_temp.check('trends: a scam type is named only with >= 3 now and 0 or >= 3 before',
      v = 'job_scam=5/3,macau_scam=3/4,other=6/5');
    SELECT string_agg(bucket || '=' || COALESCE(current_value::TEXT, 'null') || '/'
                      || COALESCE(previous_value::TEXT, 'null'), ',' ORDER BY bucket)
      INTO v FROM trends_30 WHERE metric = 'platform';
    -- Telegram 5/3 named; Facebook 2/3, free text 3/0 and WhatsApp 0/4 folded
    PERFORM pg_temp.check('trends: platforms whitelisted and floored the same way, free text never shown',
      v = 'Other=5/7,Telegram=5/3');
    PERFORM pg_temp.check('trends: every cell is exact (no NULL) and scam types add up to the totals',
      NOT EXISTS (SELECT 1 FROM trends_30 WHERE metric IN ('scam_type', 'platform')
                   AND (current_value IS NULL OR previous_value IS NULL))
      AND (SELECT SUM(current_value) FROM trends_30 WHERE metric = 'scam_type')
          = (SELECT current_value FROM trends_30 WHERE metric = 'reports')
      AND (SELECT SUM(previous_value) FROM trends_30 WHERE metric = 'scam_type')
          = (SELECT previous_value FROM trends_30 WHERE metric = 'reports'));
    PERFORM pg_temp.check('trends: no named bucket holds 1 or 2 in either window',
      NOT EXISTS (SELECT 1 FROM trends_30
                   WHERE metric IN ('scam_type', 'platform') AND bucket NOT IN ('other', 'Other')
                     AND (current_value BETWEEN 1 AND 2 OR previous_value BETWEEN 1 AND 2
                          OR current_value < 3)));
    PERFORM pg_temp.check('trends: no bucket outside the known lists',
      NOT EXISTS (SELECT 1 FROM trends_30 WHERE metric = 'scam_type'
                   AND bucket NOT IN ('collectibles_scam', 'precious_metals_scam', 'ecommerce_scam',
                                      'macau_scam', 'love_scam', 'investment_scam', 'parcel_scam',
                                      'job_scam', 'loan_scam', 'mule_recruitment', 'phishing', 'other'))
      AND NOT EXISTS (SELECT 1 FROM trends_30 WHERE metric = 'platform'
                   AND bucket NOT IN ('WhatsApp', 'Telegram', 'Facebook', 'Instagram', 'TikTok',
                                      'Shopee', 'Lazada', 'Carousell', 'Mudah.my', 'Phone Call',
                                      'SMS', 'Email', 'Website', 'Other')));
    PERFORM pg_temp.check('trends: p_days clamped to 7 or 30 (NULL -> 30, 1 -> 7, 45 -> 30, 365 -> 30)',
      (SELECT current_value FROM public.get_scam_trends(NULL) WHERE metric = 'window_days') = 30
      AND (SELECT current_value FROM public.get_scam_trends() WHERE metric = 'window_days') = 30
      AND (SELECT current_value FROM public.get_scam_trends(1) WHERE metric = 'window_days') = 7
      AND (SELECT current_value FROM public.get_scam_trends(45) WHERE metric = 'window_days') = 30
      AND (SELECT current_value FROM public.get_scam_trends(365) WHERE metric = 'window_days') = 30);
    PERFORM pg_temp.check('trends 7 days: only the last 7 days are current',
      (SELECT current_value FROM public.get_scam_trends(7) WHERE metric = 'reports') = 11);
    PERFORM pg_temp.check('the most-reported list is empty here and trends still answer',
      NOT EXISTS (SELECT 1 FROM public.get_most_reported())
      AND (SELECT COUNT(*) FROM public.get_scam_trends()) >= 5);

    RAISE EXCEPTION 'roll back the trend fixtures' USING ERRCODE = 'P0013';
  EXCEPTION WHEN SQLSTATE 'P0013' THEN
    NULL;
  END;
END $$;
SELECT pg_temp.check('trend fixtures rolled back, list fixtures back',
  pg_temp.listed('60120000005') AND to_regclass('pg_temp.trends_30') IS NULL);

-- ---------------------------------------------------------------------------
-- 8. A few thousand synthetic reports: limit clamp at 100, timings
-- ---------------------------------------------------------------------------
-- 150 identifiers that each meet the bar (3 sources, one verified, one with
-- evidence), plus 3000 single-source noise reports over 200 days
SELECT pg_temp.add('phone', '6013' || lpad(i::TEXT, 7, '0'), 'perf_' || i || '_' || j,
                   p_evidence => j = 1, p_verified => j = 2, p_age => make_interval(days => (i % 120)),
                   p_platform => 'WhatsApp', p_amount => j * 10)
  FROM generate_series(1, 150) i, generate_series(1, 3) j;
SELECT pg_temp.add('phone', '6014' || lpad(i::TEXT, 7, '0'), 'noise_' || i,
                   p_age => make_interval(days => (i % 200)), p_platform => 'Shopee')
  FROM generate_series(1, 3000) i;
ANALYZE public.reports;
ANALYZE public.data_points;
ANALYZE public.report_sources;
SELECT pg_temp.check('p_limit clamps to 100; default is 50',
  (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, 1000)) = 100
  AND (SELECT COUNT(*) FROM public.get_most_reported()) = 50
  AND (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, 100)) = 100);

SELECT 'ALL LEADERBOARD CHECKS PASSED' AS result;
