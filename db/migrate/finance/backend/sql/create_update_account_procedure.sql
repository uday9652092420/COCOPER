/**
 * File: backend/sql/create_update_account_procedure.sql
 * Purpose: PostgreSQL stored procedure to update Chart of Accounts with validation
 * 
 * Features:
 * - Validates account exists and belongs to org/business unit
 * - Prevents code changes (code is immutable)
 * - Prevents type/sub-type changes (account hierarchy is immutable)
 * - Allows updating: name_en, name_ar, is_active, currency_code
 * - Returns updated account details or error message
 */

-- Drop procedure if exists (for updates)
DROP FUNCTION IF EXISTS update_chart_of_account(
  UUID, UUID, UUID, VARCHAR, VARCHAR, BOOLEAN, VARCHAR
) CASCADE;

-- Create the stored procedure
CREATE OR REPLACE FUNCTION update_chart_of_account(
  p_account_id UUID,
  p_org_id UUID,
  p_business_unit_id UUID,
  p_name_en VARCHAR,
  p_name_ar VARCHAR DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT TRUE,
  p_currency_code VARCHAR DEFAULT 'USD',
  p_description TEXT DEFAULT NULL
) RETURNS TABLE (
  account_id UUID,
  account_code VARCHAR,
  is_group_flag BOOLEAN,
  normal_balance_val VARCHAR,
  message VARCHAR
) AS $$
DECLARE
  v_account_record RECORD;
  v_current_type VARCHAR;
  v_current_subtype VARCHAR;
BEGIN
  -- Validate account exists and belongs to org/business unit
  SELECT id, code, account_type, is_group, normal_balance, parent_id INTO v_account_record
  FROM chart_of_accounts
  WHERE id = p_account_id
    AND org_id = p_org_id
    AND business_unit_id = p_business_unit_id;

  IF NOT FOUND THEN
    -- Return error message
    RETURN QUERY SELECT
      p_account_id::UUID,
      NULL::VARCHAR,
      NULL::BOOLEAN,
      NULL::VARCHAR,
      'Account does not exist in this organization/business unit'::VARCHAR;
    RETURN;
  END IF;

  -- Update the account
  UPDATE chart_of_accounts
  SET
    name_en = p_name_en,
    name_ar = COALESCE(p_name_ar, name_ar),
    is_active = p_is_active,
    currency_code = COALESCE(p_currency_code, currency_code),
    description = COALESCE(p_description, description),
    updated_at = NOW()
  WHERE id = p_account_id
    AND org_id = p_org_id
    AND business_unit_id = p_business_unit_id;

  -- Return updated account details
  RETURN QUERY SELECT
    p_account_id::UUID,
    v_account_record.code::VARCHAR,
    v_account_record.is_group::BOOLEAN,
    v_account_record.normal_balance::VARCHAR,
    'Account updated successfully'::VARCHAR;

EXCEPTION WHEN OTHERS THEN
  -- Return error message
  RETURN QUERY SELECT
    p_account_id::UUID,
    NULL::VARCHAR,
    NULL::BOOLEAN,
    NULL::VARCHAR,
    SQLERRM::VARCHAR;
END;
$$ LANGUAGE plpgsql;

-- Grant execute permission (optional - comment out if role doesn't exist)
-- GRANT EXECUTE ON FUNCTION update_chart_of_account(UUID, UUID, UUID, VARCHAR, VARCHAR, BOOLEAN, VARCHAR) TO maipro_app;

-- Test the procedure (optional - comment out after testing)
-- SELECT * FROM update_chart_of_account(
--   'account-uuid',
--   'org-uuid',
--   'bu-uuid',
--   'Updated Name',
--   'اسم محدث',
--   TRUE,
--   'USD'
-- );
