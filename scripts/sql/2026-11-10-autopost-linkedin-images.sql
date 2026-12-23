-- Run once after the original LinkedIn Test Today table migration.
-- Keep image metadata with the approved publication, independent of Facebook.
ALTER TABLE autopost_test_linkedin_publications ADD COLUMN image_url TEXT;
ALTER TABLE autopost_test_linkedin_publications ADD COLUMN linkedin_image_urn TEXT;
