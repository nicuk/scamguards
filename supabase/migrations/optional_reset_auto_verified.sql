-- ============================================
-- OPTIONAL: clear "verified" flags that no moderator set
-- ============================================
-- NOT part of the numbered migrations. The owner decides whether to run it.
--
-- Apply order (if at all):
--   1. 011_report_trust.sql
--   2. deploy the app code
--   3. 012_lock_report_writes.sql
--   4. this file
--
-- Until this change, /api/submit set reports.is_verified = true by itself
-- whenever an evidence file uploaded or the heuristic credibility score was
-- "high". Those rows say "verified" although nobody checked them. From now on
-- only a moderator sets is_verified, through /api/admin/reports.
--
-- There is no reliable record of which verified rows a moderator set:
-- audit_logs is not proof (the anon key could insert into it, and the old
-- dashboard's audit inserts used columns that do not exist, so they failed).
-- So the reset, if run, clears EVERY verified flag; a moderator re-verifies
-- what deserves it. Evidence is untouched: evidence_url stays, and the site
-- shows it separately as "evidence attached".
--
-- Running this file as a whole is harmless: it only runs the PREVIEW below.
-- The reset itself is commented out. To run it, remove the leading "--| "
-- from each line of the RESET block (find "--| ", replace with nothing) and
-- run that block. It first copies every affected id and its old value into
-- reports_verified_backup (service role only), then clears the flags, in one
-- transaction. The UNDO block (lines starting "--undo| ") puts them back.
-- Note: the updated_at trigger from 002 also bumps updated_at on each row.

-- ---------------------------------------------------------------------------
-- PREVIEW (read-only): verified reports by month, with and without evidence.
-- The row with month = NULL is the total.
-- ---------------------------------------------------------------------------
SELECT
  date_trunc('month', r.created_at)::DATE                   AS month,
  COUNT(*)                                                  AS verified,
  COUNT(*) FILTER (WHERE r.evidence_url IS NOT NULL)        AS verified_with_evidence,
  COUNT(*) FILTER (WHERE r.evidence_url IS NULL)            AS verified_without_evidence
FROM public.reports r
WHERE r.is_verified
GROUP BY ROLLUP (date_trunc('month', r.created_at)::DATE)
ORDER BY month NULLS LAST;

-- ---------------------------------------------------------------------------
-- RESET (commented out; see the header)
-- ---------------------------------------------------------------------------
--| BEGIN;
--|
--| CREATE TABLE IF NOT EXISTS public.reports_verified_backup (
--|   report_id UUID PRIMARY KEY,
--|   is_verified BOOLEAN NOT NULL,
--|   backed_up_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
--| );
--| ALTER TABLE public.reports_verified_backup ENABLE ROW LEVEL SECURITY;
--| REVOKE ALL ON public.reports_verified_backup FROM PUBLIC, anon, authenticated;
--| GRANT SELECT, INSERT, DELETE ON public.reports_verified_backup TO service_role;
--|
--| -- A row already in the backup keeps its first-recorded value.
--| INSERT INTO public.reports_verified_backup (report_id, is_verified)
--| SELECT id, is_verified FROM public.reports WHERE is_verified
--| ON CONFLICT (report_id) DO NOTHING;
--|
--| UPDATE public.reports SET is_verified = FALSE WHERE is_verified;
--|
--| COMMIT;

-- ---------------------------------------------------------------------------
-- UNDO (commented out): restore the flags from the backup
-- ---------------------------------------------------------------------------
--undo| UPDATE public.reports r
--undo|    SET is_verified = b.is_verified
--undo|   FROM public.reports_verified_backup b
--undo|  WHERE b.report_id = r.id;
