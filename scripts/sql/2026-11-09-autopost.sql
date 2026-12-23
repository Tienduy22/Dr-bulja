-- Separate from EmDash content tables. Run once against the intended D1.
CREATE TABLE IF NOT EXISTS autopost_settings (
  id INTEGER PRIMARY KEY CHECK (id=1), enabled INTEGER NOT NULL DEFAULT 0,
  linkedin_enabled INTEGER NOT NULL DEFAULT 0, facebook_enabled INTEGER NOT NULL DEFAULT 0,
  require_approval INTEGER NOT NULL DEFAULT 1,
  linkedin_day1 INTEGER NOT NULL DEFAULT 2 CHECK(linkedin_day1 BETWEEN 1 AND 7),
  linkedin_day2 INTEGER NOT NULL DEFAULT 5 CHECK(linkedin_day2 BETWEEN 1 AND 7),
  facebook_day1 INTEGER NOT NULL DEFAULT 3 CHECK(facebook_day1 BETWEEN 1 AND 7),
  facebook_day2 INTEGER NOT NULL DEFAULT 6 CHECK(facebook_day2 BETWEEN 1 AND 7),
  publish_hour INTEGER NOT NULL DEFAULT 9 CHECK(publish_hour BETWEEN 7 AND 22),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO autopost_settings (id) VALUES (1);
CREATE TABLE IF NOT EXISTS autopost_jobs (
 id TEXT PRIMARY KEY, week_start TEXT NOT NULL UNIQUE, week_end TEXT NOT NULL,
 status TEXT NOT NULL, selected_count INTEGER NOT NULL DEFAULT 0,
 error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS autopost_candidates (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES autopost_jobs(id), source_path TEXT NOT NULL,
 source_url TEXT NOT NULL, page_views INTEGER NOT NULL, rank INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(job_id,source_path)
);
CREATE TABLE IF NOT EXISTS autopost_posts (
 id TEXT PRIMARY KEY, job_id TEXT NOT NULL REFERENCES autopost_jobs(id), candidate_id TEXT NOT NULL REFERENCES autopost_candidates(id),
 source_url TEXT NOT NULL, source_title TEXT NOT NULL, channel TEXT NOT NULL CHECK(channel IN ('linkedin','facebook')),
 ai_content TEXT NOT NULL, prompt_version TEXT NOT NULL, scheduled_at TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','scheduled','publishing','published','failed','cancelled','unknown')),
 approval_at TEXT, provider_post_id TEXT, provider_url TEXT, published_at TEXT,
 retry_count INTEGER NOT NULL DEFAULT 0, last_error TEXT, lock_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 dedupe_key TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS ix_autopost_posts_due ON autopost_posts (status,scheduled_at);
CREATE INDEX IF NOT EXISTS ix_autopost_posts_job ON autopost_posts(job_id);
CREATE TABLE IF NOT EXISTS autopost_publish_logs (
 id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES autopost_posts(id), channel TEXT NOT NULL,
 event TEXT NOT NULL, provider_post_id TEXT, error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_autopost_logs_post ON autopost_publish_logs(post_id,created_at);
