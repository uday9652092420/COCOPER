BEGIN;

ALTER TABLE public.purchase_invoices
  ADD COLUMN IF NOT EXISTS inventory_stock_applied BOOLEAN;

UPDATE public.purchase_invoices
SET inventory_stock_applied = TRUE
WHERE inventory_stock_applied IS NULL;

ALTER TABLE public.purchase_invoices
  ALTER COLUMN inventory_stock_applied SET DEFAULT FALSE,
  ALTER COLUMN inventory_stock_applied SET NOT NULL;

COMMIT;
