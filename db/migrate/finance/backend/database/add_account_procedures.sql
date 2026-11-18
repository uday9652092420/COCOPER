/**
 * File: backend/database/add_account_procedures.sql
 * Purpose: SQL procedures and functions for adding new Chart of Accounts
 * 
 * Includes:
 * - Account code generation
 * - Parent-child hierarchy validation
 * - Uniqueness checks
 * - Insert operation
 * 
 * Run this migration:
 * psql -U postgres -d gulf_erp -f backend/database/add_account_procedures.sql
 */

BEGIN TRANSACTION;

-- ============================================================================
-- FUNCTION: Generate and validate account code
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_generate_account_code(
    p_account_type VARCHAR,
    p_account_number INTEGER
)
RETURNS VARCHAR AS $$
DECLARE
    v_prefix VARCHAR(2);
BEGIN
    -- Map account type to prefix
    SELECT CASE p_account_type
        WHEN 'Assets' THEN 'AS'
        WHEN 'Liabilities' THEN 'LB'
        WHEN 'Equity' THEN 'EQ'
        WHEN 'Income' THEN 'IN'
        WHEN 'Expenses' THEN 'EX'
        WHEN 'Other Accounts' THEN 'OA'
        ELSE NULL
    END INTO v_prefix;
    
    IF v_prefix IS NULL THEN
        RAISE EXCEPTION 'Invalid account type: %', p_account_type;
    END IF;
    
    RETURN v_prefix || p_account_number::TEXT;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Validate account number is within valid range for type
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_validate_account_number_range(
    p_account_type VARCHAR,
    p_account_number INTEGER
)
RETURNS BOOLEAN AS $$
DECLARE
    v_min_number INTEGER;
    v_max_number INTEGER;
BEGIN
    SELECT CASE p_account_type
        WHEN 'Assets' THEN 1000
        WHEN 'Liabilities' THEN 3000
        WHEN 'Equity' THEN 5000
        WHEN 'Income' THEN 6000
        WHEN 'Expenses' THEN 7000
        WHEN 'Other Accounts' THEN 9000
        ELSE NULL
    END INTO v_min_number;
    
    SELECT CASE p_account_type
        WHEN 'Assets' THEN 2999
        WHEN 'Liabilities' THEN 4999
        WHEN 'Equity' THEN 5999
        WHEN 'Income' THEN 6999
        WHEN 'Expenses' THEN 8999
        WHEN 'Other Accounts' THEN 9999
        ELSE NULL
    END INTO v_max_number;
    
    IF v_min_number IS NULL OR v_max_number IS NULL THEN
        RETURN FALSE;
    END IF;
    
    RETURN p_account_number >= v_min_number AND p_account_number <= v_max_number;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Validate parent-child hierarchy
-- ============================================================================
/**
 * Validates parent-child relationship based on sub-account type:
 * 
 * Rules:
 * - Group (Level 1): parent_id must be NULL
 * - Sub Group (Level 2): parent must be a Group (is_group = true, parent_id IS NULL)
 * - Account (Level 3): parent must be a Sub Group (is_group = false, parent_id IS NOT NULL)
 * 
 * Returns:
 * - 'VALID' if hierarchy is correct
 * - Error message if hierarchy is invalid
 */
CREATE OR REPLACE FUNCTION fn_validate_coa_hierarchy_for_add(
    p_sub_account_type VARCHAR,
    p_parent_id UUID,
    p_account_type VARCHAR,
    p_business_unit_id UUID,
    p_org_id UUID
)
RETURNS VARCHAR AS $$
DECLARE
    v_parent_account RECORD;
    v_parent_count INTEGER;
BEGIN
    -- ========== GROUP LEVEL (Level 1) ==========
    IF p_sub_account_type = 'Group' THEN
        IF p_parent_id IS NOT NULL THEN
            RETURN 'Group accounts cannot have a parent account';
        END IF;
        RETURN 'VALID';
    END IF;
    
    -- ========== SUB GROUP LEVEL (Level 2) ==========
    IF p_sub_account_type = 'Sub Group' THEN
        IF p_parent_id IS NULL THEN
            RETURN 'Sub Group account must have a parent Group account';
        END IF;
        
        -- Verify parent exists and is a Group
        SELECT COUNT(*) INTO v_parent_count
        FROM chart_of_accounts
        WHERE id = p_parent_id;
        
        IF v_parent_count = 0 THEN
            RETURN 'Parent account (ID: ' || p_parent_id || ') does not exist';
        END IF;
        
        -- Get parent account details
        SELECT * INTO v_parent_account
        FROM chart_of_accounts
        WHERE id = p_parent_id;
        
        -- Verify parent is a Group
        IF NOT v_parent_account.is_group THEN
            RETURN 'Parent account must be a Group (is_group = true), but found: ' || v_parent_account.name_en;
        END IF;
        
        -- Verify account types match
        IF v_parent_account.account_type != p_account_type THEN
            RETURN 'Parent account type (' || v_parent_account.account_type || ') does not match selected type (' || p_account_type || ')';
        END IF;
        
        -- Verify business unit matches
        IF v_parent_account.business_unit_id != p_business_unit_id THEN
            RETURN 'Parent account must belong to the same business unit';
        END IF;
        
        -- Verify organization matches
        IF v_parent_account.org_id != p_org_id THEN
            RETURN 'Parent account must belong to the same organization';
        END IF;
        
        -- Verify parent is active
        IF NOT v_parent_account.is_active THEN
            RETURN 'Parent account is inactive';
        END IF;
        
        RETURN 'VALID';
    END IF;
    
    -- ========== ACCOUNT LEVEL (Level 3) ==========
    IF p_sub_account_type = 'Account' THEN
        IF p_parent_id IS NULL THEN
            RETURN 'Account must have a parent Sub Group';
        END IF;
        
        -- Verify parent exists
        SELECT COUNT(*) INTO v_parent_count
        FROM chart_of_accounts
        WHERE id = p_parent_id;
        
        IF v_parent_count = 0 THEN
            RETURN 'Parent account (ID: ' || p_parent_id || ') does not exist';
        END IF;
        
        -- Get parent account details
        SELECT * INTO v_parent_account
        FROM chart_of_accounts
        WHERE id = p_parent_id;
        
        -- Parent must be a Sub Group (is_group = false AND parent_id IS NOT NULL)
        IF v_parent_account.is_group THEN
            RETURN 'Parent account must be a Sub Group (is_group = false)';
        END IF;
        
        -- Verify parent has a parent (is a Sub Group, not a Group)
        IF v_parent_account.parent_id IS NULL THEN
            RETURN 'Parent account must itself have a parent (Sub Group structure)';
        END IF;
        
        -- Verify account types match
        IF v_parent_account.account_type != p_account_type THEN
            RETURN 'Parent account type (' || v_parent_account.account_type || ') does not match selected type (' || p_account_type || ')';
        END IF;
        
        -- Verify business unit matches
        IF v_parent_account.business_unit_id != p_business_unit_id THEN
            RETURN 'Parent account must belong to the same business unit';
        END IF;
        
        -- Verify organization matches
        IF v_parent_account.org_id != p_org_id THEN
            RETURN 'Parent account must belong to the same organization';
        END IF;
        
        -- Verify parent is active
        IF NOT v_parent_account.is_active THEN
            RETURN 'Parent account is inactive';
        END IF;
        
        RETURN 'VALID';
    END IF;
    
    RETURN 'Invalid sub_account_type: ' || p_sub_account_type;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Check account code uniqueness
-- ============================================================================
/**
 * Verifies that (org_id, business_unit_id, code) combination is unique
 * 
 * Returns:
 * - NULL if unique (no conflict)
 * - Account ID if code already exists
 */
CREATE OR REPLACE FUNCTION fn_check_account_code_uniqueness(
    p_org_id UUID,
    p_business_unit_id UUID,
    p_code VARCHAR
)
RETURNS UUID AS $$
DECLARE
    v_existing_id UUID;
BEGIN
    SELECT id INTO v_existing_id
    FROM chart_of_accounts
    WHERE org_id = p_org_id
      AND business_unit_id = p_business_unit_id
      AND code = p_code
    LIMIT 1;
    
    RETURN v_existing_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- FUNCTION: Insert new account with full validation
-- ============================================================================
/**
 * Complete transaction for adding new Chart of Account
 * 
 * Performs:
 * 1. Account number range validation
 * 2. Hierarchy validation
 * 3. Uniqueness check
 * 4. Code generation
 * 5. Insert into chart_of_accounts
 * 
 * Returns: JSON response with success/failure
 */
CREATE OR REPLACE FUNCTION fn_add_new_account(
    p_org_id UUID,
    p_business_unit_id UUID,
    p_account_type VARCHAR,
    p_sub_account_type VARCHAR,
    p_account_number INTEGER,
    p_name_en VARCHAR,
    p_name_ar VARCHAR DEFAULT NULL,
    p_parent_id UUID DEFAULT NULL,
    p_is_active BOOLEAN DEFAULT TRUE,
    p_currency_code CHAR(3) DEFAULT NULL
)
RETURNS JSON AS $$
DECLARE
    v_account_code VARCHAR;
    v_validation_result VARCHAR;
    v_existing_id UUID;
    v_is_group BOOLEAN;
    v_new_account_id UUID;
BEGIN
    -- ========== 1. VALIDATE ACCOUNT NUMBER RANGE ==========
    IF NOT fn_validate_account_number_range(p_account_type, p_account_number) THEN
        RETURN json_build_object(
            'success', FALSE,
            'message', 'Account number ' || p_account_number || ' is outside valid range for ' || p_account_type
        );
    END IF;
    
    -- ========== 2. VALIDATE HIERARCHY ==========
    v_validation_result := fn_validate_coa_hierarchy_for_add(
        p_sub_account_type,
        p_parent_id,
        p_account_type,
        p_business_unit_id,
        p_org_id
    );
    
    IF v_validation_result != 'VALID' THEN
        RETURN json_build_object(
            'success', FALSE,
            'message', v_validation_result
        );
    END IF;
    
    -- ========== 3. GENERATE ACCOUNT CODE ==========
    v_account_code := fn_generate_account_code(p_account_type, p_account_number);
    
    -- ========== 4. CHECK UNIQUENESS ==========
    v_existing_id := fn_check_account_code_uniqueness(p_org_id, p_business_unit_id, v_account_code);
    
    IF v_existing_id IS NOT NULL THEN
        RETURN json_build_object(
            'success', FALSE,
            'message', 'Account code ' || v_account_code || ' already exists for this organization and business unit'
        );
    END IF;
    
    -- ========== 5. DETERMINE IS_GROUP ==========
    v_is_group := (p_sub_account_type = 'Group');
    
    -- ========== 6. INSERT ACCOUNT ==========
    INSERT INTO chart_of_accounts (
        org_id,
        business_unit_id,
        code,
        name_en,
        name_ar,
        account_type,
        parent_id,
        is_group,
        is_active,
        currency_code,
        created_at,
        updated_at
    ) VALUES (
        p_org_id,
        p_business_unit_id,
        v_account_code,
        p_name_en,
        p_name_ar,
        p_account_type,
        CASE WHEN p_sub_account_type = 'Group' THEN NULL ELSE p_parent_id END,
        v_is_group,
        p_is_active,
        p_currency_code,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    )
    RETURNING id INTO v_new_account_id;
    
    -- ========== 7. RETURN SUCCESS ==========
    RETURN json_build_object(
        'success', TRUE,
        'account_id', v_new_account_id,
        'code', v_account_code,
        'message', 'Account ' || v_account_code || ' - ' || p_name_en || ' created successfully'
    );
    
EXCEPTION WHEN OTHERS THEN
    RETURN json_build_object(
        'success', FALSE,
        'message', 'Database error: ' || SQLERRM
    );
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- PROCEDURE: Get account types from default template
-- ============================================================================
/**
 * Returns unique account types from coa_template_accounts (default template)
 * For UI dropdown population
 */
CREATE OR REPLACE FUNCTION fn_get_account_types_from_template()
RETURNS TABLE (account_type VARCHAR) AS $$
BEGIN
    RETURN QUERY
    SELECT DISTINCT cta.account_type
    FROM coa_template_accounts cta
    WHERE cta.template_id = (
        SELECT id FROM coa_templates 
        WHERE is_default = TRUE 
        LIMIT 1
    )
    ORDER BY cta.account_type ASC;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- PROCEDURE: Get parent accounts for dropdown
-- ============================================================================
/**
 * Returns filtered list of parent accounts based on:
 * - org_id
 * - business_unit_id
 * - account_type
 * - sub_account_type (determines parent level)
 * - is_active = TRUE
 */
CREATE OR REPLACE FUNCTION fn_get_parent_accounts_for_dropdown(
    p_org_id UUID,
    p_business_unit_id UUID,
    p_account_type VARCHAR,
    p_sub_account_type VARCHAR
)
RETURNS TABLE (
    id UUID,
    code VARCHAR,
    name_en VARCHAR,
    account_type VARCHAR,
    is_group BOOLEAN,
    parent_id UUID
) AS $$
BEGIN
    IF p_sub_account_type = 'Sub Group' THEN
        -- For Sub Group, parent must be a Group (is_group = true AND parent_id IS NULL)
        RETURN QUERY
        SELECT 
            coa.id,
            coa.code,
            coa.name_en,
            coa.account_type,
            coa.is_group,
            coa.parent_id
        FROM chart_of_accounts coa
        WHERE coa.org_id = p_org_id
          AND coa.business_unit_id = p_business_unit_id
          AND coa.account_type = p_account_type
          AND coa.is_active = TRUE
          AND coa.is_group = TRUE
          AND coa.parent_id IS NULL
        ORDER BY coa.code ASC;
        
    ELSIF p_sub_account_type = 'Account' THEN
        -- For Account, parent must be a Sub Group (is_group = false AND parent_id IS NOT NULL)
        RETURN QUERY
        SELECT 
            coa.id,
            coa.code,
            coa.name_en,
            coa.account_type,
            coa.is_group,
            coa.parent_id
        FROM chart_of_accounts coa
        WHERE coa.org_id = p_org_id
          AND coa.business_unit_id = p_business_unit_id
          AND coa.account_type = p_account_type
          AND coa.is_active = TRUE
          AND coa.is_group = FALSE
          AND coa.parent_id IS NOT NULL
        ORDER BY coa.code ASC;
        
    ELSE
        -- For Group, no parent options
        RETURN QUERY SELECT NULL::UUID, NULL::VARCHAR, NULL::VARCHAR, NULL::VARCHAR, NULL::BOOLEAN, NULL::UUID LIMIT 0;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_coa_add_account_lookup 
  ON chart_of_accounts(org_id, business_unit_id, code);

CREATE INDEX IF NOT EXISTS idx_coa_hierarchy_parent 
  ON chart_of_accounts(parent_id) 
  WHERE parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_coa_account_type_bu 
  ON chart_of_accounts(account_type, business_unit_id, is_active);

COMMIT;

-- ============================================================================
-- USAGE EXAMPLES
-- ============================================================================

/**
 * Example 1: Add a Group account
 * 
 * SELECT fn_add_new_account(
 *     p_org_id := '550e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_business_unit_id := '660e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_account_type := 'Assets',
 *     p_sub_account_type := 'Group',
 *     p_account_number := 1000,
 *     p_name_en := 'Assets',
 *     p_name_ar := 'الأصول',
 *     p_is_active := TRUE
 * );
 */

/**
 * Example 2: Add a Sub Group account
 * 
 * SELECT fn_add_new_account(
 *     p_org_id := '550e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_business_unit_id := '660e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_account_type := 'Assets',
 *     p_sub_account_type := 'Sub Group',
 *     p_account_number := 1100,
 *     p_name_en := 'Current Assets',
 *     p_parent_id := '770e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_is_active := TRUE
 * );
 */

/**
 * Example 3: Add a Leaf Account
 * 
 * SELECT fn_add_new_account(
 *     p_org_id := '550e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_business_unit_id := '660e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_account_type := 'Assets',
 *     p_sub_account_type := 'Account',
 *     p_account_number := 1110,
 *     p_name_en := 'Cash and Bank',
 *     p_name_ar := 'النقد والبنك',
 *     p_parent_id := '880e8400-e29b-41d4-a716-446655440000'::UUID,
 *     p_currency_code := 'USD',
 *     p_is_active := TRUE
 * );
 */
