
-- Create notifications table
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  entity_id uuid,
  entity_type text,
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can manage notifications"
  ON public.notifications FOR ALL
  TO authenticated
  USING (is_tenant_staff(auth.uid(), tenant_id))
  WITH CHECK (is_tenant_staff(auth.uid(), tenant_id));

CREATE INDEX idx_notifications_tenant_id ON public.notifications (tenant_id);
CREATE INDEX idx_notifications_read_at ON public.notifications (read_at);
CREATE INDEX idx_notifications_created_at ON public.notifications (created_at);

-- Add viewed_at to reservations
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS viewed_at timestamptz;

-- Enable realtime for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Trigger: new reservation → notification
CREATE OR REPLACE FUNCTION public.notify_new_reservation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _client_name text;
  _vehicle_name text;
BEGIN
  SELECT first_name || ' ' || last_name INTO _client_name
    FROM public.clients WHERE id = NEW.client_id;

  SELECT cm.brand || ' ' || cm.model INTO _vehicle_name
    FROM public.vehicles v
    JOIN public.car_models cm ON cm.id = v.car_model_id
    WHERE v.id = NEW.vehicle_id;

  INSERT INTO public.notifications (tenant_id, type, title, message, entity_id, entity_type)
  VALUES (
    NEW.tenant_id,
    'new_reservation',
    'New Reservation',
    'A new reservation ' || NEW.reservation_number || ' was created for ' || COALESCE(_client_name, 'Unknown') || ' — ' || COALESCE(_vehicle_name, 'Unknown vehicle') || ' from ' || to_char(NEW.start_date, 'Mon DD, YYYY') || ' to ' || to_char(NEW.end_date, 'Mon DD, YYYY'),
    NEW.id,
    'reservation'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_new_reservation
  AFTER INSERT ON public.reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_new_reservation();

-- Trigger: quote accepted → notification
CREATE OR REPLACE FUNCTION public.notify_quote_accepted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _client_name text;
BEGIN
  IF OLD.status IS DISTINCT FROM 'accepted' AND NEW.status = 'accepted' THEN
    SELECT COALESCE(
      (SELECT first_name || ' ' || last_name FROM public.clients WHERE id = NEW.client_id),
      NEW.prospect_name,
      'Unknown'
    ) INTO _client_name;

    INSERT INTO public.notifications (tenant_id, type, title, message, entity_id, entity_type)
    VALUES (
      NEW.tenant_id,
      'quote_accepted',
      'Quote Accepted',
      _client_name || ' accepted quote ' || NEW.quote_number || '. A new reservation has been created.',
      NEW.id,
      'quote'
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_quote_accepted
  AFTER UPDATE ON public.quotes
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_quote_accepted();

-- Trigger: payment received → notification
CREATE OR REPLACE FUNCTION public.notify_payment_received()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _res_number text;
  _currency text;
BEGIN
  SELECT r.reservation_number INTO _res_number
    FROM public.invoices i
    JOIN public.reservations r ON r.id = i.reservation_id
    WHERE i.id = NEW.invoice_id;

  SELECT COALESCE(bs.value, 'USD') INTO _currency
    FROM public.business_settings bs
    WHERE bs.tenant_id = NEW.tenant_id AND bs.key = 'currency'
    LIMIT 1;

  INSERT INTO public.notifications (tenant_id, type, title, message, entity_id, entity_type)
  VALUES (
    NEW.tenant_id,
    'payment_received',
    'Payment Received',
    'Payment of ' || _currency || ' ' || NEW.amount || ' received via ' || COALESCE(NEW.payment_method, 'unknown') || ' for reservation ' || COALESCE(_res_number, 'N/A'),
    NEW.invoice_id,
    'invoice'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_payment_received
  AFTER INSERT ON public.payment_records
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_payment_received();

-- Trigger: zoho sync failed → notification
CREATE OR REPLACE FUNCTION public.notify_zoho_sync_failed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.zoho_sync_status = 'failed' AND (OLD.zoho_sync_status IS DISTINCT FROM 'failed') THEN
    INSERT INTO public.notifications (tenant_id, type, title, message, entity_id, entity_type)
    VALUES (
      NEW.tenant_id,
      'zoho_sync_failed',
      'Zoho Sync Failed',
      'Invoice ' || NEW.invoice_number || ' failed to sync to Zoho Books. ' || COALESCE(NEW.zoho_sync_error, ''),
      NEW.id,
      'invoice'
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_zoho_sync_failed
  AFTER UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_zoho_sync_failed();

-- pg_cron cleanup: delete dismissed notifications older than 90 days
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

SELECT cron.schedule(
  'cleanup-old-notifications',
  '0 3 * * *',
  $$DELETE FROM public.notifications WHERE dismissed_at IS NOT NULL AND created_at < now() - interval '90 days'$$
);
