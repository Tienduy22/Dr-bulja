-- Exact FAQ source identity. Source-bound entries fail closed when stale.
ALTER TABLE faq_entries ADD COLUMN source_collection TEXT;
ALTER TABLE faq_entries ADD COLUMN source_entry_id TEXT;
ALTER TABLE faq_entries ADD COLUMN source_revision_id TEXT;
ALTER TABLE faq_entries ADD COLUMN source_content_hash TEXT;
