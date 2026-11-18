BEGIN;

ALTER TABLE suppliers
  ADD COLUMN IF NOT EXISTS account_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'suppliers_account_id_organization_fkey'
      AND conrelid = 'public.suppliers'::regclass
  ) THEN
    ALTER TABLE suppliers
      ADD CONSTRAINT suppliers_account_id_organization_fkey
      FOREIGN KEY (account_id, organization_id)
      REFERENCES finance_accounts(id, organization_id)
      ON DELETE RESTRICT;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_suppliers_account_id
  ON suppliers (account_id);

COMMIT;
