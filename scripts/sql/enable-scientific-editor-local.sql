-- LOCAL D1 ONLY. Take a backup before applying. This does NOT edit post content.
-- Idempotent: updates only the four scientific Portable Text fields with no widget.
UPDATE _emdash_fields
SET widget = 'drbulja-science-pt:scientificContent'
WHERE slug = 'content'
  AND type = 'portableText'
  AND (widget IS NULL OR widget = '')
  AND collection_id IN (
    SELECT id FROM _emdash_collections
    WHERE slug IN ('pages', 'posts', 'products', 'services')
  );
