-- Migration: Add fiscal_year_id to sales_returns
-- Adds fiscal_year_id (UUID) + index + FK to fiscal_years(id)

ALTER TABLE IF EXISTS sales_returns
  ADD COLUMN IF NOT EXISTS fiscal_year_id UUID;

CREATE INDEX IF NOT EXISTS idx_sales_returns_fiscal_year_id ON sales_returns(fiscal_year_id);

-- Add foreign key constraint if fiscal_years table exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'fiscal_years') THEN
    BEGIN
      ALTER TABLE sales_returns
        ADD CONSTRAINT fk_sales_returns_fiscal_year FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN
      -- constraint already exists, do nothing
      NULL;
    END;
  END IF;
END$$;
