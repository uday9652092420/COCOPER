CREATE OR REPLACE FUNCTION public.fn_create_default_account_mappings(
  p_business_unit_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.business_units
    WHERE id = p_business_unit_id
  ) THEN
    RAISE EXCEPTION 'Business Unit % does not exist.', p_business_unit_id;
  END IF;

  IF to_regclass('public.chart_of_accounts') IS NULL THEN
    RAISE EXCEPTION
      'Cannot create Business Unit account mappings because public.chart_of_accounts is not installed.';
  END IF;

  INSERT INTO public.account_mappings AS current_mapping (
    account_mapping_id,
    account_type,
    account_id,
    business_unit_id
  )
  SELECT
    defaults.account_mapping_id,
    defaults.account_type,
    account.id,
    p_business_unit_id
  FROM (VALUES
    (1,  'Cash Sales Revenue Account', 'Sales A/C'),
    (2,  'Cost of Goods Sold(COGS)', 'Cost Of Goods Sold'),
    (3,  'Cash Sales Return', 'Sales A/C'),
    (4,  'Inventory Account', 'Inventory A/C'),
    (5,  'Inventory Adjustment', 'Inventory Adjustment A/C'),
    (7,  'Default Sales Account', 'Sales A/C'),
    (8,  'Default Sales Return', 'Sales A/C'),
    (9,  'Inventory Transfer(Transit)', 'Product Transfer'),
    (11, 'Cost Correction', 'Cost Correction'),
    (13, 'Discount Received Expense', 'Discount Received'),
    (14, 'Discount Given Expense', 'Discount Given'),
    (24, 'Retaind Earning', 'Retained Earning'),
    (30, 'Rounding Off Diffrence', 'Rounding Off Difference'),
    (43, 'Store Credit', NULL),
    (44, 'Loading Cost', 'Loading Cost A/c'),
    (45, 'Market Cess', 'Market Cess A/c'),
    (46, 'Bags & Sticks', 'Bags & Sticks A/c'),
    (47, 'Freight', 'Freight A/c')
  ) AS defaults(account_mapping_id, account_type, account_name)
  LEFT JOIN LATERAL (
    SELECT coa.id
    FROM public.chart_of_accounts coa
    WHERE coa.business_unit_id = p_business_unit_id
      AND defaults.account_name IS NOT NULL
      AND LOWER(BTRIM(coa.name_en)) = LOWER(defaults.account_name)
      AND COALESCE(coa.is_group, FALSE) = FALSE
      AND COALESCE(coa.is_active, TRUE) = TRUE
    ORDER BY coa.code
    LIMIT 1
  ) account ON TRUE
  ON CONFLICT (business_unit_id, account_mapping_id) DO UPDATE
  SET account_id = EXCLUDED.account_id
  WHERE current_mapping.account_mapping_id BETWEEN 44 AND 47
    AND current_mapping.account_id IS NULL
    AND EXCLUDED.account_id IS NOT NULL;

  RETURN TRUE;
END;
$function$;

DO $$
DECLARE
  default_template_id UUID;
  business_unit RECORD;
  organization RECORD;
BEGIN
  SELECT id
  INTO default_template_id
  FROM public.coa_templates
  WHERE is_default = TRUE
  ORDER BY created_at, id
  LIMIT 1;

  IF default_template_id IS NULL THEN
    RAISE EXCEPTION 'No default COA template is configured.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'coa_template_accounts'
      AND column_name = 'account_number'
  ) THEN
    INSERT INTO public.coa_template_accounts (
      template_id, code, account_number, name_en, account_type, parent_code, is_group, description
    )
    VALUES
      (default_template_id, 'EX8200', 8200, 'Stock Expenses', 'Expenses', 'SYS-EXPENSE', TRUE, 'Stock expense subgroup.'),
      (default_template_id, 'EX8205', 8205, 'Loading Cost A/c', 'Expenses', 'EX8200', FALSE, 'Loading cost account.'),
      (default_template_id, 'EX8206', 8206, 'Market Cess A/c', 'Expenses', 'EX8200', FALSE, 'Market cess account.'),
      (default_template_id, 'EX8207', 8207, 'Freight A/c', 'Expenses', 'EX8200', FALSE, 'Freight account.'),
      (default_template_id, 'EX8208', 8208, 'Bags & Sticks A/c', 'Expenses', 'EX8200', FALSE, 'Bags and sticks account.')
    ON CONFLICT (template_id, code) DO NOTHING;
  ELSE
    INSERT INTO public.coa_template_accounts (
      template_id, code, name_en, account_type, parent_code, is_group, description
    )
    VALUES
      (default_template_id, 'EX8200', 'Stock Expenses', 'Expenses', 'SYS-EXPENSE', TRUE, 'Stock expense subgroup.'),
      (default_template_id, 'EX8205', 'Loading Cost A/c', 'Expenses', 'EX8200', FALSE, 'Loading cost account.'),
      (default_template_id, 'EX8206', 'Market Cess A/c', 'Expenses', 'EX8200', FALSE, 'Market cess account.'),
      (default_template_id, 'EX8207', 'Freight A/c', 'Expenses', 'EX8200', FALSE, 'Freight account.'),
      (default_template_id, 'EX8208', 'Bags & Sticks A/c', 'Expenses', 'EX8200', FALSE, 'Bags and sticks account.')
    ON CONFLICT (template_id, code) DO NOTHING;
  END IF;

  FOR business_unit IN
    SELECT id, org_id
    FROM public.business_units
    ORDER BY org_id, id
  LOOP
    PERFORM public.finance_clone_default_coa_accounts(business_unit.id, business_unit.org_id);
    PERFORM public.fn_create_default_account_mappings(business_unit.id);
  END LOOP;

  FOR organization IN
    SELECT DISTINCT org_id
    FROM public.business_units
    ORDER BY org_id
  LOOP
    PERFORM public.finance_sync_legacy_coa_accounts(organization.org_id);
  END LOOP;
END;
$$;
