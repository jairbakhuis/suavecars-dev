
-- Create communication_reminders table
CREATE TABLE public.communication_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  reminder_type text NOT NULL,
  time_value integer NOT NULL,
  time_unit text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  email_subject text NOT NULL,
  email_body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Create reminder_logs table
CREATE TABLE public.reminder_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id uuid NOT NULL REFERENCES public.communication_reminders(id) ON DELETE CASCADE,
  reservation_id uuid NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(reminder_id, reservation_id)
);

-- Enable RLS
ALTER TABLE public.communication_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;

-- RLS for communication_reminders
CREATE POLICY "Admins can manage communication reminders"
  ON public.communication_reminders FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- RLS for reminder_logs
CREATE POLICY "Admins can manage reminder logs"
  ON public.reminder_logs FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role));

-- Updated_at trigger for communication_reminders
CREATE TRIGGER update_communication_reminders_updated_at
  BEFORE UPDATE ON public.communication_reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
