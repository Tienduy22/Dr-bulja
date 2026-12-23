-- STAGING CMS DB only, after graph-v1 migration. Observed graph state, NOT real-world validity.
CREATE TABLE IF NOT EXISTS chatbot_graph_proof_history (
 id INTEGER PRIMARY KEY,
 proof_id TEXT NOT NULL, edge_id TEXT NOT NULL, snapshot_id TEXT NOT NULL,
 document_id TEXT NOT NULL, revision_id TEXT NOT NULL, content_hash TEXT NOT NULL,
 source_url TEXT NOT NULL, source_title TEXT NOT NULL, quote TEXT NOT NULL,
 predicate TEXT NOT NULL, target_id TEXT NOT NULL,
 observed_from TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, observed_to TEXT,
 valid_from TEXT, valid_to TEXT,
 CHECK(observed_to IS NULL OR observed_to>=observed_from),
 CHECK(valid_to IS NULL OR (valid_from IS NOT NULL AND valid_to>valid_from))
);
CREATE UNIQUE INDEX IF NOT EXISTS chatbot_temporal_open_proof ON chatbot_graph_proof_history(proof_id) WHERE observed_to IS NULL;
CREATE INDEX IF NOT EXISTS chatbot_temporal_asof ON chatbot_graph_proof_history(observed_from,observed_to);
-- The baseline begins NOW; do not guess historical activation time from created_at.
INSERT OR IGNORE INTO chatbot_graph_proof_history(proof_id,edge_id,snapshot_id,document_id,revision_id,content_hash,source_url,source_title,quote,predicate,target_id)
SELECT p.id,e.id,s.id,s.document_id,s.revision_id,s.content_hash,c.url,c.title,p.quote,e.predicate,e.target_id
FROM chatbot_graph_edge_evidence p JOIN chatbot_graph_edges e ON e.id=p.edge_id JOIN chatbot_graph_snapshots s ON s.id=p.snapshot_id AND s.state='active' JOIN chatbot_chunks c ON c.id=p.chunk_id AND c.content_hash=s.content_hash AND c.status='active'
WHERE p.state='verified';
CREATE TRIGGER IF NOT EXISTS chatbot_temporal_review_open AFTER UPDATE OF state ON chatbot_graph_edge_evidence
WHEN NEW.state='verified' AND OLD.state<>'verified'
BEGIN
 INSERT OR IGNORE INTO chatbot_graph_proof_history(proof_id,edge_id,snapshot_id,document_id,revision_id,content_hash,source_url,source_title,quote,predicate,target_id)
 SELECT NEW.id,e.id,s.id,s.document_id,s.revision_id,s.content_hash,c.url,c.title,NEW.quote,e.predicate,e.target_id FROM chatbot_graph_edges e JOIN chatbot_graph_snapshots s ON s.id=NEW.snapshot_id AND s.state='active' JOIN chatbot_chunks c ON c.id=NEW.chunk_id AND c.status='active' AND c.content_hash=s.content_hash WHERE e.id=NEW.edge_id;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_temporal_review_close AFTER UPDATE OF state ON chatbot_graph_edge_evidence
WHEN OLD.state='verified' AND NEW.state<>'verified'
BEGIN
 UPDATE chatbot_graph_proof_history SET observed_to=CURRENT_TIMESTAMP WHERE proof_id=NEW.id AND observed_to IS NULL;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_temporal_snapshot_close AFTER UPDATE OF state ON chatbot_graph_snapshots
WHEN OLD.state='active' AND NEW.state<>'active'
BEGIN
 UPDATE chatbot_graph_proof_history SET observed_to=CURRENT_TIMESTAMP WHERE snapshot_id=NEW.id AND observed_to IS NULL;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_temporal_proof_delete BEFORE DELETE ON chatbot_graph_edge_evidence
BEGIN
 UPDATE chatbot_graph_proof_history SET observed_to=CURRENT_TIMESTAMP WHERE proof_id=OLD.id AND observed_to IS NULL;
END;
