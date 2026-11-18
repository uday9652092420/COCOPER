-- COCOPER Finance demo seed for one existing Organization and assigned Branch.
-- Replace all three IDs and set confirmation to YES before use in a development DB.
-- Requires db/deploy_fresh.sql schema and active Finance migrations 42, 43, and 44.
-- This SQL seed inserts posted journals for report testing; it does not call API workflows.
-- Do not run against production. Existing settings and mappings are preserved.

BEGIN;

CREATE TEMP TABLE finance_demo_input ON COMMIT DROP AS
SELECT
  '00000000-0000-0000-0000-000000000000'::uuid AS organization_id,
  '00000000-0000-0000-0000-000000000000'::uuid AS branch_id,
  '00000000-0000-0000-0000-000000000000'::uuid AS user_id,
  'NO'::text AS environment_confirmation;

DO $$
BEGIN
  IF to_regclass('public.organizations') IS NULL
     OR to_regclass('public.organization_details') IS NULL
     OR to_regclass('public.branches') IS NULL
     OR to_regclass('public.organization_users') IS NULL
     OR to_regclass('public.user_branches') IS NULL
     OR to_regclass('public.finance_accounts') IS NULL
     OR to_regclass('public.finance_periods') IS NULL
     OR to_regclass('public.finance_journals') IS NULL
     OR to_regclass('public.finance_journal_lines') IS NULL
     OR to_regclass('public.finance_budgets') IS NULL
     OR to_regclass('public.finance_budget_lines') IS NULL
     OR to_regclass('public.finance_currencies') IS NULL
     OR to_regclass('public.finance_tax_categories') IS NULL
     OR to_regclass('public.finance_bank_accounts') IS NULL
     OR to_regclass('public.finance_settings') IS NULL
     OR to_regclass('public.finance_account_mappings') IS NULL
     OR to_regclass('public.finance_invoice_allocations') IS NULL
     OR to_regclass('public.finance_ap_payments') IS NULL
     OR to_regclass('public.purchase_invoices') IS NULL
     OR to_regclass('public.direct_sales') IS NULL
     OR to_regclass('public.customer_receipts') IS NULL
     OR to_regclass('public.customers') IS NULL
     OR to_regclass('public.suppliers') IS NULL THEN
    RAISE EXCEPTION 'Required COCOPER master, source, or Finance tables are missing. Apply the schema and required migrations first.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'finance_tax_categories'
      AND column_name = 'account_receivable_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'finance_tax_categories'
      AND column_name = 'account_payable_id'
  ) THEN
    RAISE EXCEPTION 'Finance tax category details are missing; apply migration 43.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM finance_demo_input
    WHERE organization_id = '00000000-0000-0000-0000-000000000000'::uuid
       OR branch_id = '00000000-0000-0000-0000-000000000000'::uuid
       OR user_id = '00000000-0000-0000-0000-000000000000'::uuid
  ) THEN
    RAISE EXCEPTION 'Replace the placeholder Organization, Branch, and User UUIDs.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM finance_demo_input WHERE environment_confirmation = 'YES'
  ) THEN
    RAISE EXCEPTION 'Set environment_confirmation to YES only for a development/test database.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM finance_demo_input i
    JOIN organizations o ON o.id = i.organization_id
  ) THEN
    RAISE EXCEPTION 'The supplied Organization UUID does not exist.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM finance_demo_input i
    JOIN branches b ON b.id = i.branch_id
    WHERE b.organization_id = i.organization_id
      AND UPPER(b.status) = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'The supplied Branch must exist, be active, and belong to the supplied Organization.';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM finance_demo_input i
    JOIN organization_users u
      ON u.id = i.user_id AND u.organization_id = i.organization_id
    JOIN user_branches ub
      ON ub.user_id = u.id AND ub.organization_id = u.organization_id
       AND ub.branch_id = i.branch_id
    WHERE LOWER(u.status) = 'active'
  ) THEN
    RAISE EXCEPTION 'The supplied User must be an active Organization member assigned to the supplied Branch.';
  END IF;
END
$$;

CREATE TEMP TABLE finance_demo_scope ON COMMIT DROP AS
SELECT
  i.organization_id,
  i.branch_id,
  i.user_id::text AS user_id_text,
  LEFT(MD5(i.organization_id::text), 10) AS token,
  CASE
    WHEN UPPER(COALESCE(od.currency_code, '')) ~ '^[A-Z]{3}$'
      THEN UPPER(od.currency_code)
    ELSE 'INR'
  END AS currency_code,
  CASE
    WHEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month) BETWEEN 1 AND 12
      THEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month)
    ELSE 1
  END::smallint AS fiscal_year_start_month,
  NULL::uuid AS currency_id,
  NULL::uuid AS payment_currency_id,
  NULL::text AS fiscal_year,
  CASE
    WHEN MAKE_DATE(
      EXTRACT(YEAR FROM CURRENT_DATE)::integer,
      CASE
        WHEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month) BETWEEN 1 AND 12
          THEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month)
        ELSE 1
      END,
      1
    ) <= CURRENT_DATE
      THEN MAKE_DATE(
        EXTRACT(YEAR FROM CURRENT_DATE)::integer,
        CASE
          WHEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month) BETWEEN 1 AND 12
            THEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month)
          ELSE 1
        END,
        1
      )
    ELSE MAKE_DATE(
      EXTRACT(YEAR FROM CURRENT_DATE)::integer - 1,
      CASE
        WHEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month) BETWEEN 1 AND 12
          THEN COALESCE(fs.fiscal_year_start_month, od.financial_year_start_month)
        ELSE 1
      END,
      1
    )
  END AS fiscal_year_start
FROM finance_demo_input i
LEFT JOIN organization_details od ON od.organization_id = i.organization_id
LEFT JOIN finance_settings fs ON fs.organization_id = i.organization_id;

UPDATE finance_demo_scope
SET fiscal_year = 'DEMO-' || TO_CHAR(fiscal_year_start, 'YYYY') || '-' ||
                  TO_CHAR(fiscal_year_start + INTERVAL '1 year - 1 day', 'YY');

INSERT INTO finance_currencies
  (id, organization_id, code, name, symbol, decimal_places, is_active)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:currency')::uuid,
  s.organization_id, s.currency_code, s.currency_code, s.currency_code, 2, TRUE
FROM finance_demo_scope s
ON CONFLICT (organization_id, code) DO NOTHING;

UPDATE finance_demo_scope s
SET currency_id = c.id
FROM finance_currencies c
WHERE c.organization_id = s.organization_id
  AND c.code = s.currency_code
  AND c.is_active = TRUE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM finance_demo_scope WHERE currency_id IS NULL) THEN
    RAISE EXCEPTION 'An active Finance currency matching the Organization currency is required.';
  END IF;
END
$$;

INSERT INTO finance_settings
  (organization_id, base_currency_id, fiscal_year_start_month, voucher_prefix,
   decimal_places, approval_required)
SELECT
  organization_id, currency_id, fiscal_year_start_month, 'JV', 2, FALSE
FROM finance_demo_scope
ON CONFLICT (organization_id) DO NOTHING;

UPDATE finance_demo_scope s
SET payment_currency_id = fs.base_currency_id
FROM finance_settings fs
JOIN finance_currencies c
  ON c.id = fs.base_currency_id AND c.organization_id = fs.organization_id
 AND c.is_active = TRUE
WHERE fs.organization_id = s.organization_id;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM finance_demo_scope WHERE payment_currency_id IS NULL) THEN
    RAISE EXCEPTION 'Finance Settings must have an active base currency before seeding AP payments. Configure it in Finance Settings; the seed will not overwrite existing settings.';
  END IF;
END
$$;

INSERT INTO finance_accounts
  (id, organization_id, code, name, account_type, sub_type, description)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:' || a.code)::uuid,
  s.organization_id, a.code, a.name, a.account_type, 'Group',
  'COCOPER development demo account.'
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('DEMO-ASSET', 'Demo Assets', 'Assets'),
  ('DEMO-LIAB', 'Demo Liabilities', 'Liabilities'),
  ('DEMO-EQUITY', 'Demo Equity', 'Equity'),
  ('DEMO-INCOME', 'Demo Income', 'Income'),
  ('DEMO-EXPENSE', 'Demo Expenses', 'Expenses')
) AS a(code, name, account_type)
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO finance_accounts
  (id, organization_id, code, name, account_type, sub_type, parent_id, description)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:' || a.code)::uuid,
  s.organization_id, a.code, a.name, a.account_type, 'Account',
  MD5(s.organization_id::text || ':cocoper-finance-demo:' || a.parent_code)::uuid,
  'COCOPER development demo posting account.'
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('DEMO-CASH', 'Demo Cash', 'Assets', 'DEMO-ASSET'),
  ('DEMO-BANK', 'Demo Bank', 'Assets', 'DEMO-ASSET'),
  ('DEMO-AR', 'Demo Accounts Receivable', 'Assets', 'DEMO-ASSET'),
  ('DEMO-AP', 'Demo Accounts Payable', 'Liabilities', 'DEMO-LIAB'),
  ('DEMO-TAX-PAYABLE', 'Demo Tax Payable', 'Liabilities', 'DEMO-LIAB'),
  ('DEMO-RETAINED', 'Demo Retained Earnings', 'Equity', 'DEMO-EQUITY'),
  ('DEMO-SALES', 'Demo Sales Revenue', 'Income', 'DEMO-INCOME'),
  ('DEMO-OFFICE', 'Demo Office Expense', 'Expenses', 'DEMO-EXPENSE')
) AS a(code, name, account_type, parent_code)
ON CONFLICT (organization_id, code) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    CROSS JOIN (VALUES
      ('DEMO-ASSET', 'Demo Assets', 'Assets', 'Group', NULL::text),
      ('DEMO-LIAB', 'Demo Liabilities', 'Liabilities', 'Group', NULL::text),
      ('DEMO-EQUITY', 'Demo Equity', 'Equity', 'Group', NULL::text),
      ('DEMO-INCOME', 'Demo Income', 'Income', 'Group', NULL::text),
      ('DEMO-EXPENSE', 'Demo Expenses', 'Expenses', 'Group', NULL::text),
      ('DEMO-CASH', 'Demo Cash', 'Assets', 'Account', 'DEMO-ASSET'),
      ('DEMO-BANK', 'Demo Bank', 'Assets', 'Account', 'DEMO-ASSET'),
      ('DEMO-AR', 'Demo Accounts Receivable', 'Assets', 'Account', 'DEMO-ASSET'),
      ('DEMO-AP', 'Demo Accounts Payable', 'Liabilities', 'Account', 'DEMO-LIAB'),
      ('DEMO-TAX-PAYABLE', 'Demo Tax Payable', 'Liabilities', 'Account', 'DEMO-LIAB'),
      ('DEMO-RETAINED', 'Demo Retained Earnings', 'Equity', 'Account', 'DEMO-EQUITY'),
      ('DEMO-SALES', 'Demo Sales Revenue', 'Income', 'Account', 'DEMO-INCOME'),
      ('DEMO-OFFICE', 'Demo Office Expense', 'Expenses', 'Account', 'DEMO-EXPENSE')
    ) AS expected(code, name, account_type, sub_type, parent_code)
    LEFT JOIN finance_accounts actual
      ON actual.organization_id = s.organization_id AND actual.code = expected.code
    LEFT JOIN finance_accounts parent
      ON parent.organization_id = s.organization_id AND parent.code = expected.parent_code
    WHERE actual.id IS NULL
       OR actual.id <> MD5(s.organization_id::text || ':cocoper-finance-demo:' || expected.code)::uuid
       OR actual.name <> expected.name
       OR actual.account_type <> expected.account_type
       OR actual.sub_type <> expected.sub_type
       OR actual.parent_id IS DISTINCT FROM parent.id
  ) THEN
    RAISE EXCEPTION 'A demo account code already exists with different identity or hierarchy; no data was committed.';
  END IF;
END
$$;

INSERT INTO finance_accounts
  (organization_id, code, name, account_type, sub_type, description)
SELECT s.organization_id, a.code, a.name, a.account_type, 'Group',
  'COCOPER system default account required for Finance mappings.'
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('SYS-ASSET', 'Default Assets', 'Assets'),
  ('SYS-LIAB', 'Default Liabilities', 'Liabilities'),
  ('SYS-EQUITY', 'Default Equity', 'Equity'),
  ('SYS-INCOME', 'Default Income', 'Income'),
  ('SYS-EXPENSE', 'Default Expenses', 'Expenses')
) AS a(code, name, account_type)
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO finance_accounts
  (organization_id, code, name, account_type, sub_type, parent_id, description)
SELECT s.organization_id, d.code, d.name, d.account_type, 'Account', parent.id,
  'COCOPER system default account required for Finance mappings.'
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('SYS-CASH', 'Cash on Hand', 'Assets', 'SYS-ASSET'),
  ('SYS-AR', 'Accounts Receivable', 'Assets', 'SYS-ASSET'),
  ('SYS-INVENTORY', 'Inventory', 'Assets', 'SYS-ASSET'),
  ('SYS-AP', 'Accounts Payable', 'Liabilities', 'SYS-LIAB'),
  ('SYS-SALES', 'Sales Revenue', 'Income', 'SYS-INCOME'),
  ('SYS-PURCHASE', 'Purchases', 'Expenses', 'SYS-EXPENSE'),
  ('SYS-INVENTORY-ADJ', 'Inventory Adjustment Expense', 'Expenses', 'SYS-EXPENSE'),
  ('SYS-PETTY-CASH', 'Petty Cash Expense', 'Expenses', 'SYS-EXPENSE')
) AS d(code, name, account_type, parent_code)
JOIN finance_accounts parent
  ON parent.organization_id = s.organization_id
 AND parent.code = d.parent_code AND parent.sub_type = 'Group'
ON CONFLICT (organization_id, code) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    CROSS JOIN (VALUES
      ('SYS-ASSET', 'Default Assets', 'Assets', 'Group', NULL::text),
      ('SYS-LIAB', 'Default Liabilities', 'Liabilities', 'Group', NULL::text),
      ('SYS-EQUITY', 'Default Equity', 'Equity', 'Group', NULL::text),
      ('SYS-INCOME', 'Default Income', 'Income', 'Group', NULL::text),
      ('SYS-EXPENSE', 'Default Expenses', 'Expenses', 'Group', NULL::text),
      ('SYS-CASH', 'Cash on Hand', 'Assets', 'Account', 'SYS-ASSET'),
      ('SYS-AR', 'Accounts Receivable', 'Assets', 'Account', 'SYS-ASSET'),
      ('SYS-INVENTORY', 'Inventory', 'Assets', 'Account', 'SYS-ASSET'),
      ('SYS-AP', 'Accounts Payable', 'Liabilities', 'Account', 'SYS-LIAB'),
      ('SYS-SALES', 'Sales Revenue', 'Income', 'Account', 'SYS-INCOME'),
      ('SYS-PURCHASE', 'Purchases', 'Expenses', 'Account', 'SYS-EXPENSE'),
      ('SYS-INVENTORY-ADJ', 'Inventory Adjustment Expense', 'Expenses', 'Account', 'SYS-EXPENSE'),
      ('SYS-PETTY-CASH', 'Petty Cash Expense', 'Expenses', 'Account', 'SYS-EXPENSE')
    ) AS expected(code, name, account_type, sub_type, parent_code)
    LEFT JOIN finance_accounts actual
      ON actual.organization_id = s.organization_id AND actual.code = expected.code
    LEFT JOIN finance_accounts parent
      ON parent.organization_id = s.organization_id AND parent.code = expected.parent_code
    WHERE actual.id IS NULL
       OR actual.name <> expected.name
       OR actual.account_type <> expected.account_type
       OR actual.sub_type <> expected.sub_type
       OR actual.parent_id IS DISTINCT FROM parent.id
  ) THEN
    RAISE EXCEPTION 'A required SYS account conflicts with the expected COCOPER mapping account; no data was committed.';
  END IF;
END
$$;

INSERT INTO finance_account_mappings
  (organization_id, transaction_type, debit_account_id, credit_account_id)
SELECT s.organization_id, d.transaction_type, debit.id, credit.id
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('Sales', 'SYS-AR', 'SYS-SALES'),
  ('Purchase', 'SYS-PURCHASE', 'SYS-AP'),
  ('Customer Receipts', 'SYS-CASH', 'SYS-AR'),
  ('Supplier Payments', 'SYS-AP', 'SYS-CASH'),
  ('Inventory Adjustments', 'SYS-INVENTORY-ADJ', 'SYS-INVENTORY'),
  ('Petty Cash', 'SYS-PETTY-CASH', 'SYS-CASH')
) AS d(transaction_type, debit_code, credit_code)
JOIN finance_accounts debit
  ON debit.organization_id = s.organization_id AND debit.code = d.debit_code
JOIN finance_accounts credit
  ON credit.organization_id = s.organization_id AND credit.code = d.credit_code
ON CONFLICT (organization_id, transaction_type) DO NOTHING;

INSERT INTO finance_tax_categories
  (id, organization_id, code, name, rate, description, is_active,
   account_receivable_id, account_payable_id)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:tax:' || t.code)::uuid,
  s.organization_id, t.code, t.name, t.rate,
  'COCOPER development demo VAT category; not a legal B2B/B2C classification.',
  TRUE,
  (SELECT id FROM finance_accounts WHERE organization_id = s.organization_id AND code = 'DEMO-AR'),
  (SELECT id FROM finance_accounts WHERE organization_id = s.organization_id AND code = 'DEMO-TAX-PAYABLE')
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('DEMO-VAT-0', 'Demo VAT 0%', 0::numeric),
  ('DEMO-VAT-5', 'Demo VAT 5%', 5::numeric),
  ('DEMO-VAT-15', 'Demo VAT 15%', 15::numeric)
) AS t(code, name, rate)
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO finance_bank_accounts
  (id, organization_id, name, account_type, bank_name, account_number,
   currency_id, ledger_account_id, opening_balance, is_active)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:bank')::uuid,
  s.organization_id, 'DEMO Bank', 'Bank', 'Demo Bank', 'DEMO-' || s.token,
  s.currency_id,
  (SELECT id FROM finance_accounts WHERE organization_id = s.organization_id AND code = 'DEMO-BANK'),
  0, TRUE
FROM finance_demo_scope s
ON CONFLICT (id) DO NOTHING;

INSERT INTO finance_bank_accounts
  (id, organization_id, name, account_type, currency_id, ledger_account_id,
   opening_balance, is_active)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:cash-account')::uuid,
  s.organization_id, 'DEMO Cash', 'Cash', s.currency_id,
  (SELECT id FROM finance_accounts WHERE organization_id = s.organization_id AND code = 'DEMO-CASH'),
  0, TRUE
FROM finance_demo_scope s
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    CROSS JOIN (VALUES
      ('DEMO-VAT-0', 'Demo VAT 0%', 0::numeric),
      ('DEMO-VAT-5', 'Demo VAT 5%', 5::numeric),
      ('DEMO-VAT-15', 'Demo VAT 15%', 15::numeric)
    ) AS expected(code, name, rate)
    LEFT JOIN finance_tax_categories tc
      ON tc.organization_id = s.organization_id AND tc.code = expected.code
    WHERE tc.id IS NULL OR tc.name <> expected.name OR tc.rate <> expected.rate
      OR tc.is_active IS NOT TRUE
      OR tc.account_receivable_id IS DISTINCT FROM (
        SELECT id FROM finance_accounts
        WHERE organization_id = s.organization_id AND code = 'DEMO-AR'
      )
      OR tc.account_payable_id IS DISTINCT FROM (
        SELECT id FROM finance_accounts
        WHERE organization_id = s.organization_id AND code = 'DEMO-TAX-PAYABLE'
      )
  ) OR EXISTS (
    SELECT 1 FROM finance_demo_scope s
    WHERE NOT EXISTS (
      SELECT 1 FROM finance_bank_accounts ba
      WHERE ba.id = MD5(s.organization_id::text || ':cocoper-finance-demo:bank')::uuid
        AND ba.organization_id = s.organization_id AND ba.name = 'DEMO Bank'
        AND ba.account_type = 'Bank' AND ba.currency_id = s.currency_id
        AND ba.ledger_account_id = (SELECT id FROM finance_accounts
          WHERE organization_id = s.organization_id AND code = 'DEMO-BANK')
    ) OR NOT EXISTS (
      SELECT 1 FROM finance_bank_accounts ba
      WHERE ba.id = MD5(s.organization_id::text || ':cocoper-finance-demo:cash-account')::uuid
        AND ba.organization_id = s.organization_id AND ba.name = 'DEMO Cash'
        AND ba.account_type = 'Cash' AND ba.currency_id = s.currency_id
        AND ba.ledger_account_id = (SELECT id FROM finance_accounts
          WHERE organization_id = s.organization_id AND code = 'DEMO-CASH')
    )
  ) THEN
    RAISE EXCEPTION 'A demo VAT or Bank/Cash record conflicts with expected identity; no data was committed.';
  END IF;
END
$$;

INSERT INTO finance_periods
  (id, organization_id, fiscal_year, period_number, period_name, start_date, end_date, status)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:period:' ||
      s.fiscal_year || ':' || m.month_number::text)::uuid,
  s.organization_id, s.fiscal_year, m.month_number,
  'Demo ' || TO_CHAR(s.fiscal_year_start + (m.month_number - 1) * INTERVAL '1 month', 'Mon YYYY'),
  (s.fiscal_year_start + (m.month_number - 1) * INTERVAL '1 month')::date,
  (s.fiscal_year_start + m.month_number * INTERVAL '1 month' - INTERVAL '1 day')::date,
  'Open'
FROM finance_demo_scope s
CROSS JOIN GENERATE_SERIES(1, 12) AS m(month_number)
ON CONFLICT (organization_id, fiscal_year, period_number) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    CROSS JOIN GENERATE_SERIES(1, 12) AS m(month_number)
    LEFT JOIN finance_periods p
      ON p.organization_id = s.organization_id
     AND p.fiscal_year = s.fiscal_year
     AND p.period_number = m.month_number
    WHERE p.id IS NULL
       OR p.start_date <> (s.fiscal_year_start + (m.month_number - 1) * INTERVAL '1 month')::date
       OR p.end_date <> (s.fiscal_year_start + m.month_number * INTERVAL '1 month' - INTERVAL '1 day')::date
       OR p.status <> 'Open'
  ) THEN
    RAISE EXCEPTION 'A demo fiscal period conflicts with the expected open monthly period; no data was committed.';
  END IF;
END
$$;

INSERT INTO finance_budgets (id, organization_id, name, fiscal_year, status, created_by)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:budget')::uuid,
  s.organization_id, 'DEMO Operating Budget', s.fiscal_year, 'Draft', s.user_id_text
FROM finance_demo_scope s
ON CONFLICT (id, organization_id) DO NOTHING;

INSERT INTO finance_budget_lines (organization_id, budget_id, period_start, account_id, amount)
SELECT s.organization_id,
  MD5(s.organization_id::text || ':cocoper-finance-demo:budget')::uuid,
  (s.fiscal_year_start + (m.month_number - 1) * INTERVAL '1 month')::date,
  a.id, 1000
FROM finance_demo_scope s
CROSS JOIN GENERATE_SERIES(1, 12) AS m(month_number)
JOIN finance_accounts a ON a.organization_id = s.organization_id AND a.code = 'DEMO-OFFICE'
ON CONFLICT (budget_id, period_start, account_id, cost_center) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM finance_demo_scope s
    WHERE NOT EXISTS (
      SELECT 1 FROM finance_budgets b
      WHERE b.id = MD5(s.organization_id::text || ':cocoper-finance-demo:budget')::uuid
        AND b.organization_id = s.organization_id
        AND b.name = 'DEMO Operating Budget' AND b.fiscal_year = s.fiscal_year
        AND b.status = 'Draft'
    ) OR (SELECT COUNT(*) FROM finance_budget_lines bl
      WHERE bl.organization_id = s.organization_id
        AND bl.budget_id = MD5(s.organization_id::text || ':cocoper-finance-demo:budget')::uuid
        AND bl.amount = 1000 AND bl.cost_center = '') <> 12
  ) THEN
    RAISE EXCEPTION 'A demo budget or its monthly lines conflict with expected data; no data was committed.';
  END IF;
END
$$;

INSERT INTO suppliers (id, code, name, type, status, organization_id)
SELECT 'FINDEMO-SUP-' || s.token || '-' || p.party_no,
  'DEMO-SUP-' || s.token || '-' || p.party_no,
  'DEMO Supplier ' || p.party_no || ' ' || s.token,
  'Local', 'Active', s.organization_id
FROM finance_demo_scope s
CROSS JOIN (VALUES ('1'), ('2'), ('3')) AS p(party_no)
ON CONFLICT (id) DO NOTHING;

INSERT INTO customers (id, code, name, type, status, organization_id)
SELECT 'FINDEMO-CUST-' || s.token || '-' || p.party_no,
  'DEMO-CUST-' || s.token || '-' || p.party_no,
  'DEMO Customer ' || p.party_no || ' ' || s.token,
  'Local', 'Active', s.organization_id
FROM finance_demo_scope s
CROSS JOIN (VALUES ('1'), ('2'), ('3')) AS p(party_no)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM finance_demo_scope s
    CROSS JOIN (VALUES ('1'), ('2'), ('3')) AS p(party_no)
    WHERE NOT EXISTS (
      SELECT 1 FROM suppliers x
      WHERE x.id = 'FINDEMO-SUP-' || s.token || '-' || p.party_no
        AND x.code = 'DEMO-SUP-' || s.token || '-' || p.party_no
        AND x.organization_id = s.organization_id
        AND x.name = 'DEMO Supplier ' || p.party_no || ' ' || s.token
        AND x.status::text = 'Active'
    ) OR NOT EXISTS (
      SELECT 1 FROM customers x
      WHERE x.id = 'FINDEMO-CUST-' || s.token || '-' || p.party_no
        AND x.code = 'DEMO-CUST-' || s.token || '-' || p.party_no
        AND x.organization_id = s.organization_id
        AND x.name = 'DEMO Customer ' || p.party_no || ' ' || s.token
        AND x.status::text = 'Active'
    )
  ) THEN
    RAISE EXCEPTION 'A demo supplier or customer conflicts with expected identity; no data was committed.';
  END IF;
END
$$;

INSERT INTO purchase_invoices
  (id, invoice_no, organization_id, supplier_id, branch_id, invoice_date, grand_total,
   outstanding_amount, supplier_payment_receipt_status, status, due_date)
SELECT
  'FINDEMO-PI-' || s.token || '-' || i.invoice_no,
  'FINDEMO-AP-' || s.token || '-' || i.invoice_no,
  s.organization_id, 'FINDEMO-SUP-' || s.token || '-' || i.party_no,
  s.branch_id::text, (CURRENT_DATE - i.age_days)::text, i.total,
  i.outstanding, i.outstanding = 0, 'Approved', CURRENT_DATE - i.age_days
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('1', '1', 100, 500::numeric, 500::numeric),
  ('2', '2', 45, 300::numeric, 200::numeric),
  ('3', '3', 10, 200::numeric, 0::numeric)
) AS i(invoice_no, party_no, age_days, total, outstanding)
ON CONFLICT (invoice_no, organization_id) DO NOTHING;

INSERT INTO direct_sales
  (id, invoice_no, organization_id, branch_id, customer_id, customer_name,
   sale_date, due_date, total_amount, outstanding_amount, customer_receipt_status,
   approved, status, mode)
SELECT
  'FINDEMO-DS-' || s.token || '-' || i.invoice_no,
  'FINDEMO-AR-' || s.token || '-' || i.invoice_no,
  s.organization_id, s.branch_id,
  'FINDEMO-CUST-' || s.token || '-' || i.party_no,
  'DEMO Customer ' || i.party_no || ' ' || s.token,
  CURRENT_DATE - i.age_days, CURRENT_DATE - i.age_days,
  i.total, i.outstanding, i.outstanding = 0, TRUE, 'Posted', 'tonage'
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('1', '1', 100, 500::numeric, 500::numeric),
  ('2', '2', 45, 300::numeric, 200::numeric),
  ('3', '3', 10, 200::numeric, 0::numeric)
) AS i(invoice_no, party_no, age_days, total, outstanding)
ON CONFLICT (id) DO NOTHING;

INSERT INTO finance_ap_payments
  (id, organization_id, payment_number, supplier_id, supplier_name, branch_id, payment_date,
   payment_mode, currency_id, amount, advance_amount, is_advance, status, notes, created_by)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:ap-payment:' || p.payment_no)::uuid,
  s.organization_id, 'DEMO-APP-' || s.token || '-' || p.payment_no,
  'FINDEMO-SUP-' || s.token || '-' || p.party_no,
  'DEMO Supplier ' || p.party_no || ' ' || s.token,
  s.branch_id, CURRENT_DATE - p.age_days, 'Cash', s.payment_currency_id,
  p.amount, 0, FALSE, 'Recorded', 'COCOPER development demo payment.',
  s.user_id_text
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('2', '2', 40, 100::numeric),
  ('3', '3', 10, 200::numeric)
) AS p(payment_no, party_no, age_days, amount)
ON CONFLICT (organization_id, payment_number) DO NOTHING;

INSERT INTO customer_receipts
  (id, receipt_no, customer_id, customer_name, receipt_date, invoice_mode,
   invoice_no, amount, payment_mode, remarks, organization_id, approved)
SELECT
  'FINDEMO-RCPT-' || s.token || '-' || r.receipt_no,
  'DEMO-ARP-' || s.token || '-' || r.receipt_no,
  'FINDEMO-CUST-' || s.token || '-' || r.party_no,
  'DEMO Customer ' || r.party_no || ' ' || s.token,
  CURRENT_DATE - r.age_days, 'Invoice by Invoice', NULL, r.amount, 'Cash',
  'COCOPER development demo receipt.', s.organization_id, TRUE
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('2', '2', 40, 100::numeric),
  ('3', '3', 10, 200::numeric)
) AS r(receipt_no, party_no, age_days, amount)
ON CONFLICT (organization_id, receipt_no) WHERE organization_id IS NOT NULL DO NOTHING;

INSERT INTO finance_invoice_allocations
  (organization_id, account_type, invoice_id, payment_id, amount, created_by)
SELECT s.organization_id, 'AP',
  'FINDEMO-PI-' || s.token || '-' || a.invoice_no,
  MD5(s.organization_id::text || ':cocoper-finance-demo:ap-payment:' || a.payment_no)::uuid::text,
  a.amount, s.user_id_text
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('2', '2', 100::numeric),
  ('3', '3', 200::numeric)
) AS a(invoice_no, payment_no, amount)
ON CONFLICT (organization_id, account_type, invoice_id, payment_id) DO NOTHING;

INSERT INTO finance_invoice_allocations
  (organization_id, account_type, invoice_id, payment_id, amount, created_by)
SELECT s.organization_id, 'AR',
  'FINDEMO-DS-' || s.token || '-' || a.invoice_no,
  'FINDEMO-RCPT-' || s.token || '-' || a.receipt_no,
  a.amount, s.user_id_text
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('2', '2', 100::numeric),
  ('3', '3', 200::numeric)
) AS a(invoice_no, receipt_no, amount)
ON CONFLICT (organization_id, account_type, invoice_id, payment_id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    JOIN finance_accounts expense
      ON expense.organization_id = s.organization_id AND expense.code = 'DEMO-OFFICE'
    JOIN finance_budget_lines bl
      ON bl.organization_id = s.organization_id AND bl.account_id = expense.id
     AND bl.period_start = DATE_TRUNC('month', CURRENT_DATE - 5)::date
     AND bl.cost_center = ''
    JOIN finance_budgets b
      ON b.id = bl.budget_id AND b.organization_id = bl.organization_id
     AND b.status = 'Approved'
    WHERE COALESCE((
      SELECT SUM(prior.debit - prior.credit)
      FROM finance_journal_lines prior
      JOIN finance_journals pj
        ON pj.id = prior.journal_id AND pj.organization_id = prior.organization_id
      WHERE prior.organization_id = s.organization_id
        AND prior.account_id = expense.id
        AND COALESCE(prior.cost_center, '') = bl.cost_center
        AND pj.status IN ('Posted', 'Reversed')
        AND pj.entry_date >= bl.period_start
        AND pj.entry_date < bl.period_start + INTERVAL '1 month'
    ), 0) + 400 > bl.amount
  ) THEN
    RAISE EXCEPTION 'Demo office-expense journal would exceed an approved budget. Adjust the approved budget through the Finance workflow before seeding.';
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    WHERE (SELECT COUNT(*) FROM finance_account_mappings m
      WHERE m.organization_id = s.organization_id
        AND m.transaction_type IN (
          'Sales', 'Purchase', 'Customer Receipts', 'Supplier Payments',
          'Inventory Adjustments', 'Petty Cash'
        )) <> 6
      OR (SELECT COUNT(*) FROM finance_periods p
          WHERE p.organization_id = s.organization_id AND p.fiscal_year = s.fiscal_year) <> 12
      OR (SELECT COUNT(*) FROM finance_budget_lines bl
          JOIN finance_budgets b ON b.id = bl.budget_id AND b.organization_id = bl.organization_id
          WHERE bl.organization_id = s.organization_id AND b.id =
            MD5(s.organization_id::text || ':cocoper-finance-demo:budget')::uuid) <> 12
      OR (SELECT COUNT(*) FROM suppliers x
          WHERE x.organization_id = s.organization_id AND x.id LIKE 'FINDEMO-SUP-' || s.token || '-%') <> 3
      OR (SELECT COUNT(*) FROM customers x
          WHERE x.organization_id = s.organization_id AND x.id LIKE 'FINDEMO-CUST-' || s.token || '-%') <> 3
      OR (SELECT COUNT(*) FROM purchase_invoices x
          WHERE x.organization_id = s.organization_id AND x.id LIKE 'FINDEMO-PI-' || s.token || '-%') <> 3
      OR (SELECT COUNT(*) FROM direct_sales x
          WHERE x.organization_id = s.organization_id AND x.id LIKE 'FINDEMO-DS-' || s.token || '-%') <> 3
      OR (SELECT COUNT(*) FROM finance_ap_payments x
          WHERE x.organization_id = s.organization_id AND x.payment_number LIKE 'DEMO-APP-' || s.token || '-%') <> 2
      OR (SELECT COUNT(*) FROM customer_receipts x
          WHERE x.organization_id = s.organization_id AND x.receipt_no LIKE 'DEMO-ARP-' || s.token || '-%') <> 2
      OR (SELECT COUNT(*) FROM finance_invoice_allocations x
          WHERE x.organization_id = s.organization_id AND x.created_by = s.user_id_text
            AND x.invoice_id LIKE 'FINDEMO-%') <> 4
  ) THEN
    RAISE EXCEPTION 'Demo data identity/count validation failed. Check existing records for conflicting demo keys; no data was committed.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM finance_demo_scope s
    JOIN purchase_invoices pi ON pi.organization_id = s.organization_id
      AND pi.id LIKE 'FINDEMO-PI-' || s.token || '-%'
    WHERE pi.supplier_id NOT IN (
      SELECT id FROM suppliers WHERE organization_id = s.organization_id
        AND id LIKE 'FINDEMO-SUP-' || s.token || '-%'
    )
      OR pi.branch_id <> s.branch_id::text
      OR pi.outstanding_amount <> GREATEST(pi.grand_total - COALESCE((
        SELECT SUM(a.amount) FROM finance_invoice_allocations a
        WHERE a.organization_id = s.organization_id AND a.account_type = 'AP'
          AND a.invoice_id = pi.id
      ), 0), 0)
  ) OR EXISTS (
    SELECT 1 FROM finance_demo_scope s
    JOIN direct_sales ds ON ds.organization_id = s.organization_id
      AND ds.id LIKE 'FINDEMO-DS-' || s.token || '-%'
    WHERE ds.customer_id NOT IN (
      SELECT id FROM customers WHERE organization_id = s.organization_id
        AND id LIKE 'FINDEMO-CUST-' || s.token || '-%'
    )
      OR ds.branch_id <> s.branch_id
      OR ds.outstanding_amount <> GREATEST(ds.total_amount - COALESCE((
        SELECT SUM(a.amount) FROM finance_invoice_allocations a
        WHERE a.organization_id = s.organization_id AND a.account_type = 'AR'
          AND a.invoice_id = ds.id
      ), 0), 0)
  ) THEN
    RAISE EXCEPTION 'Demo invoice parties, branch scope, or allocation balances are invalid. No data was committed.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    WHERE EXISTS (
      SELECT 1 FROM finance_invoice_allocations a
      WHERE a.organization_id = s.organization_id AND a.account_type = 'AP'
        AND a.invoice_id LIKE 'FINDEMO-PI-' || s.token || '-%'
        AND NOT EXISTS (
          SELECT 1 FROM finance_ap_payments p
          WHERE p.id::text = a.payment_id AND p.organization_id = a.organization_id
            AND p.status = 'Recorded'
        )
    ) OR EXISTS (
      SELECT 1 FROM finance_invoice_allocations a
      WHERE a.organization_id = s.organization_id AND a.account_type = 'AR'
        AND a.invoice_id LIKE 'FINDEMO-DS-' || s.token || '-%'
        AND NOT EXISTS (
          SELECT 1 FROM customer_receipts r
          WHERE r.id = a.payment_id AND r.organization_id = a.organization_id
            AND r.invoice_mode = 'Invoice by Invoice' AND r.invoice_no IS NULL
        )
    )
  ) THEN
    RAISE EXCEPTION 'Demo allocation payment/receipt links are invalid. No data was committed.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM finance_demo_scope s
    CROSS JOIN (VALUES
      ('1', '1', 500::numeric, 500::numeric, 100),
      ('2', '2', 300::numeric, 200::numeric, 45),
      ('3', '3', 200::numeric, 0::numeric, 10)
    ) AS expected(invoice_no, party_no, total, outstanding, age_days)
    LEFT JOIN purchase_invoices pi
      ON pi.id = 'FINDEMO-PI-' || s.token || '-' || expected.invoice_no
     AND pi.organization_id = s.organization_id
    LEFT JOIN direct_sales ds
      ON ds.id = 'FINDEMO-DS-' || s.token || '-' || expected.invoice_no
     AND ds.organization_id = s.organization_id
    WHERE pi.id IS NULL OR pi.grand_total <> expected.total
       OR pi.outstanding_amount <> expected.outstanding OR pi.status <> 'Approved'
       OR pi.supplier_payment_receipt_status <> (expected.outstanding = 0)
       OR ds.id IS NULL OR ds.total_amount <> expected.total
       OR ds.outstanding_amount <> expected.outstanding OR ds.status::text <> 'Posted'
       OR ds.customer_receipt_status <> (expected.outstanding = 0)
  ) THEN
    RAISE EXCEPTION 'Demo invoice totals or statuses conflict with the expected aging scenarios; no data was committed.';
  END IF;
END
$$;

INSERT INTO finance_journals
  (id, organization_id, branch_id, voucher_number, entry_date, reference, description,
   status, source_type, source_id, created_by, posted_by, posted_at)
SELECT
  MD5(s.organization_id::text || ':cocoper-finance-demo:journal:' || j.journal_key)::uuid,
  s.organization_id, s.branch_id,
  'DEMO-' || UPPER(j.journal_key) || '-' || s.token,
  CURRENT_DATE - j.age_days,
  'DEMO ' || j.description,
  'COCOPER development demo posting; created by finance_demo_seed.sql.',
  'Posted', 'finance-demo-seed-v2', j.journal_key, s.user_id_text,
  s.user_id_text, NOW()
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('sale-vat5', 90, 'sales with VAT 5%'),
  ('sale-vat15', 45, 'sales with VAT 15%'),
  ('sale-vat0', 10, 'zero-rated sale'),
  ('office-expense', 5, 'office expense')
) AS j(journal_key, age_days, description)
ON CONFLICT (organization_id, voucher_number) DO NOTHING;

INSERT INTO finance_journal_lines
  (organization_id, journal_id, line_number, account_id, branch_id, narration,
   debit, credit, tax_category_id, taxable_amount, tax_amount)
SELECT s.organization_id, j.id, l.line_number, a.id, s.branch_id,
  'DEMO ' || l.narration, l.debit, l.credit, tc.id, l.taxable_amount, l.tax_amount
FROM finance_demo_scope s
CROSS JOIN (VALUES
  ('sale-vat5', 1::smallint, 'DEMO-CASH', 105::numeric, 0::numeric, NULL::text, 0::numeric, 0::numeric, 'Cash collected'),
  ('sale-vat5', 2::smallint, 'DEMO-SALES', 0::numeric, 100::numeric, 'DEMO-VAT-5', 100::numeric, 0::numeric, 'Sales revenue, 5% VAT'),
  ('sale-vat5', 3::smallint, 'DEMO-TAX-PAYABLE', 0::numeric, 5::numeric, 'DEMO-VAT-5', 0::numeric, 5::numeric, 'VAT payable'),
  ('sale-vat15', 1::smallint, 'DEMO-CASH', 230::numeric, 0::numeric, NULL::text, 0::numeric, 0::numeric, 'Cash collected'),
  ('sale-vat15', 2::smallint, 'DEMO-SALES', 0::numeric, 200::numeric, 'DEMO-VAT-15', 200::numeric, 0::numeric, 'Sales revenue, 15% VAT'),
  ('sale-vat15', 3::smallint, 'DEMO-TAX-PAYABLE', 0::numeric, 30::numeric, 'DEMO-VAT-15', 0::numeric, 30::numeric, 'VAT payable'),
  ('sale-vat0', 1::smallint, 'DEMO-CASH', 100::numeric, 0::numeric, NULL::text, 0::numeric, 0::numeric, 'Zero-rated cash'),
  ('sale-vat0', 2::smallint, 'DEMO-SALES', 0::numeric, 100::numeric, 'DEMO-VAT-0', 100::numeric, 0::numeric, 'Zero-rated revenue'),
  ('office-expense', 1::smallint, 'DEMO-OFFICE', 400::numeric, 0::numeric, NULL::text, 0::numeric, 0::numeric, 'Office expense'),
  ('office-expense', 2::smallint, 'DEMO-CASH', 0::numeric, 400::numeric, NULL::text, 0::numeric, 0::numeric, 'Cash paid')
) AS l(journal_key, line_number, account_code, debit, credit, tax_code, taxable_amount, tax_amount, narration)
JOIN finance_journals j
  ON j.organization_id = s.organization_id
 AND j.source_type = 'finance-demo-seed-v2'
 AND j.source_id IN ('sale-vat5', 'sale-vat15', 'sale-vat0', 'office-expense')
 AND j.source_id = l.journal_key
JOIN finance_accounts a
  ON a.organization_id = s.organization_id AND a.code = l.account_code
LEFT JOIN finance_tax_categories tc
  ON tc.organization_id = s.organization_id AND tc.code = l.tax_code
ON CONFLICT (journal_id, line_number) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    CROSS JOIN (VALUES
      ('sale-vat5', 105::numeric, 3::bigint),
      ('sale-vat15', 230::numeric, 3::bigint),
      ('sale-vat0', 100::numeric, 2::bigint),
      ('office-expense', 400::numeric, 2::bigint)
    ) AS expected(source_id, total, line_count)
    LEFT JOIN finance_journals j
      ON j.organization_id = s.organization_id
     AND j.source_type = 'finance-demo-seed-v2'
     AND j.source_id = expected.source_id
    WHERE j.id IS NULL OR j.status <> 'Posted' OR j.branch_id <> s.branch_id
       OR j.created_by IS DISTINCT FROM s.user_id_text
       OR j.posted_by IS DISTINCT FROM s.user_id_text
       OR (SELECT COUNT(*) FROM finance_journal_lines l
           WHERE l.journal_id = j.id AND l.organization_id = j.organization_id) <> expected.line_count
       OR (SELECT COALESCE(SUM(l.debit), 0) FROM finance_journal_lines l
           WHERE l.journal_id = j.id AND l.organization_id = j.organization_id) <> expected.total
       OR (SELECT COALESCE(SUM(l.credit), 0) FROM finance_journal_lines l
           WHERE l.journal_id = j.id AND l.organization_id = j.organization_id) <> expected.total
  ) THEN
    RAISE EXCEPTION 'Demo journal values/status/audit/branch validation failed; no data was committed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM finance_demo_scope s
    JOIN finance_journals j ON j.organization_id = s.organization_id
      AND j.source_type = 'finance-demo-seed-v2'
    LEFT JOIN finance_periods p ON p.organization_id = j.organization_id
      AND j.entry_date BETWEEN p.start_date AND p.end_date
    WHERE j.branch_id <> s.branch_id
       OR p.id IS NULL
       OR p.status <> 'Open'
       OR (SELECT COUNT(*) FROM finance_journal_lines l
           WHERE l.journal_id = j.id AND l.organization_id = j.organization_id) < 2
       OR (SELECT COALESCE(SUM(l.debit), 0) FROM finance_journal_lines l
           WHERE l.journal_id = j.id AND l.organization_id = j.organization_id)
          <> (SELECT COALESCE(SUM(l.credit), 0) FROM finance_journal_lines l
              WHERE l.journal_id = j.id AND l.organization_id = j.organization_id)
  ) THEN
    RAISE EXCEPTION 'Demo journal validation failed (branch, open period, line count, or balance). No data was committed.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM finance_demo_scope s
    WHERE (SELECT COUNT(*) FROM finance_journals j
           WHERE j.organization_id = s.organization_id
             AND j.source_type = 'finance-demo-seed-v2') <> 4
  ) THEN
    RAISE EXCEPTION 'Expected demo journal set is incomplete; no data was committed.';
  END IF;
END
$$;

COMMIT;
