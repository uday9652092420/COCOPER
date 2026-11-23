import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

const [{ pool }, { createOrganizationRepository }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/register/register.repository.ts'),
]);

const originalConnect = pool.connect;

afterEach(() => {
  pool.connect = originalConnect;
});

test('organization registration adopts the trigger-created Business Unit before provisioning Finance', async () => {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push({ text, values });
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(text)) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT organization_code')) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('INSERT INTO organizations')) {
        return {
          rows: [{
            id: values[0],
            organization_code: values[1],
            organization_name: values[2],
          }],
          rowCount: 1,
        };
      }
      if (text.includes('UPDATE business_units')) {
        return { rows: [{ id: values[0] }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO organization_users')) {
        return { rows: [{ id: values[0], user_id: values[1] }], rowCount: 1 };
      }
      if (text.includes('FROM public.coa_templates')) return { rows: [{ id: 'template-a' }], rowCount: 1 };
      if (text.includes('information_schema.columns')) return { rows: [], rowCount: 0 };
      if (text.includes('INSERT INTO public.coa_template_accounts')) return { rows: [], rowCount: 5 };
      if (text.includes('INSERT INTO public.chart_of_accounts')) return { rows: [], rowCount: 4 };
      if (text.includes('SELECT COUNT(DISTINCT code)::integer AS account_count')) return { rows: [{ account_count: 4 }], rowCount: 1 };
      if (text.includes('finance_clone_default_coa_accounts')) {
        return { rows: [{ cloned_account_count: 12 }], rowCount: 1 };
      }
      if (text.includes('finance_sync_legacy_coa_accounts')) {
        return { rows: [{ finance_sync_legacy_coa_accounts: 12 }], rowCount: 1 };
      }
      if (text.includes('fn_create_default_account_mappings')) {
        return { rows: [{ fn_create_default_account_mappings: true }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO public.account_mappings')) {
        return { rows: [], rowCount: 4 };
      }
      if (text.includes('UPDATE public.account_mappings AS mapping')) {
        return { rows: [], rowCount: 4 };
      }
      if (
        text.includes('INSERT INTO business_units') ||
        text.includes('finance_provision_default_accounts') ||
        text.includes('INSERT INTO roles') ||
        text.includes('INSERT INTO role_permissions') ||
        text.includes('INSERT INTO user_permissions')
      ) {
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected registration query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => client;

  const payload = {
    organization_name: 'Example Organization',
    registration_no: null,
    contact_person_name: 'Owner',
    contact_no: '1234567890',
    email: 'owner@example.test',
    address_line1: 'Address',
    address_line2: null,
    street: 'Street',
    city: 'City',
    pincode: '123456',
    state: 'State',
    country: 'Country',
    username: 'owner@example.test',
    password: 'not-used-by-repository',
  };

  const result = await createOrganizationRepository(payload, 'password-hash');
  const organizationInsert = statements.find((entry) => entry.text.includes('INSERT INTO organizations'));
  const businessUnitUpdate = statements.find((entry) => entry.text.includes('UPDATE business_units'));
  const coaCloneCall = statements.find((entry) => entry.text.includes('finance_clone_default_coa_accounts'));
  const coaSyncCall = statements.find((entry) => entry.text.includes('finance_sync_legacy_coa_accounts'));
  const accountMappingsCall = statements.find((entry) => entry.text.includes('fn_create_default_account_mappings'));
  const purchaseChargeMappingsCall = statements.find((entry) => entry.text.includes('INSERT INTO public.account_mappings'));
  const financeDefaultsCall = statements.find((entry) => entry.text.includes('finance_provision_default_accounts'));
  const rolesInsert = statements.find((entry) => entry.text.includes('INSERT INTO roles'));

  assert.ok(organizationInsert);
  assert.ok(businessUnitUpdate);
  assert.ok(coaCloneCall);
  assert.ok(coaSyncCall);
  assert.ok(accountMappingsCall);
  assert.ok(purchaseChargeMappingsCall);
  assert.ok(financeDefaultsCall);
  assert.ok(rolesInsert);
  assert.ok(organizationInsert.values[0]);
  assert.deepEqual(businessUnitUpdate.values, [
    organizationInsert.values[0],
    payload.organization_name,
    organizationInsert.values[1],
  ]);
  assert.deepEqual(coaCloneCall.values, [organizationInsert.values[0], organizationInsert.values[0]]);
  assert.deepEqual(coaSyncCall.values, [organizationInsert.values[0]]);
  assert.deepEqual(accountMappingsCall.values, [organizationInsert.values[0]]);
  assert.deepEqual(purchaseChargeMappingsCall.values, [organizationInsert.values[0]]);
  assert.deepEqual(financeDefaultsCall.values, [organizationInsert.values[0]]);
  assert.ok(statements.indexOf(businessUnitUpdate) < statements.indexOf(coaCloneCall));
  assert.ok(statements.indexOf(coaCloneCall) < statements.indexOf(coaSyncCall));
  assert.ok(statements.indexOf(coaSyncCall) < statements.indexOf(accountMappingsCall));
  assert.ok(statements.indexOf(accountMappingsCall) < statements.indexOf(purchaseChargeMappingsCall));
  assert.ok(statements.indexOf(purchaseChargeMappingsCall) < statements.indexOf(financeDefaultsCall));
  assert.ok(statements.indexOf(financeDefaultsCall) < statements.indexOf(rolesInsert));
  assert.ok(statements.indexOf(businessUnitUpdate) < statements.indexOf(rolesInsert));
  assert.equal(statements.at(-1).text, 'COMMIT');
  assert.equal(result.organization.id, organizationInsert.values[0]);
});

test('organization registration rolls back when the compatibility mapping cannot be updated', async () => {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push(text);
      if (text === 'BEGIN' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT organization_code')) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('INSERT INTO organizations')) {
        return { rows: [{ id: values[0], organization_code: values[1] }], rowCount: 1 };
      }
      if (text.includes('UPDATE business_units')) {
        throw new Error('compatibility table is unavailable');
      }
      throw new Error(`Unexpected registration query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => client;

  await assert.rejects(
    createOrganizationRepository({
      organization_name: 'Example Organization',
      contact_no: '1234567890',
      email: 'owner@example.test',
    }, 'password-hash'),
    /compatibility table is unavailable/,
  );
  assert.ok(statements.includes('ROLLBACK'));
  assert.ok(!statements.includes('COMMIT'));
});

test('organization registration rolls back when Finance defaults cannot be provisioned', async () => {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push(text);
      if (text === 'BEGIN' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT organization_code')) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('INSERT INTO organizations')) {
        return { rows: [{ id: values[0], organization_code: values[1] }], rowCount: 1 };
      }
      if (text.includes('UPDATE business_units')) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('INSERT INTO business_units')) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes('FROM public.coa_templates')) return { rows: [{ id: 'template-a' }], rowCount: 1 };
      if (text.includes('information_schema.columns')) return { rows: [], rowCount: 0 };
      if (text.includes('INSERT INTO public.coa_template_accounts')) return { rows: [], rowCount: 5 };
      if (text.includes('INSERT INTO public.chart_of_accounts')) return { rows: [], rowCount: 4 };
      if (text.includes('SELECT COUNT(DISTINCT code)::integer AS account_count')) return { rows: [{ account_count: 4 }], rowCount: 1 };
      if (text.includes('finance_clone_default_coa_accounts')) {
        return { rows: [{ cloned_account_count: 12 }], rowCount: 1 };
      }
      if (text.includes('finance_sync_legacy_coa_accounts')) {
        return { rows: [{ finance_sync_legacy_coa_accounts: 12 }], rowCount: 1 };
      }
      if (text.includes('fn_create_default_account_mappings')) {
        return { rows: [{ fn_create_default_account_mappings: true }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO public.account_mappings')) {
        return { rows: [], rowCount: 4 };
      }
      if (text.includes('UPDATE public.account_mappings AS mapping')) {
        return { rows: [], rowCount: 4 };
      }
      if (text.includes('finance_provision_default_accounts')) {
        throw new Error('Finance defaults are not installed');
      }
      throw new Error(`Unexpected registration query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => client;

  await assert.rejects(
    createOrganizationRepository({
      organization_name: 'Example Organization',
      contact_no: '1234567890',
      email: 'owner@example.test',
    }, 'password-hash'),
    /Finance defaults are not installed/,
  );
  assert.ok(statements.some((statement) => statement.includes('INSERT INTO business_units')));
  assert.ok(statements.includes('ROLLBACK'));
  assert.ok(!statements.includes('COMMIT'));
});

test('organization registration rolls back when the COA template cannot be cloned', async () => {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push(text);
      if (text === 'BEGIN' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT organization_code')) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('INSERT INTO organizations')) {
        return { rows: [{ id: values[0], organization_code: values[1] }], rowCount: 1 };
      }
      if (text.includes('UPDATE business_units')) {
        return { rows: [{ id: values[0] }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO business_units')) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes('FROM public.coa_templates')) return { rows: [], rowCount: 0 };
      if (text.includes('finance_clone_default_coa_accounts')) {
        throw new Error('No default COA template is configured.');
      }
      throw new Error(`Unexpected registration query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => client;

  await assert.rejects(
    createOrganizationRepository({
      organization_name: 'Example Organization',
      contact_no: '1234567890',
      email: 'owner@example.test',
    }, 'password-hash'),
    /No default COA template is configured/,
  );
  assert.ok(statements.includes('ROLLBACK'));
  assert.ok(!statements.includes('COMMIT'));
});

test('organization registration rolls back when the COA clone reports success but clones no accounts', async () => {
  const statements = [];
  const client = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push(text);
      if (text === 'BEGIN' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('SELECT organization_code')) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('INSERT INTO organizations')) {
        return { rows: [{ id: values[0], organization_code: values[1] }], rowCount: 1 };
      }
      if (text.includes('UPDATE business_units')) {
        return { rows: [{ id: values[0] }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO business_units')) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes('FROM public.coa_templates')) return { rows: [{ id: 'template-a' }], rowCount: 1 };
      if (text.includes('information_schema.columns')) return { rows: [], rowCount: 0 };
      if (text.includes('INSERT INTO public.coa_template_accounts')) return { rows: [], rowCount: 5 };
      if (text.includes('INSERT INTO public.chart_of_accounts')) return { rows: [], rowCount: 4 };
      if (text.includes('SELECT COUNT(DISTINCT code)::integer AS account_count')) return { rows: [{ account_count: 4 }], rowCount: 1 };
      if (text.includes('finance_clone_default_coa_accounts')) {
        return { rows: [{ cloned_account_count: 0 }], rowCount: 1 };
      }
      if (text.includes('finance_sync_legacy_coa_accounts')) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected registration query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => client;

  await assert.rejects(
    createOrganizationRepository({
      organization_name: 'Example Organization',
      contact_no: '1234567890',
      email: 'owner@example.test',
    }, 'password-hash'),
    /COA template cloning failed/,
  );
  assert.ok(statements.includes('ROLLBACK'));
  assert.ok(!statements.includes('finance_sync_legacy_coa_accounts'));
  assert.ok(!statements.includes('COMMIT'));
});
