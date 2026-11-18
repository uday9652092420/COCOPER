/**
 * File: backend/sql/create_insert_account_procedure.sql
 * Purpose: PostgreSQL stored procedure to insert Chart of Accounts with validation
 * 
 * Features:
 * - Validates organization and business unit exist
 * - Determines is_group flag based on sub_account_type
 * - Sets normal_balance based on account_type
 * - Checks for code uniqueness
 * - Handles parent-child hierarchy validation
 * - Returns account_id and code
 */

-- Drop procedure if exists (for updates)
DROP FUNCTION IF EXISTS insert_chart_of_account(
  UUID, UUID, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, UUID, BOOLEAN, VARCHAR
) CASCADE;

-- Create the stored procedure
CREATE OR REPLACE FUNCTION insert_chart_of_account(
  p_org_id UUID,
  p_business_unit_id UUID,
  p_account_type VARCHAR,
  p_sub_account_type VARCHAR,
  p_code VARCHAR,
  p_name_en VARCHAR,
  p_name_ar VARCHAR DEFAULT NULL,
  p_parent_id UUID DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT TRUE,
  p_currency_code VARCHAR DEFAULT 'USD',
  p_description TEXT DEFAULT NULL
) RETURNS TABLE (
  account_id UUID,
  account_code VARCHAR,
  is_group_flag BOOLEAN,
  normal_balance VARCHAR,
  message VARCHAR
) AS $$
DECLARE
  v_account_id UUID;
  v_is_group BOOLEAN;
  v_normal_balance VARCHAR;
  v_parent_is_group BOOLEAN;
  v_parent_id UUID;
  v_parent_account_type VARCHAR;
  v_parent_is_active BOOLEAN;
BEGIN
  -- Validate organization exists
  IF NOT EXISTS (SELECT 1 FROM organizations WHERE id = p_org_id) THEN
    RAISE EXCEPTION 'Organization does not exist: %', p_org_id;
  END IF;
  
  -- Validate business unit exists
  IF NOT EXISTS (SELECT 1 FROM business_units WHERE id = p_business_unit_id AND org_id = p_org_id) THEN
    RAISE EXCEPTION 'Business Unit does not exist or does not belong to organization: %', p_business_unit_id;
  END IF;
  
  IF p_sub_account_type IS NULL OR p_sub_account_type NOT IN ('Group', 'Sub Group', 'Account') THEN
    RAISE EXCEPTION 'Invalid sub account type: %', p_sub_account_type;
  END IF;

  -- Determine is_group flag based on sub_account_type hierarchy
  -- Group: is_group = TRUE, no parent required
  -- Sub Group: is_group = TRUE, parent must be Group (is_group = TRUE)
  -- Account: is_group = FALSE, parent must be Sub Group (is_group = TRUE with parent)
  
  v_is_group := CASE p_sub_account_type
    WHEN 'Group' THEN TRUE
    WHEN 'Sub Group' THEN TRUE
    ELSE FALSE
  END;
  
  -- Set normal balance based on account type
  v_normal_balance := CASE p_account_type
    WHEN 'Assets' THEN 'DEBIT'
    WHEN 'Expenses' THEN 'DEBIT'
    WHEN 'Liabilities' THEN 'CREDIT'
    WHEN 'Equity' THEN 'CREDIT'
    WHEN 'Income' THEN 'CREDIT'
    WHEN 'Other Accounts' THEN 'DEBIT'
    ELSE 'DEBIT'
  END;
  
  -- Check if code already exists for this org and business unit
  IF EXISTS (
    SELECT 1 FROM chart_of_accounts 
    WHERE org_id = p_org_id 
    AND business_unit_id = p_business_unit_id 
    AND code = p_code
  ) THEN
    RAISE EXCEPTION 'Account code already exists for this organization and business unit: %', p_code;
  END IF;
  
  -- Validate parent-child hierarchy if parent_id is provided
  IF p_parent_id IS NOT NULL THEN
    -- Load the parent within the exact organization and business-unit scope.
    SELECT is_group, parent_id, account_type, is_active
    INTO v_parent_is_group, v_parent_id, v_parent_account_type, v_parent_is_active
    FROM chart_of_accounts
    WHERE id = p_parent_id
    AND org_id = p_org_id
    AND business_unit_id = p_business_unit_id;
    
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Parent account does not exist in this organization/business unit: %', p_parent_id;
    END IF;

    IF v_parent_account_type IS DISTINCT FROM p_account_type THEN
      RAISE EXCEPTION 'Parent account type does not match selected account type';
    END IF;

    IF v_parent_is_active IS DISTINCT FROM TRUE THEN
      RAISE EXCEPTION 'Parent account is inactive';
    END IF;

    IF p_sub_account_type = 'Group' THEN
      RAISE EXCEPTION 'Group accounts cannot have a parent account';
    ELSIF p_sub_account_type = 'Sub Group'
      AND (v_parent_is_group IS DISTINCT FROM TRUE OR v_parent_id IS NOT NULL) THEN
      RAISE EXCEPTION 'Sub Group parent must be a Group account';
    ELSIF p_sub_account_type = 'Account'
      AND (v_parent_is_group IS DISTINCT FROM TRUE OR v_parent_id IS NULL) THEN
      RAISE EXCEPTION 'Account parent must be a Sub Group account';
    END IF;

    IF p_sub_account_type = 'Account' AND NOT EXISTS (
      SELECT 1
      FROM chart_of_accounts group_parent
      WHERE group_parent.id = v_parent_id
        AND group_parent.org_id = p_org_id
        AND group_parent.business_unit_id = p_business_unit_id
        AND group_parent.account_type = p_account_type
        AND group_parent.is_active = true
        AND group_parent.is_group = true
        AND group_parent.parent_id IS NULL
    ) THEN
      RAISE EXCEPTION 'Account parent must belong to a valid active Group account';
    END IF;
  ELSE
    -- If no parent provided, this must be a Group
    IF p_sub_account_type != 'Group' THEN
      RAISE EXCEPTION 'Non-Group accounts must have a parent account';
    END IF;
  END IF;
  
  -- Insert the account
  INSERT INTO chart_of_accounts (
    id,
    org_id,
    business_unit_id,
    code,
    name_en,
    name_ar,
    account_type,
    parent_id,
    is_group,
    is_active,
    normal_balance,
    currency_code,
    description,
    is_cloned_from_template,
    created_at,
    updated_at
  ) VALUES (
    gen_random_uuid(),
    p_org_id,
    p_business_unit_id,
    p_code,
    p_name_en,
    p_name_ar,
    p_account_type,
    p_parent_id,
    v_is_group,
    p_is_active,
    v_normal_balance,
    p_currency_code,
    p_description,
    FALSE,
    NOW(),
    NOW()
  )
  RETURNING id INTO v_account_id;
  
  -- Return the results
  RETURN QUERY SELECT
    v_account_id,
    p_code,
    v_is_group,
    v_normal_balance,
    'Account created successfully'::VARCHAR;

EXCEPTION WHEN OTHERS THEN
  -- Return error message
  RETURN QUERY SELECT
    NULL::UUID,
    NULL::VARCHAR,
    NULL::BOOLEAN,
    NULL::VARCHAR,
    SQLERRM::VARCHAR;

END;
$$ LANGUAGE plpgsql;

-- Grant execute permission (optional - comment out if role doesn't exist)
-- GRANT EXECUTE ON FUNCTION insert_chart_of_account(UUID, UUID, VARCHAR, VARCHAR, VARCHAR, VARCHAR, VARCHAR, UUID, BOOLEAN, VARCHAR) TO maipro_app;

-- Test the procedure (optional - comment out after testing)
-- SELECT * FROM insert_chart_of_account(
--   'org-uuid',
--   'bu-uuid', 
--   'Group',
--   'AS1000',
--   'Current Assets',
--   NULL,
--   NULL,
--   TRUE,
--   'USD'
-- );
