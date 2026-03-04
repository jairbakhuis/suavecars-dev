
CREATE TABLE public.platform_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value text NOT NULL DEFAULT '',
  label text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins can manage platform settings"
ON public.platform_settings FOR ALL
USING (is_super_admin(auth.uid()))
WITH CHECK (is_super_admin(auth.uid()));

-- Seed default settings
INSERT INTO public.platform_settings (key, value, label, description) VALUES
  ('company_name', 'SuaveCars', 'Company Name', 'Platform company name for invoices'),
  ('bank_name', 'Orco Bank Curaçao', 'Bank Name', 'Bank name for payment details'),
  ('bank_account', '1172150295', 'Bank Account #', 'Bank account number'),
  ('bank_account_holder', 'Jair Bakhuis', 'Account Holder', 'Bank account holder name'),
  ('bank_bic_swift', '', 'BIC/SWIFT', 'BIC or SWIFT code (optional)'),
  ('stripe_payment_link', '', 'Stripe Payment Link', 'Stripe payment link URL for invoices'),
  ('invoice_footer_note', '', 'Invoice Footer Note', 'Custom note at bottom of invoices'),
  ('notification_email', 'jair.bakhuis@gmail.com', 'Notification Email', 'Email for signup notifications'),
  ('unit_price_usd', '5.60', 'Price per Vehicle (USD)', 'Monthly rate per vehicle in USD'),
  ('unit_price_xcg', '10', 'Price per Vehicle (XCG)', 'Monthly rate per vehicle in XCG');

CREATE TRIGGER update_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
