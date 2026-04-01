
UPDATE invoices
SET payment_status = 'paid',
    paid_at = COALESCE(paid_at, now()),
    paid_date = COALESCE(paid_date, CURRENT_DATE)
WHERE id IN (
  'ac7fdda7-06fa-4596-88e1-5d8fec801306',
  '505e4796-1b47-4596-a809-52ce9572f05c'
)
AND amount_paid >= total_amount
AND payment_status != 'paid';
