-- Taxonomy membership is tied to a complete published snapshot, not inferred from text.
CREATE TABLE cms_taxonomy_coverage(tenant_id TEXT NOT NULL,epoch TEXT NOT NULL,collection TEXT NOT NULL,taxonomy TEXT NOT NULL,term TEXT NOT NULL,PRIMARY KEY(tenant_id,epoch,collection,taxonomy,term));
CREATE TABLE cms_taxonomy_membership(tenant_id TEXT NOT NULL,epoch TEXT NOT NULL,collection TEXT NOT NULL,taxonomy TEXT NOT NULL,term TEXT NOT NULL,entry_id TEXT NOT NULL,PRIMARY KEY(tenant_id,epoch,collection,taxonomy,term,entry_id));
ALTER TABLE cms_sync_state ADD COLUMN dirty INTEGER NOT NULL DEFAULT 0 CHECK(dirty IN (0,1));
CREATE TABLE platform_admin_members(tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,issuer TEXT NOT NULL,subject TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('tenant_admin','agent','analyst')),revoked_at TEXT,PRIMARY KEY(tenant_id,issuer,subject));
CREATE TABLE platform_admin_audit(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,actor TEXT NOT NULL,operation TEXT NOT NULL,outcome TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX platform_admin_audit_scope ON platform_admin_audit(tenant_id,created_at);
CREATE TABLE nlu_review_examples(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,example_key TEXT NOT NULL,locale TEXT NOT NULL,predicted TEXT NOT NULL,actual TEXT NOT NULL,score REAL NOT NULL CHECK(score BETWEEN 0 AND 1),split TEXT NOT NULL CHECK(split IN ('dev','test')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(tenant_id,example_key));
ALTER TABLE platform_attachments ADD COLUMN direction TEXT NOT NULL DEFAULT 'inbound' CHECK(direction IN ('inbound','outbound'));
ALTER TABLE delivery_jobs ADD COLUMN attachment_id TEXT;
CREATE INDEX platform_attachment_outbound ON platform_attachments(tenant_id,conversation_id,direction,status);
CREATE TABLE crm_provider_links(tenant_id TEXT NOT NULL,conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,provider TEXT NOT NULL,external_id TEXT NOT NULL,last_stage TEXT,checked_at TEXT,PRIMARY KEY(tenant_id,conversation_id,provider));
CREATE TRIGGER crm_provider_consent_revoked AFTER DELETE ON crm_export_permissions BEGIN DELETE FROM crm_provider_links WHERE conversation_id=old.conversation_id; END;

CREATE TABLE cms_chunk_lengths(chunk_id TEXT PRIMARY KEY REFERENCES knowledge_chunks(id) ON DELETE CASCADE,title_tokens INTEGER NOT NULL,body_tokens INTEGER NOT NULL);
