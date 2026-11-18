-- Add ZATCA item tax category code (E/S/Z/O) to invoice line items.
-- Safe to run multiple times.

ALTER TABLE public.invoice_items
  ADD COLUMN IF NOT EXISTS tax_code VARCHAR(4);

COMMENT ON COLUMN public.invoice_items.tax_code IS 'ZATCA item tax category: E, S, Z, or O';
