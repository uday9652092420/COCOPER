import type { PoolClient } from 'pg';

export async function provisionDefaultPurchaseChargeAccounts(
  client: PoolClient,
  businessUnitId: string,
  organizationId: string,
): Promise<number> {
  const { rows: templates } = await client.query(
    `SELECT id
     FROM public.coa_templates
     WHERE is_default = TRUE
     ORDER BY created_at, id
     LIMIT 1`,
  );
  const templateId = templates[0]?.id;
  if (!templateId) throw new Error('No default COA template is configured.');

  const { rows: accountNumberColumns } = await client.query(
    `SELECT data_type
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'coa_template_accounts'
       AND column_name = 'account_number'`,
  );
  const accountNumberType: unknown = accountNumberColumns[0]?.data_type;
  const hasAccountNumber = typeof accountNumberType === 'string';
  let accountNumberCast = '';
  if (hasAccountNumber) {
    if (['smallint', 'integer', 'bigint', 'numeric', 'decimal', 'real', 'double precision'].includes(accountNumberType)) {
      accountNumberCast = '::numeric';
    } else if (['character varying', 'character', 'text'].includes(accountNumberType)) {
      accountNumberCast = '::text';
    } else {
      throw new Error(`Unsupported coa_template_accounts.account_number type: ${accountNumberType}`);
    }
  }
  const accountNumberColumn = hasAccountNumber ? ', account_number' : '';
  const accountNumberValue = hasAccountNumber
    ? `, defaults.account_number${accountNumberCast}`
    : '';

  await client.query(
    `INSERT INTO public.coa_template_accounts (
       template_id, code${accountNumberColumn}, name_en, account_type, parent_code, is_group, description
     )
     SELECT
       $1, defaults.code${accountNumberValue}, defaults.name_en, defaults.account_type,
       defaults.parent_code, defaults.is_group, defaults.description
     FROM (VALUES
       ('EX8200', 8200, 'Stock Expenses', 'Expenses', 'SYS-EXPENSE', TRUE, 'Stock expense subgroup.'),
       ('EX8205', 8205, 'Loading Cost A/c', 'Expenses', 'EX8200', FALSE, 'Loading cost account.'),
       ('EX8206', 8206, 'Market Cess A/c', 'Expenses', 'EX8200', FALSE, 'Market cess account.'),
       ('EX8207', 8207, 'Freight A/c', 'Expenses', 'EX8200', FALSE, 'Freight account.'),
       ('EX8208', 8208, 'Bags & Sticks A/c', 'Expenses', 'EX8200', FALSE, 'Bags and sticks account.')
     ) AS defaults(code, account_number, name_en, account_type, parent_code, is_group, description)
     ON CONFLICT (template_id, code) DO NOTHING`,
    [templateId],
  );

  const { rows: cloned } = await client.query(
    'SELECT public.finance_clone_default_coa_accounts($1::uuid, $2::uuid) AS cloned_account_count',
    [businessUnitId, organizationId],
  );
  await client.query(
    `INSERT INTO public.chart_of_accounts (
       org_id, business_unit_id, code, name_en, account_type, parent_id, is_group,
       is_active, coa_template_id, is_cloned_from_template, is_manually_created,
       description, level_no
     )
     SELECT
       $1, $2, defaults.code, defaults.name_en, 'Expenses', parent.id, FALSE,
       TRUE, $3, TRUE, FALSE, defaults.description, COALESCE(parent.level_no, 1) + 1
     FROM (VALUES
       ('EX8205', 'Loading Cost A/c', 'Loading cost account.'),
       ('EX8206', 'Market Cess A/c', 'Market cess account.'),
       ('EX8207', 'Freight A/c', 'Freight account.'),
       ('EX8208', 'Bags & Sticks A/c', 'Bags and sticks account.')
     ) AS defaults(code, name_en, description)
     JOIN public.chart_of_accounts parent
       ON parent.org_id = $1
      AND parent.business_unit_id = $2
      AND parent.code = 'EX8200'
      AND parent.is_group = TRUE
     ON CONFLICT (org_id, business_unit_id, code) DO NOTHING`,
    [organizationId, businessUnitId, templateId],
  );
  const { rows: provisionedAccounts } = await client.query(
    `SELECT COUNT(DISTINCT code)::integer AS account_count
     FROM public.chart_of_accounts
     WHERE org_id = $1
       AND business_unit_id = $2
       AND code = ANY($3::text[])`,
    [organizationId, businessUnitId, ['EX8205', 'EX8206', 'EX8207', 'EX8208']],
  );
  if (Number(provisionedAccounts[0]?.account_count) !== 4) {
    throw new Error('Could not provision all default purchase charge accounts for the Business Unit.');
  }
  await client.query(
    'SELECT public.finance_sync_legacy_coa_accounts($1::uuid)',
    [organizationId],
  );
  return Number(cloned[0]?.cloned_account_count ?? 0);
}

export async function provisionPurchaseChargeAccountMappings(
  client: PoolClient,
  businessUnitId: string,
): Promise<void> {
  await client.query(
    `INSERT INTO public.account_mappings (
       account_mapping_id,
       account_type,
       account_id,
       business_unit_id
     )
     SELECT defaults.account_mapping_id, defaults.account_type, NULL, $1
     FROM (VALUES
       (44, 'Loading Cost'),
       (45, 'Market Cess'),
       (46, 'Bags & Sticks'),
       (47, 'Freight')
     ) AS defaults(account_mapping_id, account_type)
     ON CONFLICT (business_unit_id, account_mapping_id) DO NOTHING`,
    [businessUnitId],
  );
  await client.query(
    `UPDATE public.account_mappings AS mapping
     SET account_id = account.id
     FROM (VALUES
       (44, 'EX8205'),
       (45, 'EX8206'),
       (46, 'EX8208'),
       (47, 'EX8207')
     ) AS defaults(account_mapping_id, account_code)
     JOIN public.chart_of_accounts AS account
       ON account.business_unit_id = $1
      AND account.code = defaults.account_code
      AND account.is_group = FALSE
      AND account.is_active = TRUE
     WHERE mapping.business_unit_id = $1
       AND mapping.account_mapping_id = defaults.account_mapping_id
       AND mapping.account_id IS NULL`,
    [businessUnitId],
  );
}
