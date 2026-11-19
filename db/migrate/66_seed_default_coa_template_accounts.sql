DO $$
DECLARE
  default_template_id UUID;
  business_unit RECORD;
BEGIN
  SELECT id
  INTO default_template_id
  FROM public.coa_templates
  WHERE is_default = TRUE
  ORDER BY created_at, id
  LIMIT 1;

  IF default_template_id IS NULL THEN
    INSERT INTO public.coa_templates (name, is_default)
    VALUES ('COCOPER Default', TRUE)
    RETURNING id INTO default_template_id;
  END IF;

  INSERT INTO public.coa_template_accounts (
    template_id, code, name_en, account_type, parent_code, is_group, description
  )
  VALUES
    (default_template_id, 'SYS-ASSET', 'Default Assets', 'Assets', NULL, TRUE, 'Default account group.'),
    (default_template_id, 'SYS-LIAB', 'Default Liabilities', 'Liabilities', NULL, TRUE, 'Default account group.'),
    (default_template_id, 'SYS-EQUITY', 'Default Equity', 'Equity', NULL, TRUE, 'Default account group.'),
    (default_template_id, 'SYS-INCOME', 'Default Income', 'Income', NULL, TRUE, 'Default account group.'),
    (default_template_id, 'SYS-EXPENSE', 'Default Expenses', 'Expenses', NULL, TRUE, 'Default account group.'),
    (default_template_id, 'SYS-CASH', 'Cash on Hand', 'Assets', 'SYS-ASSET', FALSE, 'Default cash account.'),
    (default_template_id, 'SYS-AR', 'Accounts Receivable', 'Assets', 'SYS-ASSET', FALSE, 'Default receivables account.'),
    (default_template_id, 'SYS-INVENTORY', 'Inventory', 'Assets', 'SYS-ASSET', FALSE, 'Default inventory account.'),
    (default_template_id, 'SYS-AP', 'Accounts Payable', 'Liabilities', 'SYS-LIAB', FALSE, 'Default payables account.'),
    (default_template_id, 'SYS-SALES', 'Sales Revenue', 'Income', 'SYS-INCOME', FALSE, 'Default sales account.'),
    (default_template_id, 'SYS-PURCHASE', 'Purchases', 'Expenses', 'SYS-EXPENSE', FALSE, 'Default purchases account.'),
    (default_template_id, 'SYS-INVENTORY-ADJ', 'Inventory Adjustment Expense', 'Expenses', 'SYS-EXPENSE', FALSE, 'Default inventory adjustments account.'),
    (default_template_id, 'SYS-PETTY-CASH', 'Petty Cash Expense', 'Expenses', 'SYS-EXPENSE', FALSE, 'Default petty cash account.'),
    (default_template_id, 'AS1000', 'Inventory A/C', 'Assets', 'SYS-ASSET', FALSE, 'Default inventory mapping account.'),
    (default_template_id, 'EX7000', 'Cost Of Goods Sold', 'Expenses', 'SYS-EXPENSE', FALSE, 'Default cost of goods sold account.'),
    (default_template_id, 'EX7010', 'Inventory Adjustment A/C', 'Expenses', 'SYS-EXPENSE', FALSE, 'Default inventory adjustment mapping account.'),
    (default_template_id, 'IN6000', 'Sales A/C', 'Income', 'SYS-INCOME', FALSE, 'Default sales mapping account.')
  ON CONFLICT (template_id, code) DO NOTHING;

  IF NOT EXISTS (
    SELECT 1
    FROM public.coa_template_accounts
    WHERE template_id = default_template_id
  ) THEN
    RAISE EXCEPTION
      'Could not seed the selected default COA template %.',
      default_template_id;
  END IF;

  FOR business_unit IN
    SELECT id, org_id
    FROM public.business_units
    ORDER BY id
  LOOP
    PERFORM public.finance_clone_default_coa_accounts(business_unit.id, business_unit.org_id);
    PERFORM public.finance_sync_legacy_coa_accounts(business_unit.org_id);
    PERFORM public.finance_provision_default_accounts(business_unit.org_id);
    PERFORM public.fn_create_default_account_mappings(business_unit.id);

    INSERT INTO public.account_mappings (
      account_mapping_id, account_type, account_id, business_unit_id
    )
    VALUES
      (44, 'Loading Cost', NULL, business_unit.id),
      (45, 'Market Cess', NULL, business_unit.id),
      (46, 'Bags & Sticks', NULL, business_unit.id),
      (47, 'Freight', NULL, business_unit.id)
    ON CONFLICT (business_unit_id, account_mapping_id) DO NOTHING;
  END LOOP;
END;
$$;
