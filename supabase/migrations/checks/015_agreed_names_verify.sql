-- ============================================
-- VERIFY MIGRATION 015 (agreed names), read only
-- ============================================
-- Run in the Supabase SQL editor after 015_agreed_names.sql. It changes
-- nothing (a READ ONLY transaction that is rolled back) and reads no names.
-- One row per invariant; expected: every row "ok". Before 015 is applied,
-- or after supabase/migrations/undo/015_agreed_names_undo.sql, the rows say
-- FAIL instead of erroring (objects are looked up with to_regclass /
-- to_regprocedure). supabase/tests/agreed_names.sql runs it both ways.

BEGIN READ ONLY;

WITH
tbl AS (
  SELECT to_regclass('public.hidden_reported_names') AS oid
),
fn(ord, sig) AS (
  VALUES
    (1, 'public.reported_name_allowed(text, text)'),
    (2, 'public.reported_name_candidates_for(text[], text[], integer)'),
    (3, 'public.get_reported_name_candidates(text[], text[])'),
    (4, 'public.get_named_identifier_candidates(integer)'),
    (5, 'public.admin_hide_reported_name(text, text, text, text)'),
    (6, 'public.admin_restore_reported_name(text, text, text)')
),
f AS (
  SELECT fn.ord, fn.sig, to_regprocedure(fn.sig) AS oid FROM fn
),
checks(ord, invariant, pass) AS (
  SELECT 0.1, 'hidden_reported_names: table exists', (SELECT oid IS NOT NULL FROM tbl)
  UNION ALL
  SELECT 0.2, 'hidden_reported_names: row level security on',
         COALESCE((SELECT c.relrowsecurity FROM pg_class c, tbl WHERE c.oid = tbl.oid), false)
  UNION ALL
  SELECT 0.3, 'hidden_reported_names: no policies (service role only)',
         COALESCE((SELECT tbl.oid IS NOT NULL
                          AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = tbl.oid)
                     FROM tbl), false)
  UNION ALL
  SELECT 0.4, 'hidden_reported_names: anon has no privileges',
         COALESCE((SELECT NOT has_table_privilege('anon', tbl.oid,
                          'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') FROM tbl), false)
  UNION ALL
  SELECT 0.5, 'hidden_reported_names: authenticated has no privileges',
         COALESCE((SELECT NOT has_table_privilege('authenticated', tbl.oid,
                          'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') FROM tbl), false)
  UNION ALL
  SELECT 0.6, 'hidden_reported_names: service_role can select, insert, delete',
         COALESCE((SELECT has_table_privilege('service_role', tbl.oid, 'SELECT')
                          AND has_table_privilege('service_role', tbl.oid, 'INSERT')
                          AND has_table_privilege('service_role', tbl.oid, 'DELETE') FROM tbl), false)
  UNION ALL
  SELECT f.ord + 0.1, f.sig || ': exists', f.oid IS NOT NULL FROM f
  UNION ALL
  SELECT f.ord + 0.2, f.sig || ': SECURITY INVOKER',
         COALESCE((SELECT NOT p.prosecdef FROM pg_proc p WHERE p.oid = f.oid), false) FROM f
  UNION ALL
  SELECT f.ord + 0.3, f.sig || ': empty search_path',
         COALESCE((SELECT 'search_path=""' = ANY (p.proconfig) FROM pg_proc p WHERE p.oid = f.oid), false) FROM f
  UNION ALL
  SELECT f.ord + 0.4, f.sig || ': not executable by PUBLIC',
         f.oid IS NOT NULL
         AND NOT EXISTS (SELECT 1
                           FROM pg_proc p,
                                aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) a
                          WHERE p.oid = f.oid AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
    FROM f
  UNION ALL
  SELECT f.ord + 0.5, f.sig || ': not executable by anon or authenticated',
         COALESCE(NOT has_function_privilege('anon', f.oid, 'EXECUTE')
                  AND NOT has_function_privilege('authenticated', f.oid, 'EXECUTE'), false) FROM f
  UNION ALL
  SELECT f.ord + 0.6, f.sig || ': executable by service_role',
         COALESCE(has_function_privilege('service_role', f.oid, 'EXECUTE'), false) FROM f
)
SELECT invariant, CASE WHEN pass THEN 'ok' ELSE 'FAIL' END AS result
  FROM checks
 ORDER BY ord;

ROLLBACK;
