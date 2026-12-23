-- Chatbot-only lexical index. Run on staging BEFORE enabling structured_hybrid_v2.
-- A regular FTS5 table permits rowid deletes. No existing CMS tables are mutated.
CREATE VIRTUAL TABLE IF NOT EXISTS chatbot_search_fts USING fts5(
  title, heading, body, chunk_id UNINDEXED,
  tokenize='unicode61 remove_diacritics 2'
);
CREATE VIRTUAL TABLE IF NOT EXISTS chatbot_search_vocab USING fts5vocab(chatbot_search_fts, 'row');

-- The source of truth remains chatbot_chunks; only ACTIVE snapshots are indexed.
CREATE TRIGGER IF NOT EXISTS chatbot_search_ai AFTER INSERT ON chatbot_chunks
WHEN NEW.status='active'
BEGIN
 INSERT INTO chatbot_search_fts(rowid,title,heading,body,chunk_id)
 VALUES(NEW.rowid,NEW.title,NEW.heading,NEW.text,NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS chatbot_search_au AFTER UPDATE OF title,heading,text,status ON chatbot_chunks
BEGIN
 DELETE FROM chatbot_search_fts WHERE rowid=OLD.rowid;
 INSERT INTO chatbot_search_fts(rowid,title,heading,body,chunk_id)
 SELECT NEW.rowid,NEW.title,NEW.heading,NEW.text,NEW.id WHERE NEW.status='active';
END;
CREATE TRIGGER IF NOT EXISTS chatbot_search_ad AFTER DELETE ON chatbot_chunks
BEGIN
 DELETE FROM chatbot_search_fts WHERE rowid=OLD.rowid;
END;

-- One-time backfill; safe if migration is run a second time.
INSERT INTO chatbot_search_fts(rowid,title,heading,body,chunk_id)
SELECT c.rowid,c.title,c.heading,c.text,c.id FROM chatbot_chunks AS c
WHERE c.status='active'
AND NOT EXISTS(SELECT 1 FROM chatbot_search_fts AS f WHERE f.rowid=c.rowid);
