-- Migration: Add fiscal_year_id to sales_quotations
-- Date: 2026-06-16
-- Adds nullable fiscal_year_id column and index. Non-breaking (nullable).

BEGIN;

ALTER TABLE IF EXISTS sales_quotations
  ADD COLUMN IF NOT EXISTS fiscal_year_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_sales_quotations_fiscal_year_id
  ON sales_quotations(fiscal_year_id);

-- Optional foreign key (uncomment if fiscal_years table exists and you want FK enforcement)
-- ALTER TABLE sales_quotations
--   ADD CONSTRAINT fk_sales_quotations_fiscal_year
--   FOREIGN KEY (fiscal_year_id)
--   REFERENCES fiscal_years(id)
--   ON DELETE SET NULL;

COMMIT;
