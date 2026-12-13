-- ============================================
-- MIGRATION 012: Only the server writes reports
-- ============================================
-- Run this in Supabase SQL Editor
-- Safe to re-run (idempotent)
--
-- Apply order:
--   1. 011_report_trust.sql
--   2. deploy the app code from the same change (/api/submit and
--      /api/dispute write reports with the service role)
--   3. 012_lock_report_writes.sql      (this file)
--   4. optional_reset_auto_verified.sql (optional, owner's call)
--
-- Applying this BEFORE the new code is deployed breaks report submission:
-- the old /api/submit writes with the anon key.
--
-- Why: 001 let the anon key, which ships to every browser, INSERT into
-- reports and data_points WITH CHECK (true), and UPDATE reports. Anyone could
-- skip /api/submit (rate limit, credibility checks) and insert reports
-- straight through the REST API with is_verified = true.
--
-- What it does, for the anon role only:
--   - drops the two public-insert policies from 001 (by their exact names)
--   - revokes INSERT on reports and data_points
--   - revokes UPDATE on reports
-- anon keeps SELECT, so search, check pages, the sitemap and recent reports
-- are unaffected. The authenticated role is deliberately not touched: the
-- admin dashboard verifies and deletes reports from the browser as a
-- signed-in user, through policies/grants that may exist only in the live
-- database (created in the Supabase dashboard, not in this repo).
--
-- ---------------------------------------------------------------------------
-- STEP 0 — run this read-only query ON ITS OWN first and keep the output.
-- It lists every policy and every grant on the two tables, including any
-- created in the dashboard. If a policy other than the two dropped below lets
-- anon (or PUBLIC) insert, or anon holds INSERT/UPDATE through another path,
-- stop and decide about it before running this file.
--
--   SELECT 'policy' AS kind, tablename AS table_name, policyname AS name,
--          array_to_string(roles, ',') AS roles_or_grantee, cmd AS privilege,
--          qual AS using_expr, with_check AS check_expr
--     FROM pg_policies
--    WHERE schemaname = 'public' AND tablename IN ('reports', 'data_points')
--   UNION ALL
--   SELECT 'grant', table_name::TEXT, NULL, grantee::TEXT,
--          privilege_type::TEXT, NULL, NULL
--     FROM information_schema.role_table_grants
--    WHERE table_schema = 'public' AND table_name IN ('reports', 'data_points')
--   ORDER BY 1, 2, 4, 5;
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Allow public insert of reports" ON public.reports;
DROP POLICY IF EXISTS "Allow public insert of data_points" ON public.data_points;

REVOKE INSERT, UPDATE ON public.reports FROM anon;
REVOKE INSERT ON public.data_points FROM anon;

-- ---------------------------------------------------------------------------
-- AFTER — expected: false, false, false, true, true
--
--   SELECT has_table_privilege('anon', 'public.reports', 'INSERT')     AS anon_insert_reports,
--          has_table_privilege('anon', 'public.reports', 'UPDATE')     AS anon_update_reports,
--          has_table_privilege('anon', 'public.data_points', 'INSERT') AS anon_insert_data_points,
--          has_table_privilege('anon', 'public.reports', 'SELECT')     AS anon_select_reports,
--          has_table_privilege('anon', 'public.data_points', 'SELECT') AS anon_select_data_points;
-- ---------------------------------------------------------------------------
