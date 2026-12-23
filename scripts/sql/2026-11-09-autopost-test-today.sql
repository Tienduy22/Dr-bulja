-- TEST ONLY. Separate from autopost_jobs/autopost_posts.
-- Production cron, publisher and approve endpoint never access these tables.
CREATE TABLE IF NOT EXISTS autopost_test_runs (
 id TEXT PRIMARY KEY, day TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('processing','ready','failed')),
 selected_count INTEGER NOT NULL DEFAULT 0, error TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS autopost_test_drafts (
 id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES autopost_test_runs(id),
 day TEXT NOT NULL, rank INTEGER NOT NULL CHECK(rank IN (1,2)),
 source_path TEXT NOT NULL, source_url TEXT NOT NULL, source_title TEXT NOT NULL,
 page_views INTEGER NOT NULL, channel TEXT NOT NULL CHECK(channel IN ('linkedin','facebook')),
 ai_content TEXT NOT NULL, created_at TEXT NOT NULL,
 UNIQUE(run_id,source_path,channel)
);
CREATE INDEX IF NOT EXISTS ix_autopost_test_drafts_run ON autopost_test_drafts(run_id,rank,channel);
