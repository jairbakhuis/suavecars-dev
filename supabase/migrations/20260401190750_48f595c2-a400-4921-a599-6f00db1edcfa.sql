
UPDATE invoices
SET total_amount = (
  SELECT COALESCE(SUM(ii.total_amount), 0)
  FROM invoice_items ii
  WHERE ii.invoice_id = invoices.id
    AND ii.line_type NOT IN ('tax', 'deposit')
),
subtotal = (
  SELECT ROUND(COALESCE(SUM(ii.total_amount), 0) / (1 + 0.06) * 100) / 100
  FROM invoice_items ii
  WHERE ii.invoice_id = invoices.id
    AND ii.line_type NOT IN ('tax', 'deposit')
),
tax_amount = (
  SELECT ROUND((COALESCE(SUM(ii.total_amount), 0) - COALESCE(SUM(ii.total_amount), 0) / (1 + 0.06)) * 100) / 100
  FROM invoice_items ii
  WHERE ii.invoice_id = invoices.id
    AND ii.line_type NOT IN ('tax', 'deposit')
)
WHERE id IN (
  'b17195af-0594-4b58-89d8-209751e8c06f',
  'ac7fdda7-06fa-4596-88e1-5d8fec801306',
  '505e4796-1b47-4596-a809-52ce9572f05c'
);
