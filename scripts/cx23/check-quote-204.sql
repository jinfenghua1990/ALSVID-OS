-- Run with a read-only role on an explicitly selected database.
-- A missing migration ledger is an error, never evidence that running DDL is safe.
WITH target AS (
  SELECT to_regclass('alsvid_v2.storefront_order_quotes') AS relation_id
), facts AS (
  SELECT relation_id IS NOT NULL AS quotes_present,
    EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute
      WHERE attrelid = target.relation_id AND attname = 'shipping_snapshot'
        AND atttypid = 'jsonb'::regtype AND NOT attnotnull AND NOT attisdropped
    ) AS nullable_jsonb,
    EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint c
      WHERE c.conrelid = target.relation_id AND c.contype = 'c' AND c.convalidated
        AND c.conname = 'storefront_quote_shipping_snapshot_valid'
    ) AS validated_check,
    (SELECT sha256 FROM alsvid_v2.schema_migrations
      WHERE name = '204_storefront_quote_shipping_snapshot.sql') AS applied_hash
  FROM target
)
SELECT quotes_present, nullable_jsonb, validated_check, applied_hash,
  CASE
    WHEN NOT quotes_present THEN 'missing_quotes_table'
    WHEN applied_hash IS NOT NULL AND applied_hash <> '1fb9d54958b3edb8fa989e6449335fdfa9a69ad808f22092cc7d61477acf40ad'
      THEN 'history_mismatch'
    WHEN applied_hash IS NOT NULL AND nullable_jsonb AND validated_check THEN 'checks_passed'
    WHEN applied_hash IS NULL AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute
      WHERE attrelid = to_regclass('alsvid_v2.storefront_order_quotes')
        AND attname = 'shipping_snapshot' AND NOT attisdropped
    ) AND NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_constraint
      WHERE conrelid = to_regclass('alsvid_v2.storefront_order_quotes')
        AND conname = 'storefront_quote_shipping_snapshot_valid'
    ) THEN 'not_recorded'
    ELSE 'manual_review'
  END AS migration_204
FROM facts;
