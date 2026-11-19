CREATE OR REPLACE FUNCTION public.fn_create_default_account_mappings(
  p_business_unit_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
AS $$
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

  INSERT INTO public.account_mappings (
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
    (44, 'Loading Cost', NULL),
    (45, 'Market Cess', NULL),
    (46, 'Bags & Sticks', NULL),
    (47, 'Freight', NULL)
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
  ON CONFLICT (business_unit_id, account_mapping_id) DO NOTHING;

  RETURN TRUE;
END;
$$;

DO $$
DECLARE
  business_unit RECORD;
BEGIN
  IF to_regclass('public.chart_of_accounts') IS NOT NULL THEN
    UPDATE public.account_mappings mapping
    SET account_id = NULL
    FROM public.chart_of_accounts account
    WHERE account.id = mapping.account_id
      AND mapping.account_mapping_id BETWEEN 44 AND 47
      AND account.code LIKE 'SYS-PI-%';

    FOR business_unit IN
      SELECT id FROM public.business_units ORDER BY id
    LOOP
      PERFORM public.fn_create_default_account_mappings(business_unit.id);
    END LOOP;
  END IF;
END;
$$;
