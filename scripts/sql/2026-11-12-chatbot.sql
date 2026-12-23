-- Idempotent, isolated schema. Apply to staging first. Chatbot disabled by default.
CREATE TABLE IF NOT EXISTS chatbot_chunks (
 id TEXT PRIMARY KEY, collection TEXT NOT NULL, entry_id TEXT NOT NULL, slug TEXT NOT NULL,
 title TEXT NOT NULL, url TEXT NOT NULL, heading TEXT NOT NULL DEFAULT '',
 text TEXT NOT NULL, content_hash TEXT NOT NULL, embed_model TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','deleting','failed')),
 embedded_at TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_chatbot_chunks_entry ON chatbot_chunks(collection,entry_id,status);
CREATE TABLE IF NOT EXISTS chatbot_catalog (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL,
 summary TEXT NOT NULL DEFAULT '', updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS chatbot_index_state (
 id TEXT PRIMARY KEY, collection TEXT NOT NULL, slug TEXT NOT NULL,
 content_hash TEXT NOT NULL DEFAULT '', chunk_count INTEGER NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','failed','deleting')),
 retry_count INTEGER NOT NULL DEFAULT 0, next_retry_at TEXT, last_error TEXT,
 indexed_at TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS chatbot_settings (
 id INTEGER PRIMARY KEY CHECK(id=1),enabled INTEGER NOT NULL DEFAULT 0,
 per_visitor_per_10min INTEGER NOT NULL DEFAULT 8,per_visitor_per_day INTEGER NOT NULL DEFAULT 40,
 global_per_day INTEGER NOT NULL DEFAULT 300,min_score REAL NOT NULL DEFAULT 0.69,
 quality_gate_passed INTEGER NOT NULL DEFAULT 0,quality_report_at TEXT
);
INSERT OR IGNORE INTO chatbot_settings(id) VALUES(1);
CREATE TABLE IF NOT EXISTS chatbot_rate (
 bucket TEXT PRIMARY KEY,count INTEGER NOT NULL DEFAULT 0, expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chatbot_logs (
 id TEXT PRIMARY KEY,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 question TEXT NOT NULL,status TEXT NOT NULL,source_urls TEXT NOT NULL DEFAULT '[]',
 top_score REAL,embedding_model TEXT,generation_model TEXT
);
CREATE INDEX IF NOT EXISTS idx_chatbot_logs_created ON chatbot_logs(created_at);

CREATE TABLE IF NOT EXISTS chatbot_secret (id INTEGER PRIMARY KEY CHECK(id=1),salt TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chatbot_golden_results (
 fixture_id INTEGER PRIMARY KEY,kind TEXT NOT NULL,passed INTEGER NOT NULL,
 expected_url TEXT,observed_urls TEXT NOT NULL,score REAL,tested_at TEXT NOT NULL
);
