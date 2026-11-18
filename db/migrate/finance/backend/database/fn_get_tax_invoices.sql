/**
 * File: backend/database/fn_get_tax_invoices.sql
 * Purpose: Get tax invoices with ZATCA status for reporting and search functionality
 * 
 * Function: fn_get_tax_invoices
 * Description: Retrieves sales invoices based on various filters including date range,
 *              business unit, branch, invoice number, and customer name. Includes ZATCA status.
 * 
 * Return Columns:
 *   - id: Invoice UUID
 *   - transaction_id: Invoice UUID (aliased from id)
 *   - invoice_no: Invoice number (VARCHAR)
 *   - date: Invoice date
 *   - branch_name: Branch name
 *   - customer_name: Customer name
 *   - gross_amount: Gross amount (subtotal - lineDiscounts - invoiceDiscount)
 *   - tax_total: Total tax amount
 *   - total_amount: Grand total
 *   - menu_id: Menu ID for routing (always '805' for sales invoices)
 *   - zatca_status: ZATCA submission status
 *   - invoice_type: BToB or BToC (BToB when customer_vat_no is set, otherwise BToC)
 */

-- ============================================================================
-- DROP EXISTING FUNCTION IF EXISTS
-- ============================================================================

DROP FUNCTION IF EXISTS fn_get_tax_invoices(
  p_fromdate DATE,
  p_todate DATE,
  p_screenid INTEGER,
  p_gridview BOOLEAN,
  p_business_unit_id UUID,
  p_branchid UUID,
  p_invoicenumber VARCHAR,
  p_customername VARCHAR,
  p_isposted BOOLEAN,
  p_language_code VARCHAR
) CASCADE;

-- ============================================================================
-- FUNCTION: fn_get_tax_invoices
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_get_tax_invoices(
  p_fromdate DATE,
  p_todate DATE,
  p_screenid INTEGER,
  p_gridview BOOLEAN,
  p_business_unit_id UUID,
  p_branchid UUID,
  p_invoicenumber VARCHAR,
  p_customername VARCHAR,
  p_isposted BOOLEAN,
  p_language_code VARCHAR
)
RETURNS TABLE (
  id UUID,
  transaction_id UUID,
  invoice_no VARCHAR(64),
  date DATE,
  branch_name VARCHAR(255),
  customer_name VARCHAR(255),
  gross_amount NUMERIC(18,2),
  tax_total NUMERIC(18,2),
  total_amount NUMERIC(18,2),
  menu_id VARCHAR(10),
  zatca_status VARCHAR(100),
  invoice_type VARCHAR(30)
) AS $$
DECLARE
  v_invoice_ids UUID[];
BEGIN
  -- Main query to retrieve invoices matching the filters
  RETURN QUERY
  SELECT
    si.id,
    si.id AS transaction_id,                    -- ✅ transaction_id = invoice UUID
    si.invoice_no,
    si.date,
    COALESCE(si.branch_name, '') AS branch_name,
    COALESCE(si.customer_name, '') AS customer_name,
    si.gross_amount,
    si.tax_total,
    si.total_amount,
    CAST('805' AS VARCHAR(10)) AS menu_id,      -- ✅ Menu ID always '805' for sales invoices
    COALESCE(si.zatca_status, '') AS zatca_status,
    CASE
      WHEN NULLIF(TRIM(COALESCE(si.customer_vat_no, '')), '') IS NOT NULL THEN 'BToB'
      ELSE 'BToC'
    END::VARCHAR(30) AS invoice_type
  FROM sales_invoices si
  WHERE
    -- Date range filter
    (p_fromdate IS NULL OR si.date >= p_fromdate) AND
    (p_todate IS NULL OR si.date <= p_todate) AND
    
    -- Business unit filter (required)
    (p_business_unit_id IS NULL OR si.business_unit_id = p_business_unit_id) AND
    
    -- Branch filter (optional)
    (p_branchid IS NULL OR si.branch_id = p_branchid) AND
    
    -- Invoice number filter (optional, case-insensitive LIKE)
    (p_invoicenumber IS NULL OR si.invoice_no ILIKE '%' || p_invoicenumber || '%') AND
    
    -- Customer name filter (optional, case-insensitive LIKE)
    (p_customername IS NULL OR si.customer_name ILIKE '%' || p_customername || '%')
  
  -- Sort results by date descending, then by invoice number
  ORDER BY si.date DESC, si.invoice_no DESC;
  
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================================================
-- GRANT EXECUTE PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION fn_get_tax_invoices(
  DATE, DATE, INTEGER, BOOLEAN, UUID, UUID, VARCHAR, VARCHAR, BOOLEAN, VARCHAR
) TO app_user, authenticated_user;

-- ============================================================================
-- FUNCTION COMMENT/DOCUMENTATION
-- ============================================================================

COMMENT ON FUNCTION fn_get_tax_invoices IS
'Retrieve sales invoices matching specified filters including date range, business unit, branch, invoice number, and customer name. Returns invoice summary with ZATCA status.';
