-- Separate optional CRM export consent from storage consent; default off.
CREATE TABLE crm_export_permissions(conversation_id TEXT PRIMARY KEY REFERENCES conversations(id) ON DELETE CASCADE, granted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE channel_command_events(id TEXT PRIMARY KEY,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE inbound_events ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inbound_events ADD COLUMN last_attempt_at TEXT;
CREATE INDEX inbound_pending ON inbound_events(status,created_at);
