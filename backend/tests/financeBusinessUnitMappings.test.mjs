import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { readFile } from 'node:fs/promises';

process.env.JWT_SECRET = 'finance-business-unit-mapping-test-secret';

const [{ pool }, { generateAuthToken }, finance, { provisionDefaultPurchaseChargeAccounts }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/finance/finance.service.ts'),
  import('../src/modules/finance/defaultPurchaseChargeMappings.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;
const organizationId = '00000000-0000-4000-8000-000000000001';
const businessUnitId = '00000000-0000-4000-8000-000000000002';
const accountId = '00000000-0000-4000-8000-000000000003';
const token = generateAuthToken({
  id: 'finance-owner',
  username: 'finance-owner',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId,
}).token;

function request(params = {}, body = {}) {
  return {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined,
    params,
    query: {},
    body,
  };
}

afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

function mockTransaction(handler) {
  const statements = [];
  pool.connect = async () => ({
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push({ text, values });
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(text)) return { rows: [], rowCount: 0 };
      return handler(text, values);
    },
    release() {},
  });
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected Finance query: ${text}`);
  };
  return statements;
}

test('mapping grid provisions defaults and returns per-Business-Unit mapping rows', async () => {
  const statements = mockTransaction((text) => {
    if (text.includes('SELECT org_id AS "organizationId"')) {
      return { rows: [{ organizationId }], rowCount: 1 };
    }
    if (text.includes('FROM public.business_units')) return { rows: [{ id: businessUnitId }], rowCount: 1 };
    if (text.includes('FROM public.coa_templates')) return { rows: [{ id: 'template-a' }], rowCount: 1 };
    if (text.includes('information_schema.columns')) return { rows: [{ data_type: 'integer' }], rowCount: 1 };
    if (text.includes('INSERT INTO public.coa_template_accounts')) return { rows: [], rowCount: 5 };
    if (text.includes('INSERT INTO public.chart_of_accounts')) return { rows: [], rowCount: 4 };
    if (text.includes('SELECT COUNT(DISTINCT code)::integer AS account_count')) {
      return { rows: [{ account_count: 4 }], rowCount: 1 };
    }
    if (text.includes('finance_clone_default_coa_accounts')) {
      return { rows: [{ cloned_account_count: 5 }], rowCount: 1 };
    }
    if (text.includes('finance_sync_legacy_coa_accounts')) return { rows: [], rowCount: 1 };
    if (text.includes('fn_create_default_account_mappings')) return { rows: [{ success: true }], rowCount: 1 };
    if (text.includes('INSERT INTO public.account_mappings')) return { rows: [], rowCount: 4 };
    if (text.includes('UPDATE public.account_mappings AS mapping')) return { rows: [], rowCount: 4 };
    if (text.includes('FROM public.account_mappings mapping')) {
      return {
        rows: [{
          account_mapping_id: '1',
          account_type: 'Cash Sales Revenue Account',
          account_code: 'IN6000',
          account_name: 'Sales A/C',
          account_id: accountId,
        }],
        rowCount: 1,
      };
    }
    throw new Error(`Unexpected Finance query: ${text}`);
  });

  const rows = await finance.listBusinessUnitAccountMappings(request({ businessUnitId: organizationId }));
  assert.equal(rows[0].account_type, 'Cash Sales Revenue Account');
  const templateProvision = statements.find(({ text }) => text.includes('INSERT INTO public.coa_template_accounts'));
  assert.ok(templateProvision);
  assert.deepEqual(templateProvision.values, ['template-a']);
  assert.match(templateProvision.text, /template_id, code, account_number, name_en/);
  assert.match(templateProvision.text, /'EX8205', 8205, 'Loading Cost A\/c'/);
  assert.match(templateProvision.text, /'EX8206', 8206, 'Market Cess A\/c'/);
  assert.match(templateProvision.text, /'EX8208', 8208, 'Bags & Sticks A\/c'/);
  assert.match(templateProvision.text, /'EX8207', 8207, 'Freight A\/c'/);
  const chartProvision = statements.find(({ text }) => text.includes('INSERT INTO public.chart_of_accounts'));
  const provisionedAccountsCheck = statements.find(({ text }) => text.includes('SELECT COUNT(DISTINCT code)::integer AS account_count'));
  assert.ok(chartProvision);
  assert.ok(provisionedAccountsCheck);
  assert.match(chartProvision.text, /parent\.code = 'EX8200'/);
  assert.match(chartProvision.text, /'EX8205', 'Loading Cost A\/c'/);
  assert.deepEqual(chartProvision.values, [organizationId, businessUnitId, 'template-a']);
  assert.deepEqual(provisionedAccountsCheck.values, [
    organizationId,
    businessUnitId,
    ['EX8205', 'EX8206', 'EX8207', 'EX8208'],
  ]);
  const clone = statements.find(({ text }) => text.includes('finance_clone_default_coa_accounts'));
  const sync = statements.find(({ text }) => text.includes('finance_sync_legacy_coa_accounts'));
  assert.ok(clone);
  assert.ok(sync);
  assert.deepEqual(clone.values, [businessUnitId, organizationId]);
  assert.deepEqual(sync.values, [organizationId]);
  const provision = statements.find(({ text }) => text.includes('fn_create_default_account_mappings'));
  assert.ok(provision);
  assert.deepEqual(provision.values, [businessUnitId]);
  const purchaseChargeProvision = statements.find(({ text }) => text.includes('INSERT INTO public.account_mappings'));
  assert.ok(purchaseChargeProvision);
  assert.deepEqual(purchaseChargeProvision.values, [businessUnitId]);
  assert.match(purchaseChargeProvision.text, /\(44, 'Loading Cost'\)/);
  assert.match(purchaseChargeProvision.text, /SELECT defaults\.account_mapping_id, defaults\.account_type, NULL, \$1/);
  const mappedCharges = statements.find(({ text }) => text.includes('UPDATE public.account_mappings AS mapping'));
  assert.ok(mappedCharges);
  assert.match(mappedCharges.text, /mapping\.account_id IS NULL/);
  assert.match(mappedCharges.text, /'EX8205'/);
  const mappingsQuery = statements.find(({ text }) => text.includes('FROM public.account_mappings mapping'));
  assert.ok(mappingsQuery);
  assert.ok(statements.indexOf(provision) < statements.indexOf(purchaseChargeProvision));
  assert.ok(statements.indexOf(purchaseChargeProvision) < statements.indexOf(mappingsQuery));
  assert.ok(statements.indexOf(templateProvision) < statements.indexOf(clone));
  assert.ok(statements.indexOf(clone) < statements.indexOf(sync));
  assert.ok(statements.indexOf(clone) < statements.indexOf(chartProvision));
  assert.ok(statements.indexOf(chartProvision) < statements.indexOf(provisionedAccountsCheck));
  assert.ok(statements.indexOf(provisionedAccountsCheck) < statements.indexOf(sync));
  assert.ok(statements.indexOf(sync) < statements.indexOf(provision));
  assert.ok(statements.indexOf(purchaseChargeProvision) < statements.indexOf(mappedCharges));
  assert.ok(statements.indexOf(mappedCharges) < statements.indexOf(mappingsQuery));
  assert.deepEqual(mappingsQuery.values, [businessUnitId, organizationId]);
  assert.ok(statements.some(({ text }) => text === 'COMMIT'));
});

test('provisions default accounts when the template schema has no account_number column', async () => {
  const statements = [];
  const client = {
    async query(sql) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push(text);
      if (text.includes('FROM public.coa_templates')) return { rows: [{ id: 'template-a' }] };
      if (text.includes('information_schema.columns')) return { rows: [] };
      if (text.includes('SELECT COUNT(DISTINCT code)::integer AS account_count')) return { rows: [{ account_count: 4 }] };
      if (text.includes('finance_clone_default_coa_accounts')) return { rows: [{ cloned_account_count: 5 }] };
      return { rows: [] };
    },
  };

  await provisionDefaultPurchaseChargeAccounts(client, businessUnitId, organizationId);

  const templateProvision = statements.find((text) => text.includes('INSERT INTO public.coa_template_accounts'));
  assert.match(templateProvision, /template_id, code, name_en/);
  assert.doesNotMatch(templateProvision, /template_id, code, account_number/);
});

test('repairs missing default accounts when the Chart of Accounts is loaded', async () => {
  const statements = mockTransaction((text) => {
    if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
    if (text.includes('FROM public.business_units')) return { rows: [{ id: businessUnitId }], rowCount: 1 };
    if (text.includes('FROM public.coa_templates')) return { rows: [{ id: 'template-a' }], rowCount: 1 };
    if (text.includes('information_schema.columns')) return { rows: [{ data_type: 'integer' }], rowCount: 1 };
    if (text.includes('INSERT INTO public.coa_template_accounts')) return { rows: [], rowCount: 5 };
    if (text.includes('finance_clone_default_coa_accounts')) return { rows: [{ cloned_account_count: 0 }], rowCount: 1 };
    if (text.includes('INSERT INTO public.chart_of_accounts')) return { rows: [], rowCount: 4 };
    if (text.includes('SELECT COUNT(DISTINCT code)::integer AS account_count')) {
      return { rows: [{ account_count: 4 }], rowCount: 1 };
    }
    if (text.includes('finance_sync_legacy_coa_accounts')) return { rows: [], rowCount: 1 };
    if (text.includes('fn_create_default_account_mappings')) return { rows: [{ success: true }], rowCount: 1 };
    if (text.includes('INSERT INTO public.account_mappings')) return { rows: [], rowCount: 4 };
    if (text.includes('UPDATE public.account_mappings AS mapping')) return { rows: [], rowCount: 4 };
    if (text.includes('FROM finance_accounts WHERE organization_id')) {
      return { rows: [{ id: accountId, code: 'EX8205', name: 'Loading Cost A/c' }], rowCount: 1 };
    }
    throw new Error(`Unexpected Finance query: ${text}`);
  });

  const accounts = await finance.listAccounts(request());

  assert.equal(accounts[0].code, 'EX8205');
  const directProvision = statements.find(({ text }) => text.includes('INSERT INTO public.chart_of_accounts'));
  const mappings = statements.find(({ text }) => text.includes('UPDATE public.account_mappings AS mapping'));
  const accountList = statements.find(({ text }) => text.includes('FROM finance_accounts WHERE organization_id'));
  assert.ok(directProvision);
  assert.ok(mappings);
  assert.ok(accountList);
  assert.ok(statements.indexOf(directProvision) < statements.indexOf(accountList));
  assert.ok(statements.indexOf(mappings) < statements.indexOf(accountList));
  assert.ok(statements.some(({ text }) => text === 'COMMIT'));
});

test('does not provision or return mappings for a Business Unit outside the organization', async () => {
  const statements = mockTransaction((text) => {
    if (text.includes('FROM public.business_units')) return { rows: [], rowCount: 0 };
    throw new Error(`Unexpected Finance query: ${text}`);
  });

  await assert.rejects(
    finance.listBusinessUnitAccountMappings(request({ businessUnitId })),
    (error) => error.statusCode === 404,
  );
  assert.equal(statements.some(({ text }) => text.includes('fn_create_default_account_mappings')), false);
  assert.ok(statements.some(({ text }) => text === 'ROLLBACK'));
});

test('lists active posting accounts from the selected Business Unit only', async () => {
  let listQuery;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM public.business_units')) return { rows: [{ id: businessUnitId }], rowCount: 1 };
    listQuery = { text, values };
    return { rows: [{ id: accountId, code: 'IN6000', name: 'Sales A/C', type: 'Income' }], rowCount: 1 };
  };

  const rows = await finance.listBusinessUnitMappingAccounts(request({ businessUnitId: organizationId }));
  assert.equal(rows[0].id, accountId);
  assert.match(listQuery.text, /account\.business_unit_id = \$1/);
  assert.match(listQuery.text, /COALESCE\(account\.is_group, FALSE\) = FALSE/);
  assert.deepEqual(listQuery.values, [businessUnitId, organizationId]);
});

test('updates a mapping only to an active posting account in the same Business Unit', async () => {
  const statements = mockTransaction((text) => {
    if (text.includes('FROM public.business_units')) return { rows: [{ id: businessUnitId }], rowCount: 1 };
    if (text.includes('FROM public.chart_of_accounts')) return { rows: [{ id: accountId }], rowCount: 1 };
    if (text.includes('UPDATE public.account_mappings')) {
      return { rows: [{ accountMappingId: '1', accountId }], rowCount: 1 };
    }
    throw new Error(`Unexpected Finance query: ${text}`);
  });

  const result = await finance.updateBusinessUnitAccountMapping(
    request({ businessUnitId: organizationId, mappingId: '1' }, { accountId }),
  );
  assert.equal(result.accountId, accountId);
  const accountValidation = statements.find(({ text }) => text.includes('FROM public.chart_of_accounts'));
  const mappingUpdate = statements.find(({ text }) => text.includes('UPDATE public.account_mappings'));
  assert.deepEqual(accountValidation.values, [accountId, businessUnitId, organizationId]);
  assert.deepEqual(mappingUpdate.values, [accountId, businessUnitId, 1]);
  assert.ok(statements.some(({ text }) => text === 'COMMIT'));
});

test('rejects invalid mapping identifiers before any database update', async () => {
  const statements = mockTransaction(() => {
    throw new Error('No database query expected');
  });

  await assert.rejects(
    finance.updateBusinessUnitAccountMapping(
      request({ businessUnitId, mappingId: '1|debit' }, { accountId }),
    ),
    (error) => error.statusCode === 400,
  );
  assert.equal(statements.length, 0);
});

test('installs and includes the Business Unit mapping schema and purchase charge defaults', async () => {
  const [
    migration,
    purchaseChargeMigration,
    nullDefaultMigration,
    financeDefaultsMigration,
    legacyCoaMigration,
    businessUnitIdentityMigration,
    defaultCoaSeedMigration,
    freshDeploy,
  ] = await Promise.all([
    readFile(new URL('../../db/migrate/49_business_unit_account_mappings.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/migrate/61_default_purchase_charge_account_mappings.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/migrate/62_null_default_purchase_charge_account_mappings.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/migrate/63_backfill_finance_default_account_mappings.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/migrate/64_install_legacy_coa_registration_schema.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/migrate/65_business_unit_registration_trigger_identity.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/migrate/66_seed_default_coa_template_accounts.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/deploy_fresh.sql', import.meta.url), 'utf8'),
  ]);

  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.account_mappings/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.fn_create_default_account_mappings/);
  assert.match(migration, /ON CONFLICT \(business_unit_id, account_mapping_id\) DO NOTHING/);
  assert.match(freshDeploy, /\\ir migrate\/49_business_unit_account_mappings\.sql/);
  assert.match(purchaseChargeMigration, /'Loading Cost'/);
  assert.match(purchaseChargeMigration, /'Market Cess'/);
  assert.match(purchaseChargeMigration, /'Bags & Sticks'/);
  assert.match(purchaseChargeMigration, /'Freight'/);
  assert.match(purchaseChargeMigration, /\(44, 'Loading Cost', NULL\)/);
  assert.match(purchaseChargeMigration, /\(45, 'Market Cess', NULL\)/);
  assert.match(purchaseChargeMigration, /\(46, 'Bags & Sticks', NULL\)/);
  assert.match(purchaseChargeMigration, /\(47, 'Freight', NULL\)/);
  assert.match(nullDefaultMigration, /\(44, 'Loading Cost', NULL\)/);
  assert.match(nullDefaultMigration, /SET account_id = NULL[\s\S]*SYS-PI-%/);
  assert.match(financeDefaultsMigration, /public\.finance_provision_default_accounts\(business_unit\.org_id\)/);
  assert.match(legacyCoaMigration, /CREATE TABLE IF NOT EXISTS public\.chart_of_accounts/);
  assert.match(legacyCoaMigration, /CREATE TABLE IF NOT EXISTS public\.coa_templates/);
  assert.match(legacyCoaMigration, /CREATE TABLE IF NOT EXISTS public\.coa_template_accounts/);
  assert.match(legacyCoaMigration, /public\.finance_clone_default_coa_accounts\(business_unit\.id, business_unit\.org_id\)/);
  assert.match(businessUnitIdentityMigration, /VALUES\s*\(\s*NEW\.id,\s*NEW\.organization_code,\s*NEW\.id,/);
  assert.doesNotMatch(businessUnitIdentityMigration, /gen_random_uuid\(\)/);
  assert.match(defaultCoaSeedMigration, /WHERE is_default = TRUE[\s\S]*ORDER BY created_at, id/);
  assert.match(defaultCoaSeedMigration, /'SYS-ASSET'/);
  assert.match(defaultCoaSeedMigration, /ON CONFLICT \(template_id, code\) DO NOTHING/);
  assert.match(defaultCoaSeedMigration, /finance_clone_default_coa_accounts\(business_unit\.id, business_unit\.org_id\)/);
  assert.match(freshDeploy, /\\ir migrate\/61_default_purchase_charge_account_mappings\.sql/);
  assert.match(freshDeploy, /\\ir migrate\/62_null_default_purchase_charge_account_mappings\.sql/);
  assert.match(freshDeploy, /\\ir migrate\/63_backfill_finance_default_account_mappings\.sql/);
  assert.match(freshDeploy, /\\ir migrate\/64_install_legacy_coa_registration_schema\.sql/);
  assert.match(freshDeploy, /\\ir migrate\/65_business_unit_registration_trigger_identity\.sql/);
  assert.match(freshDeploy, /\\ir migrate\/66_seed_default_coa_template_accounts\.sql/);
});

test('seeds purchase charge accounts into the default COA and links default mappings', async () => {
  const [migration, freshDeploy] = await Promise.all([
    readFile(new URL('../../db/migrate/74_default_purchase_charge_coa_accounts.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/deploy_fresh.sql', import.meta.url), 'utf8'),
  ]);

  assert.match(migration, /'EX8200', 'Stock Expenses', 'Expenses', 'SYS-EXPENSE', TRUE/);
  assert.match(migration, /'EX8205', 'Loading Cost A\/c', 'Expenses', 'EX8200', FALSE/);
  assert.match(migration, /'EX8206', 'Market Cess A\/c', 'Expenses', 'EX8200', FALSE/);
  assert.match(migration, /'EX8207', 'Freight A\/c', 'Expenses', 'EX8200', FALSE/);
  assert.match(migration, /'EX8208', 'Bags & Sticks A\/c', 'Expenses', 'EX8200', FALSE/);
  assert.match(migration, /template_id, code, account_number, name_en/);
  assert.match(migration, /'EX8205', 8205, 'Loading Cost A\/c'/);
  assert.match(migration, /\(44, 'Loading Cost', 'Loading Cost A\/c'\)/);
  assert.match(migration, /\(45, 'Market Cess', 'Market Cess A\/c'\)/);
  assert.match(migration, /\(46, 'Bags & Sticks', 'Bags & Sticks A\/c'\)/);
  assert.match(migration, /\(47, 'Freight', 'Freight A\/c'\)/);
  assert.match(migration, /ON CONFLICT \(business_unit_id, account_mapping_id\) DO UPDATE[\s\S]*current_mapping\.account_id IS NULL[\s\S]*EXCLUDED\.account_id IS NOT NULL/);
  assert.match(migration, /finance_clone_default_coa_accounts\(business_unit\.id, business_unit\.org_id\)/);
  assert.match(migration, /finance_sync_legacy_coa_accounts\(organization\.org_id\)/);
  assert.match(freshDeploy, /\\ir migrate\/74_default_purchase_charge_coa_accounts\.sql/);
});

test('removes system-generated Finance accounts and stops provisioning them', async () => {
  const [migration, freshDeploy, demoSeed, purchaseChargeProvisioner] = await Promise.all([
    readFile(new URL('../../db/migrate/81_remove_system_generated_finance_accounts.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/deploy_fresh.sql', import.meta.url), 'utf8'),
    readFile(new URL('../../db/seed_finance_demo.sql', import.meta.url), 'utf8'),
    readFile(new URL('../src/modules/finance/defaultPurchaseChargeMappings.ts', import.meta.url), 'utf8'),
  ]);

  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.finance_provision_default_accounts/);
  assert.doesNotMatch(migration, /INSERT INTO public\.finance_accounts/);
  assert.match(migration, /DELETE FROM public\.coa_template_accounts[\s\S]*code ILIKE 'SYS-%'/);
  assert.match(migration, /DELETE FROM public\.finance_account_mappings/);
  assert.match(migration, /finance_journal_lines/);
  assert.match(migration, /finance_budget_lines/);
  assert.match(migration, /UPDATE public\.chart_of_accounts[\s\S]*is_active = FALSE/);
  assert.match(freshDeploy, /\\ir migrate\/81_remove_system_generated_finance_accounts\.sql/);
  assert.doesNotMatch(demoSeed, /'SYS-/);
  assert.doesNotMatch(purchaseChargeProvisioner, /SYS-EXPENSE/);
});
