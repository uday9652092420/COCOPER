-- ===================================================================
-- Migration: Add fiscal_year_id to customer_payment table
-- Purpose: Support financial year scoping for Receipt Vouchers
-- ===================================================================

-- Add fiscal_year_id column to customer_payment table if it doesn't exist
ALTER TABLE IF EXISTS customer_payment
ADD COLUMN IF NOT EXISTS fiscal_year_id UUID;

-- Create index for fiscal year filtering
CREATE INDEX IF NOT EXISTS idx_cust_fiscal_year_id ON customer_payment(fiscal_year_id);

-- Add composite index for efficient filtering by business_unit_id and fiscal_year_id
CREATE INDEX IF NOT EXISTS idx_cust_bu_fiscal_year ON customer_payment(business_unit_id, fiscal_year_id);

-- Add composite index for filtering by status, fiscal_year_id, and date
CREATE INDEX IF NOT EXISTS idx_cust_status_fiscal_date ON customer_payment(status, fiscal_year_id, receipt_date DESC);

-- Log completion
SELECT 'Migration completed: fiscal_year_id column added to customer_payment table' AS migration_status;
