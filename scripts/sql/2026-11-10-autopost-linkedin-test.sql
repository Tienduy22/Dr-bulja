-- Isolated manual LinkedIn Test Today publication ledger. Apply ONCE to remote D1.
-- Does not alter the existing Facebook publication ledger or scheduled posts.
CREATE TABLE IF NOT EXISTS autopost_test_linkedin_publications (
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
