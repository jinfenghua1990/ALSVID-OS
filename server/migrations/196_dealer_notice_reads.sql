BEGIN;
CREATE TABLE alsvid_v2.dealer_notice_reads(
 notice_id uuid NOT NULL REFERENCES alsvid_v2.dealer_notices(id) ON DELETE CASCADE,
 dealer_user_uuid uuid NOT NULL REFERENCES alsvid_v2.app_users(entity_uuid) ON DELETE CASCADE,
 company_id uuid NOT NULL REFERENCES alsvid_v2.dealer_companies(id) ON DELETE CASCADE,
 read_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(notice_id,dealer_user_uuid)
);
CREATE INDEX dealer_notice_reads_user_idx ON alsvid_v2.dealer_notice_reads(dealer_user_uuid,read_at DESC);
COMMIT;
