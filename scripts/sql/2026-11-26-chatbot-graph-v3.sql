-- Additive, no deletion or proof approval.
CREATE TABLE IF NOT EXISTS chatbot_graph_v3_runs (
 run_id TEXT PRIMARY KEY REFERENCES chatbot_graph_eval_runs(id),
 targeted_start INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS chatbot_graph_v3_backfill (
 snapshot_id TEXT PRIMARY KEY REFERENCES chatbot_graph_snapshots(id),
 cursor TEXT NOT NULL DEFAULT '',
 complete INTEGER NOT NULL DEFAULT 0 CHECK(complete IN (0,1))
);
