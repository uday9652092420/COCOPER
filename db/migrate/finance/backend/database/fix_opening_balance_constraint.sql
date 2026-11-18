/**
 * File: backend/database/fix_opening_balance_constraint.sql
 * Purpose: Fix the opening balance constraint issue to allow unbalanced saves
 * 
 * Issue: "new row for relation \"opening_balances\" violates check constraint \"check_debit_credit_balance\""
 * 
 * Root Cause: The table has a CHECK constraint that enforces debit = credit at SAVE time
 * Requirement: Allow saving unbalanced entries, validate only at POST time
 * 
 * Execution: psql -h <host> -U <user> -d <database> -f fix_opening_balance_constraint.sql
 */

-- ===========================================================================
-- STEP 1: Remove the check constraint if it exists
-- ===========================================================================
ALTER TABLE IF EXISTS opening_balances 
DROP CONSTRAINT IF EXISTS check_debit_credit_balance;

-- ===========================================================================
-- STEP 2: Verify the constraint is removed
-- ===========================================================================
-- Query to verify:
SELECT constraint_name, constraint_type, table_name
FROM information_schema.table_constraints
WHERE table_name = 'opening_balances' 
  AND constraint_name = 'check_debit_credit_balance'
LIMIT 1;

-- If the above query returns 0 rows, the constraint has been successfully removed

-- ===========================================================================
-- STEP 3: Summary
-- ===========================================================================
-- The opening_balances table now allows unbalanced entries to be saved
-- The balance validation will happen at POST time via sp_validate_opening_balance()
-- The is_balanced flag on the opening_balances table indicates if debit = credit
-- 
-- Balance Validation Rules:
-- - SAVE phase: No validation - allows unbalanced entries (is_posted = FALSE)
-- - POST phase: Validate debit = credit (difference <= 0.01)
-- - Once posted (is_posted = TRUE): Cannot be modified
-- ===========================================================================

-- Mark this migration as applied (optional - for migration tracking)
-- If you have a schema_migrations table, uncomment and use:
-- INSERT INTO schema_migrations (migration_name, applied_at) 
-- VALUES ('fix_opening_balance_constraint', NOW())
-- ON CONFLICT (migration_name) DO UPDATE SET applied_at = NOW();
