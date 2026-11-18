-- ============================================
-- Migration: Add created_at to journal_entries (default now)
-- Safe to re-run: skips if column already exists.
-- ============================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'journal_entries'
      AND column_name = 'created_at'
  ) THEN
    ALTER TABLE journal_entries
      ADD COLUMN created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();
    RAISE NOTICE 'Added created_at column to journal_entries (DEFAULT NOW())';
  ELSE
    RAISE NOTICE 'Column created_at already exists on journal_entries';
  END IF;
END $$;
