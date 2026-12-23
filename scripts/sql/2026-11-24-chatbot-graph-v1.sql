-- Additive. Never changes CMS, Vectorize or guard tables.
CREATE TABLE IF NOT EXISTS chatbot_graph_nodes (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('Document','Technology','Material')), label TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chatbot_graph_aliases (
 node_id TEXT NOT NULL REFERENCES chatbot_graph_nodes(id), alias TEXT NOT NULL,
 PRIMARY KEY(node_id,alias)
);
CREATE TABLE IF NOT EXISTS chatbot_graph_documents (
 id TEXT PRIMARY KEY, collection TEXT NOT NULL CHECK(collection IN ('posts','pages','products','services')),
 entry_id TEXT NOT NULL, active_snapshot TEXT, UNIQUE(collection,entry_id)
);
CREATE TABLE IF NOT EXISTS chatbot_graph_snapshots (
 id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES chatbot_graph_documents(id),
 content_hash TEXT NOT NULL, revision_id TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('building','active','retired')),
 cursor TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(document_id,content_hash,revision_id)
);
CREATE INDEX IF NOT EXISTS idx_graph_snapshots_document ON chatbot_graph_snapshots(document_id,state);
CREATE TABLE IF NOT EXISTS chatbot_graph_edges (
 id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES chatbot_graph_nodes(id),
 target_id TEXT NOT NULL REFERENCES chatbot_graph_nodes(id), predicate TEXT NOT NULL CHECK(predicate IN ('MENTIONS','STUDIES','USES_TECHNOLOGY','USES_MATERIAL')),
 UNIQUE(source_id,target_id,predicate), CHECK(source_id<>target_id)
);
CREATE INDEX IF NOT EXISTS idx_graph_edges_source ON chatbot_graph_edges(source_id,predicate,id);
CREATE INDEX IF NOT EXISTS idx_graph_edges_target ON chatbot_graph_edges(target_id,predicate,id);
CREATE TABLE IF NOT EXISTS chatbot_graph_edge_evidence (
 id TEXT PRIMARY KEY, edge_id TEXT NOT NULL REFERENCES chatbot_graph_edges(id),
 snapshot_id TEXT NOT NULL REFERENCES chatbot_graph_snapshots(id), chunk_id TEXT NOT NULL,
 quote TEXT NOT NULL CHECK(length(quote) BETWEEN 10 AND 900), start_offset INTEGER NOT NULL CHECK(start_offset>=0),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','verified','rejected')),
 reviewed_at TEXT, UNIQUE(edge_id,snapshot_id,chunk_id,start_offset)
);
CREATE INDEX IF NOT EXISTS idx_graph_proof_edge ON chatbot_graph_edge_evidence(edge_id,state,snapshot_id);
CREATE INDEX IF NOT EXISTS idx_graph_proof_snapshot ON chatbot_graph_edge_evidence(snapshot_id,state,id);
CREATE TABLE IF NOT EXISTS chatbot_graph_index_state (
 id INTEGER PRIMARY KEY CHECK(id=1), token TEXT, expires_at TEXT, paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)),
 scan_cursor TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO chatbot_graph_index_state(id) VALUES(1);
CREATE TABLE IF NOT EXISTS chatbot_graph_metrics (
 day TEXT NOT NULL, outcome TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day,outcome)
);
CREATE TABLE IF NOT EXISTS chatbot_graph_eval_runs (
 id TEXT PRIMARY KEY, mode TEXT NOT NULL CHECK(mode IN ('enrich','expand')), bm25 INTEGER NOT NULL DEFAULT 0 CHECK(bm25 IN(0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, status TEXT NOT NULL CHECK(status IN ('running','complete','cancelled')),
 paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN(0,1)), completed_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_graph_eval_active ON chatbot_graph_eval_runs(status) WHERE status='running';
CREATE TABLE IF NOT EXISTS chatbot_graph_eval_cases (
 run_id TEXT NOT NULL REFERENCES chatbot_graph_eval_runs(id), case_id INTEGER NOT NULL, question TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','complete','error')),
 claim_token TEXT, locked_until TEXT, attempts INTEGER NOT NULL DEFAULT 0,
 result_json TEXT, review_json TEXT, error TEXT, PRIMARY KEY(run_id,case_id)
);
CREATE INDEX IF NOT EXISTS idx_graph_eval_queue ON chatbot_graph_eval_cases(run_id,status,case_id);
CREATE INDEX IF NOT EXISTS idx_graph_eval_created ON chatbot_graph_eval_runs(created_at);
