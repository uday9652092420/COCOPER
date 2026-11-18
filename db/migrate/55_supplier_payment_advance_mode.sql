BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.supplier_payments'::regclass
      AND conname = 'supplier_payments_invoice_mode_check'
  ) THEN
    ALTER TABLE supplier_payments
      ADD CONSTRAINT supplier_payments_invoice_mode_check
      CHECK (invoice_mode IN ('Invoice by Invoice', 'Cumulative', 'Advance'))
      NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.supplier_payments'::regclass
      AND conname = 'supplier_payments_advance_unlinked_check'
  ) THEN
    ALTER TABLE supplier_payments
      ADD CONSTRAINT supplier_payments_advance_unlinked_check
      CHECK (invoice_mode <> 'Advance' OR purchase_invoice_id IS NULL)
      NOT VALID;
  END IF;
END;
$$;

ALTER TABLE supplier_payments
  VALIDATE CONSTRAINT supplier_payments_invoice_mode_check;
ALTER TABLE supplier_payments
  VALIDATE CONSTRAINT supplier_payments_advance_unlinked_check;

COMMIT;
