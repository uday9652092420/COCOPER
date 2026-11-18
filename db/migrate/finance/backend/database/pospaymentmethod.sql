/**
 * File: backend/database/pospaymentmethod.sql
 * Purpose: Migration to create payment_methods table for Payment Method Setup screen
 * 
 * This migration creates the payment_methods table which stores payment method configurations
 * for POS terminals, including payment type, GL account mapping, settlement type, and refund settings.
 * 
 * Dependencies:
 * - pgcrypto extension (for UUID generation)
 * 
 * Tables Created:
 * - payment_methods: Main table for payment method configurations
 */

-- Enable pgcrypto extension for UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create payment_methods table
CREATE TABLE IF NOT EXISTS payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) NOT NULL UNIQUE,           -- Example: PAY-001, PAY-002
  name VARCHAR(255) NOT NULL,                  -- Example: Cash, Credit Card, UPI
  type INTEGER NOT NULL,                       -- Payment type ID from enums table (enum_type = 2)
  business_unit_id UUID,                       -- Business Unit for this payment method (optional: null = all BUs)
  branch_id UUID,                              -- Branch for this payment method (optional: null = all branches)
  gl_account_id UUID NOT NULL,                 -- GL Account UUID for posting transactions
  settlement INTEGER NOT NULL DEFAULT 1,       -- Settlement type ID from enums table (enum_type = 3)
  allow_refund BOOLEAN NOT NULL DEFAULT true,  -- Whether refunds are allowed through this method
  require_reference BOOLEAN NOT NULL DEFAULT false,  -- Whether transaction reference number is required
  active BOOLEAN NOT NULL DEFAULT true,        -- Enable/disable payment method
  created_by VARCHAR(128),                     -- User who created the record
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),  -- Record creation timestamp
  updated_by VARCHAR(128),                     -- User who last updated the record
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()   -- Last update timestamp
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_payment_methods_type ON payment_methods(type);
CREATE INDEX IF NOT EXISTS idx_payment_methods_active ON payment_methods(active);
CREATE INDEX IF NOT EXISTS idx_payment_methods_created_at ON payment_methods(created_at);
CREATE INDEX IF NOT EXISTS idx_payment_methods_code ON payment_methods(code);
CREATE INDEX IF NOT EXISTS idx_payment_methods_business_unit_id ON payment_methods(business_unit_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_branch_id ON payment_methods(branch_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_gl_account_id ON payment_methods(gl_account_id);

-- Add comment to table for documentation
COMMENT ON TABLE payment_methods IS 'Payment Method Setup - Stores payment method configurations for POS terminals';
COMMENT ON COLUMN payment_methods.code IS 'Payment method code (unique identifier visible in POS)';
COMMENT ON COLUMN payment_methods.name IS 'Payment method name (displayed to users)';
COMMENT ON COLUMN payment_methods.type IS 'Payment type enum ID from enums table (enum_type = 2)';
COMMENT ON COLUMN payment_methods.business_unit_id IS 'Business Unit UUID (optional: null means applicable to all business units)';
COMMENT ON COLUMN payment_methods.branch_id IS 'Branch UUID (optional: null means applicable to all branches)';
COMMENT ON COLUMN payment_methods.gl_account_id IS 'GL Account UUID for posting payment transactions';
COMMENT ON COLUMN payment_methods.settlement IS 'Settlement type enum ID from enums table (enum_type = 3)';
COMMENT ON COLUMN payment_methods.allow_refund IS 'Whether refunds are allowed through this payment method';
COMMENT ON COLUMN payment_methods.require_reference IS 'Whether transaction reference number is required';
COMMENT ON COLUMN payment_methods.active IS 'Whether payment method is active and available for use';

-- ============================================================================
-- STORED FUNCTIONS FOR PAYMENT METHOD MANAGEMENT
-- ============================================================================

/**
 * sp_get_next_payment_method_code - Generate next sequential payment method code
 * 
 * Returns: Next code in format PAY-0001, PAY-0002, etc.
 * 
 * Logic:
 * - Extracts numeric suffix from existing codes (e.g., "0001" from "PAY-0001")
 * - Finds the maximum numeric suffix
 * - Increments by 1 and pads to 4 digits
 * - Returns "PAY-0001" if no codes exist
 */
CREATE OR REPLACE FUNCTION sp_get_next_payment_method_code()
RETURNS VARCHAR AS $$
DECLARE
  v_next_code VARCHAR;
  v_next_number INTEGER;
BEGIN
  -- Extract the numeric part from existing codes, find max, then increment
  SELECT 
    'PAY-' || LPAD((COALESCE(MAX(CAST(SUBSTRING(code FROM 5) AS INTEGER)), 0) + 1)::TEXT, 4, '0')
  INTO v_next_code
  FROM payment_methods
  WHERE code ~ '^PAY-[0-9]{4}$';  -- Match pattern PAY-XXXX
  
  -- If no codes found, start with PAY-0001
  IF v_next_code IS NULL THEN
    v_next_code := 'PAY-0001';
  END IF;
  
  RAISE NOTICE 'Generated next payment method code: %', v_next_code;
  RETURN v_next_code;
END;
$$ LANGUAGE plpgsql;

/**
 * sp_save_payment_method - Insert or Update payment method with auto-generated code
 * 
 * Params (REQUIRED first, OPTIONAL after):
 *   p_name: Payment method name
 *   p_type: Payment type enum_id (from enums table, enum_type = 2)
 *   p_gl_account_id: GL Account UUID
 *   p_settlement: Settlement type enum_id (from enums table, enum_type = 3)
 *   p_code: Payment method code (optional - auto-generated if NULL in format PAY-0001, PAY-0002, etc.)
 *   p_id: UUID (NULL for new, UUID for update)
 *   p_business_unit_id: Business Unit UUID (optional)
 *   p_branch_id: Branch UUID (optional)
 *   p_allow_refund: Boolean (default true)
 *   p_require_reference: Boolean (default false)
 *   p_active: Boolean (default true)
 *   p_created_by: User who created (only for INSERT)
 *   p_updated_by: User who updated
 * 
 * Returns: UUID of the created/updated payment method
 * 
 * Auto-generates code if not provided using sp_get_next_payment_method_code()
 */
CREATE OR REPLACE FUNCTION sp_save_payment_method(
  p_name VARCHAR,
  p_type INTEGER,
  p_gl_account_id UUID,
  p_settlement INTEGER,
  p_code VARCHAR DEFAULT NULL,
  p_id UUID DEFAULT NULL,
  p_business_unit_id UUID DEFAULT NULL,
  p_branch_id UUID DEFAULT NULL,
  p_allow_refund BOOLEAN DEFAULT true,
  p_require_reference BOOLEAN DEFAULT false,
  p_active BOOLEAN DEFAULT true,
  p_created_by VARCHAR DEFAULT NULL,
  p_updated_by VARCHAR DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_id UUID;
  v_code VARCHAR;
BEGIN
  -- Generate code if not provided
  IF p_code IS NULL OR p_code = '' THEN
    v_code := sp_get_next_payment_method_code();
  ELSE
    v_code := p_code;
  END IF;
  
  IF p_id IS NULL THEN
    -- INSERT new payment method
    v_id := gen_random_uuid();
    INSERT INTO payment_methods (
      id, code, name, type, business_unit_id, branch_id, gl_account_id,
      settlement, allow_refund, require_reference, active, created_by, updated_by
    ) VALUES (
      v_id, v_code, p_name, p_type, p_business_unit_id, p_branch_id, p_gl_account_id,
      p_settlement, p_allow_refund, p_require_reference, p_active, p_created_by, p_updated_by
    );
    
    RAISE NOTICE 'Payment method created: % (ID: %)', v_code, v_id;
  ELSE
    -- UPDATE existing payment method
    UPDATE payment_methods SET
      code = v_code,
      name = p_name,
      type = p_type,
      business_unit_id = p_business_unit_id,
      branch_id = p_branch_id,
      gl_account_id = p_gl_account_id,
      settlement = p_settlement,
      allow_refund = p_allow_refund,
      require_reference = p_require_reference,
      active = p_active,
      updated_by = p_updated_by,
      updated_at = now()
    WHERE id = p_id;
    
    v_id := p_id;
    RAISE NOTICE 'Payment method updated: % (ID: %)', v_code, v_id;
  END IF;
  
  RETURN v_id;
END;
$$ LANGUAGE plpgsql;

/**
 * sp_delete_payment_method - Delete payment method by ID
 * 
 * Params:
 *   p_id: Payment method UUID
 * 
 * Returns: Boolean (true if deleted, false if not found)
 */
CREATE OR REPLACE FUNCTION sp_delete_payment_method(p_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM payment_methods WHERE id = p_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  
  IF v_count > 0 THEN
    RAISE NOTICE 'Payment method deleted: %', p_id;
    RETURN true;
  ELSE
    RAISE WARNING 'Payment method not found: %', p_id;
    RETURN false;
  END IF;
END;
$$ LANGUAGE plpgsql;

/**
 * sp_get_payment_method_by_id - Get payment method by ID with enum names
 * 
 * Params:
 *   p_id: Payment method UUID
 * 
 * Returns: Payment method record with payment type and settlement type names
 */
CREATE OR REPLACE FUNCTION sp_get_payment_method_by_id(p_id UUID)
RETURNS TABLE (
  id UUID,
  code VARCHAR,
  name VARCHAR,
  type INTEGER,
  type_name VARCHAR,
  business_unit_id UUID,
  branch_id UUID,
  gl_account_id UUID,
  settlement INTEGER,
  settlement_name VARCHAR,
  allow_refund BOOLEAN,
  require_reference BOOLEAN,
  active BOOLEAN,
  created_by VARCHAR,
  created_at TIMESTAMPTZ,
  updated_by VARCHAR,
  updated_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    pm.id,
    pm.code,
    pm.name,
    pm.type,
    e1.enum_name,
    pm.business_unit_id,
    pm.branch_id,
    pm.gl_account_id,
    pm.settlement,
    e2.enum_name,
    pm.allow_refund,
    pm.require_reference,
    pm.active,
    pm.created_by,
    pm.created_at,
    pm.updated_by,
    pm.updated_at
  FROM payment_methods pm
  LEFT JOIN enums e1 ON pm.type = e1.enum_id AND e1.enum_type = 2
  LEFT JOIN enums e2 ON pm.settlement = e2.enum_id AND e2.enum_type = 3
  WHERE pm.id = p_id;
END;
$$ LANGUAGE plpgsql;

/**
 * sp_list_payment_methods - Get all active payment methods with enum names
 * 
 * Params:
 *   p_business_unit_id: Filter by business unit (optional)
 *   p_include_inactive: Include inactive records (default: false)
 * 
 * Returns: List of payment methods
 */
CREATE OR REPLACE FUNCTION sp_list_payment_methods(
  p_business_unit_id UUID DEFAULT NULL,
  p_include_inactive BOOLEAN DEFAULT false
)
RETURNS TABLE (
  id UUID,
  code VARCHAR,
  name VARCHAR,
  type INTEGER,
  type_name VARCHAR,
  business_unit_id UUID,
  branch_id UUID,
  gl_account_id UUID,
  settlement INTEGER,
  settlement_name VARCHAR,
  allow_refund BOOLEAN,
  require_reference BOOLEAN,
  active BOOLEAN,
  created_by VARCHAR,
  created_at TIMESTAMPTZ,
  updated_by VARCHAR,
  updated_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    pm.id,
    pm.code,
    pm.name,
    pm.type,
    e1.enum_name,
    pm.business_unit_id,
    pm.branch_id,
    pm.gl_account_id,
    pm.settlement,
    e2.enum_name,
    pm.allow_refund,
    pm.require_reference,
    pm.active,
    pm.created_by,
    pm.created_at,
    pm.updated_by,
    pm.updated_at
  FROM payment_methods pm
  LEFT JOIN enums e1 ON pm.type = e1.enum_id AND e1.enum_type = 2
  LEFT JOIN enums e2 ON pm.settlement = e2.enum_id AND e2.enum_type = 3
  WHERE (p_include_inactive OR pm.active = true)
    AND (p_business_unit_id IS NULL OR pm.business_unit_id = p_business_unit_id OR pm.business_unit_id IS NULL)
  ORDER BY pm.code ASC;
END;
$$ LANGUAGE plpgsql;
