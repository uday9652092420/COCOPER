CREATE TABLE IF NOT EXISTS public.coa_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(160) NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.coa_templates
  ADD COLUMN IF NOT EXISTS name VARCHAR(160),
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.coa_template_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.coa_templates(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  name_ar VARCHAR(255),
  account_type VARCHAR(50) NOT NULL,
  parent_code VARCHAR(50),
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL DEFAULT '',
  level_no INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.coa_template_accounts
  ADD COLUMN IF NOT EXISTS template_id UUID,
  ADD COLUMN IF NOT EXISTS code VARCHAR(50),
  ADD COLUMN IF NOT EXISTS name_en VARCHAR(255),
  ADD COLUMN IF NOT EXISTS name_ar VARCHAR(255),
  ADD COLUMN IF NOT EXISTS account_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS parent_code VARCHAR(50),
  ADD COLUMN IF NOT EXISTS is_group BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS level_no INTEGER,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS coa_template_accounts_template_code_uidx
  ON public.coa_template_accounts (template_id, code);

CREATE TABLE IF NOT EXISTS public.chart_of_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  business_unit_id UUID REFERENCES public.business_units(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name_en VARCHAR(255) NOT NULL,
  name_ar VARCHAR(255),
  account_type VARCHAR(50) NOT NULL,
  parent_id UUID REFERENCES public.chart_of_accounts(id) ON DELETE RESTRICT,
  is_group BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  currency_code CHAR(3),
  normal_balance VARCHAR(10),
  coa_template_id UUID REFERENCES public.coa_templates(id) ON DELETE SET NULL,
  is_cloned_from_template BOOLEAN NOT NULL DEFAULT FALSE,
  is_manually_created BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL DEFAULT '',
  level_no INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, business_unit_id, code)
);

ALTER TABLE public.chart_of_accounts
  ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS business_unit_id UUID REFERENCES public.business_units(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS code VARCHAR(50),
  ADD COLUMN IF NOT EXISTS name_en VARCHAR(255),
  ADD COLUMN IF NOT EXISTS name_ar VARCHAR(255),
  ADD COLUMN IF NOT EXISTS account_type VARCHAR(50),
  ADD COLUMN IF NOT EXISTS parent_id UUID,
  ADD COLUMN IF NOT EXISTS is_group BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS currency_code CHAR(3),
  ADD COLUMN IF NOT EXISTS normal_balance VARCHAR(10),
  ADD COLUMN IF NOT EXISTS coa_template_id UUID,
  ADD COLUMN IF NOT EXISTS is_cloned_from_template BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_manually_created BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS level_no INTEGER,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS chart_of_accounts_org_bu_code_uidx
  ON public.chart_of_accounts (org_id, business_unit_id, code);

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
