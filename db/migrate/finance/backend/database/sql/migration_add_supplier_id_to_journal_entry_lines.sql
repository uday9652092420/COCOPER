-- ============================================================================
-- File: backend/database/sql/migration_add_supplier_id_to_journal_entry_lines.sql
-- Purpose: Add supplier_id column to journal_entry_lines table
-- Description: Adds support for storing supplier information in petty cash entries
-- Date: 2026-03-23
-- ============================================================================

BEGIN;

-- Step 1: Check if column already exists
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'journal_entry_lines' AND column_name = 'supplier_id'
    ) THEN
        -- Add the supplier_id column
        ALTER TABLE journal_entry_lines
        ADD COLUMN supplier_id INTEGER;
        
        -- Add foreign key constraint
        ALTER TABLE journal_entry_lines
        ADD CONSTRAINT fk_journal_entry_lines_supplier_id 
        FOREIGN KEY (supplier_id) REFERENCES supplier(id) ON DELETE SET NULL;
        
        RAISE NOTICE 'Successfully added supplier_id column to journal_entry_lines table';
    ELSE
        RAISE NOTICE 'supplier_id column already exists in journal_entry_lines table';
    END IF;
END $$;

-- Step 2: Verify the column was added
DO $$
DECLARE
    v_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'journal_entry_lines' AND column_name = 'supplier_id'
    ) INTO v_exists;
    
    IF v_exists THEN
        RAISE NOTICE 'Migration verified: supplier_id column exists in journal_entry_lines';
    ELSE
        RAISE EXCEPTION 'Migration failed: supplier_id column could not be added';
    END IF;
END $$;

COMMIT;
