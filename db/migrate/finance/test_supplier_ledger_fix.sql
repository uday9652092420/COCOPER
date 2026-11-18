-- ============================================================================
-- TEST SUPPLIER LEDGER STORED PROCEDURE FIXES
-- ============================================================================
-- Run each query section separately in pgAdmin to test the fixes
-- ============================================================================

-- ============================================================================
-- STEP 1: DIAGNOSTIC QUERIES (Verify Data Exists)
-- ============================================================================

-- Query 1A: Check Document Types in supplier_ledger
-- Shows what document types exist and their count
SELECT DISTINCT LOWER(TRIM(document_type)) as doc_type_lower, COUNT(*) 
FROM supplier_ledger 
GROUP BY LOWER(TRIM(document_type));

-- ============================================================================

-- Query 1B: Count Unpaid Invoices
-- Shows total unpaid invoices with balance > 0
SELECT COUNT(*) as unpaid_count FROM supplier_ledger WHERE balance_amount > 0;

-- ============================================================================

-- Query 1C: Count Posted Invoices
-- Shows total posted invoices ready for payment
SELECT COUNT(*) as posted_count FROM purchase_invoice WHERE status = 'Posted';

-- ============================================================================
-- STEP 2: TEST STORED PROCEDURE
-- ============================================================================

-- Query 2: Get All Unpaid Invoices (No Filters)
-- Should return all unpaid invoices across all suppliers after fix
SELECT * FROM get_supplier_ledger_invoices();

-- ============================================================================

-- Query 3: Get Unpaid Invoices for Supplier ID 5
-- Filter by specific supplier
SELECT * FROM get_supplier_ledger_invoices(5);

-- ============================================================================

-- Query 4: Get Unpaid Invoices with Payment Date
-- Test with payment date validation (2026-04-01)
SELECT * FROM get_supplier_ledger_invoices(NULL, NULL, NULL, '2026-04-01'::DATE);

-- ============================================================================

-- Query 5: Get Unpaid Invoices with Business Unit
-- Replace 'your-business-unit-uuid' with actual UUID from your database
-- SELECT * FROM get_supplier_ledger_invoices(NULL, 'your-business-unit-uuid'::UUID);

-- ============================================================================

-- Query 6: Get Unpaid Invoices with Branch
-- Replace 'your-branch-uuid' with actual UUID from your database
-- SELECT * FROM get_supplier_ledger_invoices(NULL, NULL, 'your-branch-uuid'::UUID);

-- ============================================================================
-- EXPECTED RESULTS:
-- ============================================================================
-- Query 1A: Shows document types like 'purchase invoice', 'purchase', etc.
-- Query 1B: Should show count > 0 if unpaid invoices exist
-- Query 1C: Should show count > 0 if posted invoices exist
-- Query 2: Should return record(s) if fix worked (previously returned 0 rows)
-- Query 3: Should return supplier 5 unpaid invoices if exist
-- Query 4: Should return invoices with due date <= 2026-04-01
-- ============================================================================
