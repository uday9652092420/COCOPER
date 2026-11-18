-- ============================================
-- Migration: Add posted_at and posted_by columns to supplier_payment table
-- ============================================

-- Check if columns exist, if not add them
DO $$ 
BEGIN
  -- Add posted_by column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'supplier_payment' AND column_name = 'posted_by'
  ) THEN
    ALTER TABLE supplier_payment ADD COLUMN posted_by VARCHAR(255);
    RAISE NOTICE 'Added posted_by column to supplier_payment table';
  ELSE
    RAISE NOTICE 'Column posted_by already exists in supplier_payment table';
  END IF;

  -- Add posted_at column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'supplier_payment' AND column_name = 'posted_at'
  ) THEN
    ALTER TABLE supplier_payment ADD COLUMN posted_at TIMESTAMP WITH TIME ZONE;
    RAISE NOTICE 'Added posted_at column to supplier_payment table';
  ELSE
    RAISE NOTICE 'Column posted_at already exists in supplier_payment table';
  END IF;

END $$;
