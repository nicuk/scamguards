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
-- only the admin dashboard sets is_verified.
--
-- This file resets is_verified to false on every verified report that has no
-- moderator-verify record in audit_logs. Evidence is untouched: evidence_url
-- stays, and the site shows it separately as "evidence attached".
--
-- How a moderator verification is recognised: the admin dashboard inserts an
-- audit_logs row with action = 'admin_verify'. Before this change it wrote the
-- report id to an entity_id column, which is NOT in this repo's audit_logs
-- schema (001/002): unless that column was added in the live database, those
-- inserts failed silently and left no record. From this change on, it writes
-- metadata.report_id. Both shapes are matched below (to_jsonb() avoids an
-- error when entity_id does not exist). daily_maintenance() from 003 also
-- deletes audit_logs older than 90 days, if it is scheduled.
--
-- So the trail may be empty or partial: look at STEP 1 before running STEP 2.
-- If moderator_verify_records is 0 but you know you verified reports by hand,
-- this would clear those too.
--
-- In the Supabase SQL editor, select STEP 1 alone and "Run selected" first.

-- ---------------------------------------------------------------------------
-- STEP 1 (read-only): what would change
-- ---------------------------------------------------------------------------
WITH moderator_verified AS (
  SELECT DISTINCT COALESCE(a.metadata ->> 'report_id', to_jsonb(a) ->> 'entity_id') AS report_id
    FROM public.audit_logs a
   WHERE a.action = 'admin_verify'
)
SELECT
  (SELECT COUNT(*) FROM public.audit_logs WHERE action = 'admin_verify')
    AS moderator_verify_records,
  COUNT(*) FILTER (WHERE r.is_verified)
    AS verified_now,
  COUNT(*) FILTER (WHERE r.is_verified AND mv.report_id IS NOT NULL)
    AS verified_by_moderator_kept,
  COUNT(*) FILTER (WHERE r.is_verified AND mv.report_id IS NULL)
    AS would_be_reset,
  COUNT(*) FILTER (WHERE r.is_verified AND mv.report_id IS NULL AND r.evidence_url IS NOT NULL)
    AS would_be_reset_with_evidence
FROM public.reports r
LEFT JOIN moderator_verified mv ON mv.report_id = r.id::TEXT;

-- ---------------------------------------------------------------------------
-- STEP 2: reset
-- ---------------------------------------------------------------------------
UPDATE public.reports r
   SET is_verified = FALSE
 WHERE r.is_verified
   AND NOT EXISTS (
     SELECT 1
       FROM public.audit_logs a
      WHERE a.action = 'admin_verify'
        AND COALESCE(a.metadata ->> 'report_id', to_jsonb(a) ->> 'entity_id') = r.id::TEXT
   );
