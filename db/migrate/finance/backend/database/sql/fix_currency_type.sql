-- Fix the currency_code type mismatch
-- The database column is character(3) but the function declares character varying
-- Solution: Cast the column to character varying in the SELECT statement

DROP FUNCTION IF EXISTS sp_list_price_lists(uuid, uuid, character varying);

CREATE OR REPLACE FUNCTION sp_list_price_lists(
    p_org_id uuid,
    p_business_unit_id uuid,
    p_search_term character varying DEFAULT ''::character varying
)
RETURNS TABLE(
    id uuid,
    org_id uuid,
    name character varying,
    currency_code character varying,
    is_tax_inclusive boolean,
    is_active boolean,
    business_unit_id uuid,
    created_at timestamp,
    updated_at timestamp
)
AS $$
BEGIN
    RETURN QUERY
    SELECT
        pl.id,
        pl.org_id,
        pl.name,
        pl.currency_code::character varying,  -- Cast to character varying to match return type
        pl.is_tax_inclusive,
        pl.is_active,
        pl.business_unit_id,
        pl.created_at,
        pl.updated_at
    FROM price_lists pl
    WHERE pl.org_id = p_org_id
        AND pl.business_unit_id = p_business_unit_id
        AND (p_search_term = '' OR pl.name ILIKE '%' || p_search_term || '%')
    ORDER BY pl.created_at DESC;
END;
$$
LANGUAGE plpgsql STABLE;

-- Verify
SELECT proname, pg_catalog.pg_get_function_identity_arguments(oid) 
FROM pg_proc 
WHERE proname = 'sp_list_price_lists';
