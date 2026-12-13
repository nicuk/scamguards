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

-- A pre-011 report, so the legacy snapshot is not empty
INSERT INTO public.reports (id, scam_type, status, reporter_hash, evidence_url)
VALUES ('00000000-0000-0000-0000-00000000a001', 'macau_scam', 'active', 'rh_pre_1', 'https://x.test/e.png'),
       ('00000000-0000-0000-0000-00000000a002', 'macau_scam', 'active', 'rh_pre_2', NULL),
       ('00000000-0000-0000-0000-00000000a003', 'macau_scam', 'active', 'rh_pre_3', NULL);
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

-- A: 2 separate sources, both with evidence -> not listed (2 vs 3)
SELECT pg_temp.add('phone', '60120000002', 'a_' || i, p_evidence => TRUE) FROM generate_series(1, 2) i;
-- B: 3 sources, one with evidence -> listed
SELECT pg_temp.add('phone', '60120000003', 'b_' || i, p_evidence => i = 1) FROM generate_series(1, 3) i;
-- C: 3 sources, no evidence, none moderator-verified -> not listed
SELECT pg_temp.add('phone', '60120000004', 'c_' || i) FROM generate_series(1, 3) i;
-- D: 3 sources, one moderator-verified, no evidence -> listed
SELECT pg_temp.add('phone', '60120000005', 'd_' || i, p_verified => i = 2) FROM generate_series(1, 3) i;
-- E: 4 sources with evidence, one report has an upheld dispute -> not listed
SELECT pg_temp.add('phone', '60120000006', 'e_' || i, p_evidence => TRUE, p_disputed => i = 4) FROM generate_series(1, 4) i;
-- E2: qualifies in the last 30 days, but an older report (40 days) has an
--     upheld dispute -> not listed in any window
SELECT pg_temp.add('phone', '60120000016', 'e2_' || i, p_evidence => TRUE, p_age => INTERVAL '2 days') FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000016', 'e2_old', p_disputed => TRUE, p_age => INTERVAL '40 days');
-- F: 3 sources with evidence and a PENDING dispute on each report -> listed
SELECT pg_temp.add('phone', '60120000007', 'f_' || i, p_evidence => TRUE) FROM generate_series(1, 3) i;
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
--    removed ones from 6 more sources, all with evidence -> not listed
SELECT pg_temp.add('phone', '60120000009', 'h_' || i, p_evidence => TRUE) FROM generate_series(1, 2) i;
SELECT pg_temp.add('phone', '60120000009', 'h_' || s || i, s, p_evidence => TRUE)
  FROM generate_series(1, 2) i, unnest(ARRAY['pending', 'under_review', 'removed']) s;
-- H2: 3 active sources without evidence; the only evidence is on a pending
--     report -> not listed
SELECT pg_temp.add('phone', '60120000010', 'h2_' || i) FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000010', 'h2_p', 'pending', p_evidence => TRUE);
-- I: windows
--   I1: 3 sources 10 days ago with evidence -> all time, 30, 90; not 7
SELECT pg_temp.add('phone', '60120000011', 'i1_' || i, p_evidence => TRUE, p_age => INTERVAL '10 days') FROM generate_series(1, 3) i;
--   I2: 3 sources 40 days ago with evidence -> all time and 90; not 7 / 30
SELECT pg_temp.add('phone', '60120000012', 'i2_' || i, p_evidence => TRUE, p_age => INTERVAL '40 days') FROM generate_series(1, 3) i;
--   I3: 2 sources 3 days ago + 1 source 20 days ago (evidence on the old
--       one) -> 30 days yes; 7 days no (2 sources, no evidence)
SELECT pg_temp.add('phone', '60120000013', 'i3_' || i, p_age => INTERVAL '3 days') FROM generate_series(1, 2) i;
SELECT pg_temp.add('phone', '60120000013', 'i3_old', p_evidence => TRUE, p_age => INTERVAL '20 days');
--   I4: 3 sources in the last 7 days; evidence only on a report 100 days
--       old -> all time yes, 7 days no (no backed report in the window)
SELECT pg_temp.add('phone', '60120000014', 'i4_' || i, p_age => INTERVAL '1 day') FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000014', 'i4_old', p_evidence => TRUE, p_age => INTERVAL '100 days');
-- K: ordering. K1 6 sources / 1 evidence; K2 6 / 2 recent; K3 6 / 2 older
SELECT pg_temp.add('phone', '60120000021', 'k1_' || i, p_evidence => i = 1, p_age => INTERVAL '1 hour') FROM generate_series(1, 6) i;
SELECT pg_temp.add('phone', '60120000022', 'k2_' || i, p_evidence => i <= 2, p_age => INTERVAL '2 hours') FROM generate_series(1, 6) i;
SELECT pg_temp.add('phone', '60120000023', 'k3_' || i, p_evidence => i <= 2, p_age => INTERVAL '3 days') FROM generate_series(1, 6) i;
-- L: five reports from ONE source, all with evidence -> never listed
SELECT pg_temp.add('phone', '60120000030', 'l_one', p_evidence => TRUE, p_verified => TRUE) FROM generate_series(1, 5) i;
-- M: 'unsourced' (not legacy, no report_sources row) is ONE shared source
--   M1: 6 unsourced reports with 6 fingerprints and evidence -> 1 source
SELECT pg_temp.add('phone', '60120000031', NULL, p_evidence => TRUE, p_reporter_hash => 'rh_m1_' || i) FROM generate_series(1, 6) i;
--   M2: 4 unsourced + 1 sourced -> 2 sources -> not listed
SELECT pg_temp.add('phone', '60120000032', NULL, p_evidence => TRUE) FROM generate_series(1, 4) i;
SELECT pg_temp.add('phone', '60120000032', 'm2_1');
--   M3: 4 unsourced + 2 sourced -> 3 sources -> listed (unsourced counts once)
SELECT pg_temp.add('phone', '60120000033', NULL, p_evidence => TRUE) FROM generate_series(1, 4) i;
SELECT pg_temp.add('phone', '60120000033', 'm3_' || i) FROM generate_series(1, 2) i;
-- N: '60120000034' = the 3 pre-011 legacy reports (3 fingerprints, evidence) -> listed
-- O: formats. Invalid values never listed; valid account / email listed
SELECT pg_temp.add(t, v, 'o_' || t || v || i, p_evidence => TRUE)
  FROM generate_series(1, 3) i,
       (VALUES ('phone', '6012'), ('phone', '0120000040'), ('bank_account', '12345'),
               ('email', 'not-an-email'), ('bank_account', '1234567890'),
               ('email', 'seller@x.test')) AS x(t, v);
-- T: most common scam type; a free-text scam type comes back as 'other'
SELECT pg_temp.add('phone', '60120000035', 't_' || i, p_evidence => TRUE,
                   p_scam_type => CASE WHEN i <= 2 THEN 'love_scam' ELSE 'job_scam' END)
  FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60120000036', 't2_' || i, p_evidence => TRUE,
                   p_scam_type => 'Call 0123 for refund') FROM generate_series(1, 3) i;
-- get_identifier_trust for every identifier (plus one nobody reported), as
-- 011 computes it
CREATE TEMP TABLE trust_before_013 AS
SELECT ids.type, ids.normalized_value, t.*
  FROM (SELECT DISTINCT type, normalized_value FROM public.data_points
        UNION SELECT 'phone', '60129999999') ids
  CROSS JOIN LATERAL public.get_identifier_trust(ids.type, ids.normalized_value) t;
SELECT pg_temp.check('fixture: snapshot covers every identifier',
  (SELECT COUNT(*) FROM trust_before_013) = 38);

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
                        'trust_heat_level', 'public_scam_type', 'public_platform')) = 6
  AND to_regclass('public.report_source_keys') IS NOT NULL);
SELECT pg_temp.check('get_identifier_trust now reads report_source_keys and trust_heat_level',
  pg_get_functiondef('public.get_identifier_trust(text, text)'::regprocedure) LIKE '%public.report_source_keys%'
  AND pg_get_functiondef('public.get_identifier_trust(text, text)'::regprocedure) LIKE '%public.trust_heat_level%'
  AND pg_get_functiondef('public.get_identifier_trust(text, text)'::regprocedure) NOT LIKE '%unsourced%');
SELECT pg_temp.check('the source rule is written once: only report_source_keys says unsourced',
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosrc LIKE '%''unsourced''%') = 0
  AND pg_get_viewdef('public.report_source_keys'::regclass) LIKE '%unsourced%');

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

SELECT pg_temp.check('bar: 2 separate sources with evidence -> not listed', NOT pg_temp.listed('60120000002'));
SELECT pg_temp.check('bar: 3 separate sources, one with evidence -> listed', pg_temp.listed('60120000003'));
SELECT pg_temp.check('bar: 3 sources, no evidence, not verified -> not listed', NOT pg_temp.listed('60120000004'));
SELECT pg_temp.check('bar: 3 sources, one moderator-verified (no evidence) -> listed', pg_temp.listed('60120000005'));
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
    SELECT 1 FROM unnest(ARRAY[NULL, 7, 30, 90]::INTEGER[]) d,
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
SELECT pg_temp.check('unsourced reports cannot qualify an identifier by themselves',
  NOT pg_temp.listed('60120000031') AND NOT pg_temp.listed('60120000032')
  AND (SELECT distinct_sources FROM public.get_identifier_trust('phone', '60120000031')) = 1);
SELECT pg_temp.check('unsourced counts as exactly one source: 4 unsourced + 2 sourced -> 3 -> listed',
  (SELECT distinct_sources FROM public.get_most_reported() WHERE normalized_value = '60120000033') = 3);
SELECT pg_temp.check('legacy reports count by fingerprint -> listed',
  (SELECT distinct_sources FROM public.get_most_reported() WHERE normalized_value = '60120000034') = 3);
SELECT pg_temp.check('values a /check page would 404 on are never listed; valid account and email are',
  NOT pg_temp.listed('6012') AND NOT pg_temp.listed('0120000040') AND NOT pg_temp.listed('12345')
  AND NOT pg_temp.listed('not-an-email')
  AND pg_temp.listed('1234567890') AND pg_temp.listed('seller@x.test'));
SELECT pg_temp.check('type filter: bank_account / email return only that type',
  (SELECT array_agg(DISTINCT type) FROM public.get_most_reported(NULL, 'bank_account', 100)) = ARRAY['bank_account']
  AND (SELECT array_agg(normalized_value) FROM public.get_most_reported(NULL, 'email', 100)) = ARRAY['seller@x.test']);
SELECT pg_temp.check('most common scam type; free text comes back as other',
  (SELECT top_scam_type FROM public.get_most_reported() WHERE normalized_value = '60120000035') = 'love_scam'
  AND (SELECT top_scam_type FROM public.get_most_reported() WHERE normalized_value = '60120000036') = 'other');

-- windows
SELECT pg_temp.check('window: 10 days old -> all time, 30, 90; not 7',
  pg_temp.listed('60120000011') AND pg_temp.listed('60120000011', 30) AND pg_temp.listed('60120000011', 90)
  AND NOT pg_temp.listed('60120000011', 7));
SELECT pg_temp.check('window: 40 days old -> all time and 90; not 30 or 7',
  pg_temp.listed('60120000012') AND pg_temp.listed('60120000012', 90)
  AND NOT pg_temp.listed('60120000012', 30) AND NOT pg_temp.listed('60120000012', 7));
SELECT pg_temp.check('window: sources are counted inside the window only (3 in 30 days, 2 in 7)',
  (SELECT distinct_sources = 3 AND total_reports = 3 AND evidence_reports = 1
     FROM public.get_most_reported(30) WHERE normalized_value = '60120000013')
  AND NOT pg_temp.listed('60120000013', 7));
SELECT pg_temp.check('window: evidence outside the window does not back a recent entry',
  pg_temp.listed('60120000014') AND NOT pg_temp.listed('60120000014', 7)
  AND NOT pg_temp.listed('60120000014', 30));
SELECT pg_temp.check('window: first/last reported are from counted reports only',
  (SELECT first_reported > NOW() - INTERVAL '30 days'
     FROM public.get_most_reported(30) WHERE normalized_value = '60120000013')
  AND (SELECT first_reported < NOW() - INTERVAL '90 days'
     FROM public.get_most_reported() WHERE normalized_value = '60120000014'));
SELECT pg_temp.check('p_days is clamped to 7 / 30 / 90 / all time',
  (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(1))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(7))
  AND (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(-5))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(7))
  AND (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(14))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(30))
  AND (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(60))
    = (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(90))
  AND (SELECT array_agg(normalized_value ORDER BY normalized_value) FROM public.get_most_reported(365))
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

-- parity with get_identifier_trust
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
    SELECT 1 FROM unnest(ARRAY[7, 30, 90]) d
    CROSS JOIN LATERAL public.get_most_reported(d, NULL, 100) m
    CROSS JOIN LATERAL public.get_identifier_trust(m.type, m.normalized_value) t
     WHERE m.total_reports > t.total_reports OR m.distinct_sources > t.distinct_sources
        OR m.evidence_reports > t.evidence_reports
        OR m.moderator_verified_reports > t.moderator_verified_reports
        OR m.heat_level <> public.trust_heat_level(m.distinct_sources)
        OR t.disputed_reports <> 0));
SELECT pg_temp.check('value is the canonical value (no raw user text)',
  NOT EXISTS (SELECT 1 FROM public.get_most_reported() WHERE value IS DISTINCT FROM normalized_value));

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
SELECT pg_temp.check(format('%s: SECURITY DEFINER, STABLE, empty search_path', f),
  p.prosecdef AND p.provolatile = 's' AND p.proconfig = ARRAY['search_path=""'])
FROM unnest(ARRAY['public.get_most_reported(integer, text, integer)',
                  'public.get_scam_trends(integer)',
                  'public.get_identifier_trust(text, text)']) f
JOIN pg_proc p ON p.oid = f::regprocedure;
SELECT pg_temp.check(format('%s: SECURITY INVOKER, empty search_path, service_role only', f),
  NOT p.prosecdef AND p.proconfig = ARRAY['search_path=""']
  AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE'))
FROM unnest(ARRAY['public.trust_heat_level(integer)', 'public.public_scam_type(text)',
                  'public.public_platform(text)']) f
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
      = (SELECT COUNT(*) FROM public.get_most_reported()));

-- ---------------------------------------------------------------------------
-- 6. anon / authenticated (after 012 and 013)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r TEXT;
  n INTEGER;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET ROLE %I', r);
    SELECT COUNT(*) INTO n FROM public.get_most_reported();
    PERFORM pg_temp.check(format('%s can execute get_most_reported (%s rows)', r, n), n >= 10);
    SELECT COUNT(*) INTO n FROM public.get_scam_trends();
    PERFORM pg_temp.check(format('%s can execute get_scam_trends', r), n >= 6);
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
      PERFORM public.public_platform('x');
      RAISE EXCEPTION 'FAIL: % can execute public_platform', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute public_platform', r;
    END;
    RESET ROLE;
  END LOOP;
END $$;

-- The SECURITY DEFINER functions anon can execute that 013 added
SELECT pg_temp.check('013 adds exactly two anon-executable SECURITY DEFINER functions',
  (SELECT array_agg(p.proname::TEXT ORDER BY p.proname COLLATE "C")
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
      AND p.proname IN ('get_most_reported', 'get_scam_trends', 'trust_heat_level',
                        'public_scam_type', 'public_platform'))
  = ARRAY['get_most_reported', 'get_scam_trends']);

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
    PERFORM pg_temp.check('trends with no reports: zero counts, no buckets, no amounts',
      v = 'amount_median=null/null,amount_reports=0/0,amount_total=null/null,'
          'reports=0/0,sources=0/0,window_days=30/30');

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
    PERFORM pg_temp.add(NULL, NULL, 'pj_1', p_age => INTERVAL '35 days', p_scam_type => 'job_scam',
                        p_platform => 'Telegram', p_amount => 50);
    FOR i IN 1..4 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'pm_' || i, p_age => INTERVAL '40 days', p_scam_type => 'macau_scam',
                          p_platform => 'WhatsApp', p_amount => CASE WHEN i = 1 THEN 70 END);
    END LOOP;
    FOR i IN 1..3 LOOP
      PERFORM pg_temp.add(NULL, NULL, 'pl_' || i, p_age => INTERVAL '45 days', p_scam_type => 'love_scam',
                          p_platform => 'Facebook');
    END LOOP;
    PERFORM pg_temp.add(NULL, NULL, 'pp_1', p_age => INTERVAL '50 days', p_scam_type => 'parcel_scam');

    CREATE TEMP TABLE trends_30 AS SELECT * FROM public.get_scam_trends(30);
    PERFORM pg_temp.check('trends: totals for both windows (active only, 2 sources for 5 job reports)',
      (SELECT current_value = 11 AND previous_value = 9 FROM trends_30 WHERE metric = 'reports')
      AND (SELECT current_value = 8 AND previous_value = 9 FROM trends_30 WHERE metric = 'sources')
      AND (SELECT current_value = 30 AND previous_value = 30 FROM trends_30 WHERE metric = 'window_days'));
    PERFORM pg_temp.check('trends: RM amounts only; total and median, floored at 3 reports',
      (SELECT current_value = 5 AND previous_value = 2 FROM trends_30 WHERE metric = 'amount_reports')
      AND (SELECT current_value = 1500 AND previous_value IS NULL FROM trends_30 WHERE metric = 'amount_total')
      AND (SELECT current_value = 300 AND previous_value IS NULL FROM trends_30 WHERE metric = 'amount_median'));
    SELECT string_agg(bucket || '=' || COALESCE(current_value::TEXT, 'null') || '/'
                      || COALESCE(previous_value::TEXT, 'null'), ',' ORDER BY bucket)
      INTO v FROM trends_30 WHERE metric = 'scam_type';
    PERFORM pg_temp.check('trends: scam types under 3 folded into other; counts of 1-2 come back NULL',
      v = 'job_scam=5/null,macau_scam=3/4,other=3/4');
    SELECT string_agg(bucket || '=' || COALESCE(current_value::TEXT, 'null') || '/'
                      || COALESCE(previous_value::TEXT, 'null'), ',' ORDER BY bucket)
      INTO v FROM trends_30 WHERE metric = 'platform';
    PERFORM pg_temp.check('trends: platforms whitelisted, under 3 folded into Other, free text never shown',
      v = 'Other=5/7,Telegram=5/null');
    PERFORM pg_temp.check('trends: no bucket count between 1 and 2 is ever returned',
      NOT EXISTS (SELECT 1 FROM trends_30
                   WHERE metric IN ('scam_type', 'platform')
                     AND (current_value BETWEEN 1 AND 2 OR previous_value BETWEEN 1 AND 2)));
    PERFORM pg_temp.check('trends: no bucket outside the known lists',
      NOT EXISTS (SELECT 1 FROM trends_30 WHERE metric = 'scam_type'
                   AND bucket NOT IN ('collectibles_scam', 'precious_metals_scam', 'ecommerce_scam',
                                      'macau_scam', 'love_scam', 'investment_scam', 'parcel_scam',
                                      'job_scam', 'loan_scam', 'mule_recruitment', 'phishing', 'other'))
      AND NOT EXISTS (SELECT 1 FROM trends_30 WHERE metric = 'platform'
                   AND bucket NOT IN ('WhatsApp', 'Telegram', 'Facebook', 'Instagram', 'TikTok',
                                      'Shopee', 'Lazada', 'Carousell', 'Mudah.my', 'Phone Call',
                                      'SMS', 'Email', 'Website', 'Other')));
    PERFORM pg_temp.check('trends: p_days clamped (NULL -> 30, 1 -> 7, 45 -> 90, 365 -> 90)',
      (SELECT current_value FROM public.get_scam_trends(NULL) WHERE metric = 'window_days') = 30
      AND (SELECT current_value FROM public.get_scam_trends() WHERE metric = 'window_days') = 30
      AND (SELECT current_value FROM public.get_scam_trends(1) WHERE metric = 'window_days') = 7
      AND (SELECT current_value FROM public.get_scam_trends(45) WHERE metric = 'window_days') = 90
      AND (SELECT current_value FROM public.get_scam_trends(365) WHERE metric = 'window_days') = 90);
    PERFORM pg_temp.check('trends 7 days: only the last 7 days are current',
      (SELECT current_value FROM public.get_scam_trends(7) WHERE metric = 'reports') = 8);
    PERFORM pg_temp.check('the most-reported list is empty here and trends still answer',
      NOT EXISTS (SELECT 1 FROM public.get_most_reported())
      AND (SELECT COUNT(*) FROM public.get_scam_trends()) >= 6);

    RAISE EXCEPTION 'roll back the trend fixtures' USING ERRCODE = 'P0013';
  EXCEPTION WHEN SQLSTATE 'P0013' THEN
    NULL;
  END;
END $$;
SELECT pg_temp.check('trend fixtures rolled back, list fixtures back',
  pg_temp.listed('60120000003') AND to_regclass('pg_temp.trends_30') IS NULL);

-- ---------------------------------------------------------------------------
-- 8. A few thousand synthetic reports: limit clamp at 100, timings
-- ---------------------------------------------------------------------------
-- 150 identifiers that each meet the bar (3 sources, one with evidence),
-- plus 3000 single-source noise reports over 200 days
SELECT pg_temp.add('phone', '6013' || lpad(i::TEXT, 7, '0'), 'perf_' || i || '_' || j,
                   p_evidence => j = 1, p_age => make_interval(days => (i % 120)),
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
