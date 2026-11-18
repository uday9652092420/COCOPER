-- Backfill the legacy organization/business-unit chart into the organization-
-- scoped ledger used by VAT categories and finance transactions.
-- Duplicate account codes across business units are collapsed only when their
-- account identity and hierarchy agree. Conflicting data aborts for review.
DO $$
DECLARE
  invalid_rows BIGINT;
  conflicting_codes BIGINT;
  inserted_rows BIGINT := 0;
  inserted_in_pass BIGINT;
BEGIN
  IF to_regclass('public.chart_of_accounts') IS NULL THEN
    RAISE NOTICE 'Legacy chart_of_accounts table not found; no finance accounts to backfill.';
    RETURN;
  END IF;

  SELECT COUNT(*)
  INTO invalid_rows
  FROM public.chart_of_accounts coa
  WHERE NULLIF(BTRIM(coa.code), '') IS NULL
     OR LENGTH(BTRIM(coa.code)) > 40
     OR LENGTH(COALESCE(NULLIF(BTRIM(coa.name_en), ''), NULLIF(BTRIM(coa.name_ar), ''), BTRIM(coa.code))) > 160
     OR LOWER(BTRIM(coa.account_type)) NOT IN
        ('asset', 'assets', 'liability', 'liabilities', 'equity', 'revenue', 'income', 'expense', 'expenses')
     OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = coa.org_id)
     OR (
       coa.parent_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM public.chart_of_accounts parent
         WHERE parent.id = coa.parent_id AND parent.org_id = coa.org_id
       )
     );

  IF invalid_rows > 0 THEN
    RAISE EXCEPTION
      'Cannot backfill % legacy chart accounts: invalid code/name/type, missing organization, or cross-organization parent. Review the source accounts and retry.',
      invalid_rows;
  END IF;

  SELECT COUNT(*)
  INTO conflicting_codes
  FROM (
    SELECT coa.org_id, BTRIM(coa.code)
    FROM public.chart_of_accounts coa
    LEFT JOIN public.chart_of_accounts parent
      ON parent.id = coa.parent_id AND parent.org_id = coa.org_id
    GROUP BY coa.org_id, BTRIM(coa.code)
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
      END,
      parent.code,
      COALESCE(coa.is_group, FALSE),
      COALESCE(coa.is_active, TRUE)
    )) > 1
  ) conflicting;

  IF conflicting_codes > 0 THEN
    RAISE EXCEPTION
      'Cannot backfill legacy chart accounts: % organization/account-code groups have conflicting names, types, hierarchy, or status across business units. Review these groups before retrying.',
      conflicting_codes;
  END IF;

  CREATE TEMP TABLE finance_account_backfill_source ON COMMIT DROP AS
  WITH legacy_accounts AS (
    SELECT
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
      END AS account_type,
      parent.code AS parent_code,
      COALESCE(coa.is_group, FALSE) AS is_group,
      COALESCE(coa.is_active, TRUE) AS is_active,
      coa.business_unit_id
    FROM public.chart_of_accounts coa
    LEFT JOIN public.chart_of_accounts parent
      ON parent.id = coa.parent_id AND parent.org_id = coa.org_id
  ),
  canonical_accounts AS (
    SELECT DISTINCT ON (organization_id, code) *
    FROM legacy_accounts
    ORDER BY organization_id, code, business_unit_id NULLS FIRST, legacy_id
  )
  SELECT
    account.organization_id,
    account.code,
    account.name,
    account.account_type,
    CASE
      WHEN account.parent_code IS NULL AND (
        account.is_group OR EXISTS (
          SELECT 1
          FROM legacy_accounts child
          WHERE child.organization_id = account.organization_id
            AND child.parent_code = account.code
        )
      ) THEN 'Group'
      WHEN account.parent_code IS NOT NULL AND (
        account.is_group OR EXISTS (
          SELECT 1
          FROM legacy_accounts child
          WHERE child.organization_id = account.organization_id
            AND child.parent_code = account.code
        )
      ) THEN 'Sub Group'
      ELSE 'Account'
    END AS sub_type,
    account.parent_code,
    account.is_active
  FROM canonical_accounts account;

  LOOP
    INSERT INTO finance_accounts
      (organization_id, code, name, account_type, sub_type, parent_id, is_active)
    SELECT
      source.organization_id,
      source.code,
      source.name,
      source.account_type,
      source.sub_type,
      parent.id,
      source.is_active
    FROM finance_account_backfill_source source
    LEFT JOIN finance_accounts parent
      ON parent.organization_id = source.organization_id
     AND parent.code = source.parent_code
    WHERE source.parent_code IS NULL OR parent.id IS NOT NULL
    ON CONFLICT (organization_id, code) DO NOTHING;

    GET DIAGNOSTICS inserted_in_pass = ROW_COUNT;
    inserted_rows := inserted_rows + inserted_in_pass;
    EXIT WHEN inserted_in_pass = 0;
  END LOOP;

  SELECT COUNT(*)
  INTO invalid_rows
  FROM finance_account_backfill_source source
  WHERE NOT EXISTS (
    SELECT 1
    FROM finance_accounts account
    WHERE account.organization_id = source.organization_id
      AND account.code = source.code
  );

  IF invalid_rows > 0 THEN
    RAISE EXCEPTION
      'Cannot backfill % legacy chart accounts because their parent hierarchy is cyclic or unresolved. Review the source hierarchy and retry.',
      invalid_rows;
  END IF;

  RAISE NOTICE 'Backfilled % finance accounts from legacy chart_of_accounts.', inserted_rows;
END
$$;
