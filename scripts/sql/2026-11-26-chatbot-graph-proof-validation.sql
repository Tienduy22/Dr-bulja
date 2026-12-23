-- Additive: recommendations only. Does not modify proof states or CMS.
CREATE TABLE IF NOT EXISTS chatbot_graph_proof_validation (
 proof_id TEXT PRIMARY KEY REFERENCES chatbot_graph_edge_evidence(id),
 fingerprint TEXT NOT NULL,
 verdict TEXT NOT NULL CHECK(verdict IN ('recommend_approve','recommend_reject','needs_review','duplicate','stale')),
 reason TEXT NOT NULL,
 method TEXT NOT NULL CHECK(method IN ('rule','ai')),
 support TEXT NOT NULL DEFAULT '',
 duplicate_of TEXT,
 validated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_graph_validation_verdict ON chatbot_graph_proof_validation(verdict,proof_id);
