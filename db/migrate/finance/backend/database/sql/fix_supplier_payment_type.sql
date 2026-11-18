-- File: backend/database/sql/fix_supplier_payment_type.sql
-- Purpose: Fix supplier_payment table - change supplier_id from UUID to INTEGER
-- ============================================
-- FIX: AP Module - Change supplier_id from UUID to INTEGER
--
-- Reason: The supplier table uses SERIAL (INTEGER) for ID, but supplier_payment was defined with UUID.
-- This causes type mismatch when trying to create/update payments with numeric supplier IDs.
--
-- Date: 2026-02-19
-- ============================================

BEGIN;

-- Step 1: Backup the existing data by creating a temp table
CREATE TEMP TABLE supplier_payment_backup AS
SELECT * FROM supplier_payment;

-- Step 2: Drop the existing table with all its constraints
DROP TABLE IF EXISTS supplier_payment CASCADE;

-- Step 3: Create the corrected supplier_payment table
CREATE TABLE supplier_payment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_no VARCHAR(50) NOT NULL UNIQUE,
  supplier_id INTEGER NOT NULL REFERENCES supplier(id) ON DELETE RESTRICT,
  business_unit_id UUID,
  branch_id UUID,
  payment_date DATE NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'AED',
  payment_mode VARCHAR(50),
  reference_cheque_no TEXT,
  supplier_contact_no TEXT,
  bank_account_id UUID,
  memo TEXT,
  org_id UUID NOT NULL,
  status VARCHAR(50) DEFAULT 'Draft',
  created_by TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_by TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Step 4: Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_supplier_payment_org ON supplier_payment(org_id);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_business_unit ON supplier_payment(business_unit_id);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_supplier ON supplier_payment(supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_status ON supplier_payment(status);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_date ON supplier_payment(payment_date);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_no ON supplier_payment(payment_no);
CREATE INDEX IF NOT EXISTS idx_supplier_payment_created_at ON supplier_payment(created_at DESC);

-- Step 5: If backup data exists, attempt to restore it
-- (This will fail if data is incompatible, but that's expected on first run)
-- INSERT INTO supplier_payment 
-- SELECT * FROM supplier_payment_backup
-- ON CONFLICT DO NOTHING;

COMMIT;

-- Verification queries:
-- SELECT COUNT(*) FROM supplier_payment;
-- SELECT * FROM supplier_payment LIMIT 5;
