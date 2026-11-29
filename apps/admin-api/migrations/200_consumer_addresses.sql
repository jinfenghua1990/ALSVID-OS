BEGIN;
CREATE TABLE alsvid_v2.consumer_addresses (
  id uuid PRIMARY KEY,
  owner_user_uuid uuid NOT NULL REFERENCES alsvid_v2.app_users(entity_uuid) ON DELETE CASCADE,
  label text NOT NULL DEFAULT '',
  recipient_name text NOT NULL,
  company text NOT NULL DEFAULT '',
  vat_id text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  country_code char(2) NOT NULL CHECK(country_code ~ '^[A-Z]{2}$'),
  postal_code text NOT NULL DEFAULT '',
  region text NOT NULL DEFAULT '',
  city text NOT NULL,
  address_line1 text NOT NULL,
  address_line2 text NOT NULL DEFAULT '',
  address_type text NOT NULL DEFAULT 'both' CHECK(address_type IN ('shipping','billing','both')),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX consumer_addresses_owner_idx ON alsvid_v2.consumer_addresses(owner_user_uuid,updated_at DESC);
CREATE UNIQUE INDEX consumer_addresses_one_default_per_owner ON alsvid_v2.consumer_addresses(owner_user_uuid) WHERE is_default;
COMMIT;
