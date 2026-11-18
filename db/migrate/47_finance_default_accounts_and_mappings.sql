CREATE OR REPLACE FUNCTION public.finance_provision_default_accounts(p_organization_id UUID)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  missing_mappings INTEGER;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.business_units bu
    WHERE bu.id = p_organization_id
      AND bu.org_id = p_organization_id
  ) THEN
    RAISE EXCEPTION
      'Finance defaults require the Organization Business Unit mapping for %.',
      p_organization_id;
  END IF;

  INSERT INTO public.finance_accounts
    (organization_id, code, name, account_type, sub_type, description)
  VALUES
    (p_organization_id, 'SYS-ASSET', 'Default Assets', 'Assets', 'Group', 'System-provisioned default Finance account.'),
    (p_organization_id, 'SYS-LIAB', 'Default Liabilities', 'Liabilities', 'Group', 'System-provisioned default Finance account.'),
    (p_organization_id, 'SYS-EQUITY', 'Default Equity', 'Equity', 'Group', 'System-provisioned default Finance account.'),
    (p_organization_id, 'SYS-INCOME', 'Default Income', 'Income', 'Group', 'System-provisioned default Finance account.'),
    (p_organization_id, 'SYS-EXPENSE', 'Default Expenses', 'Expenses', 'Group', 'System-provisioned default Finance account.')
  ON CONFLICT (organization_id, code) DO NOTHING;

  INSERT INTO public.finance_accounts
    (organization_id, code, name, account_type, sub_type, parent_id, description)
  SELECT
    p_organization_id,
    defaults.code,
    defaults.name,
    defaults.account_type,
    'Account',
    parent.id,
    'System-provisioned default Finance account.'
  FROM (VALUES
    ('SYS-CASH', 'Cash on Hand', 'Assets', 'SYS-ASSET'),
    ('SYS-AR', 'Accounts Receivable', 'Assets', 'SYS-ASSET'),
    ('SYS-INVENTORY', 'Inventory', 'Assets', 'SYS-ASSET'),
    ('SYS-AP', 'Accounts Payable', 'Liabilities', 'SYS-LIAB'),
    ('SYS-SALES', 'Sales Revenue', 'Income', 'SYS-INCOME'),
    ('SYS-PURCHASE', 'Purchases', 'Expenses', 'SYS-EXPENSE'),
    ('SYS-INVENTORY-ADJ', 'Inventory Adjustment Expense', 'Expenses', 'SYS-EXPENSE'),
    ('SYS-PETTY-CASH', 'Petty Cash Expense', 'Expenses', 'SYS-EXPENSE')
  ) AS defaults(code, name, account_type, parent_code)
  JOIN public.finance_accounts parent
    ON parent.organization_id = p_organization_id
   AND parent.code = defaults.parent_code
   AND parent.sub_type = 'Group'
  ON CONFLICT (organization_id, code) DO NOTHING;

  IF EXISTS (
    SELECT 1
    FROM (VALUES
      ('SYS-ASSET', 'Default Assets', 'Assets', 'Group', NULL::text),
      ('SYS-LIAB', 'Default Liabilities', 'Liabilities', 'Group', NULL::text),
      ('SYS-EQUITY', 'Default Equity', 'Equity', 'Group', NULL::text),
      ('SYS-INCOME', 'Default Income', 'Income', 'Group', NULL::text),
      ('SYS-EXPENSE', 'Default Expenses', 'Expenses', 'Group', NULL::text)
    ) AS expected(code, name, account_type, sub_type, parent_code)
    LEFT JOIN public.finance_accounts actual
      ON actual.organization_id = p_organization_id
     AND actual.code = expected.code
    WHERE actual.id IS NULL
       OR actual.name <> expected.name
       OR actual.account_type <> expected.account_type
       OR actual.sub_type <> expected.sub_type
       OR actual.parent_id IS NOT NULL
  ) OR EXISTS (
    SELECT 1
    FROM (VALUES
      ('SYS-CASH', 'Cash on Hand', 'Assets', 'SYS-ASSET'),
      ('SYS-AR', 'Accounts Receivable', 'Assets', 'SYS-ASSET'),
      ('SYS-INVENTORY', 'Inventory', 'Assets', 'SYS-ASSET'),
      ('SYS-AP', 'Accounts Payable', 'Liabilities', 'SYS-LIAB'),
      ('SYS-SALES', 'Sales Revenue', 'Income', 'SYS-INCOME'),
      ('SYS-PURCHASE', 'Purchases', 'Expenses', 'SYS-EXPENSE'),
      ('SYS-INVENTORY-ADJ', 'Inventory Adjustment Expense', 'Expenses', 'SYS-EXPENSE'),
      ('SYS-PETTY-CASH', 'Petty Cash Expense', 'Expenses', 'SYS-EXPENSE')
    ) AS expected(code, name, account_type, parent_code)
    LEFT JOIN public.finance_accounts actual
      ON actual.organization_id = p_organization_id
     AND actual.code = expected.code
    LEFT JOIN public.finance_accounts parent
      ON parent.organization_id = p_organization_id
     AND parent.code = expected.parent_code
    WHERE actual.id IS NULL
       OR actual.name <> expected.name
       OR actual.account_type <> expected.account_type
       OR actual.sub_type <> 'Account'
       OR actual.parent_id IS DISTINCT FROM parent.id
  ) THEN
    RAISE EXCEPTION
      'Default Finance account codes conflict with existing Organization accounts for %; no mappings were provisioned.',
      p_organization_id;
  END IF;

  INSERT INTO public.finance_account_mappings
    (organization_id, transaction_type, debit_account_id, credit_account_id)
  SELECT
    p_organization_id,
    defaults.transaction_type,
    debit_account.id,
    credit_account.id
  FROM (VALUES
    ('Sales', 'SYS-AR', 'SYS-SALES'),
    ('Purchase', 'SYS-PURCHASE', 'SYS-AP'),
    ('Customer Receipts', 'SYS-CASH', 'SYS-AR'),
    ('Supplier Payments', 'SYS-AP', 'SYS-CASH'),
    ('Inventory Adjustments', 'SYS-INVENTORY-ADJ', 'SYS-INVENTORY'),
    ('Petty Cash', 'SYS-PETTY-CASH', 'SYS-CASH')
  ) AS defaults(transaction_type, debit_code, credit_code)
  JOIN public.finance_accounts debit_account
    ON debit_account.organization_id = p_organization_id
   AND debit_account.code = defaults.debit_code
  JOIN public.finance_accounts credit_account
    ON credit_account.organization_id = p_organization_id
   AND credit_account.code = defaults.credit_code
  ON CONFLICT (organization_id, transaction_type) DO NOTHING;

  SELECT COUNT(*)::INTEGER
  INTO missing_mappings
  FROM (VALUES
    ('Sales'),
    ('Purchase'),
    ('Customer Receipts'),
    ('Supplier Payments'),
    ('Inventory Adjustments'),
    ('Petty Cash')
  ) AS required(transaction_type)
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.finance_account_mappings mapping
    WHERE mapping.organization_id = p_organization_id
      AND mapping.transaction_type = required.transaction_type
  );

  IF missing_mappings > 0 THEN
    RAISE EXCEPTION
      'Could not provision all default Finance account mappings for Organization %.',
      p_organization_id;
  END IF;
END;
$$;
