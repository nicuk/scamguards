-- ============================================
-- TEST: the automatic public list and moderator removals (014)
-- ============================================
-- Runs against a THROWAWAY plain Postgres 17 database, never Supabase, in
-- its own database (run_report_trust.sh runs it after the other suites):
--   bash supabase/tests/run_report_trust.sh
--
-- Order exercised here: 014 refused without 013 -> 011 -> fixtures -> 012
-- -> 013 -> moderator listings made through 013 (listed rows present) ->
-- snapshot of everything the deployed code reads -> 014 -> the same
-- snapshot again (014 changes nothing 013 serves) -> the new list ->
-- 014 again (a no-op).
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
-- 1. 014 refuses to run without 013 (one transaction, as the SQL editor
--    runs a pasted file: nothing is left behind)
-- ---------------------------------------------------------------------------
BEGIN;
\set ON_ERROR_STOP off
\ir ../migrations/014_public_top10.sql
\set ON_ERROR_STOP on
ROLLBACK;
SELECT pg_temp.check('014 before 013: stops, and leaves none of its objects behind',
  (:'LAST_ERROR_MESSAGE' LIKE '%014: the most-reported objects from 013 are missing. Apply 013_leaderboard.sql first.%'
   OR :'LAST_ERROR_MESSAGE' LIKE 'current transaction is aborted%')
  AND to_regclass('public.removed_identifiers') IS NULL
  AND to_regprocedure('public.get_public_leaderboard(integer, text, integer)') IS NULL
  AND to_regprocedure('public.public_leaderboard_bar()') IS NULL);

-- Pre-011 reports: three browser fingerprints, so the legacy snapshot is
-- not empty
INSERT INTO public.reports (id, scam_type, status, reporter_hash)
VALUES ('00000000-0000-0000-0000-00000000a001', 'macau_scam', 'active', 'rh_pre_1'),
       ('00000000-0000-0000-0000-00000000a002', 'macau_scam', 'active', 'rh_pre_2'),
       ('00000000-0000-0000-0000-00000000a003', 'macau_scam', 'active', 'rh_pre_3');
INSERT INTO public.data_points (report_id, type, value, normalized_value)
SELECT id, 'phone', '0120000034', '60120000034' FROM public.reports;
-- Pre-011 reports WITHOUT a fingerprint (013 keys each by its own id):
-- LNF3, three of them naming one number; LNF2, two of them (two post-011
-- sources are added in section 2); LNF1, just one
INSERT INTO public.reports (id, scam_type, status, reporter_hash)
VALUES ('00000000-0000-0000-0000-00000000a011', 'macau_scam', 'active', NULL),
       ('00000000-0000-0000-0000-00000000a012', 'macau_scam', 'active', NULL),
       ('00000000-0000-0000-0000-00000000a013', 'macau_scam', 'active', NULL),
       ('00000000-0000-0000-0000-00000000a021', 'macau_scam', 'active', NULL),
       ('00000000-0000-0000-0000-00000000a022', 'macau_scam', 'active', NULL),
       ('00000000-0000-0000-0000-00000000a031', 'macau_scam', 'active', NULL);
INSERT INTO public.data_points (report_id, type, value, normalized_value)
SELECT id, 'phone', '0120000035', '60120000035' FROM public.reports
 WHERE id::TEXT LIKE '%a01_';
INSERT INTO public.data_points (report_id, type, value, normalized_value)
SELECT id, 'phone', '0120000036', '60120000036' FROM public.reports
 WHERE id::TEXT LIKE '%a02_';
INSERT INTO public.data_points (report_id, type, value, normalized_value)
SELECT id, 'phone', '0120000037', '60120000037' FROM public.reports
 WHERE id::TEXT LIKE '%a03_';

\ir ../migrations/011_report_trust.sql

-- ---------------------------------------------------------------------------
-- 2. Fixtures (written as the superuser)
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.add(
  p_type TEXT,
  p_value TEXT,
  p_source TEXT,                       -- NULL = no report_sources row
  p_status TEXT DEFAULT 'active',
  p_evidence BOOLEAN DEFAULT FALSE,
  p_disputed BOOLEAN DEFAULT FALSE,
  p_age INTERVAL DEFAULT INTERVAL '1 hour',
  p_scam_type TEXT DEFAULT 'macau_scam',
  p_reporter_hash TEXT DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.reports
    (scam_type, status, reporter_hash, evidence_url, is_disputed, created_at)
  VALUES
    (p_scam_type, p_status, p_reporter_hash,
     CASE WHEN p_evidence THEN 'https://x.test/e.png' END,
     p_disputed, NOW() - p_age)
  RETURNING id INTO v_id;
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  VALUES (v_id, p_type, p_value, p_value);
  IF p_source IS NOT NULL THEN
    INSERT INTO public.report_sources (report_id, source_hash, template_hash)
    VALUES (v_id, p_source, NULL);
  END IF;
  RETURN v_id;
END $$;

-- P3: exactly 3 separate sources -> on the new list
SELECT pg_temp.add('phone', '60130000003', 'p3_' || i) FROM generate_series(1, 3) i;
-- P2: 2 separate sources -> not
SELECT pg_temp.add('phone', '60130000002', 'p2_' || i) FROM generate_series(1, 2) i;
-- ONE: 6 reports from ONE source -> not
SELECT pg_temp.add('phone', '60130000010', 'one') FROM generate_series(1, 6) i;
-- UNS: 6 unsourced reports (6 fingerprints) + 2 sourced -> 2 sources -> not
SELECT pg_temp.add('phone', '60130000011', NULL, p_reporter_hash => 'rh_u' || i) FROM generate_series(1, 6) i;
SELECT pg_temp.add('phone', '60130000011', 'uns_' || i) FROM generate_series(1, 2) i;
-- PEND: 3 sources, all pending / under_review / removed -> not
SELECT pg_temp.add('phone', '60130000012', 'pend_' || s, s)
  FROM unnest(ARRAY['pending', 'under_review', 'removed']) s;
-- DSP: 4 sources; one report carries a disputed flag with no upheld dispute
-- on record (what the pre-011 trigger did to every anonymous dispute) ->
-- held back, shown to the moderator as probably stale
SELECT pg_temp.add('phone', '60130000020', 'dsp_' || i, p_disputed => i = 4) FROM generate_series(1, 4) i;
-- DSPH: 3 active sources; a HIDDEN report (status removed) carries the flag
-- -> held back in every window
SELECT pg_temp.add('phone', '60130000022', 'dsph_' || i) FROM generate_series(1, 3) i;
SELECT pg_temp.add('phone', '60130000022', 'dsph_old', 'removed', p_disputed => TRUE, p_age => INTERVAL '90 days');
-- UPH: 4 sources, upheld later through admin_resolve_dispute (section 5)
SELECT pg_temp.add('phone', '60130000021', 'uph_' || i) FROM generate_series(1, 4) i;
-- REM: 3 sources, removed and restored (section 5)
SELECT pg_temp.add('phone', '60130000030', 'rem_' || i) FROM generate_series(1, 3) i;
-- WIN: 3 sources 40 days ago -> all time only
SELECT pg_temp.add('phone', '60130000040', 'win_' || i, p_age => INTERVAL '40 days') FROM generate_series(1, 3) i;
-- WK: 3 sources 10 days ago -> all time and 30 days, not 7
SELECT pg_temp.add('phone', '60130000041', 'wk_' || i, p_age => INTERVAL '10 days') FROM generate_series(1, 3) i;
-- TYP: scam types love, love, job, and a free-text type (-> 'other')
SELECT pg_temp.add('phone', '60130000050', 'typ_' || i,
                   p_scam_type => (ARRAY['love_scam', 'love_scam', 'job_scam', 'Call 0123 for refund'])[i])
  FROM generate_series(1, 4) i;
-- ACCT / EMAIL: the other two listable types
SELECT pg_temp.add('bank_account', '5550001111', 'acct_' || i, p_evidence => i = 1) FROM generate_series(1, 3) i;
SELECT pg_temp.add('email', 'seller@x.test', 'mail_' || i) FROM generate_series(1, 3) i;
-- Never listable however strong: other types and values the check page rejects
SELECT pg_temp.add(t, v, 'bad_' || t || v || i)
  FROM generate_series(1, 4) i,
       (VALUES ('whatsapp', '60130000099'), ('name', 'ali bin abu'), ('phone', '6013'),
               ('bank_account', '12345'), ('email', 'Upper@x.test'), ('email', 'a%41b@x.test'),
               ('email', '</script><script>alert(1)</script>@x.co')) AS x(t, v);
-- ONCE: exactly one sourced active report -> on the list (the bar is 1)
SELECT pg_temp.add('bank_account', '5550009999', 'once_1');
-- UNSONLY: 3 unsourced reports (3 fingerprints) and nothing else -> never
-- on the list (a moderator may still remove it pre-emptively)
SELECT pg_temp.add('phone', '60130000013', NULL, p_reporter_hash => 'rh_o' || i) FROM generate_series(1, 3) i;
-- LNF2: two post-011 sources on top of its two fingerprint-less legacy reports
SELECT pg_temp.add('phone', '60120000036', 'lnf2_' || i) FROM generate_series(1, 2) i;

\ir ../migrations/012_lock_report_writes.sql
\ir ../migrations/013_leaderboard.sql

-- ---------------------------------------------------------------------------
-- 3. The live state before 014: moderators listed some identifiers through
--    013, and the deployed code reads 013's functions
-- ---------------------------------------------------------------------------
SELECT public.admin_list_identifier('phone', '60130000003', 'mod@x.test', 'checked');
SELECT public.admin_list_identifier('phone', '60130000021', 'mod@x.test', NULL);
SELECT public.admin_list_identifier('bank_account', '5550001111', 'mod@x.test', NULL);
SELECT pg_temp.check('before 014: three moderator listings exist, and 013 lists only them',
  (SELECT COUNT(*) FROM public.listed_identifiers) = 3
  AND (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, 100)) = 3);

CREATE TEMP TABLE before_013_list AS
SELECT w.days, m.*
  FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days)
  CROSS JOIN LATERAL public.get_most_reported(w.days, NULL, 100) m;
CREATE TEMP TABLE before_013_candidates AS SELECT * FROM public.get_leaderboard_candidates(100);
CREATE TEMP TABLE before_013_bar AS SELECT * FROM public.leaderboard_bar();
CREATE TEMP TABLE before_013_trends AS
SELECT w.days, t.* FROM (VALUES (7), (30)) AS w(days)
  CROSS JOIN LATERAL public.get_scam_trends(w.days) t;
CREATE TEMP TABLE before_013_trust AS
SELECT ids.type, ids.normalized_value, t.*
  FROM (SELECT DISTINCT type, normalized_value FROM public.data_points) ids
  CROSS JOIN LATERAL public.get_identifier_trust(ids.type, ids.normalized_value) t;
CREATE TEMP TABLE before_013_defs AS
SELECT p.oid::regprocedure::TEXT AS fn, md5(pg_get_functiondef(p.oid)) AS def, p.proacl::TEXT AS acl
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public'
   AND p.proname IN ('leaderboard_bar', 'leaderboard_identifier_counts', 'get_most_reported',
                     'get_leaderboard_candidates', 'admin_list_identifier', 'admin_unlist_identifier',
                     'unlist_on_upheld_dispute', 'get_scam_trends', 'get_identifier_trust',
                     'trust_heat_level', 'public_scam_type', 'public_platform');

-- ---------------------------------------------------------------------------
-- 4. 014 on top of 013 with listed rows present: nothing the deployed code
--    reads changes. The owner may already have applied the first version of
--    014 (bar 3, evidence ranked second; kept verbatim in
--    fixtures/014_public_top10_v1_bar3.sql), so apply that first, then this
--    one.
-- ---------------------------------------------------------------------------
\ir fixtures/014_public_top10_v1_bar3.sql
SELECT pg_temp.check('the first version of 014 applied: bar 3',
  (SELECT min_sources = 3 FROM public.public_leaderboard_bar()));
\ir ../migrations/014_public_top10.sql
SELECT pg_temp.check('014 over the first version: bar 1, ranking without evidence, no bar-3 body left anywhere',
  (SELECT min_sources = 1 AND NOT requires_listing FROM public.public_leaderboard_bar())
  AND position('evidence_reports DESC' IN pg_get_functiondef('public.get_public_leaderboard(integer, text, integer)'::regprocedure)) = 0
  AND position('evidence_reports DESC' IN pg_get_functiondef('public.get_public_leaderboard_admin(integer)'::regprocedure)) = 0
  AND (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.prosrc LIKE '%SELECT 3 AS min_sources%') = 1
  AND (SELECT proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.prosrc LIKE '%SELECT 3 AS min_sources%') = 'leaderboard_bar');

CREATE FUNCTION pg_temp.same(a TEXT, b TEXT) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  n INTEGER;
BEGIN
  EXECUTE format('SELECT COUNT(*) FROM ((TABLE %s EXCEPT ALL SELECT * FROM %s) UNION ALL (SELECT * FROM %s EXCEPT ALL TABLE %s)) d',
                 a, b, b, a) INTO n;
  RETURN n = 0;
END $$;

CREATE TEMP TABLE after_013_list AS
SELECT w.days, m.*
  FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days)
  CROSS JOIN LATERAL public.get_most_reported(w.days, NULL, 100) m;
SELECT pg_temp.check('013''s get_most_reported returns the same rows before and after 014 (every window)',
  pg_temp.same('before_013_list', 'after_013_list')
  AND (SELECT COUNT(*) FROM after_013_list WHERE days IS NULL) = 3);
SELECT pg_temp.check('013''s get_leaderboard_candidates and leaderboard_bar are unchanged by 014',
  pg_temp.same('before_013_candidates', '(SELECT * FROM public.get_leaderboard_candidates(100)) c')
  AND pg_temp.same('before_013_bar', '(SELECT * FROM public.leaderboard_bar()) b')
  AND (SELECT requires_listing FROM public.leaderboard_bar()));
SELECT pg_temp.check('get_scam_trends and get_identifier_trust return the same rows after 014',
  pg_temp.same('before_013_trends',
               '(SELECT w.days, t.* FROM (VALUES (7), (30)) AS w(days) CROSS JOIN LATERAL public.get_scam_trends(w.days) t) x')
  AND pg_temp.same('before_013_trust',
               '(SELECT ids.type, ids.normalized_value, t.* FROM (SELECT DISTINCT type, normalized_value FROM public.data_points) ids CROSS JOIN LATERAL public.get_identifier_trust(ids.type, ids.normalized_value) t) x'));
SELECT pg_temp.check('014 leaves every 013 function definition and grant as it was, and the trigger in place',
  pg_temp.same('before_013_defs',
    '(SELECT p.oid::regprocedure::TEXT, md5(pg_get_functiondef(p.oid)), p.proacl::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = ''public'' AND p.proname IN (''leaderboard_bar'', ''leaderboard_identifier_counts'', ''get_most_reported'', ''get_leaderboard_candidates'', ''admin_list_identifier'', ''admin_unlist_identifier'', ''unlist_on_upheld_dispute'', ''get_scam_trends'', ''get_identifier_trust'', ''trust_heat_level'', ''public_scam_type'', ''public_platform'')) d')
  AND (SELECT COUNT(*) FROM before_013_defs) = 12
  AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'unlist_on_upheld_dispute' AND NOT tgisinternal)
  AND (SELECT COUNT(*) FROM public.listed_identifiers) = 3
  AND has_table_privilege('service_role', 'public.listed_identifiers', 'SELECT,INSERT,DELETE'));

-- ---------------------------------------------------------------------------
-- 5. The new list: automatic at 3 separate sources
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.public_on(p_value TEXT, p_days INTEGER DEFAULT NULL) RETURNS BOOLEAN
LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM public.get_public_leaderboard(p_days, NULL, 100) WHERE normalized_value = p_value);
$$;

SELECT pg_temp.check('the new bar: 1 source, no listing step; the old bar still requires listing',
  (SELECT min_sources = 1 AND requires_listing = FALSE FROM public.public_leaderboard_bar())
  AND (SELECT requires_listing FROM public.leaderboard_bar()));
SELECT pg_temp.check('exactly one sourced active report: on the list without any moderator step',
  pg_temp.public_on('5550009999') AND pg_temp.public_on('5550009999', 7)
  AND (SELECT distinct_sources = 1 AND total_reports = 1 AND heat_level = 'LOW'
         FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '5550009999')
  AND pg_temp.public_on('60130000002') AND pg_temp.public_on('60130000003')
  AND pg_temp.public_on('60130000041') AND pg_temp.public_on('5550001111')
  AND pg_temp.public_on('seller@x.test'));
SELECT pg_temp.check('one source filing 6 reports is ONE reporter, ranked below every 2-source entry',
  (SELECT distinct_sources = 1 AND total_reports = 6
     FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '60130000010')
  AND (SELECT MIN(ord) FROM public.get_public_leaderboard(NULL, NULL, 100) WITH ORDINALITY
         AS g(type, normalized_value, value, distinct_sources, total_reports, evidence_reports, first_reported,
              last_reported, top_scam_type, scam_types, heat_level, ord) WHERE distinct_sources = 1)
      > (SELECT MAX(ord) FROM public.get_public_leaderboard(NULL, NULL, 100) WITH ORDINALITY
         AS g(type, normalized_value, value, distinct_sources, total_reports, evidence_reports, first_reported,
              last_reported, top_scam_type, scam_types, heat_level, ord) WHERE distinct_sources = 2));
SELECT pg_temp.check('unsourced reports count for nothing: unsourced-only never appears, anywhere; 6 unsourced + 2 sourced = 2 sources',
  NOT pg_temp.public_on('60130000013') AND NOT pg_temp.public_on('60130000013', 7)
  AND NOT EXISTS (SELECT 1 FROM public.public_leaderboard_counts(NULL) WHERE normalized_value = '60130000013')
  AND NOT EXISTS (SELECT 1 FROM public.get_public_leaderboard_admin(500) WHERE normalized_value = '60130000013')
  AND (SELECT distinct_sources = 2 AND total_reports = 2
         FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '60130000011'));
SELECT pg_temp.check('only active reports count (3 sources, all pending / under review / removed = not listed)',
  NOT pg_temp.public_on('60130000012'));
SELECT pg_temp.check('legacy reports with 3 distinct fingerprints count as 3 sources (listed, no post-011 source)',
  pg_temp.public_on('60120000034')
  AND (SELECT distinct_sources = 3 FROM public.public_leaderboard_counts(NULL) WHERE normalized_value = '60120000034'));
SELECT pg_temp.check('the legacy fixtures are what they claim: all six are in the legacy snapshot, none has a fingerprint, 013 keyed each by its own id',
  (SELECT COUNT(*) FROM public.report_trust_legacy l JOIN public.reports r ON r.id = l.report_id
    WHERE r.id::TEXT LIKE '%a0__' AND r.id::TEXT NOT LIKE '%a00_' AND r.reporter_hash IS NULL) = 6
  AND (SELECT COUNT(DISTINCT source_key) FROM public.report_source_keys k
         JOIN public.data_points dp ON dp.report_id = k.report_id
        WHERE dp.normalized_value = '60120000035') = 3);
SELECT pg_temp.check('3 fingerprint-less legacy reports = ONE source, in every window, on the list and the dashboard alike',
  (SELECT distinct_sources = 1 AND total_reports = 3
     FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '60120000035')
  AND (SELECT distinct_sources = 1 FROM public.get_public_leaderboard(7, NULL, 100) WHERE normalized_value = '60120000035')
  AND (SELECT distinct_sources = 1 FROM public.get_public_leaderboard(30, NULL, 100) WHERE normalized_value = '60120000035')
  AND (SELECT state = 'public' AND distinct_sources = 1
         FROM public.get_public_leaderboard_admin(500) WHERE normalized_value = '60120000035'));
SELECT pg_temp.check('one fingerprint-less legacy report is one source: on the list',
  (SELECT distinct_sources = 1 AND total_reports = 1
     FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '60120000037'));
SELECT pg_temp.check('2 fingerprint-less legacy reports + 2 post-011 sources = 3 sources: public, and the dashboard agrees',
  pg_temp.public_on('60120000036') AND pg_temp.public_on('60120000036', 7)
  AND (SELECT distinct_sources = 3 AND total_reports = 4
         FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '60120000036')
  AND (SELECT state = 'public' AND distinct_sources = 3
         FROM public.get_public_leaderboard_admin(500) WHERE normalized_value = '60120000036'));
CREATE TEMP TABLE consistency_public AS
  SELECT type, normalized_value, distinct_sources FROM public.get_public_leaderboard(NULL, NULL, 100);
SELECT pg_temp.check('the dashboard''s "public" rows are exactly the public list, with the same counts',
  pg_temp.same('consistency_public',
               '(SELECT type, normalized_value, distinct_sources FROM public.get_public_leaderboard_admin(500) WHERE state = ''public'') a'));
-- The day-one preview query in 014's header (copied verbatim)
CREATE TEMP TABLE day_one AS
  SELECT l.type, l.normalized_value, l.distinct_sources,
         (SELECT COUNT(DISTINCT rs.source_hash)
            FROM public.data_points dp
            JOIN public.reports r ON r.id = dp.report_id AND r.status = 'active'
            JOIN public.report_sources rs ON rs.report_id = r.id
           WHERE dp.type = l.type
             AND dp.normalized_value = l.normalized_value) AS post_011_sources
    FROM public.get_public_leaderboard(NULL, NULL, 100) l
   ORDER BY post_011_sources, l.distinct_sources DESC, l.type, l.normalized_value;
SELECT pg_temp.check('day-one preview: one row per public identifier; legacy-only entries show 0 post-011 sources and sort first',
  (SELECT COUNT(*) FROM day_one) = (SELECT COUNT(*) FROM public.get_public_leaderboard(NULL, NULL, 100))
  AND (SELECT post_011_sources FROM day_one WHERE normalized_value = '60120000034') = 0
  AND (SELECT post_011_sources FROM day_one WHERE normalized_value = '60120000036') = 2
  AND (SELECT post_011_sources FROM day_one WHERE normalized_value = '60120000037') = 0
  AND (SELECT normalized_value FROM day_one LIMIT 1) = '60120000034');
SELECT pg_temp.check('other types and values the check page rejects never appear',
  NOT EXISTS (SELECT 1 FROM public.get_public_leaderboard(NULL, NULL, 100)
               WHERE type NOT IN ('phone', 'email', 'bank_account')
                  OR NOT public.leaderboard_value_ok(type, normalized_value))
  AND NOT EXISTS (SELECT 1 FROM public.public_leaderboard_counts(NULL)
                   WHERE normalized_value IN ('60130000099', 'ali bin abu', '6013', '12345',
                                              'Upper@x.test', 'a%41b@x.test',
                                              '</script><script>alert(1)</script>@x.co')));
SELECT pg_temp.check('windows: 40 days ago -> all time only; 10 days ago -> 30 days, not 7',
  pg_temp.public_on('60130000040') AND NOT pg_temp.public_on('60130000040', 30)
  AND NOT pg_temp.public_on('60130000040', 7)
  AND pg_temp.public_on('60130000041', 30) AND NOT pg_temp.public_on('60130000041', 7));
SELECT pg_temp.check('a disputed flag on any report, any status, holds it back in every window',
  NOT pg_temp.public_on('60130000020') AND NOT pg_temp.public_on('60130000022')
  AND NOT pg_temp.public_on('60130000022', 7));
SELECT pg_temp.check('scam types: every type reported, most reported first; free text reads as other',
  (SELECT scam_types = ARRAY['love_scam', 'job_scam', 'other'] AND top_scam_type = 'love_scam'
     FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '60130000050'));
SELECT pg_temp.check('the new list returns no listing date, no hashes, no report ids',
  (SELECT string_agg(a, ',' ORDER BY o) FROM unnest(
         (SELECT proargnames FROM pg_proc WHERE oid = 'public.get_public_leaderboard(integer, text, integer)'::regprocedure))
         WITH ORDINALITY AS x(a, o) WHERE o > 3)
      = 'type,normalized_value,value,distinct_sources,total_reports,evidence_reports,first_reported,last_reported,top_scam_type,scam_types,heat_level');
SELECT pg_temp.check('order: separate sources, then most recent report, then type and value; limit clamped to 100',
  (SELECT bool_and(ok) FROM (
     SELECT COALESCE(
              lag(g.distinct_sources) OVER (ORDER BY g.ord) > g.distinct_sources
              OR (lag(g.distinct_sources) OVER (ORDER BY g.ord) = g.distinct_sources
                  AND (lag(g.last_reported) OVER (ORDER BY g.ord) > g.last_reported
                       OR (lag(g.last_reported) OVER (ORDER BY g.ord) = g.last_reported
                           AND (lag(g.type) OVER (ORDER BY g.ord), lag(g.normalized_value) OVER (ORDER BY g.ord))
                               < (g.type, g.normalized_value)))),
              TRUE) AS ok
       FROM public.get_public_leaderboard(NULL, NULL, 100)
            WITH ORDINALITY AS g(type, normalized_value, value, distinct_sources, total_reports,
                                 evidence_reports, first_reported, last_reported, top_scam_type,
                                 scam_types, heat_level, ord)) x)
  AND (SELECT COUNT(*) FROM public.get_public_leaderboard(NULL, NULL, 2)) = 2
  AND (SELECT COUNT(*) FROM public.get_public_leaderboard(NULL, NULL, 100000))
      = (SELECT COUNT(*) FROM public.get_public_leaderboard(NULL, NULL, 100))
  AND (SELECT COUNT(*) FROM public.get_public_leaderboard(NULL, 'bank_account', 100)) = 2
  -- most entries have 1 source, so recency decides most of the order
  AND (SELECT bool_and(a.last_reported >= b.last_reported)
         FROM public.get_public_leaderboard(NULL, NULL, 100) WITH ORDINALITY
              AS a(type, normalized_value, value, distinct_sources, total_reports, evidence_reports, first_reported,
                   last_reported, top_scam_type, scam_types, heat_level, ord)
         JOIN public.get_public_leaderboard(NULL, NULL, 100) WITH ORDINALITY
              AS b(type, normalized_value, value, distinct_sources, total_reports, evidence_reports, first_reported,
                   last_reported, top_scam_type, scam_types, heat_level, ord)
           ON b.ord > a.ord AND a.distinct_sources = 1 AND b.distinct_sources = 1));
SELECT pg_temp.check('the dashboard view: public rows, and disputed ones with the reason per report',
  (SELECT COUNT(*) FROM public.get_public_leaderboard_admin(100) WHERE state = 'public')
    = (SELECT COUNT(*) FROM public.get_public_leaderboard(NULL, NULL, 100))
  AND (SELECT state = 'disputed'
              AND jsonb_array_length(disputed_reports) = 1
              AND (disputed_reports -> 0 ->> 'upheld_dispute_on_record')::BOOLEAN = FALSE
              AND disputed_reports -> 0 ->> 'status' = 'active'
         FROM public.get_public_leaderboard_admin(100) WHERE normalized_value = '60130000020')
  AND (SELECT disputed_reports -> 0 ->> 'status' = 'removed'
         FROM public.get_public_leaderboard_admin(100) WHERE normalized_value = '60130000022'));

-- ---------------------------------------------------------------------------
-- 6. Remove / restore, and upheld disputes
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.remove_it(p_type TEXT, p_value TEXT, p_admin TEXT DEFAULT 'mod@x.test')
RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.admin_remove_identifier(p_type, p_value, p_admin, '  victim account  ');
  RETURN 'removed';
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE;
END $$;

-- Side effects run in their own statements: Postgres does not promise the
-- order in which the operands of AND are evaluated.
CREATE TEMP TABLE step (k TEXT PRIMARY KEY, v TEXT);
INSERT INTO step VALUES ('remove_030', pg_temp.remove_it('phone', '60130000030'));
SELECT pg_temp.check('remove: taken off at once, with an audit row holding the moderator and the counts',
  (SELECT v FROM step WHERE k = 'remove_030') = 'removed'
  AND NOT pg_temp.public_on('60130000030')
  AND (SELECT removed_by = 'mod@x.test' AND note = 'victim account'
         FROM public.removed_identifiers WHERE normalized_value = '60130000030')
  AND (SELECT COUNT(*) = 1
              AND bool_and(metadata ->> 'admin' = 'mod@x.test'
                           AND (metadata ->> 'distinct_sources')::INT = 3
                           AND (metadata ->> 'was_public')::BOOLEAN)
         FROM public.audit_logs
        WHERE action = 'admin_remove_identifier' AND metadata ->> 'normalized_value' = '60130000030')
  AND NOT EXISTS (SELECT 1 FROM public.get_public_leaderboard_admin(100) WHERE normalized_value = '60130000030'));
SELECT pg_temp.add('phone', '60130000030', 'rem_more_' || i, p_evidence => TRUE) FROM generate_series(1, 3) i;
SELECT pg_temp.check('a removed identifier stays off however many reports arrive (6 sources now)',
  NOT pg_temp.public_on('60130000030') AND NOT pg_temp.public_on('60130000030', 7)
  AND (SELECT distinct_sources = 6 FROM public.public_leaderboard_counts(NULL) WHERE normalized_value = '60130000030'));
SELECT pg_temp.check('remove refuses: already removed (SG409), blank moderator, bad type or value, nobody reported it (SG422)',
  pg_temp.remove_it('phone', '60130000030') = 'SG409'
  AND pg_temp.remove_it('phone', '60130000003', '  ') = 'SG422'
  AND pg_temp.remove_it('phone', '60130000003', NULL) = 'SG422'
  AND pg_temp.remove_it('whatsapp', '60130000099') = 'SG422'
  AND pg_temp.remove_it('name', 'ali bin abu') = 'SG422'
  AND pg_temp.remove_it(NULL, '60130000003') = 'SG422'
  AND pg_temp.remove_it('email', '</script><script>alert(1)</script>@x.co') = 'SG422'
  AND pg_temp.remove_it('email', 'Upper@x.test') = 'SG422'
  AND pg_temp.remove_it('email', 'a%41b@x.test') = 'SG422'
  AND pg_temp.remove_it('phone', '60139999999') = 'SG422'
  AND pg_temp.public_on('60130000003'));
INSERT INTO step VALUES ('remove_013', pg_temp.remove_it('phone', '60130000013'));
SELECT pg_temp.check('a reported identifier that is not on the list (unsourced only) can be removed in advance (was_public false)',
  (SELECT v FROM step WHERE k = 'remove_013') = 'removed'
  AND (SELECT (metadata ->> 'was_public')::BOOLEAN = FALSE AND (metadata ->> 'distinct_sources')::INT = 0
         FROM public.audit_logs WHERE action = 'admin_remove_identifier'
          AND metadata ->> 'normalized_value' = '60130000013'));
INSERT INTO step VALUES ('remove_9999', pg_temp.remove_it('bank_account', '5550009999'));
INSERT INTO step VALUES ('restore_9999', public.admin_restore_identifier('bank_account', '5550009999', 'mod@x.test') ->> 'restored_by');
SELECT pg_temp.check('a 1-source entry can be removed (was_public true) and restored',
  (SELECT v FROM step WHERE k = 'remove_9999') = 'removed'
  AND (SELECT v FROM step WHERE k = 'restore_9999') = 'mod@x.test'
  AND (SELECT (metadata ->> 'was_public')::BOOLEAN FROM public.audit_logs WHERE action = 'admin_remove_identifier'
          AND metadata ->> 'normalized_value' = '5550009999')
  AND pg_temp.public_on('5550009999'));
INSERT INTO step VALUES ('restore_1', public.admin_restore_identifier('phone', '60130000030', 'mod2@x.test') ->> 'restored_by');
INSERT INTO step VALUES ('restore_2', COALESCE(public.admin_restore_identifier('phone', '60130000030', 'mod2@x.test')::TEXT, 'null'));
SELECT pg_temp.check('restore: back on the list, with an audit row; restoring again returns NULL',
  (SELECT v FROM step WHERE k = 'restore_1') = 'mod2@x.test'
  AND pg_temp.public_on('60130000030')
  AND (SELECT v FROM step WHERE k = 'restore_2') = 'null'
  AND (SELECT COUNT(*) = 1 FROM public.audit_logs
        WHERE action = 'admin_restore_identifier' AND metadata ->> 'normalized_value' = '60130000030'));
DO $$
BEGIN
  PERFORM public.admin_restore_identifier('phone', '60130000013', ' ');
  RAISE EXCEPTION 'FAIL: restore accepted a blank moderator';
EXCEPTION WHEN SQLSTATE 'SG422' THEN
  RAISE NOTICE 'PASS: restore refuses a blank moderator (SG422)';
END $$;

-- An upheld dispute hides it at once; clearing the dispute shows it again
-- (the list is automatic now)
INSERT INTO public.disputes (id, report_id, reason, contact_email, disputed_info, status)
SELECT '00000000-0000-0000-0000-0000000d0001', rs.report_id, 'not me', 'u@x.test', '60130000021', 'pending'
  FROM public.report_sources rs WHERE rs.source_hash = 'uph_1';
SELECT pg_temp.check('a pending dispute does not hide it',
  pg_temp.public_on('60130000021'));
SELECT public.admin_resolve_dispute('00000000-0000-0000-0000-0000000d0001', TRUE, 'mod@x.test');
SELECT pg_temp.check('upheld dispute: off the list at once; the dashboard shows the upheld dispute on record',
  NOT pg_temp.public_on('60130000021') AND NOT pg_temp.public_on('60130000021', 7)
  AND (SELECT state = 'disputed' AND (disputed_reports -> 0 ->> 'upheld_dispute_on_record')::BOOLEAN
         FROM public.get_public_leaderboard_admin(100) WHERE normalized_value = '60130000021'));
SELECT public.admin_clear_disputed(rs.report_id, 'mod@x.test')
  FROM public.report_sources rs WHERE rs.source_hash = 'uph_1';
SELECT pg_temp.check('cleared dispute: back on the list by itself (no listing step)',
  pg_temp.public_on('60130000021'));

-- ---------------------------------------------------------------------------
-- 7. Privileges
-- ---------------------------------------------------------------------------
SELECT pg_temp.check(format('%s: SECURITY INVOKER, empty search_path, service_role only', p.oid::regprocedure),
  NOT p.prosecdef
  AND p.proconfig @> ARRAY['search_path=""']
  AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
  AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE'))
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public'
   AND p.proname IN ('public_leaderboard_bar', 'leaderboard_value_ok', 'public_leaderboard_counts',
                     'get_public_leaderboard', 'get_public_leaderboard_admin',
                     'admin_remove_identifier', 'admin_restore_identifier');
SELECT pg_temp.check('014 adds exactly 7 functions',
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('public_leaderboard_bar', 'leaderboard_value_ok', 'public_leaderboard_counts',
                        'get_public_leaderboard', 'get_public_leaderboard_admin',
                        'admin_remove_identifier', 'admin_restore_identifier')) = 7);
SELECT pg_temp.check('removed_identifiers: RLS on, nothing for anon / authenticated, service_role reads and writes',
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.removed_identifiers'::regclass)
  AND NOT has_table_privilege('anon', 'public.removed_identifiers', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT has_table_privilege('authenticated', 'public.removed_identifiers', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND has_table_privilege('service_role', 'public.removed_identifiers', 'SELECT,INSERT,DELETE')
  AND NOT has_table_privilege('service_role', 'public.removed_identifiers', 'UPDATE'));

DO $$
DECLARE
  r TEXT;
  n INTEGER;
BEGIN
  SET ROLE service_role;
  SELECT COUNT(*) INTO n FROM public.get_public_leaderboard();
  PERFORM pg_temp.check(format('service_role can execute get_public_leaderboard (%s rows)', n), n >= 8);
  SELECT COUNT(*) INTO n FROM public.get_public_leaderboard_admin();
  PERFORM pg_temp.check(format('service_role can execute get_public_leaderboard_admin (%s rows)', n), n >= 10);
  SELECT COUNT(*) INTO n FROM public.removed_identifiers;
  PERFORM pg_temp.check('service_role can read removed_identifiers', n = 1);
  PERFORM pg_temp.check('service_role can remove (audit row included)',
    (public.admin_remove_identifier('email', 'seller@x.test', 'mod@x.test') ->> 'type') = 'email');
  PERFORM pg_temp.check('service_role can restore (audit row included)',
    public.admin_restore_identifier('email', 'seller@x.test', 'mod@x.test') IS NOT NULL);
  RESET ROLE;

  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET ROLE %I', r);
    BEGIN
      PERFORM 1 FROM public.get_public_leaderboard() LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute get_public_leaderboard', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute get_public_leaderboard', r;
    END;
    BEGIN
      PERFORM 1 FROM public.get_public_leaderboard_admin() LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute get_public_leaderboard_admin', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute get_public_leaderboard_admin', r;
    END;
    BEGIN
      PERFORM 1 FROM public.public_leaderboard_counts(NULL) LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute public_leaderboard_counts', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute public_leaderboard_counts', r;
    END;
    BEGIN
      PERFORM 1 FROM public.public_leaderboard_bar();
      RAISE EXCEPTION 'FAIL: % can execute public_leaderboard_bar', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute public_leaderboard_bar', r;
    END;
    BEGIN
      PERFORM public.leaderboard_value_ok('phone', '60130000003');
      RAISE EXCEPTION 'FAIL: % can execute leaderboard_value_ok', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute leaderboard_value_ok', r;
    END;
    BEGIN
      PERFORM public.admin_remove_identifier('phone', '60130000003', 'x', NULL);
      RAISE EXCEPTION 'FAIL: % can execute admin_remove_identifier', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute admin_remove_identifier', r;
    END;
    BEGIN
      PERFORM public.admin_restore_identifier('phone', '60130000013', 'x');
      RAISE EXCEPTION 'FAIL: % can execute admin_restore_identifier', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute admin_restore_identifier', r;
    END;
    BEGIN
      PERFORM 1 FROM public.removed_identifiers LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can read removed_identifiers', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot read removed_identifiers', r;
    END;
    BEGIN
      DELETE FROM public.removed_identifiers;
      RAISE EXCEPTION 'FAIL: % can delete from removed_identifiers', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot write removed_identifiers', r;
    END;
    RESET ROLE;
  END LOOP;
END $$;

SELECT pg_temp.check('the removal made before the role checks is still in place',
  EXISTS (SELECT 1 FROM public.removed_identifiers WHERE normalized_value = '60130000013'));

-- ---------------------------------------------------------------------------
-- 8. Re-running 014 is a no-op
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE rerun_before AS
SELECT w.days, m.*
  FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days)
  CROSS JOIN LATERAL public.get_public_leaderboard(w.days, NULL, 100) m;
CREATE TEMP TABLE rerun_admin_before AS SELECT * FROM public.get_public_leaderboard_admin(100);
CREATE TEMP TABLE rerun_removed_before AS SELECT * FROM public.removed_identifiers;
CREATE TEMP TABLE rerun_defs_before AS
SELECT p.oid::regprocedure::TEXT AS fn, md5(pg_get_functiondef(p.oid)) AS def, p.proacl::TEXT AS acl
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public';
CREATE TEMP TABLE rerun_audit_before AS SELECT COUNT(*) AS n FROM public.audit_logs;
CREATE TEMP TABLE rerun_acl_before AS
SELECT relacl::TEXT AS acl, relrowsecurity FROM pg_class WHERE oid = 'public.removed_identifiers'::regclass;

\ir ../migrations/014_public_top10.sql

SELECT pg_temp.check('014 again: the same list, dashboard rows, removals, functions, grants and audit log',
  pg_temp.same('rerun_before',
    '(SELECT w.days, m.* FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days) CROSS JOIN LATERAL public.get_public_leaderboard(w.days, NULL, 100) m) x')
  AND pg_temp.same('rerun_admin_before', '(SELECT * FROM public.get_public_leaderboard_admin(100)) x')
  AND pg_temp.same('rerun_removed_before', 'public.removed_identifiers')
  AND pg_temp.same('rerun_defs_before',
    '(SELECT p.oid::regprocedure::TEXT, md5(pg_get_functiondef(p.oid)), p.proacl::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = ''public'') x')
  AND (SELECT n FROM rerun_audit_before) = (SELECT COUNT(*) FROM public.audit_logs)
  AND pg_temp.same('rerun_acl_before',
    '(SELECT relacl::TEXT, relrowsecurity FROM pg_class WHERE oid = ''public.removed_identifiers''::regclass) x'));
SELECT pg_temp.check('and 013''s list still serves only the moderator-listed rows',
  (SELECT COUNT(*) FROM public.get_most_reported(NULL, NULL, 100))
    = (SELECT COUNT(*) FROM public.listed_identifiers li
        WHERE EXISTS (SELECT 1 FROM public.get_most_reported(NULL, NULL, 100) m
                       WHERE m.type = li.type AND m.normalized_value = li.normalized_value)));

SELECT 'ALL PUBLIC TOP 10 CHECKS PASSED' AS result;
