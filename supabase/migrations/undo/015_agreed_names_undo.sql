-- ============================================
-- UNDO MIGRATION 015 (agreed names)
-- ============================================
-- Removes everything 015_agreed_names.sql added, in one transaction,
-- including the moderators' hidden-name decisions (their audit rows in
-- audit_logs stay). Nothing from 011-014 is touched.
--
-- Run only to take 015 back out. The app code shows no names without 015
-- (it logs "migration 015 not applied?" once) and nothing else changes.
-- Safe to re-run. supabase/tests/agreed_names.sql runs this file and checks
-- that 014 still works afterwards. Afterwards
-- supabase/migrations/checks/015_agreed_names_verify.sql reports FAIL on
-- every row, which is expected.

BEGIN;

DROP FUNCTION IF EXISTS public.admin_restore_reported_name(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.admin_hide_reported_name(TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.get_named_identifier_candidates(INTEGER);
DROP FUNCTION IF EXISTS public.get_reported_name_candidates(TEXT[], TEXT[]);
DROP FUNCTION IF EXISTS public.reported_name_candidates_for(TEXT[], TEXT[], INTEGER);
DROP FUNCTION IF EXISTS public.reported_name_allowed(TEXT, TEXT);
DROP TABLE IF EXISTS public.hidden_reported_names;

COMMIT;
