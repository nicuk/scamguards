-- ============================================
-- MIGRATION 012: Only the server writes reports
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent)
--
-- Apply order:
--   1. 011_report_trust.sql
--   2. deploy the app code from the same change (/api/submit, /api/dispute,
--      /api/admin/reports and /api/admin/disputes write with the service
--      role)
--   3. 012_lock_report_writes.sql      (this file)
--   4. optional_reset_auto_verified.sql (optional, owner's call)
--
-- Applying this BEFORE the new code is deployed breaks report submission and
-- disputes: the old routes write with the anon key. The file refuses to run
-- if the current 011 is missing (submit_report, file_dispute,
-- admin_clear_disputed, report_trust_legacy_snapshot) or if
-- check_rate_limit is not SECURITY DEFINER (locking rate_limits would then
-- make every durable rate limit fail open).
--
-- Why: the anon key ships to every browser. 001 let it INSERT into reports
-- and data_points WITH CHECK (true), so anyone could skip /api/submit (rate
-- limit, credibility checks) and insert reports straight through the REST
-- API with is_verified = true. 001 also GRANTed anon UPDATE on reports, but
-- no UPDATE policy existed, so row security blocked those updates; the grant
-- is revoked here anyway. 004 then gave anon EXECUTE on SECURITY DEFINER
-- functions that write: upsert_data_point attaches a data point to ANY
-- report id, so anyone could pin a number onto other people's public reports
-- and push it to HIGH / CRITICAL without a single report of their own.
--
-- What it does:
--   1. reports / data_points: drops the two public-insert policies from 001
--      (exact names); revokes anon INSERT on both and anon UPDATE on reports.
--   2. disputes: drops the public-insert policy from 001; revokes all anon
--      privileges (/api/dispute writes with the service role).
--   3. rate_limits and report_submissions: drop their allow-all policies
--      (names from 002, 003, 004, FULL_SCHEMA); revoke all privileges from
--      anon and authenticated. check_rate_limit (006, SECURITY DEFINER) still
--      works for both roles; nothing else in the app touches either table.
--   4. reporter_reputation and moderation_queue: revoke all anon privileges
--      (003 granted anon SELECT; the allow-all policy on reporter_reputation
--      also let anon write). Their triggers are SECURITY DEFINER. The
--      authenticated role is left alone (see the optional block at the end).
--   5. Functions: revokes EXECUTE from PUBLIC, anon and authenticated on every
--      function from 001-010 / FULL_SCHEMA / FIX_LINTER_WARNINGS that writes
--      or refreshes something and that the app does not call with the anon
--      key; service_role keeps EXECUTE. Functions that only read, and
--      trigger functions (which cannot be called directly), are unchanged.
--   6. storage: drops "Allow image uploads to evidence" (002), which let anon
--      upload into the evidence bucket directly. Uploads now go through
--      /api/submit with the service role. Public read stays.
--
-- anon keeps SELECT on reports and data_points, so search, check pages, the
-- sitemap and recent reports are unaffected.
--
-- ---------------------------------------------------------------------------
-- STEP 0 — run these read-only queries ON THEIR OWN first and keep the
-- output. They show what the live database has, including anything created
-- in the Supabase dashboard that this repo does not know about.
--
-- (a) Policies and grants on the tables this file changes. Stop and decide
--     if a policy or grant other than the ones named above lets anon (or
--     PUBLIC) write any of them. For the optional block at the end, note
--     every policy on reports whose cmd is INSERT, UPDATE, DELETE or ALL and
--     whose roles include authenticated or public.
--
--   SELECT 'policy' AS kind, tablename AS table_name, policyname AS name,
--          array_to_string(roles, ',') AS roles_or_grantee, cmd AS privilege,
--          qual AS using_expr, with_check AS check_expr
--     FROM pg_policies
--    WHERE schemaname = 'public'
--      AND tablename IN ('reports', 'data_points', 'disputes', 'rate_limits',
--                        'report_submissions', 'reporter_reputation',
--                        'moderation_queue')
--   UNION ALL
--   SELECT 'grant', table_name::TEXT, NULL, grantee::TEXT,
--          privilege_type::TEXT, NULL, NULL
--     FROM information_schema.role_table_grants
--    WHERE table_schema = 'public'
--      AND grantee IN ('anon', 'authenticated', 'PUBLIC')
--      AND table_name IN ('reports', 'data_points', 'disputes', 'rate_limits',
--                         'report_submissions', 'reporter_reputation',
--                         'moderation_queue')
--   ORDER BY 1, 2, 4, 5;
--
-- (b) SECURITY DEFINER functions the anon key can execute. Each runs with
--     its owner's rights. Anything listed here that writes and is not in
--     section 5 below (or the keep list after it) needs a decision.
--
--   SELECT p.oid::regprocedure AS function_signature,
--          has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_too
--     FROM pg_proc p
--     JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname = 'public'
--      AND p.prosecdef
--      AND has_function_privilege('anon', p.oid, 'EXECUTE')
--    ORDER BY 1::TEXT;
--
-- (c) Storage policies (section 6). Any other INSERT policy on the evidence
--     bucket that does not name a role also lets anon upload.
--
--   SELECT policyname, cmd, array_to_string(roles, ',') AS roles,
--          qual, with_check
--     FROM pg_policies
--    WHERE schemaname = 'storage' AND tablename = 'objects'
--    ORDER BY policyname;
-- ---------------------------------------------------------------------------

-- ============================================
-- PRECONDITIONS (raise, so nothing below runs)
-- ============================================

DO $$
BEGIN
  IF to_regprocedure('public.submit_report(text, text, text, text, text, numeric, text, text, text, text, text, jsonb)') IS NULL THEN
    RAISE EXCEPTION '012: public.submit_report is missing. Apply 011 and deploy the new app code first.';
  END IF;
  IF to_regprocedure('public.file_dispute(text, text[], text, text, text)') IS NULL
     OR to_regprocedure('public.admin_clear_disputed(uuid, text)') IS NULL
     OR to_regclass('public.report_trust_legacy_snapshot') IS NULL THEN
    RAISE EXCEPTION '012: an older 011 is applied (file_dispute, admin_clear_disputed or report_trust_legacy_snapshot is missing). Apply the current 011 and deploy the new app code first.';
  END IF;

  IF NOT COALESCE((
    SELECT p.prosecdef FROM pg_proc p
     WHERE p.oid = to_regprocedure('public.check_rate_limit(text, text, text, integer, integer)')
  ), FALSE) THEN
    RAISE EXCEPTION '012: public.check_rate_limit(text, text, text, integer, integer) is missing or not SECURITY DEFINER. Apply 006 first: otherwise locking rate_limits makes every durable rate limit fail open.';
  END IF;
END $$;

-- ============================================
-- 1. REPORTS AND DATA POINTS
-- ============================================

DROP POLICY IF EXISTS "Allow public insert of reports" ON public.reports;
DROP POLICY IF EXISTS "Allow public insert of data_points" ON public.data_points;

REVOKE INSERT, UPDATE ON public.reports FROM anon;
REVOKE INSERT ON public.data_points FROM anon;

-- ============================================
-- 2. DISPUTES
-- ============================================

DROP POLICY IF EXISTS "Allow public insert of disputes" ON public.disputes;
REVOKE ALL ON public.disputes FROM anon;

-- ============================================
-- 3. RATE LIMITS AND SUBMISSION LOG (optional tables, guarded)
-- ============================================

DO $$
BEGIN
  IF to_regclass('public.rate_limits') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Allow rate limit operations" ON public.rate_limits;      -- 002
    DROP POLICY IF EXISTS "Allow all rate limit operations" ON public.rate_limits;  -- 003, FULL_SCHEMA
    REVOKE ALL ON public.rate_limits FROM PUBLIC, anon, authenticated;
  END IF;

  IF to_regclass('public.report_submissions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Allow all report_submissions" ON public.report_submissions;  -- 004
    REVOKE ALL ON public.report_submissions FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- ============================================
-- 4. REPUTATION AND MODERATION QUEUE (anon only)
-- ============================================

DO $$
BEGIN
  IF to_regclass('public.reporter_reputation') IS NOT NULL THEN
    REVOKE ALL ON public.reporter_reputation FROM anon;
  END IF;
  IF to_regclass('public.moderation_queue') IS NOT NULL THEN
    REVOKE ALL ON public.moderation_queue FROM anon;
  END IF;
END $$;

-- ============================================
-- 5. FUNCTIONS THAT WRITE OR REFRESH
-- ============================================
-- Revoked from PUBLIC (Postgres default), anon and authenticated (Supabase
-- default privileges grant both), kept for service_role. Skipped with a
-- notice where the function does not exist. Scheduled jobs (pg_cron) run as
-- their owner and are not affected.
--
--   upsert_data_point          004  inserts data points onto any report id
--   refresh_platform_stats     002  refreshes a materialized view; /api/submit
--                                   calls it with the service role
--   refresh_scammer_search_stats 004 refreshes a materialized view
--   cleanup_old_submissions    004  deletes report_submissions rows
--   cleanup_rate_limits        002  deletes rate_limits rows
--   cleanup_old_rate_limits    003  deletes rate_limits rows
--   daily_maintenance          003  refreshes views, deletes audit_logs rows
--
-- Kept as they are (called by the app with the anon key, or read-only):
--   check_rate_limit (006, lib/rate-limit.ts), increment_sponsor_click (005,
--   /api/sponsors/click), get_identifier_trust (011, search and check pages);
--   read-only: check_duplicate_data_point,
--   get_scammer_stats, search_similar, normalize_phone, search_reports,
--   get_report_details, find_duplicate_reports. Already service-role only:
--   record_visit (008/009), submit_report, file_dispute,
--   admin_resolve_dispute, admin_clear_disputed, admin_delete_report (011).
--   Trigger functions (update_updated_at_column,
--   auto_flag_suspicious_report, update_reporter_reputation, and
--   update_report_disputed_status, whose trigger 011 dropped) cannot be
--   called outside a trigger.

DO $$
DECLARE
  v_fn TEXT;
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
    IF to_regprocedure(v_fn) IS NULL THEN
      RAISE NOTICE '012: % not present, skipped', v_fn;
    ELSE
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_fn);
    END IF;
  END LOOP;
END $$;

-- ============================================
-- 6. EVIDENCE BUCKET: no direct anon uploads
-- ============================================
-- Guarded: a database without the storage schema (or without this policy)
-- still applies the rest of the file. If the SQL editor's role may not
-- change storage.objects, this prints a WARNING instead of failing: delete
-- the policy in Dashboard > Storage > Policies, then re-run STEP 0 (c).

DO $$
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN
    RAISE NOTICE '012: storage.objects not found, evidence upload policy skipped';
    RETURN;
  END IF;
  BEGIN
    EXECUTE 'DROP POLICY IF EXISTS "Allow image uploads to evidence" ON storage.objects';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE WARNING '012: could not drop "Allow image uploads to evidence" on storage.objects (%). Delete it in Dashboard > Storage > Policies.', SQLERRM;
  END;
END $$;

-- ---------------------------------------------------------------------------
-- OPTIONAL, COMMENTED OUT — the authenticated role's writes on reports.
--
-- "authenticated" is anyone signed in to this Supabase project, not only the
-- admins: if sign-ups are open, anyone can become authenticated. The admin
-- dashboard no longer writes through the browser (it calls
-- /api/admin/reports, which checks ADMIN_EMAILS and uses the service role),
-- so nothing in the app needs authenticated to write these tables.
--
-- This repo creates no authenticated write policy, but the live database may
-- have one (made in the dashboard so the old browser-side verify/delete
-- worked). Look in STEP 0 (a) for policies on reports, data_points or
-- disputes with cmd INSERT / UPDATE / DELETE / ALL and roles containing
-- authenticated or public. Then, once the new dashboard is deployed and
-- verify / delete work through it, uncomment and fill in:
--
-- DROP POLICY IF EXISTS "<policy name from STEP 0>" ON public.reports;
-- REVOKE INSERT, UPDATE, DELETE ON public.reports FROM authenticated;
-- REVOKE INSERT, UPDATE, DELETE ON public.data_points FROM authenticated;
-- REVOKE INSERT, UPDATE, DELETE ON public.disputes FROM authenticated;
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- AFTER — expected: every column false except the last two (true, true)
--
--   SELECT has_table_privilege('anon', 'public.reports', 'INSERT')       AS anon_insert_reports,
--          has_table_privilege('anon', 'public.reports', 'UPDATE')       AS anon_update_reports,
--          has_table_privilege('anon', 'public.data_points', 'INSERT')   AS anon_insert_data_points,
--          has_table_privilege('anon', 'public.disputes', 'INSERT')      AS anon_insert_disputes,
--          has_table_privilege('anon', 'public.rate_limits', 'SELECT')   AS anon_read_rate_limits,
--          has_table_privilege('anon', 'public.reporter_reputation', 'SELECT') AS anon_read_reputation,
--          has_table_privilege('anon', 'public.moderation_queue', 'SELECT')    AS anon_read_moderation,
--          has_function_privilege('anon', 'public.upsert_data_point(uuid, text, text, text)', 'EXECUTE') AS anon_upsert_data_point,
--          has_table_privilege('anon', 'public.reports', 'SELECT')       AS anon_select_reports,
--          has_table_privilege('anon', 'public.data_points', 'SELECT')   AS anon_select_data_points;
--
-- Then re-run STEP 0 (b): it should list only check_rate_limit,
-- increment_sponsor_click, get_identifier_trust, the read-only
-- check_duplicate_data_point / get_scammer_stats / search_similar and the
-- four trigger functions named in section 5. Anything else was created
-- outside this repo and needs a look.
-- ---------------------------------------------------------------------------
