-- Read-only verification queries for db/seed_finance_demo.sql.
-- Replace the Organization and Branch UUIDs below. No database rows are changed.

WITH input AS (
  SELECT
    '00000000-0000-0000-0000-000000000000'::uuid AS organization_id,
    '00000000-0000-0000-0000-000000000000'::uuid AS branch_id
)
SELECT 'Finance accounts' AS sample, COUNT(*) AS row_count
FROM finance_accounts f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.code LIKE 'DEMO-%'
UNION ALL
SELECT 'Finance system mapping accounts', COUNT(*)
FROM finance_accounts f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.code LIKE 'SYS-%'
UNION ALL
SELECT 'Currencies', COUNT(*)
FROM finance_currencies f CROSS JOIN input i
WHERE f.organization_id = i.organization_id
UNION ALL
SELECT 'VAT categories', COUNT(*)
FROM finance_tax_categories f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.code LIKE 'DEMO-VAT-%'
UNION ALL
SELECT 'Bank and Cash accounts', COUNT(*)
FROM finance_bank_accounts f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.name LIKE 'DEMO%'
UNION ALL
SELECT 'Standard account mappings', COUNT(*)
FROM finance_account_mappings f CROSS JOIN input i
WHERE f.organization_id = i.organization_id
  AND f.transaction_type IN (
    'Sales', 'Purchase', 'Customer Receipts', 'Supplier Payments',
    'Inventory Adjustments', 'Petty Cash'
  )
UNION ALL
SELECT 'Demo fiscal periods', COUNT(*)
FROM finance_periods f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.fiscal_year LIKE 'DEMO-%'
UNION ALL
SELECT 'Demo budgets', COUNT(*)
FROM finance_budgets f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.name = 'DEMO Operating Budget'
UNION ALL
SELECT 'Demo budget lines', COUNT(*)
FROM finance_budget_lines f CROSS JOIN input i
JOIN finance_budgets b ON b.id = f.budget_id AND b.organization_id = f.organization_id
WHERE f.organization_id = i.organization_id AND b.name = 'DEMO Operating Budget'
UNION ALL
SELECT 'Demo suppliers', COUNT(*)
FROM suppliers f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.code LIKE 'DEMO-SUP-%'
UNION ALL
SELECT 'Demo customers', COUNT(*)
FROM customers f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.code LIKE 'DEMO-CUST-%'
UNION ALL
SELECT 'Demo AP invoices', COUNT(*)
FROM purchase_invoices f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.invoice_no LIKE 'FINDEMO-AP-%'
UNION ALL
SELECT 'Demo AR invoices', COUNT(*)
FROM direct_sales f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.invoice_no LIKE 'FINDEMO-AR-%'
UNION ALL
SELECT 'Demo AP payments', COUNT(*)
FROM finance_ap_payments f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.payment_number LIKE 'DEMO-APP-%'
UNION ALL
SELECT 'Demo customer receipts', COUNT(*)
FROM customer_receipts f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.receipt_no LIKE 'DEMO-ARP-%'
UNION ALL
SELECT 'Demo allocations', COUNT(*)
FROM finance_invoice_allocations f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.created_by IS NOT NULL
  AND f.invoice_id LIKE 'FINDEMO-%';

-- Account hierarchy: expect five demo groups and eight demo posting accounts.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT a.code, a.name, a.account_type, a.sub_type, parent.code AS parent_code,
       a.is_active
FROM finance_accounts a
CROSS JOIN input i
LEFT JOIN finance_accounts parent
  ON parent.id = a.parent_id AND parent.organization_id = a.organization_id
WHERE a.organization_id = i.organization_id
  AND (a.code LIKE 'DEMO-%' OR a.code LIKE 'SYS-%')
ORDER BY a.code;

-- Branch-scoped active COCOPER transactions; receipts and allocations have no branch column.
WITH input AS (
  SELECT
    '00000000-0000-0000-0000-000000000000'::uuid AS organization_id,
    '00000000-0000-0000-0000-000000000000'::uuid AS branch_id
)
SELECT 'Journals' AS transaction_type, COUNT(*) AS row_count
FROM finance_journals f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.branch_id = i.branch_id
  AND f.source_type = 'finance-demo-seed-v2'
UNION ALL
SELECT 'Journal lines', COUNT(*)
FROM finance_journal_lines f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.branch_id = i.branch_id
  AND EXISTS (SELECT 1 FROM finance_journals j
    WHERE j.id = f.journal_id AND j.organization_id = f.organization_id
      AND j.source_type = 'finance-demo-seed-v2')
UNION ALL
SELECT 'Purchase invoices', COUNT(*)
FROM purchase_invoices f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.branch_id = i.branch_id::text
  AND f.invoice_no LIKE 'FINDEMO-AP-%'
UNION ALL
SELECT 'Sales invoices', COUNT(*)
FROM direct_sales f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.branch_id = i.branch_id
  AND f.invoice_no LIKE 'FINDEMO-AR-%'
UNION ALL
SELECT 'AP payments', COUNT(*)
FROM finance_ap_payments f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.branch_id = i.branch_id
  AND f.payment_number LIKE 'DEMO-APP-%';

-- Periods: expect twelve Open periods for the demo fiscal year.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT fiscal_year, COUNT(*) AS period_count, MIN(start_date) AS start_date,
       MAX(end_date) AS end_date, BOOL_AND(status = 'Open') AS all_open
FROM finance_periods f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.fiscal_year LIKE 'DEMO-%'
GROUP BY fiscal_year;

-- Journals and line counts: expect four posted journals and ten lines.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT j.voucher_number, j.entry_date, j.status, j.branch_id,
       COUNT(l.id) AS line_count, COALESCE(SUM(l.debit), 0) AS debit_total,
       COALESCE(SUM(l.credit), 0) AS credit_total,
       COALESCE(SUM(l.debit), 0) = COALESCE(SUM(l.credit), 0) AS balanced
FROM finance_journals j
CROSS JOIN input i
LEFT JOIN finance_journal_lines l
  ON l.journal_id = j.id AND l.organization_id = j.organization_id
WHERE j.organization_id = i.organization_id AND j.source_type = 'finance-demo-seed-v2'
GROUP BY j.id
ORDER BY j.entry_date, j.voucher_number;

-- Must return zero rows: any unbalanced posted journal is a failure.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT j.id, j.voucher_number, SUM(l.debit) AS debit_total, SUM(l.credit) AS credit_total
FROM finance_journals j
JOIN finance_journal_lines l
  ON l.journal_id = j.id AND l.organization_id = j.organization_id
CROSS JOIN input i
WHERE j.organization_id = i.organization_id
  AND j.source_type = 'finance-demo-seed-v2' AND j.status = 'Posted'
GROUP BY j.id
HAVING COUNT(l.id) < 2 OR SUM(l.debit) <= 0 OR SUM(l.debit) <> SUM(l.credit);

-- VAT and report balances: expect taxable bases 100/200/100 and tax 5/30/0.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT tc.code, tc.rate, SUM(l.taxable_amount) AS taxable_amount,
       SUM(l.tax_amount) AS tax_amount
FROM finance_tax_categories tc
JOIN finance_journal_lines l
  ON l.tax_category_id = tc.id AND l.organization_id = tc.organization_id
JOIN finance_journals j
  ON j.id = l.journal_id AND j.organization_id = l.organization_id
CROSS JOIN input i
WHERE tc.organization_id = i.organization_id AND tc.code LIKE 'DEMO-VAT-%'
  AND j.source_type = 'finance-demo-seed-v2' AND j.status = 'Posted'
GROUP BY tc.code, tc.rate
ORDER BY tc.rate;

-- Supplier/customer invoice outcomes. Expect per side: unpaid 500, partial 200, paid 0.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT 'AP' AS side, invoice_no, status, grand_total, outstanding_amount,
       supplier_payment_receipt_status AS settled
FROM purchase_invoices f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.invoice_no LIKE 'FINDEMO-AP-%'
UNION ALL
SELECT 'AR', invoice_no, status::text, total_amount, outstanding_amount,
       customer_receipt_status
FROM direct_sales f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.invoice_no LIKE 'FINDEMO-AR-%'
ORDER BY side, invoice_no;

-- Payment/receipt links: expect four allocations totalling 600.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT account_type, COUNT(*) AS allocation_count, SUM(amount) AS allocated_amount
FROM finance_invoice_allocations f CROSS JOIN input i
WHERE f.organization_id = i.organization_id AND f.invoice_id LIKE 'FINDEMO-%'
GROUP BY account_type
ORDER BY account_type;

-- Report readiness checks for the active API/report sources.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT
  (SELECT COUNT(*) FROM finance_journals j
   WHERE j.organization_id = i.organization_id AND j.status = 'Posted'
     AND j.source_type = 'finance-demo-seed-v2') AS posted_journals_for_gl_tb_pl_bs,
  (SELECT COUNT(*) FROM finance_journal_lines l
   JOIN finance_journals j ON j.id = l.journal_id AND j.organization_id = l.organization_id
   WHERE l.organization_id = i.organization_id AND j.status = 'Posted'
     AND j.source_type = 'finance-demo-seed-v2' AND l.tax_category_id IS NOT NULL) AS tax_report_lines,
  (SELECT COUNT(*) FROM purchase_invoices p
   WHERE p.organization_id = i.organization_id AND p.status = 'Approved'
     AND p.invoice_no LIKE 'FINDEMO-AP-%' AND p.outstanding_amount > 0) AS open_ap_invoices,
  (SELECT COUNT(*) FROM direct_sales d
   WHERE d.organization_id = i.organization_id AND d.status::text = 'Posted'
     AND d.invoice_no LIKE 'FINDEMO-AR-%' AND d.outstanding_amount > 0) AS open_ar_invoices
FROM input i;

-- Finance settings are not changed when already present. Check configured base currency.
WITH input AS (
  SELECT '00000000-0000-0000-0000-000000000000'::uuid AS organization_id
)
SELECT fs.organization_id, fs.base_currency_id, c.code AS base_currency_code,
       fs.fiscal_year_start_month, fs.voucher_prefix, fs.approval_required
FROM finance_settings fs
JOIN input i ON i.organization_id = fs.organization_id
LEFT JOIN finance_currencies c
  ON c.id = fs.base_currency_id AND c.organization_id = fs.organization_id;
