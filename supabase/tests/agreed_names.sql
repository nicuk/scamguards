-- ============================================
-- TEST: name candidates and hidden names (015)
-- ============================================
-- Runs against a THROWAWAY plain Postgres 17 database, never Supabase, in
-- its own database (run_report_trust.sh runs it after the other suites):
--   bash supabase/tests/run_report_trust.sh
--
-- Order exercised here: 015 refused without 014 -> pre-011 reports -> 011
-- -> fixtures -> 012 -> 013 -> 014 -> snapshot of the list -> 015 -> the
-- same list (015 changes nothing 014 serves) -> candidates -> the named
-- identifiers the dashboard lists -> hide / restore -> privileges -> 015
-- again (a no-op) -> migrations/undo/015_agreed_names_undo.sql (015 gone,
-- 014 unchanged) -> 015 once more. migrations/checks/015_agreed_names_verify.sql
-- runs as written, and as a view (run_report_trust.sh) read before 015
-- (every row FAIL), after it (every row ok), after the undo (FAIL) and at
-- the end (ok).
--
-- Which name is "agreed" is decided by the app (lib/agreed-names.ts); this
-- file checks what the database hands it: which reports count, how sources
-- are numbered, and what is never returned.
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

CREATE FUNCTION pg_temp.same(a TEXT, b TEXT) RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE
  n INTEGER;
BEGIN
  EXECUTE format('SELECT COUNT(*) FROM ((TABLE %s EXCEPT ALL SELECT * FROM %s) UNION ALL (SELECT * FROM %s EXCEPT ALL TABLE %s)) d',
                 a, b, b, a) INTO n;
  RETURN n = 0;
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
-- 1. 015 refuses to run without 014 (one transaction, as the SQL editor
--    runs a pasted file: nothing is left behind)
-- ---------------------------------------------------------------------------
BEGIN;
\set ON_ERROR_STOP off
\ir ../migrations/015_agreed_names.sql
\set ON_ERROR_STOP on
ROLLBACK;
SELECT pg_temp.check('015 before 014: stops, and leaves none of its objects behind',
  (:'LAST_ERROR_MESSAGE' LIKE '%015: the public list objects from 014 are missing. Apply 014_public_top10.sql first.%'
   OR :'LAST_ERROR_MESSAGE' LIKE 'current transaction is aborted%')
  AND to_regclass('public.hidden_reported_names') IS NULL
  AND to_regprocedure('public.get_reported_name_candidates(text[], text[])') IS NULL
  AND to_regprocedure('public.admin_hide_reported_name(text, text, text, text)') IS NULL);

-- A report with one identifier and any number of names / company names.
-- Written as the superuser. p_source NULL = no report_sources row (a
-- pre-011 report when written before 011, an unsourced one after).
CREATE FUNCTION pg_temp.add(
  p_type TEXT,
  p_value TEXT,
  p_source TEXT,
  p_names TEXT[] DEFAULT ARRAY[]::TEXT[],
  p_companies TEXT[] DEFAULT ARRAY[]::TEXT[],
  p_status TEXT DEFAULT 'active',
  p_disputed BOOLEAN DEFAULT FALSE,
  p_age INTERVAL DEFAULT INTERVAL '1 hour',
  p_reporter_hash TEXT DEFAULT NULL
) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE
  v_id UUID;
  v_name TEXT;
BEGIN
  INSERT INTO public.reports (scam_type, status, reporter_hash, is_disputed, created_at)
  VALUES ('online_purchase', p_status, p_reporter_hash, p_disputed, NOW() - p_age)
  RETURNING id INTO v_id;
  INSERT INTO public.data_points (report_id, type, value, normalized_value)
  VALUES (v_id, p_type, p_value, p_value);
  FOREACH v_name IN ARRAY p_names LOOP
    INSERT INTO public.data_points (report_id, type, value, normalized_value)
    VALUES (v_id, 'name', v_name, lower(btrim(v_name)));
  END LOOP;
  FOREACH v_name IN ARRAY p_companies LOOP
    INSERT INTO public.data_points (report_id, type, value, normalized_value)
    VALUES (v_id, 'company', v_name, lower(btrim(v_name)));
  END LOOP;
  IF p_source IS NOT NULL THEN
    INSERT INTO public.report_sources (report_id, source_hash, template_hash)
    VALUES (v_id, p_source, NULL);
  END IF;
  RETURN v_id;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Pre-011 reports (the legacy snapshot 011 takes)
-- ---------------------------------------------------------------------------
-- LEGFP: two legacy reports with DIFFERENT browser fingerprints, same name
-- -> one source (a client-supplied fingerprint never separates reporters)
INSERT INTO public.reports (id, scam_type, status, reporter_hash)
VALUES ('00000000-0000-0000-0000-00000000b001', 'online_purchase', 'active', 'rh_fp_1'),
       ('00000000-0000-0000-0000-00000000b002', 'online_purchase', 'active', 'rh_fp_2'),
-- LEGNF: two fingerprint-less legacy reports, same name -> one source
       ('00000000-0000-0000-0000-00000000b011', 'online_purchase', 'active', NULL),
       ('00000000-0000-0000-0000-00000000b012', 'online_purchase', 'active', NULL),
-- LEGMIX: one legacy report; a post-011 source with the same name is added
-- in section 3 -> two sources
       ('00000000-0000-0000-0000-00000000b021', 'online_purchase', 'active', 'rh_fp_3');
INSERT INTO public.data_points (report_id, type, value, normalized_value)
SELECT id, 'phone', '60120000050', '60120000050' FROM public.reports WHERE id::TEXT LIKE '%b00_'
UNION ALL
SELECT id, 'name', 'Ali bin Abu Bakar', 'ali bin abu bakar' FROM public.reports WHERE id::TEXT LIKE '%b00_'
UNION ALL
SELECT id, 'phone', '60120000051', '60120000051' FROM public.reports WHERE id::TEXT LIKE '%b01_'
UNION ALL
SELECT id, 'name', 'Siti Aminah binti Yusof', 'siti aminah binti yusof' FROM public.reports WHERE id::TEXT LIKE '%b01_'
UNION ALL
SELECT id, 'phone', '60120000052', '60120000052' FROM public.reports WHERE id::TEXT LIKE '%b02_'
UNION ALL
SELECT id, 'name', 'Tan Ah Kow', 'tan ah kow' FROM public.reports WHERE id::TEXT LIKE '%b02_';

\ir ../migrations/011_report_trust.sql

-- ---------------------------------------------------------------------------
-- 3. Fixtures after 011
-- ---------------------------------------------------------------------------
-- AGR: two sources, two spellings of one name, and a company from a third
SELECT pg_temp.add('phone', '60140000001', 'agr_1', ARRAY['Ahmad Faizal bin Ismail']);
SELECT pg_temp.add('phone', '60140000001', 'agr_2', ARRAY['AHMAD FAIZAL ISMAIL'], p_age => INTERVAL '2 hours');
SELECT pg_temp.add('phone', '60140000001', 'agr_3', p_companies => ARRAY['Faizal Trading Enterprise'], p_age => INTERVAL '3 hours');
-- ONE: one source gives the name twice -> one source number
SELECT pg_temp.add('phone', '60140000002', 'one', ARRAY['Lim Mei Ling'], p_age => i * INTERVAL '1 minute') FROM generate_series(1, 2) i;
-- PEND: two sources, one report pending -> only the active one counts
SELECT pg_temp.add('phone', '60140000003', 'pend_1', ARRAY['Raj Kumar a/l Muthu']);
SELECT pg_temp.add('phone', '60140000003', 'pend_2', ARRAY['Raj Kumar a/l Muthu'], p_status => 'pending');
-- DISP: two sources agree, a third report carries an upheld dispute -> nothing
SELECT pg_temp.add('phone', '60140000004', 'disp_' || i, ARRAY['Wong Kar Wai']) FROM generate_series(1, 2) i;
SELECT pg_temp.add('phone', '60140000004', 'disp_3', p_disputed => TRUE);
-- DISPH: the upheld dispute sits on a HIDDEN report (status removed) -> nothing
SELECT pg_temp.add('phone', '60140000008', 'disph_' || i, ARRAY['Wong Kar Wai']) FROM generate_series(1, 2) i;
SELECT pg_temp.add('phone', '60140000008', 'disph_3', p_status => 'removed', p_disputed => TRUE);
-- REM: two sources agree; a moderator removes the identifier in section 5
SELECT pg_temp.add('phone', '60140000005', 'rem_' || i, ARRAY['Nurul Huda']) FROM generate_series(1, 2) i;
-- HID: two sources agree; a moderator hides the name in section 6
SELECT pg_temp.add('phone', '60140000006', 'hid_' || i, ARRAY['Kumar Selvam']) FROM generate_series(1, 2) i;
-- UNS: two post-011 reports with no report_sources row -> no known source,
-- counts for nothing
SELECT pg_temp.add('phone', '60140000007', NULL, ARRAY['Chong Wei'], p_reporter_hash => 'rh_u' || i) FROM generate_series(1, 2) i;
-- COMP: a bank account with company names only
SELECT pg_temp.add('bank_account', '5550002222', 'comp_1', p_companies => ARRAY['Maju Jaya Sdn Bhd']);
SELECT pg_temp.add('bank_account', '5550002222', 'comp_2', p_companies => ARRAY['MAJU JAYA SDN. BHD.']);
-- MAIL: an email, one name, plus values the database itself drops: blank
-- and over 120 characters
SELECT pg_temp.add('email', 'seller@x.test', 'mail_1', ARRAY['Farah Nadia', '   ', repeat('a', 121)]);
SELECT pg_temp.add('email', 'seller@x.test', 'mail_2', ARRAY['  Farah   Nadia  ', repeat('b', 120)]);
-- LEGMIX's post-011 source
SELECT pg_temp.add('phone', '60120000052', 'legmix_1', ARRAY['TAN AH KOW']);
-- NAMEONE: two sources, but only one gives a name -> not a named identifier
SELECT pg_temp.add('phone', '60140000009', 'nameone_1', ARRAY['Hafiz Rahman']);
SELECT pg_temp.add('phone', '60140000009', 'nameone_2');
-- OTHER: a report naming a DIFFERENT number with a name; its name must not
-- leak into AGR
SELECT pg_temp.add('phone', '60140000099', 'other_1', ARRAY['Someone Else Entirely']);

\ir ../migrations/012_lock_report_writes.sql
\ir ../migrations/013_leaderboard.sql
\ir ../migrations/014_public_top10.sql

-- ---------------------------------------------------------------------------
-- 4. 015 changes nothing 014 serves
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE before_015_list AS
SELECT w.days, m.*
  FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days)
  CROSS JOIN LATERAL public.get_public_leaderboard(w.days, NULL, 100) m;
CREATE TEMP TABLE before_015_admin AS SELECT * FROM public.get_public_leaderboard_admin(100);
CREATE TEMP TABLE before_015_defs AS
SELECT p.oid::regprocedure::TEXT AS fn, md5(pg_get_functiondef(p.oid)) AS def, p.proacl::TEXT AS acl
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public';

-- 015's read-only check as a view (same query; run_report_trust.sh strips
-- its BEGIN READ ONLY / ROLLBACK lines), and the file itself as written
\ir generated/agreed_names_verify_view.sql
\ir ../migrations/checks/015_agreed_names_verify.sql
CREATE FUNCTION pg_temp.verify_rows(p_result TEXT) RETURNS BOOLEAN LANGUAGE sql AS $$
  SELECT COUNT(*) = 42 AND bool_and(result = p_result) FROM verify_015
$$;
SELECT pg_temp.check('the 015 check says FAIL on every row (42) before 015, without erroring',
  pg_temp.verify_rows('FAIL'));

\ir ../migrations/015_agreed_names.sql

SELECT pg_temp.check('the 015 check says ok on every row (42) after 015', pg_temp.verify_rows('ok'));
\ir ../migrations/checks/015_agreed_names_verify.sql

SELECT pg_temp.check('015 leaves 014''s list, its dashboard rows and every existing function and grant as they were',
  pg_temp.same('before_015_list',
    '(SELECT w.days, m.* FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days) CROSS JOIN LATERAL public.get_public_leaderboard(w.days, NULL, 100) m) x')
  AND pg_temp.same('before_015_admin', '(SELECT * FROM public.get_public_leaderboard_admin(100)) x')
  AND NOT EXISTS (
    SELECT 1 FROM before_015_defs b
     WHERE NOT EXISTS (
       SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND p.oid::regprocedure::TEXT = b.fn
          AND md5(pg_get_functiondef(p.oid)) = b.def AND p.proacl::TEXT IS NOT DISTINCT FROM b.acl)));

-- The candidates of get_reported_name_candidates / get_named_identifier_candidates
-- rows (one row per identifier, its candidates in a JSONB array), flattened
CREATE FUNCTION pg_temp.flat(p_rows JSONB)
RETURNS TABLE(type TEXT, normalized_value TEXT, name_type TEXT, name_value TEXT, source_no INTEGER, reported_at TIMESTAMPTZ)
LANGUAGE sql AS $$
  SELECT r ->> 'type', r ->> 'normalized_value', e ->> 'name_type', e ->> 'name_value',
         (e ->> 'source_no')::INTEGER, (e ->> 'reported_at')::TIMESTAMPTZ
    FROM jsonb_array_elements(p_rows) r, jsonb_array_elements(r -> 'candidates') e
$$;
CREATE FUNCTION pg_temp.many(p_types TEXT[], p_values TEXT[])
RETURNS TABLE(type TEXT, normalized_value TEXT, name_type TEXT, name_value TEXT, source_no INTEGER, reported_at TIMESTAMPTZ)
LANGUAGE sql AS $$
  SELECT * FROM pg_temp.flat((SELECT COALESCE(jsonb_agg(to_jsonb(c)), '[]')
                                FROM public.get_reported_name_candidates(p_types, p_values) c))
$$;
-- The candidates for one identifier
CREATE FUNCTION pg_temp.cands(p_type TEXT, p_value TEXT)
RETURNS TABLE(name_type TEXT, name_value TEXT, source_no INTEGER, reported_at TIMESTAMPTZ)
LANGUAGE sql AS $$
  SELECT c.name_type, c.name_value, c.source_no, c.reported_at FROM pg_temp.many(ARRAY[p_type], ARRAY[p_value]) c
$$;
-- The identifiers the dashboard lists as named, in order
CREATE FUNCTION pg_temp.named(p_limit INTEGER DEFAULT 200) RETURNS TEXT[]
LANGUAGE sql AS $$
  SELECT COALESCE(array_agg(c.normalized_value), ARRAY[]::TEXT[])
    FROM public.get_named_identifier_candidates(p_limit) c
$$;
CREATE FUNCTION pg_temp.sources(p_type TEXT, p_value TEXT) RETURNS INTEGER
LANGUAGE sql AS $$ SELECT COUNT(DISTINCT source_no)::INTEGER FROM pg_temp.cands(p_type, p_value) $$;

-- ---------------------------------------------------------------------------
-- 5. What counts
-- ---------------------------------------------------------------------------
SELECT pg_temp.check('AGR: every name and company given with it, one source number per source, newest first',
  (SELECT array_agg(name_type || ':' || name_value || ':' || source_no ORDER BY reported_at DESC)
     FROM pg_temp.cands('phone', '60140000001'))
  = ARRAY['name:Ahmad Faizal bin Ismail:1', 'name:AHMAD FAIZAL ISMAIL:2', 'company:Faizal Trading Enterprise:3']);
SELECT pg_temp.check('the source number is opaque: no source hash in the output',
  NOT EXISTS (SELECT 1 FROM public.get_reported_name_candidates(ARRAY['phone'], ARRAY['60140000001']) c
               WHERE row_to_json(c)::TEXT LIKE '%agr_%'));
SELECT pg_temp.check('a name given with another number does not leak in',
  NOT EXISTS (SELECT 1 FROM pg_temp.cands('phone', '60140000001') WHERE name_value = 'Someone Else Entirely'));
SELECT pg_temp.check('ONE: one source giving the name twice is one source',
  (SELECT COUNT(*) FROM pg_temp.cands('phone', '60140000002')) = 2
  AND pg_temp.sources('phone', '60140000002') = 1);
SELECT pg_temp.check('PEND: a pending report does not count',
  (SELECT COUNT(*) FROM pg_temp.cands('phone', '60140000003')) = 1);
SELECT pg_temp.check('LEGFP: two pre-011 reports with different browser fingerprints are ONE source',
  (SELECT COUNT(*) FROM pg_temp.cands('phone', '60120000050')) = 2
  AND pg_temp.sources('phone', '60120000050') = 1);
SELECT pg_temp.check('LEGNF: two fingerprint-less pre-011 reports are ONE source',
  (SELECT COUNT(*) FROM pg_temp.cands('phone', '60120000051')) = 2
  AND pg_temp.sources('phone', '60120000051') = 1);
SELECT pg_temp.check('LEGMIX: a pre-011 report plus one post-011 source are two sources',
  pg_temp.sources('phone', '60120000052') = 2);
SELECT pg_temp.check('UNS: reports without a known source count for nothing',
  NOT EXISTS (SELECT 1 FROM pg_temp.cands('phone', '60140000007')));
SELECT pg_temp.check('DISP / DISPH: an upheld dispute on any report (even a hidden one) returns nothing',
  NOT EXISTS (SELECT 1 FROM pg_temp.cands('phone', '60140000004'))
  AND NOT EXISTS (SELECT 1 FROM pg_temp.cands('phone', '60140000008')));
SELECT pg_temp.check('COMP: company names on a bank account, two sources',
  (SELECT array_agg(name_type ORDER BY source_no) FROM pg_temp.cands('bank_account', '5550002222')) = ARRAY['company', 'company']
  AND pg_temp.sources('bank_account', '5550002222') = 2);
SELECT pg_temp.check('MAIL: trimmed; blank and over-120-character values dropped (exactly 120 kept)',
  (SELECT array_agg(name_value ORDER BY name_value COLLATE "C") FROM pg_temp.cands('email', 'seller@x.test'))
  = ARRAY['Farah   Nadia', 'Farah Nadia', repeat('b', 120)]);
SELECT pg_temp.check('several identifiers in one call: ONE row each (whatever PostgREST''s row cap), each with its own source numbers',
  (SELECT COUNT(*) FROM public.get_reported_name_candidates(
            ARRAY['phone', 'bank_account', 'email', 'phone'],
            ARRAY['60140000001', '5550002222', 'seller@x.test', '60140000001'])) = 3
  AND (SELECT jsonb_array_length(c.candidates) FROM public.get_reported_name_candidates(
            ARRAY['phone', 'email'], ARRAY['60140000001', 'seller@x.test']) c WHERE c.type = 'phone') = 3
  AND (SELECT MAX(c.source_no)
         FROM pg_temp.many(ARRAY['phone', 'email'], ARRAY['60140000001', 'seller@x.test']) c
        WHERE c.type = 'email') = 2);
SELECT pg_temp.check('values the list cannot show return nothing (other types, bad values, NULL arrays)',
  NOT EXISTS (SELECT 1 FROM public.get_reported_name_candidates(
                ARRAY['whatsapp', 'name', 'phone', 'email', 'phone'],
                ARRAY['60140000001', 'ali bin abu bakar', '6014', 'Seller@x.test', NULL]))
  AND NOT EXISTS (SELECT 1 FROM public.get_reported_name_candidates(NULL, NULL))
  AND NOT EXISTS (SELECT 1 FROM public.get_reported_name_candidates(ARRAY['phone'], NULL)));
SELECT pg_temp.check('the internal reader never takes more than 500 pairs',
  NOT EXISTS (SELECT 1 FROM public.reported_name_candidates_for(
                array_fill('phone'::TEXT, ARRAY[500]) || ARRAY['phone'],
                array_fill('60149999999'::TEXT, ARRAY[500]) || ARRAY['60140000001'], 1000))
  AND EXISTS (SELECT 1 FROM public.reported_name_candidates_for(
                array_fill('phone'::TEXT, ARRAY[499]) || ARRAY['phone'],
                array_fill('60149999999'::TEXT, ARRAY[499]) || ARRAY['60140000001'], 1000))
  AND NOT EXISTS (SELECT 1 FROM public.reported_name_candidates_for(ARRAY['phone'], ARRAY['60140000001'], NULL))
  AND NOT EXISTS (SELECT 1 FROM public.reported_name_candidates_for(ARRAY['phone'], ARRAY['60140000001'], -1)));
SELECT pg_temp.check('at most 100 pairs are read: the 101st is ignored',
  NOT EXISTS (SELECT 1 FROM public.get_reported_name_candidates(
                array_fill('phone'::TEXT, ARRAY[100]) || ARRAY['phone'],
                array_fill('60149999999'::TEXT, ARRAY[100]) || ARRAY['60140000001']))
  AND EXISTS (SELECT 1 FROM public.get_reported_name_candidates(
                array_fill('phone'::TEXT, ARRAY[99]) || ARRAY['phone'],
                array_fill('60149999999'::TEXT, ARRAY[99]) || ARRAY['60140000001'])));

-- The dashboard's list of every identifier that could show a name
SELECT pg_temp.check('named identifiers: exactly those with names from 2+ counted sources and nothing holding them back',
  (SELECT array_agg(v ORDER BY v) FROM unnest(pg_temp.named()) v)
  = ARRAY['5550002222', '60120000052', '60140000001', '60140000005', '60140000006', 'seller@x.test']);
CREATE TEMP TABLE named_flat AS
SELECT * FROM pg_temp.flat((SELECT jsonb_agg(to_jsonb(c)) FROM public.get_named_identifier_candidates() c));
SELECT pg_temp.check('named identifiers: one row each, the same candidates as the list reads',
  (SELECT COUNT(*) FROM public.get_named_identifier_candidates()) = 6
  AND pg_temp.same(
    'named_flat',
    '(SELECT * FROM pg_temp.many(ARRAY[''bank_account'', ''phone'', ''phone'', ''phone'', ''phone'', ''email''], ARRAY[''5550002222'', ''60120000052'', ''60140000001'', ''60140000005'', ''60140000006'', ''seller@x.test''])) y'));
SELECT pg_temp.check('named identifiers: newest first; the limit is at least 1 and at most 500',
  pg_temp.named(1) = ARRAY[(SELECT c.normalized_value FROM public.get_named_identifier_candidates() c
                              ORDER BY (SELECT MAX((e ->> 'reported_at')::TIMESTAMPTZ) FROM jsonb_array_elements(c.candidates) e) DESC
                              LIMIT 1)]
  AND pg_temp.named(1) = (pg_temp.named())[1:1]
  AND cardinality(pg_temp.named(0)) = 1
  AND cardinality(pg_temp.named(NULL)) = 6
  AND cardinality(pg_temp.named(100000)) = 6);

-- A moderator removal hides the names with the identifier; restoring it
-- brings them back
SELECT pg_temp.check('REM: names are there before the removal', pg_temp.sources('phone', '60140000005') = 2);
SELECT public.admin_remove_identifier('phone', '60140000005', 'mod@x.test', 'test');
SELECT pg_temp.check('REM: a removed identifier returns no names, and is not a named identifier',
  NOT EXISTS (SELECT 1 FROM pg_temp.cands('phone', '60140000005'))
  AND NOT '60140000005' = ANY (pg_temp.named()));
SELECT public.admin_restore_identifier('phone', '60140000005', 'mod@x.test');
SELECT pg_temp.check('REM: restored, its names are back', pg_temp.sources('phone', '60140000005') = 2
  AND '60140000005' = ANY (pg_temp.named()));

-- ---------------------------------------------------------------------------
-- 6. Hide and restore a name
-- ---------------------------------------------------------------------------
CREATE FUNCTION pg_temp.hide_it(p_type TEXT, p_value TEXT, p_admin TEXT DEFAULT 'mod@x.test')
RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  PERFORM public.admin_hide_reported_name(p_type, p_value, p_admin, '  fake name, real person  ');
  RETURN 'hidden';
EXCEPTION WHEN SQLSTATE 'SG422' THEN RETURN 'SG422';
          WHEN SQLSTATE 'SG409' THEN RETURN 'SG409';
END $$;

CREATE TEMP TABLE step (k TEXT PRIMARY KEY, v TEXT);
SELECT pg_temp.check('HID: names are there before hiding', pg_temp.sources('phone', '60140000006') = 2);
INSERT INTO step VALUES ('hide_1', pg_temp.hide_it('phone', '60140000006'));
SELECT pg_temp.check('hide: no names for it any more, the identifier stays on the list, one audit row with the note trimmed',
  (SELECT v FROM step WHERE k = 'hide_1') = 'hidden'
  AND NOT EXISTS (SELECT 1 FROM pg_temp.cands('phone', '60140000006'))
  AND NOT '60140000006' = ANY (pg_temp.named())
  AND EXISTS (SELECT 1 FROM public.get_public_leaderboard(NULL, NULL, 100) WHERE normalized_value = '60140000006')
  AND (SELECT hidden_by = 'mod@x.test' AND note = 'fake name, real person'
         FROM public.hidden_reported_names WHERE normalized_value = '60140000006')
  AND (SELECT COUNT(*) = 1 AND bool_and(metadata ->> 'admin' = 'mod@x.test' AND metadata ->> 'type' = 'phone')
         FROM public.audit_logs
        WHERE action = 'admin_hide_reported_name' AND metadata ->> 'normalized_value' = '60140000006'));
-- dated an hour ahead so it is the newest report of all (the pre-011 ones
-- were written without an age)
SELECT pg_temp.add('phone', '60140000006', 'hid_3', ARRAY['Kumar Selvam'], p_age => INTERVAL '-1 hour');
SELECT pg_temp.check('a hidden name stays hidden however many reports arrive',
  NOT EXISTS (SELECT 1 FROM pg_temp.cands('phone', '60140000006')));
SELECT pg_temp.check('the dashboard list skips it before its limit: its newest report does not take the one slot',
  NOT '60140000006' = ANY (pg_temp.named())
  AND (SELECT max(created_at) FROM public.reports) = (SELECT max(r.created_at) FROM public.reports r
         JOIN public.data_points dp ON dp.report_id = r.id WHERE dp.normalized_value = '60140000006')
  AND cardinality(pg_temp.named(1)) = 1);
SELECT pg_temp.check('hide refuses: already hidden (SG409), blank moderator, bad type or value, nobody reported it (SG422)',
  pg_temp.hide_it('phone', '60140000006') = 'SG409'
  AND pg_temp.hide_it('phone', '60140000001', '  ') = 'SG422'
  AND pg_temp.hide_it('phone', '60140000001', NULL) = 'SG422'
  AND pg_temp.hide_it('whatsapp', '60140000001') = 'SG422'
  AND pg_temp.hide_it('name', 'kumar selvam') = 'SG422'
  AND pg_temp.hide_it(NULL, '60140000001') = 'SG422'
  AND pg_temp.hide_it('email', 'Seller@x.test') = 'SG422'
  AND pg_temp.hide_it('phone', '60149999999') = 'SG422'
  AND pg_temp.sources('phone', '60140000001') = 3);
DO $$
BEGIN
  PERFORM public.admin_restore_reported_name('phone', '60140000006', ' ');
  RAISE EXCEPTION 'FAIL: restore accepted a blank moderator';
EXCEPTION WHEN SQLSTATE 'SG422' THEN
  RAISE NOTICE 'PASS: restoring a name refuses a blank moderator (SG422)';
END $$;
INSERT INTO step VALUES ('restore_1', public.admin_restore_reported_name('phone', '60140000006', 'mod2@x.test') ->> 'restored_by');
INSERT INTO step VALUES ('restore_2', COALESCE(public.admin_restore_reported_name('phone', '60140000006', 'mod2@x.test')::TEXT, 'null'));
SELECT pg_temp.check('restore: names back (three sources now), one audit row; restoring again returns NULL',
  (SELECT v FROM step WHERE k = 'restore_1') = 'mod2@x.test'
  AND pg_temp.sources('phone', '60140000006') = 3
  AND (SELECT v FROM step WHERE k = 'restore_2') = 'null'
  AND (SELECT COUNT(*) = 1 AND bool_and(metadata ->> 'admin' = 'mod2@x.test' AND metadata ->> 'hidden_by' = 'mod@x.test')
         FROM public.audit_logs
        WHERE action = 'admin_restore_reported_name' AND metadata ->> 'normalized_value' = '60140000006'));
SELECT pg_temp.check('a name can be hidden for an identifier that is not on the list (unsourced only)',
  pg_temp.hide_it('phone', '60140000007') = 'hidden');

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
   AND p.proname IN ('reported_name_allowed', 'reported_name_candidates_for', 'get_reported_name_candidates',
                     'get_named_identifier_candidates', 'admin_hide_reported_name', 'admin_restore_reported_name');
SELECT pg_temp.check('015 adds exactly 6 functions',
  (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('reported_name_allowed', 'reported_name_candidates_for', 'get_reported_name_candidates',
                        'get_named_identifier_candidates', 'admin_hide_reported_name', 'admin_restore_reported_name')) = 6
  AND (SELECT COUNT(*) FROM before_015_defs) + 6
      = (SELECT COUNT(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'));
SELECT pg_temp.check('hidden_reported_names: RLS on with no policies, nothing for anon / authenticated, service_role reads and writes',
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.hidden_reported_names'::regclass)
  AND NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'hidden_reported_names')
  AND NOT has_table_privilege('anon', 'public.hidden_reported_names', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT has_table_privilege('authenticated', 'public.hidden_reported_names', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND has_table_privilege('service_role', 'public.hidden_reported_names', 'SELECT,INSERT,DELETE')
  AND NOT has_table_privilege('service_role', 'public.hidden_reported_names', 'UPDATE'));

DO $$
DECLARE
  r TEXT;
  n INTEGER;
BEGIN
  SET ROLE service_role;
  SELECT jsonb_array_length(c.candidates) INTO n
    FROM public.get_reported_name_candidates(ARRAY['phone'], ARRAY['60140000001']) c;
  PERFORM pg_temp.check(format('service_role can read name candidates (%s)', n), n = 3);
  SELECT COUNT(*) INTO n FROM public.get_named_identifier_candidates();
  PERFORM pg_temp.check(format('service_role can list the named identifiers (%s)', n), n = 6);
  SELECT COUNT(*) INTO n FROM public.hidden_reported_names;
  PERFORM pg_temp.check('service_role can read hidden_reported_names', n = 1);
  PERFORM pg_temp.check('service_role can hide a name (audit row included)',
    (public.admin_hide_reported_name('email', 'seller@x.test', 'mod@x.test') ->> 'type') = 'email');
  PERFORM pg_temp.check('service_role can restore a name (audit row included)',
    public.admin_restore_reported_name('email', 'seller@x.test', 'mod@x.test') IS NOT NULL);
  RESET ROLE;

  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    EXECUTE format('SET ROLE %I', r);
    BEGIN
      PERFORM 1 FROM public.get_reported_name_candidates(ARRAY['phone'], ARRAY['60140000001']) LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute get_reported_name_candidates', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute get_reported_name_candidates', r;
    END;
    BEGIN
      PERFORM 1 FROM public.get_named_identifier_candidates() LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute get_named_identifier_candidates', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute get_named_identifier_candidates', r;
    END;
    BEGIN
      PERFORM 1 FROM public.reported_name_candidates_for(ARRAY['phone'], ARRAY['60140000001'], 1) LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can execute reported_name_candidates_for', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute reported_name_candidates_for', r;
    END;
    BEGIN
      PERFORM public.reported_name_allowed('phone', '60140000001');
      RAISE EXCEPTION 'FAIL: % can execute reported_name_allowed', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute reported_name_allowed', r;
    END;
    BEGIN
      PERFORM public.admin_hide_reported_name('phone', '60140000001', 'x', NULL);
      RAISE EXCEPTION 'FAIL: % can execute admin_hide_reported_name', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute admin_hide_reported_name', r;
    END;
    BEGIN
      PERFORM public.admin_restore_reported_name('phone', '60140000007', 'x');
      RAISE EXCEPTION 'FAIL: % can execute admin_restore_reported_name', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot execute admin_restore_reported_name', r;
    END;
    BEGIN
      PERFORM 1 FROM public.hidden_reported_names LIMIT 1;
      RAISE EXCEPTION 'FAIL: % can read hidden_reported_names', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot read hidden_reported_names', r;
    END;
    BEGIN
      DELETE FROM public.hidden_reported_names;
      RAISE EXCEPTION 'FAIL: % can delete from hidden_reported_names', r;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: % cannot write hidden_reported_names', r;
    END;
    RESET ROLE;
  END LOOP;
END $$;

SELECT pg_temp.check('the hidden name from before the role checks is still hidden',
  EXISTS (SELECT 1 FROM public.hidden_reported_names WHERE normalized_value = '60140000007'));

-- ---------------------------------------------------------------------------
-- 8. Re-running 015 is a no-op
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE rerun_cands_before AS
SELECT * FROM public.get_reported_name_candidates(
  ARRAY['phone', 'phone', 'phone', 'bank_account', 'email', 'phone'],
  ARRAY['60140000001', '60140000006', '60120000052', '5550002222', 'seller@x.test', '60140000007']);
CREATE TEMP TABLE rerun_named_before AS SELECT * FROM public.get_named_identifier_candidates();
CREATE TEMP TABLE rerun_hidden_before AS SELECT * FROM public.hidden_reported_names;
CREATE TEMP TABLE rerun_defs_before AS
SELECT p.oid::regprocedure::TEXT AS fn, md5(pg_get_functiondef(p.oid)) AS def, p.proacl::TEXT AS acl
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public';
CREATE TEMP TABLE rerun_audit_before AS SELECT COUNT(*) AS n FROM public.audit_logs;
CREATE TEMP TABLE rerun_acl_before AS
SELECT relacl::TEXT AS acl, relrowsecurity FROM pg_class WHERE oid = 'public.hidden_reported_names'::regclass;

\ir ../migrations/015_agreed_names.sql

SELECT pg_temp.check('015 again: the same candidates, hidden names, functions, grants and audit log',
  pg_temp.same('rerun_cands_before',
    '(SELECT * FROM public.get_reported_name_candidates(ARRAY[''phone'', ''phone'', ''phone'', ''bank_account'', ''email'', ''phone''], ARRAY[''60140000001'', ''60140000006'', ''60120000052'', ''5550002222'', ''seller@x.test'', ''60140000007''])) x')
  AND (SELECT COUNT(*) FROM rerun_cands_before) > 0
  AND pg_temp.same('rerun_named_before', '(SELECT * FROM public.get_named_identifier_candidates()) x')
  AND (SELECT COUNT(*) FROM rerun_named_before) > 0
  AND pg_temp.same('rerun_hidden_before', 'public.hidden_reported_names')
  AND pg_temp.same('rerun_defs_before',
    '(SELECT p.oid::regprocedure::TEXT, md5(pg_get_functiondef(p.oid)), p.proacl::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = ''public'') x')
  AND (SELECT n FROM rerun_audit_before) = (SELECT COUNT(*) FROM public.audit_logs)
  AND pg_temp.same('rerun_acl_before',
    '(SELECT relacl::TEXT, relrowsecurity FROM pg_class WHERE oid = ''public.hidden_reported_names''::regclass) x'));

-- ---------------------------------------------------------------------------
-- 9. migrations/undo/015_agreed_names_undo.sql takes 015 back out and
--    leaves 014 as it was
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE before_undo_list AS
SELECT w.days, m.*
  FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days)
  CROSS JOIN LATERAL public.get_public_leaderboard(w.days, NULL, 100) m;
CREATE TEMP TABLE before_undo_audit AS SELECT COUNT(*) AS n FROM public.audit_logs;

\ir ../migrations/undo/015_agreed_names_undo.sql

SELECT pg_temp.check('undo: 015''s table and all 6 functions are gone; 014''s list, every other function and the audit rows are untouched',
  to_regclass('public.hidden_reported_names') IS NULL
  AND to_regprocedure('public.reported_name_allowed(text, text)') IS NULL
  AND to_regprocedure('public.reported_name_candidates_for(text[], text[], integer)') IS NULL
  AND to_regprocedure('public.get_named_identifier_candidates(integer)') IS NULL
  AND pg_temp.same('before_015_defs',
    '(SELECT p.oid::regprocedure::TEXT, md5(pg_get_functiondef(p.oid)), p.proacl::TEXT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = ''public'') x')
  AND pg_temp.verify_rows('FAIL')
  AND to_regprocedure('public.get_reported_name_candidates(text[], text[])') IS NULL
  AND to_regprocedure('public.admin_hide_reported_name(text, text, text, text)') IS NULL
  AND to_regprocedure('public.admin_restore_reported_name(text, text, text)') IS NULL
  AND pg_temp.same('before_undo_list',
    '(SELECT w.days, m.* FROM (VALUES (NULL::INTEGER), (7), (30)) AS w(days) CROSS JOIN LATERAL public.get_public_leaderboard(w.days, NULL, 100) m) x')
  AND (SELECT n FROM before_undo_audit) = (SELECT COUNT(*) FROM public.audit_logs)
  AND to_regprocedure('public.admin_remove_identifier(text, text, text, text)') IS NOT NULL);

\ir ../migrations/015_agreed_names.sql

\ir ../migrations/undo/015_agreed_names_undo.sql
SELECT pg_temp.check('the undo runs twice without error', to_regclass('public.hidden_reported_names') IS NULL);

\ir ../migrations/015_agreed_names.sql

SELECT pg_temp.check('015 applies again after the undo, with no hidden names, and its check says ok again',
  pg_temp.sources('phone', '60140000001') = 3
  AND (SELECT COUNT(*) FROM public.hidden_reported_names) = 0
  AND pg_temp.verify_rows('ok'));

-- The dashboard list reads at most 500 identifiers (200 by default)
SELECT pg_temp.add('phone', '6015' || lpad(i::TEXT, 7, '0'), 'many_' || i || '_' || s, ARRAY['Siti Nurhaliza'])
  FROM generate_series(1, 501) i, generate_series(1, 2) s;
SELECT pg_temp.check('named identifiers: never more than 500, 200 by default',
  cardinality(pg_temp.named(100000)) = 500
  AND cardinality(pg_temp.named(NULL)) = 200
  AND cardinality(pg_temp.named()) = 200);

SELECT 'ALL AGREED NAMES CHECKS PASSED' AS result;
