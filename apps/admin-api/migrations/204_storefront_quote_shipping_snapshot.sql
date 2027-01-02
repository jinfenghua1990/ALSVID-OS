-- 203 is reserved for the CMS label columns. Existing quotes remain manual.
BEGIN;
ALTER TABLE alsvid_v2.storefront_order_quotes
  ADD COLUMN shipping_snapshot jsonb,
  ADD CONSTRAINT storefront_quote_shipping_snapshot_valid CHECK (
    shipping_snapshot IS NULL OR (
      jsonb_typeof(shipping_snapshot)='object'
      AND shipping_snapshot ?& ARRAY['version','items','groups','amountMinor','destination','currency']
      AND shipping_snapshot->>'version'='1'
      AND jsonb_typeof(shipping_snapshot->'items')='array'
      AND jsonb_array_length(shipping_snapshot->'items') BETWEEN 1 AND 50
      AND jsonb_typeof(shipping_snapshot->'groups')='array'
      AND jsonb_array_length(shipping_snapshot->'groups') BETWEEN 1 AND 50
      AND (shipping_snapshot->>'amountMinor')::bigint=shipping_minor
    ) IS TRUE
  );
COMMIT;
