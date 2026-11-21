BEGIN;

ALTER TABLE public.supplier_payments
  ALTER COLUMN supplier_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS party_type TEXT NOT NULL DEFAULT 'Supplier',
  ADD COLUMN IF NOT EXISTS customer_id TEXT;

CREATE INDEX IF NOT EXISTS idx_supplier_payments_org_customer_id
  ON public.supplier_payments (organization_id, customer_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'supplier_payments_party_type_check'
      AND conrelid = 'public.supplier_payments'::regclass
  ) THEN
    ALTER TABLE public.supplier_payments
      ADD CONSTRAINT supplier_payments_party_type_check
      CHECK (
        (party_type = 'Supplier' AND customer_id IS NULL)
        OR (party_type = 'Customer' AND supplier_id IS NULL AND customer_id IS NOT NULL)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'supplier_payments_customer_id_fkey'
      AND conrelid = 'public.supplier_payments'::regclass
  ) THEN
    ALTER TABLE public.supplier_payments
      ADD CONSTRAINT supplier_payments_customer_id_fkey
      FOREIGN KEY (customer_id)
      REFERENCES public.customers(id)
      ON DELETE RESTRICT;
  END IF;
END
$$;

COMMIT;
