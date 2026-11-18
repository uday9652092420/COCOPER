BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'customer_receipts'::regclass
      AND conname = 'customer_receipts_invoice_mode_check'
  ) THEN
    ALTER TABLE customer_receipts
      ADD CONSTRAINT customer_receipts_invoice_mode_check
      CHECK (invoice_mode IN ('Invoice by Invoice', 'Cumulative', 'Advance'))
      NOT VALID;
  END IF;
END;
$$;

ALTER TABLE customer_receipts
  VALIDATE CONSTRAINT customer_receipts_invoice_mode_check;

COMMIT;
