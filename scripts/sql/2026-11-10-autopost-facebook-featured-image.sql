-- Apply ONCE after 2026-11-10-autopost-facebook-test.sql.
-- Do not reapply: SQLite ALTER TABLE ADD COLUMN is not idempotent.
ALTER TABLE autopost_test_facebook_publications ADD COLUMN image_url TEXT;
ALTER TABLE autopost_test_facebook_publications ADD COLUMN facebook_photo_id TEXT;
