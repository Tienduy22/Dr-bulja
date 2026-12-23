-- Additive, safe to re-run; existing graph snapshots, proofs and cursor are unchanged.
CREATE TABLE IF NOT EXISTS chatbot_graph_index_run (
 id INTEGER PRIMARY KEY CHECK(id=1),
 status TEXT NOT NULL DEFAULT 'idle' CHECK(status IN ('idle','running','complete')),
 started_at TEXT, completed_at TEXT,
 batches INTEGER NOT NULL DEFAULT 0 CHECK(batches>=0),
 last_status TEXT
);
INSERT OR IGNORE INTO chatbot_graph_index_run(id) VALUES(1);
