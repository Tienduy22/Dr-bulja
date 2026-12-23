-- OPT-IN ONLY: clear the completed draft-only test from Nov 10, 2026 (Bangkok).
-- Re-running Test Today afterward makes 4 new Workers AI requests (or up to 8 with retries).
-- Never reset a running ('processing') test. Never touches autopost_posts or weekly jobs.
DELETE FROM autopost_test_drafts
 WHERE day='2026-11-10' AND run_id='today-2026-11-10'
   AND EXISTS (SELECT 1 FROM autopost_test_runs
               WHERE id='today-2026-11-10' AND status IN ('ready','failed'));
DELETE FROM autopost_test_runs
 WHERE id='today-2026-11-10' AND status IN ('ready','failed')
   AND NOT EXISTS (SELECT 1 FROM autopost_test_drafts WHERE run_id='today-2026-11-10');
