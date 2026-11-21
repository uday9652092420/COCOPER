BEGIN;

ALTER TABLE public.supplier_payments
  ADD COLUMN IF NOT EXISTS bank_account_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'supplier_payments_bank_account_organization_fkey'
      AND conrelid = 'public.supplier_payments'::regclass
  ) THEN
    ALTER TABLE public.supplier_payments
      ADD CONSTRAINT supplier_payments_bank_account_organization_fkey
      FOREIGN KEY (bank_account_id, organization_id)
      REFERENCES public.finance_bank_accounts(id, organization_id)
      ON DELETE RESTRICT;
  END IF;
END
$$;

COMMIT;
