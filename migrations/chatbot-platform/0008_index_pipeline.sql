-- Additive migration: preserve documents, existing vectors and submitted markers.
CREATE TABLE IF NOT EXISTS knowledge_index_jobs (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  lease_token TEXT,
  lease_until TEXT,
  reindex_requested INTEGER NOT NULL DEFAULT 0 CHECK(reindex_requested IN (0,1)),
  last_batch_at TEXT,
  last_error TEXT,
  last_error_at TEXT,
  last_mutation_id TEXT,
  last_reindex_requested_at TEXT
);
