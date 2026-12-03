-- Named snapshots preserve saved product-listing content without publishing.
BEGIN;
ALTER TABLE alsvid_v2.storefront_listing_versions
  ADD COLUMN label text CHECK (label IS NULL OR char_length(btrim(label)) BETWEEN 1 AND 80);
ALTER TABLE alsvid_v2.storefront_listing_versions
  DROP CONSTRAINT storefront_listing_versions_action_check;
ALTER TABLE alsvid_v2.storefront_listing_versions
  ADD CONSTRAINT storefront_listing_versions_action_check
  CHECK (action IN ('baseline','publish','unpublish','rollback','snapshot'));
COMMIT;
