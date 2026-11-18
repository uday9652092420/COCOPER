-- Migration: Add cash_account_id column to pos_terminals table
-- Purpose: Store the cash account reference for POS terminal transactions
-- Date: 2026-04-01

-- Add cash_account_id column to pos_terminals table
ALTER TABLE pos_terminals
ADD COLUMN IF NOT EXISTS cash_account_id UUID DEFAULT NULL;

-- Add comment for documentation
COMMENT ON COLUMN pos_terminals.cash_account_id IS 'Foreign key reference to the cash account (chart of accounts) for this POS terminal';

-- Create index on cash_account_id for query performance
CREATE INDEX IF NOT EXISTS idx_pos_terminals_cash_account_id 
ON pos_terminals(cash_account_id);

-- Optional: Add foreign key constraint if chart_of_accounts table exists with cash accounts
-- ALTER TABLE pos_terminals
-- ADD CONSTRAINT fk_pos_terminals_cash_account
-- FOREIGN KEY (cash_account_id)
-- REFERENCES chart_of_accounts(id)
-- ON DELETE SET NULL;
