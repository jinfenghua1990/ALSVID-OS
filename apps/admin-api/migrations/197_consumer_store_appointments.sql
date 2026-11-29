BEGIN;
ALTER TABLE alsvid_v2.store_appointments
  ADD COLUMN owner_user_uuid uuid REFERENCES alsvid_v2.app_users(entity_uuid) ON DELETE SET NULL,
  ALTER COLUMN token_hash DROP NOT NULL;
CREATE INDEX store_appointments_owner_created_idx
  ON alsvid_v2.store_appointments(owner_user_uuid,created_at DESC,id DESC)
  WHERE owner_user_uuid IS NOT NULL;
COMMIT;
