ALTER TABLE finance_tax_categories
  ADD COLUMN IF NOT EXISTS arabic_name VARCHAR(160) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS start_date DATE,
  ADD COLUMN IF NOT EXISTS end_date DATE,
  ADD COLUMN IF NOT EXISTS account_receivable_id UUID,
  ADD COLUMN IF NOT EXISTS account_payable_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'finance_tax_categories_ar_account_fk') THEN
    ALTER TABLE finance_tax_categories
      ADD CONSTRAINT finance_tax_categories_ar_account_fk
      FOREIGN KEY (account_receivable_id, organization_id)
      REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'finance_tax_categories_ap_account_fk') THEN
    ALTER TABLE finance_tax_categories
      ADD CONSTRAINT finance_tax_categories_ap_account_fk
      FOREIGN KEY (account_payable_id, organization_id)
      REFERENCES finance_accounts(id, organization_id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'finance_tax_categories_dates_check') THEN
    ALTER TABLE finance_tax_categories
      ADD CONSTRAINT finance_tax_categories_dates_check
      CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date);
  END IF;
END
$$;
