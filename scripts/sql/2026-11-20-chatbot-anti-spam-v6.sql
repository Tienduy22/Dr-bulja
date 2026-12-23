-- Optional pre-creation on staging. The application also lazily ensures
-- these new isolated tables. Do not drop or reset old rate/chat tables.
CREATE TABLE IF NOT EXISTS chatbot_guard_leases (
 id TEXT PRIMARY KEY, actor TEXT NOT NULL, channel TEXT NOT NULL,
 expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_chatbot_guard_lease_expiry ON chatbot_guard_leases(expires_at);
CREATE TABLE IF NOT EXISTS chatbot_guard_budgets (
 day TEXT NOT NULL, scope TEXT NOT NULL,
 credits INTEGER NOT NULL DEFAULT 0,requests INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(day,scope)
);
CREATE TABLE IF NOT EXISTS chatbot_guard_events (
 day TEXT NOT NULL, channel TEXT NOT NULL, outcome TEXT NOT NULL,
 count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,channel,outcome)
);
