/* Migration: Add fiscal_year_id to purchase_return if missing
   Run with psql or via your migration runner:
   psql -U <dbuser> -d <dbname> -f backend/database/migrations/20260610_add_purchase_return_fiscal_year.sql
*/

BEGIN;

ALTER TABLE purchase_return
  ADD COLUMN IF NOT EXISTS fiscal_year_id UUID;

CREATE INDEX IF NOT EXISTS idx_purchase_return_fiscal_year_id
  ON purchase_return(fiscal_year_id);

COMMIT;
