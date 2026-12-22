BEGIN;

ALTER TABLE alsvid_v2.consumer_notifications
  DROP CONSTRAINT consumer_notifications_event_type_check;
ALTER TABLE alsvid_v2.consumer_notifications
  ADD CONSTRAINT consumer_notifications_event_type_check
  CHECK (event_type IN (
    'order_submitted','order_claimed','order_status',
    'vehicle_request_submitted','vehicle_request_status',
    'service_request_submitted','service_request_status',
    'store_appointment_submitted','store_appointment_claimed','store_appointment_status'
  ));

CREATE FUNCTION alsvid_v2.notify_store_appointment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_user_uuid IS NULL THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    PERFORM alsvid_v2.enqueue_consumer_notification(
      NEW.owner_user_uuid,'store_appointment_submitted',NEW.id,NULL,NEW.status
    );
  ELSIF OLD.owner_user_uuid IS NULL AND NEW.owner_user_uuid IS NOT NULL THEN
    PERFORM alsvid_v2.enqueue_consumer_notification(
      NEW.owner_user_uuid,'store_appointment_claimed',NEW.id,NULL,NEW.status
    );
  ELSIF OLD.owner_user_uuid=NEW.owner_user_uuid
    AND OLD.status IS DISTINCT FROM NEW.status
    AND NEW.note IS DISTINCT FROM '客户取消' THEN
    PERFORM alsvid_v2.enqueue_consumer_notification(
      NEW.owner_user_uuid,'store_appointment_status',NEW.id,OLD.status,NEW.status
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER consumer_notification_store_appointment
  AFTER INSERT OR UPDATE OF owner_user_uuid,status ON alsvid_v2.store_appointments
  FOR EACH ROW EXECUTE FUNCTION alsvid_v2.notify_store_appointment();

COMMIT;
