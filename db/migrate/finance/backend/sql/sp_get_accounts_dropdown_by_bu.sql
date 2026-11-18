/**
 * File: backend/sql/sp_get_accounts_dropdown_by_bu.sql
 * Purpose: Create function to fetch leaf accounts (dropdowns) filtered by business unit
 * 
 * This function returns accounts that:
 * 1. Belong to the specified business unit
 * 2. Are active (is_active = true)
 * 3. Are leaf accounts (NOT parent accounts - no child accounts exist)
 * 4. Ordered by account code
 * 
 * Query Pattern:
 * SELECT coa.id, coa.code, coa.name_en
 * FROM chart_of_accounts coa
 * WHERE coa.business_unit_id = '$business_unit_id'
 *   AND coa.is_active = true
 *   AND NOT EXISTS (
 *         SELECT 1
 *         FROM chart_of_accounts child
 *         WHERE child.parent_id = coa.id
 *   )
 * ORDER BY coa.code;
 */

-- Drop existing function if it exists
DROP FUNCTION IF EXISTS sp_get_accounts_dropdown_by_bu(uuid);

-- Create the function (returns TABLE so results can be queried)
CREATE FUNCTION sp_get_accounts_dropdown_by_bu(
    p_business_unit_id uuid
)
RETURNS TABLE(
    id uuid,
    code varchar,
    name varchar
)
LANGUAGE SQL
STABLE
AS $$
    -- Fetch all leaf accounts (no children) for the given business unit
    -- Leaf accounts are accounts that don't have any child accounts
    SELECT 
        coa.id,
        coa.code,
        coa.name_en as name
    FROM chart_of_accounts coa
    WHERE coa.business_unit_id = p_business_unit_id
      AND coa.is_active = true
      AND NOT EXISTS (
            SELECT 1
            FROM chart_of_accounts child
            WHERE child.parent_id = coa.id
      )
    ORDER BY coa.code ASC;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION sp_get_accounts_dropdown_by_bu(uuid) TO myuser;

-- Test execution (comment out after verification)
-- SELECT * FROM sp_get_accounts_dropdown_by_bu('98074bbc-976c-47f5-afb9-b5c83a99da55'::UUID);
