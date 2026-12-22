BEGIN;
CREATE TABLE alsvid_v2.storefront_favorites (
  owner_user_uuid uuid NOT NULL REFERENCES alsvid_v2.app_users(entity_uuid) ON DELETE CASCADE,
  product_uuid uuid NOT NULL REFERENCES alsvid_v2.products(entity_uuid) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_user_uuid,product_uuid)
);
CREATE INDEX storefront_favorites_product_idx ON alsvid_v2.storefront_favorites(product_uuid);
COMMIT;
