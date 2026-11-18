ALTER TABLE public.finance_accounts
  DROP CONSTRAINT IF EXISTS finance_accounts_account_type_check;

ALTER TABLE public.finance_accounts
  ADD CONSTRAINT finance_accounts_account_type_check
  CHECK (account_type IN ('Assets', 'Liabilities', 'Equity', 'Income', 'Expenses', 'Other Accounts'));

CREATE OR REPLACE FUNCTION public.finance_clone_default_coa_accounts(
  p_business_unit_id UUID,
  p_organization_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_template_id UUID;
  template_count INTEGER;
  inserted_count INTEGER := 0;
  inserted_in_pass INTEGER;
  missing_count INTEGER;
  duplicate_codes INTEGER;
BEGIN
  IF to_regclass('public.coa_templates') IS NULL
     OR to_regclass('public.coa_template_accounts') IS NULL
     OR to_regclass('public.chart_of_accounts') IS NULL THEN
    RAISE EXCEPTION
      'COA cloning requires public.coa_templates, public.coa_template_accounts and public.chart_of_accounts.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.business_units bu
    WHERE bu.id = p_business_unit_id
      AND bu.org_id = p_organization_id
  ) THEN
    RAISE EXCEPTION
      'Business Unit % does not belong to Organization %.',
      p_business_unit_id,
      p_organization_id;
  END IF;

  SELECT t.id
  INTO v_template_id
  FROM public.coa_templates t
  WHERE t.is_default = TRUE
  ORDER BY t.created_at, t.id
  LIMIT 1;

  IF v_template_id IS NULL THEN
    RAISE EXCEPTION 'No default COA template is configured.';
  END IF;

  SELECT COUNT(*)::INTEGER
  INTO template_count
  FROM public.coa_template_accounts a
  WHERE a.template_id = v_template_id;

  IF template_count = 0 THEN
    RAISE EXCEPTION 'The default COA template contains no accounts.';
  END IF;

  SELECT COUNT(*)::INTEGER
  INTO duplicate_codes
  FROM (
    SELECT BTRIM(a.code)
    FROM public.coa_template_accounts a
    WHERE a.template_id = v_template_id
    GROUP BY BTRIM(a.code)
    HAVING NULLIF(BTRIM(a.code), '') IS NULL OR COUNT(*) > 1
  ) duplicates;

  IF duplicate_codes > 0 THEN
    RAISE EXCEPTION 'The default COA template contains % blank or duplicate account codes.', duplicate_codes;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.coa_template_accounts a
    WHERE a.template_id = v_template_id
      AND (
        NULLIF(BTRIM(a.code), '') IS NULL
        OR LOWER(BTRIM(a.account_type)) NOT IN
          ('asset', 'assets', 'liability', 'liabilities', 'equity', 'revenue', 'income', 'expense', 'expenses', 'other accounts')
        OR (
          NULLIF(BTRIM(a.parent_code), '') IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM public.coa_template_accounts parent
            WHERE parent.template_id = v_template_id
              AND BTRIM(parent.code) = BTRIM(a.parent_code)
          )
        )
      )
  ) THEN
    RAISE EXCEPTION 'The default COA template contains an invalid account type or unresolved parent account.';
  END IF;

  LOOP
    INSERT INTO public.chart_of_accounts (
      org_id,
      business_unit_id,
      code,
      name_en,
      name_ar,
      account_type,
      parent_id,
      is_group,
      is_active,
      coa_template_id,
      is_cloned_from_template,
      is_manually_created,
      description,
      level_no,
      created_at,
      updated_at
    )
    SELECT
      p_organization_id,
      p_business_unit_id,
      BTRIM(template_account.code),
      template_account.name_en,
      template_account.name_ar,
      CASE LOWER(BTRIM(template_account.account_type))
        WHEN 'asset' THEN 'Assets'
        WHEN 'assets' THEN 'Assets'
        WHEN 'liability' THEN 'Liabilities'
        WHEN 'liabilities' THEN 'Liabilities'
        WHEN 'equity' THEN 'Equity'
        WHEN 'revenue' THEN 'Income'
        WHEN 'income' THEN 'Income'
        WHEN 'expense' THEN 'Expenses'
        WHEN 'expenses' THEN 'Expenses'
        WHEN 'other accounts' THEN 'Other Accounts'
      END,
      parent.id,
      COALESCE(template_account.is_group, FALSE),
      TRUE,
      v_template_id,
      TRUE,
      FALSE,
      COALESCE(template_account.description, ''),
      CASE
        WHEN NULLIF(BTRIM(template_account.parent_code), '') IS NULL THEN 1
        ELSE COALESCE(parent.level_no, 1) + 1
      END,
      CURRENT_TIMESTAMP,
      CURRENT_TIMESTAMP
    FROM public.coa_template_accounts template_account
    LEFT JOIN public.chart_of_accounts parent
      ON parent.org_id = p_organization_id
     AND parent.business_unit_id = p_business_unit_id
     AND parent.code = BTRIM(template_account.parent_code)
    WHERE template_account.template_id = v_template_id
      AND (
        NULLIF(BTRIM(template_account.parent_code), '') IS NULL
        OR parent.id IS NOT NULL
      )
    ON CONFLICT DO NOTHING;

    GET DIAGNOSTICS inserted_in_pass = ROW_COUNT;
    inserted_count := inserted_count + inserted_in_pass;
    EXIT WHEN inserted_in_pass = 0;
  END LOOP;

  SELECT COUNT(*)::INTEGER
  INTO missing_count
  FROM public.coa_template_accounts template_account
  WHERE template_account.template_id = v_template_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.chart_of_accounts cloned
      WHERE cloned.org_id = p_organization_id
        AND cloned.business_unit_id = p_business_unit_id
        AND cloned.code = BTRIM(template_account.code)
  );

  IF missing_count > 0 THEN
    RAISE EXCEPTION
      'COA cloning left % template accounts unresolved for Business Unit %.',
      missing_count,
      p_business_unit_id;
  END IF;

  RETURN inserted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.finance_sync_legacy_coa_accounts(p_organization_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  invalid_rows BIGINT;
  conflicting_codes BIGINT;
  inserted_rows INTEGER := 0;
  inserted_in_pass INTEGER;
BEGIN
  IF to_regclass('public.chart_of_accounts') IS NULL THEN
    RETURN 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.business_units bu
    WHERE bu.org_id = p_organization_id
  ) THEN
    RAISE EXCEPTION
      'Cannot sync legacy COA accounts: Business Unit mapping is missing for Organization %.',
      p_organization_id;
  END IF;

  SELECT COUNT(*)
  INTO invalid_rows
  FROM public.chart_of_accounts coa
  WHERE coa.org_id = p_organization_id
    AND (
      NULLIF(BTRIM(coa.code), '') IS NULL
      OR LENGTH(BTRIM(coa.code)) > 40
      OR LENGTH(COALESCE(NULLIF(BTRIM(coa.name_en), ''), NULLIF(BTRIM(coa.name_ar), ''), BTRIM(coa.code))) > 160
      OR LOWER(BTRIM(coa.account_type)) NOT IN
        ('asset', 'assets', 'liability', 'liabilities', 'equity', 'revenue', 'income', 'expense', 'expenses', 'other accounts')
      OR (
        coa.parent_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM public.chart_of_accounts parent
          WHERE parent.id = coa.parent_id
            AND parent.org_id = p_organization_id
        )
      )
    );

  IF invalid_rows > 0 THEN
    RAISE EXCEPTION
      'Cannot sync % legacy COA accounts for Organization %: invalid code/name/type or missing same-organization parent.',
      invalid_rows,
      p_organization_id;
  END IF;

  SELECT COUNT(*)
  INTO conflicting_codes
  FROM (
    SELECT BTRIM(coa.code)
    FROM public.chart_of_accounts coa
    LEFT JOIN public.chart_of_accounts parent
      ON parent.id = coa.parent_id
     AND parent.org_id = p_organization_id
    WHERE coa.org_id = p_organization_id
    GROUP BY BTRIM(coa.code)
    HAVING COUNT(DISTINCT JSONB_BUILD_ARRAY(
      LOWER(BTRIM(COALESCE(NULLIF(coa.name_en, ''), NULLIF(coa.name_ar, ''), coa.code))),
      CASE LOWER(BTRIM(coa.account_type))
        WHEN 'asset' THEN 'Assets'
        WHEN 'assets' THEN 'Assets'
        WHEN 'liability' THEN 'Liabilities'
        WHEN 'liabilities' THEN 'Liabilities'
        WHEN 'equity' THEN 'Equity'
        WHEN 'revenue' THEN 'Income'
        WHEN 'income' THEN 'Income'
        WHEN 'expense' THEN 'Expenses'
        WHEN 'expenses' THEN 'Expenses'
        WHEN 'other accounts' THEN 'Other Accounts'
      END,
      parent.code,
      COALESCE(coa.is_group, FALSE),
      COALESCE(coa.is_active, TRUE)
    )) > 1
  ) conflicting;

  IF conflicting_codes > 0 THEN
    RAISE EXCEPTION
      'Cannot sync legacy COA accounts for Organization %: % account codes conflict across Business Units.',
      p_organization_id,
      conflicting_codes;
  END IF;

  LOOP
    WITH legacy_accounts AS (
      SELECT DISTINCT ON (coa.org_id, BTRIM(coa.code))
        coa.id AS legacy_id,
        coa.org_id AS organization_id,
        BTRIM(coa.code) AS code,
        LEFT(COALESCE(NULLIF(BTRIM(coa.name_en), ''), NULLIF(BTRIM(coa.name_ar), ''), BTRIM(coa.code)), 160) AS name,
        CASE LOWER(BTRIM(coa.account_type))
          WHEN 'asset' THEN 'Assets'
          WHEN 'assets' THEN 'Assets'
          WHEN 'liability' THEN 'Liabilities'
          WHEN 'liabilities' THEN 'Liabilities'
          WHEN 'equity' THEN 'Equity'
          WHEN 'revenue' THEN 'Income'
          WHEN 'income' THEN 'Income'
          WHEN 'expense' THEN 'Expenses'
          WHEN 'expenses' THEN 'Expenses'
          WHEN 'other accounts' THEN 'Other Accounts'
        END AS account_type,
        parent.code AS parent_code,
        COALESCE(coa.is_group, FALSE) AS is_group,
        COALESCE(coa.is_active, TRUE) AS is_active,
        coa.business_unit_id
      FROM public.chart_of_accounts coa
      LEFT JOIN public.chart_of_accounts parent
        ON parent.id = coa.parent_id
       AND parent.org_id = p_organization_id
      WHERE coa.org_id = p_organization_id
      ORDER BY coa.org_id, BTRIM(coa.code), coa.business_unit_id NULLS FIRST, coa.id
    ),
    canonical_accounts AS (
      SELECT DISTINCT ON (organization_id, code) *
      FROM legacy_accounts
      ORDER BY organization_id, code, business_unit_id NULLS FIRST, legacy_id
    ),
    source_accounts AS (
      SELECT
        account.organization_id,
        account.code,
        account.name,
        account.account_type,
        CASE
          WHEN account.parent_code IS NULL AND (
            account.is_group OR EXISTS (
              SELECT 1 FROM legacy_accounts child
              WHERE child.organization_id = account.organization_id
                AND child.parent_code = account.code
            )
          ) THEN 'Group'
          WHEN account.parent_code IS NOT NULL AND (
            account.is_group OR EXISTS (
              SELECT 1 FROM legacy_accounts child
              WHERE child.organization_id = account.organization_id
                AND child.parent_code = account.code
            )
          ) THEN 'Sub Group'
          ELSE 'Account'
        END AS sub_type,
        account.parent_code,
        account.is_active
      FROM canonical_accounts account
    )
    INSERT INTO public.finance_accounts
      (organization_id, code, name, account_type, sub_type, parent_id, is_active)
    SELECT
      source.organization_id,
      source.code,
      source.name,
      source.account_type,
      source.sub_type,
      parent.id,
      source.is_active
    FROM source_accounts source
    LEFT JOIN public.finance_accounts parent
      ON parent.organization_id = source.organization_id
     AND parent.code = source.parent_code
    WHERE source.parent_code IS NULL OR parent.id IS NOT NULL
    ON CONFLICT (organization_id, code) DO NOTHING;

    GET DIAGNOSTICS inserted_in_pass = ROW_COUNT;
    inserted_rows := inserted_rows + inserted_in_pass;
    EXIT WHEN inserted_in_pass = 0;
  END LOOP;

  WITH legacy_codes AS (
    SELECT DISTINCT BTRIM(coa.code) AS code
    FROM public.chart_of_accounts coa
    WHERE coa.org_id = p_organization_id
  )
  SELECT COUNT(*)
  INTO invalid_rows
  FROM legacy_codes source
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.finance_accounts account
    WHERE account.organization_id = p_organization_id
      AND account.code = source.code
  );

  IF invalid_rows > 0 THEN
    RAISE EXCEPTION
      'Cannot sync % legacy COA accounts for Organization %: their parent hierarchy is cyclic or unresolved.',
      invalid_rows,
      p_organization_id;
  END IF;

  RETURN inserted_rows;
END;
$$;
