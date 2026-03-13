-- Fix inconsistent invoice data for inclusive-tax tenants
-- For inclusive mode: total_amount is the source of truth (what customer pays)
-- subtotal should be pre-tax base, tax extracted from (total + discount)

-- Fix rental/damage/fuel invoices for demo-saas (inclusive 9%)
UPDATE invoices 
SET 
  subtotal = ROUND((total_amount + COALESCE(discount_amount, 0)) * 100.0 / 109, 2),
  tax_amount = ROUND((total_amount + COALESCE(discount_amount, 0)) * 9.0 / 109, 2)
WHERE tenant_id = (SELECT id FROM tenants WHERE slug = 'demo-saas')
  AND invoice_type NOT IN ('settlement', 'damage')
  AND ABS(total_amount - (subtotal + COALESCE(tax_amount,0) - COALESCE(discount_amount,0))) > 0.01;

-- Fix settlement invoices: make total = subtotal (no tax on settlements typically)
UPDATE invoices 
SET 
  total_amount = subtotal - COALESCE(discount_amount, 0),
  tax_amount = 0
WHERE invoice_type = 'settlement'
  AND ABS(total_amount - (subtotal + COALESCE(tax_amount,0) - COALESCE(discount_amount,0))) > 0.01;