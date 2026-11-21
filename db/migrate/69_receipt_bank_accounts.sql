BEGIN;

ALTER TABLE public.customer_receipts
  ADD COLUMN IF NOT EXISTS bank_account_id UUID;

ALTER TABLE public.supplier_receipts
  ADD COLUMN IF NOT EXISTS bank_account_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'customer_receipts_bank_account_organization_fkey'
      AND conrelid = 'public.customer_receipts'::regclass
  ) THEN
    ALTER TABLE public.customer_receipts
      ADD CONSTRAINT customer_receipts_bank_account_organization_fkey
      FOREIGN KEY (bank_account_id, organization_id)
      REFERENCES public.finance_bank_accounts(id, organization_id)
      ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'supplier_receipts_bank_account_organization_fkey'
      AND conrelid = 'public.supplier_receipts'::regclass
  ) THEN
    ALTER TABLE public.supplier_receipts
      ADD CONSTRAINT supplier_receipts_bank_account_organization_fkey
      FOREIGN KEY (bank_account_id, organization_id)
      REFERENCES public.finance_bank_accounts(id, organization_id)
      ON DELETE RESTRICT;
  END IF;
END
$$;

COMMIT;
