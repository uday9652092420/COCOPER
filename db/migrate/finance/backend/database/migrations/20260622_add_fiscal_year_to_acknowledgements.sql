-- Migration: Add fiscal_year_id to acknowledgements
-- Adds fiscal_year_id (UUID) + index + foreign key to fiscal_years(id)

BEGIN;

ALTER TABLE IF EXISTS acknowledgements
  ADD COLUMN IF NOT EXISTS fiscal_year_id UUID NULL;

CREATE INDEX IF NOT EXISTS idx_acknowledgements_fiscal_year_id
  ON acknowledgements(fiscal_year_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'fiscal_years') THEN
    BEGIN
      ALTER TABLE acknowledgements
        ADD CONSTRAINT fk_acknowledgements_fiscal_year FOREIGN KEY (fiscal_year_id) REFERENCES fiscal_years(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END$$;

COMMIT;
