BEGIN;

ALTER TABLE public.supplier_payments
  ADD COLUMN IF NOT EXISTS customer_invoice_id TEXT;

CREATE INDEX IF NOT EXISTS idx_supplier_payments_customer_invoice
  ON public.supplier_payments (organization_id, customer_id, customer_invoice_id)
  WHERE customer_invoice_id IS NOT NULL;

COMMIT;
