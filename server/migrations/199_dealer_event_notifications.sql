BEGIN;

CREATE TABLE alsvid_v2.dealer_notifications (
  id uuid PRIMARY KEY DEFAULT alsvid_v2.generate_uuid_v7(),
  dealer_user_uuid uuid NOT NULL REFERENCES alsvid_v2.app_users(entity_uuid) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES alsvid_v2.dealer_orders(id),
  return_id uuid REFERENCES alsvid_v2.dealer_order_return_requests(id),
  event_type text NOT NULL CHECK(event_type IN (
    'dealer_order_quoted','dealer_order_rejected','dealer_order_shipped',
    'dealer_return_approved','dealer_return_rejected','dealer_return_received'
  )),
  previous_status text,
  current_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CHECK((event_type IN ('dealer_return_approved','dealer_return_rejected','dealer_return_received'))=(return_id IS NOT NULL)),
  CHECK(substring(id::text,15,1)='7' AND substring(id::text,20,1) IN ('8','9','a','b'))
);
CREATE INDEX dealer_notifications_user_created_idx ON alsvid_v2.dealer_notifications(dealer_user_uuid,created_at DESC,id DESC);
CREATE INDEX dealer_notifications_user_unread_idx ON alsvid_v2.dealer_notifications(dealer_user_uuid,created_at DESC) WHERE read_at IS NULL;

CREATE FUNCTION alsvid_v2.notify_dealer_order_status() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_type text;
BEGIN
  IF OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;
  event_type:=CASE NEW.status
    WHEN 'quoted' THEN 'dealer_order_quoted'
    WHEN 'rejected' THEN 'dealer_order_rejected'
    WHEN 'shipped' THEN 'dealer_order_shipped'
    ELSE NULL
  END;
  IF event_type IS NOT NULL THEN
    INSERT INTO alsvid_v2.dealer_notifications(dealer_user_uuid,order_id,event_type,previous_status,current_status)
    VALUES(NEW.dealer_user_uuid,NEW.id,event_type,OLD.status,NEW.status);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER dealer_order_status_notification
  AFTER UPDATE OF status ON alsvid_v2.dealer_orders
  FOR EACH ROW EXECUTE FUNCTION alsvid_v2.notify_dealer_order_status();

CREATE FUNCTION alsvid_v2.notify_dealer_return_status() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_type text;
BEGIN
  IF OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;
  event_type:=CASE NEW.status
    WHEN 'approved' THEN 'dealer_return_approved'
    WHEN 'rejected' THEN 'dealer_return_rejected'
    WHEN 'received' THEN 'dealer_return_received'
    ELSE NULL
  END;
  IF event_type IS NOT NULL THEN
    INSERT INTO alsvid_v2.dealer_notifications(dealer_user_uuid,order_id,return_id,event_type,previous_status,current_status)
    VALUES(NEW.dealer_user_uuid,NEW.order_id,NEW.id,event_type,OLD.status,NEW.status);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER dealer_return_status_notification
  AFTER UPDATE OF status ON alsvid_v2.dealer_order_return_requests
  FOR EACH ROW EXECUTE FUNCTION alsvid_v2.notify_dealer_return_status();

COMMIT;
