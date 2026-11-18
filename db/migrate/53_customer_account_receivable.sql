BEGIN;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS account_receivable_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'customers_account_receivable_organization_fkey'
      AND conrelid = 'public.customers'::regclass
  ) THEN
    ALTER TABLE customers
      ADD CONSTRAINT customers_account_receivable_organization_fkey
      FOREIGN KEY (account_receivable_id, organization_id)
      REFERENCES finance_accounts(id, organization_id)
      ON DELETE RESTRICT;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_customers_account_receivable_id
  ON customers (account_receivable_id);

COMMIT;
