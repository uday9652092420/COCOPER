/**
 * File: backend/sql/create_delete_account_procedure.sql
 * Purpose: PostgreSQL stored procedure to delete Chart of Accounts with validation
 * 
 * Features:
 * - Validates account exists and belongs to org/business unit
 * - Prevents deletion if account has child accounts
 * - Returns success/error status
 */

-- Drop procedure if exists (for updates)
DROP FUNCTION IF EXISTS delete_chart_of_account(
  UUID, UUID, UUID
) CASCADE;

-- Create the stored procedure
CREATE OR REPLACE FUNCTION delete_chart_of_account(
  p_account_id UUID,
  p_org_id UUID,
  p_business_unit_id UUID
) RETURNS TABLE (
  account_id UUID,
  account_code VARCHAR,
  message VARCHAR,
  success BOOLEAN
) AS $$
DECLARE
  v_child_count INTEGER;
  v_account_code VARCHAR;
BEGIN
  -- Validate account exists and belongs to org/business unit
  SELECT code INTO v_account_code
  FROM chart_of_accounts
  WHERE id = p_account_id
    AND org_id = p_org_id
    AND business_unit_id = p_business_unit_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT
      p_account_id::UUID,
      NULL::VARCHAR,
      'Account not found for this organization and business unit'::VARCHAR,
      FALSE::BOOLEAN;
    RETURN;
  END IF;

  -- Check if account has child accounts
  SELECT COUNT(*) INTO v_child_count
  FROM chart_of_accounts
  WHERE parent_id = p_account_id
    AND org_id = p_org_id;

  IF v_child_count > 0 THEN
    RETURN QUERY SELECT
      p_account_id::UUID,
      v_account_code::VARCHAR,
      'Cannot delete account with child accounts'::VARCHAR,
      FALSE::BOOLEAN;
    RETURN;
  END IF;

  -- Delete the account
  DELETE FROM chart_of_accounts
  WHERE id = p_account_id
    AND org_id = p_org_id
    AND business_unit_id = p_business_unit_id;

  -- Return success
  RETURN QUERY SELECT
    p_account_id::UUID,
    v_account_code::VARCHAR,
    'Account deleted successfully'::VARCHAR,
    TRUE::BOOLEAN;

EXCEPTION WHEN OTHERS THEN
  -- Return error message
  RETURN QUERY SELECT
    p_account_id::UUID,
    v_account_code::VARCHAR,
    SQLERRM::VARCHAR,
    FALSE::BOOLEAN;
END;
$$ LANGUAGE plpgsql;

-- Grant execute permission (optional - comment out if role doesn't exist)
-- GRANT EXECUTE ON FUNCTION delete_chart_of_account(UUID, UUID, UUID) TO maipro_app;
