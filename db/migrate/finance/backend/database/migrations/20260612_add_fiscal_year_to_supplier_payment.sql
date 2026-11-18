-- Migration: Add fiscal_year_id to supplier_payment
-- Adds nullable fiscal_year_id column and index; references fiscal_years(id) if table exists

BEGIN;

ALTER TABLE IF EXISTS supplier_payment
  ADD COLUMN IF NOT EXISTS fiscal_year_id UUID NULL;

-- Add FK constraint only if fiscal_years table exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'fiscal_years' AND table_schema = 'public') THEN
    BEGIN
      ALTER TABLE supplier_payment
        ADD CONSTRAINT IF NOT EXISTS fk_supplier_payment_fiscal_year
        FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN
      -- constraint already exists, ignore
      NULL;
    END;
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS idx_supplier_payment_fiscal_year_id ON supplier_payment(fiscal_year_id);

COMMIT;

-- NOTE: This migration adds the column for new fiscal-year-aware filtering.
-- It does not backfill existing rows. Consider a backfill script to assign fiscal years based on payment_date.
