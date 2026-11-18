-- Diagnostic script for VAT Categories Foreign Key Constraint Issues
-- Purpose: Check bank_accounts and identify why saves are failing

-- 1. Check bank_accounts table structure
\d public.bank_accounts

-- 2. Count bank accounts
SELECT COUNT(*) as total_bank_accounts,
       COUNT(DISTINCT account_type) as types,
       COUNT(DISTINCT business_unit_id) as business_units
FROM public.bank_accounts;

-- 3. List all bank accounts with relevant columns
SELECT id, name, chart_code, account_type, business_unit_id, is_active, status
FROM public.bank_accounts
ORDER BY created_at DESC
LIMIT 20;

-- 4. Check for NULL ids (data integrity issue)
SELECT COUNT(*) as records_with_null_id
FROM public.bank_accounts
WHERE id IS NULL;

-- 5. Try to find valid AR and AP accounts for each business unit
SELECT DISTINCT business_unit_id,
       MAX(CASE WHEN account_type = 'AR' THEN id END) as ar_account_id,
       MAX(CASE WHEN account_type = 'AP' THEN id END) as ap_account_id
FROM public.bank_accounts
WHERE is_active = true
GROUP BY business_unit_id;

-- 6. List AR accounts (Account Receivable)
SELECT id, name, chart_code FROM public.bank_accounts
WHERE account_type = 'AR' OR account_type LIKE '%Receivable%'
LIMIT 10;

-- 7. List AP accounts (Account Payable)
SELECT id, name, chart_code FROM public.bank_accounts
WHERE account_type = 'AP' OR account_type LIKE '%Payable%'
LIMIT 10;

-- 8. Check existing VAT categories for reference
SELECT id, vat_code, vat_name, account_receivable_id, account_payable_id, business_unit_id
FROM public.vat_categories
LIMIT 5;

-- 9. Verify account IDs exist in bank_accounts
SELECT vc.id, vc.vat_code, vc.account_receivable_id, vc.account_payable_id,
       CASE WHEN ar.id IS NULL THEN 'INVALID' ELSE 'OK' END as ar_status,
       CASE WHEN ap.id IS NULL THEN 'INVALID' ELSE 'OK' END as ap_status
FROM public.vat_categories vc
LEFT JOIN public.bank_accounts ar ON vc.account_receivable_id = ar.id
LEFT JOIN public.bank_accounts ap ON vc.account_payable_id = ap.id
LIMIT 5;
