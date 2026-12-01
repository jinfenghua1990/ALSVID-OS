-- 201: 商城运营价格设置与营销规则云端持久化（FX / 测算草稿 / 优惠券 / 新人有礼）

BEGIN;

CREATE TABLE IF NOT EXISTS alsvid_v2.shop_pricing_settings (
  id text PRIMARY KEY CHECK (id = 'default'),
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updated_by text NOT NULL DEFAULT 'system',
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
