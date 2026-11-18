-- Quick Verification: Allocate to Invoices Data Source
-- Run these queries to diagnose why the grid shows no data

-- ===================================
-- 1. CHECK: Supplier_ledger Table Status
-- ===================================
-- How many invoice entries exist?
SELECT 
  COUNT(*) as total_supplier_ledger,
  COUNT(CASE WHEN document_type = 'invoice' THEN 1 END) as invoice_entries,
  COUNT(CASE WHEN amount > 0 THEN 1 END) as positive_amounts,
  COUNT(DISTINCT supplier_id) as unique_suppliers
FROM supplier_ledger;

-- ===================================
-- 2. CHECK: Suppliers with Unpaid Invoices
-- ===================================
-- Which suppliers have invoices in supplier_ledger?
SELECT 
  sl.supplier_id,
  s.name as supplier_name,
  COUNT(*) as unpaid_invoice_count,
  COALESCE(SUM(sl.amount), 0) as total_balance
FROM supplier_ledger sl
LEFT JOIN supplier s ON sl.supplier_id = s.id
WHERE sl.document_type = 'invoice'
AND sl.amount > 0
GROUP BY sl.supplier_id, s.name
ORDER BY unpaid_invoice_count DESC
LIMIT 10;

-- ===================================
-- 3. CHECK: Test JOIN (Replace supplier_id = 55 with your supplier)
-- ===================================
-- Does the JOIN work? Are document_ids matching?
SELECT 
  sl.id as ledger_id,
  sl.supplier_id,
  sl.document_id,
  sl.amount,
  pi.id as pi_id,
  pi.invoice_number,
  pi.invoice_date,
  CASE WHEN pi.id IS NULL THEN '❌ JOIN FAILED' ELSE '✅ JOIN OK' END as join_status
FROM supplier_ledger sl
LEFT JOIN purchase_invoice pi ON sl.document_id = pi.id
WHERE sl.supplier_id = 55  -- CHANGE THIS TO YOUR SUPPLIER ID
AND sl.document_type = 'invoice'
AND sl.amount > 0
ORDER BY sl.posting_date ASC;

-- ===================================
-- 4. CHECK: Actual Query Used by API
-- ===================================
-- This is the exact query running in finance.service.ts
SELECT 
  sl.id,
  sl.document_id,
  pi.invoice_number,
  pi.invoice_date,
  sl.amount as invoice_amount,
  sl.amount as balance_amount,
  sl.currency,
  sl.posting_date,
  pi.grand_total,
  pi.status
FROM supplier_ledger sl
LEFT JOIN purchase_invoice pi ON sl.document_id = pi.id
WHERE sl.supplier_id = 55  -- CHANGE THIS TO YOUR SUPPLIER ID
AND sl.document_type = 'invoice'
AND sl.amount > 0
ORDER BY sl.posting_date ASC;

-- ===================================
-- 5. CHECK: Sample Data from Tables
-- ===================================
-- What's actually in supplier_ledger?
SELECT * FROM supplier_ledger LIMIT 3;

-- What's in purchase_invoice?
SELECT id, invoice_number, supplier_id, invoice_date, grand_total, status FROM purchase_invoice LIMIT 3;

-- ===================================
-- 6. ACTION: If supplier_ledger is empty
-- ===================================
-- Create test data by posting unpaid invoices:
-- This copies posted invoices to supplier_ledger:
INSERT INTO supplier_ledger (supplier_id, document_type, document_id, amount, currency, posting_date, created_at)
SELECT 
  pi.supplier_id,
  'invoice',
  pi.id,
  pi.grand_total,
  'AED',
  pi.invoice_date,
  NOW()
FROM purchase_invoice pi
WHERE pi.status = 'Posted'
AND pi.grand_total > 0
AND NOT EXISTS (
  SELECT 1 FROM supplier_ledger sl 
  WHERE sl.document_type = 'invoice' 
  AND sl.document_id = pi.id
)
ON CONFLICT DO NOTHING;

-- Verify the insert:
SELECT COUNT(*) as records_created FROM supplier_ledger WHERE document_type = 'invoice';

-- ===================================
-- GUIDE:
-- ===================================
-- Step 1: Run query #1 - see if supplier_ledger has data
-- Step 2: If count = 0, go to query #6 and run INSERT
-- Step 3: Run query #2 - see which suppliers have invoices
-- Step 4: Pick a supplier_id from step 3 output
-- Step 5: Replace "55" in queries #3 and #4 with that supplier_id
-- Step 6: Run query #3 - check if JOIN is working (look for ✅ or ❌)
-- Step 7: Run query #4 - this is what API returns
-- Step 8: If query #4 returns rows, the backend is working!
