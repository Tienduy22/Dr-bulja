-- Additive. Trial candidates are never promoted to public verified proofs.
CREATE TABLE IF NOT EXISTS chatbot_graph_one_click (
 id INTEGER PRIMARY KEY CHECK(id=1), status TEXT NOT NULL DEFAULT 'idle' CHECK(status IN ('idle','running','paused','blocked','complete')),
 phase TEXT NOT NULL DEFAULT 'index' CHECK(phase IN ('index','validate','prepare','evaluate','complete')),
 run_id TEXT, last_status TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO chatbot_graph_one_click(id) VALUES(1);
CREATE TABLE IF NOT EXISTS chatbot_graph_trial_runs (
 run_id TEXT PRIMARY KEY REFERENCES chatbot_graph_eval_runs(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS chatbot_graph_trial_proofs (
 run_id TEXT NOT NULL REFERENCES chatbot_graph_trial_runs(run_id), proof_id TEXT NOT NULL REFERENCES chatbot_graph_edge_evidence(id), fingerprint TEXT NOT NULL,
 PRIMARY KEY(run_id,proof_id)
);
