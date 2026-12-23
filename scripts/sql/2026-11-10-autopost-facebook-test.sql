-- Facebook Test Today: deliberately isolated from weekly AutoPost and its Cron.
-- Apply after 2026-11-09-autopost-test-today.sql.
CREATE TABLE IF NOT EXISTS autopost_test_facebook_publications (
 draft_id TEXT PRIMARY KEY REFERENCES autopost_test_drafts(id),
 status TEXT NOT NULL CHECK(status IN ('approved','publishing','published','unknown')),
 approved_content TEXT NOT NULL,
 approved_at TEXT NOT NULL,
 provider_post_id TEXT,
 provider_url TEXT,
 published_at TEXT,
 error TEXT,
 updated_at TEXT NOT NULL
);
