BEGIN;
CREATE TABLE alsvid_v2.consumer_notifications (
  id uuid PRIMARY KEY DEFAULT alsvid_v2.generate_uuid_v7(),
  owner_user_uuid uuid NOT NULL REFERENCES alsvid_v2.app_users(entity_uuid) ON DELETE CASCADE,
  event_key text NOT NULL UNIQUE,
  event_type text NOT NULL CHECK(event_type IN ('order_submitted','order_claimed','order_status','vehicle_request_submitted','vehicle_request_status','service_request_submitted','service_request_status')),
  reference_id uuid NOT NULL,
  previous_status text,
  current_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CHECK (substring(id::text,15,1)='7' AND substring(id::text,20,1) IN ('8','9','a','b'))
);
CREATE INDEX consumer_notifications_owner_created_idx ON alsvid_v2.consumer_notifications(owner_user_uuid,created_at DESC,id DESC);
CREATE INDEX consumer_notifications_owner_unread_idx ON alsvid_v2.consumer_notifications(owner_user_uuid,created_at DESC) WHERE read_at IS NULL;

CREATE OR REPLACE FUNCTION alsvid_v2.guard_storefront_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'storefront order request details are immutable' USING ERRCODE='23514'; END IF;
  IF (to_jsonb(NEW)-ARRAY['status','owner_user_uuid','guest_token_hash']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','owner_user_uuid','guest_token_hash']) THEN
    RAISE EXCEPTION 'storefront order request details are immutable' USING ERRCODE='23514';
  END IF;
  IF (NEW.owner_user_uuid IS DISTINCT FROM OLD.owner_user_uuid OR NEW.guest_token_hash IS DISTINCT FROM OLD.guest_token_hash)
    AND NOT (OLD.owner_user_uuid IS NULL AND OLD.guest_token_hash IS NOT NULL AND NEW.owner_user_uuid IS NOT NULL AND NEW.guest_token_hash IS NULL) THEN
    RAISE EXCEPTION 'guest order ownership can only be claimed once' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION alsvid_v2.enqueue_consumer_notification(p_user_uuid uuid,p_type text,p_reference_id uuid,p_previous text,p_current text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO alsvid_v2.consumer_notifications(owner_user_uuid,event_key,event_type,reference_id,previous_status,current_status)
  SELECT u.entity_uuid,alsvid_v2.generate_uuid_v7()::text,p_type,p_reference_id,p_previous,p_current
  FROM alsvid_v2.app_users u WHERE u.entity_uuid=p_user_uuid AND u.role='owner' AND u.enabled
$$;

CREATE FUNCTION alsvid_v2.notify_storefront_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_user_uuid IS NULL THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    PERFORM alsvid_v2.enqueue_consumer_notification(NEW.owner_user_uuid,'order_submitted',NEW.id,NULL,NEW.status);
  ELSIF OLD.owner_user_uuid IS NULL AND NEW.owner_user_uuid IS NOT NULL THEN
    PERFORM alsvid_v2.enqueue_consumer_notification(NEW.owner_user_uuid,'order_claimed',NEW.id,NULL,NEW.status);
  ELSIF OLD.owner_user_uuid=NEW.owner_user_uuid AND OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM alsvid_v2.enqueue_consumer_notification(NEW.owner_user_uuid,'order_status',NEW.id,OLD.status,NEW.status);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER consumer_notification_storefront_order AFTER INSERT OR UPDATE OF owner_user_uuid,status ON alsvid_v2.storefront_orders FOR EACH ROW EXECUTE FUNCTION alsvid_v2.notify_storefront_order();

CREATE FUNCTION alsvid_v2.notify_portal_request() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_type text;
BEGIN
  IF TG_OP='INSERT' THEN
    event_type:=CASE TG_TABLE_NAME WHEN 'portal_vehicle_requests' THEN 'vehicle_request_submitted' ELSE 'service_request_submitted' END;
    PERFORM alsvid_v2.enqueue_consumer_notification(NEW.user_uuid,event_type,NEW.entity_uuid,NULL,NEW.status);
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    event_type:=CASE TG_TABLE_NAME WHEN 'portal_vehicle_requests' THEN 'vehicle_request_status' ELSE 'service_request_status' END;
    PERFORM alsvid_v2.enqueue_consumer_notification(NEW.user_uuid,event_type,NEW.entity_uuid,OLD.status,NEW.status);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER consumer_notification_vehicle_request AFTER INSERT OR UPDATE OF status ON alsvid_v2.portal_vehicle_requests FOR EACH ROW EXECUTE FUNCTION alsvid_v2.notify_portal_request();
CREATE TRIGGER consumer_notification_service_request AFTER INSERT OR UPDATE OF status ON alsvid_v2.portal_service_requests FOR EACH ROW EXECUTE FUNCTION alsvid_v2.notify_portal_request();
COMMIT;
