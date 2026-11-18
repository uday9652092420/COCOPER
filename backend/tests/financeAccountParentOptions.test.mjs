import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

process.env.JWT_SECRET = 'finance-parent-options-test-secret';

const [{ pool }, { generateAuthToken }, {
  buildParentAccountOptionsQuery,
  validateParentAccountSelection,
}, finance] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/finance/finance.accountHierarchy.ts'),
  import('../src/modules/finance/finance.service.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;
const organizationId = '00000000-0000-4000-8000-000000000001';
const requestedBusinessUnitId = organizationId;
const databaseBusinessUnitId = '00000000-0000-4000-8000-000000000002';
const token = generateAuthToken({
  id: 'finance-owner',
  username: 'finance-owner',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId,
}).token;

function request(query = {}, body = {}) {
  return {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined,
    params: {},
    query,
    body,
  };
}

afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

const scope = { organizationId: 'org-1', accountType: 'Assets' };
const group = {
  id: 'group-1',
  ...scope,
  subType: 'Group',
  parentId: null,
  isActive: true,
};
const subGroup = {
  id: 'sub-group-1',
  ...scope,
  subType: 'Sub Group',
  parentId: group.id,
  isActive: true,
};
const nestedSubGroup = {
  id: 'nested-sub-group-1',
  ...scope,
  subType: 'Sub Group',
  parentId: subGroup.id,
  isActive: true,
};

test('active API parent queries filter by organization, type, hierarchy, and selected BU mirror', () => {
  assert.equal(buildParentAccountOptionsQuery('Group'), null);

  const subGroupQuery = buildParentAccountOptionsQuery('Sub Group');
  assert.match(subGroupQuery, /candidate\.organization_id = \$1/);
  assert.match(subGroupQuery, /candidate\.account_type = \$2/);
  assert.match(subGroupQuery, /candidate\.sub_type IN \('Group', 'Sub Group'\)/);
  assert.match(subGroupQuery, /WITH RECURSIVE parent_paths AS/);
  assert.match(subGroupQuery, /path\.node_sub_type = 'Group'/);
  assert.match(subGroupQuery, /candidate_legacy\.business_unit_id = \$3/);
  assert.match(subGroupQuery, /candidate_legacy\.is_active = TRUE/);
  assert.match(subGroupQuery, /candidate\.is_active = TRUE/);

  const accountQuery = buildParentAccountOptionsQuery('Account');
  assert.match(accountQuery, /candidate\.sub_type IN \('Sub Group'\)/);
  assert.match(accountQuery, /parent\.sub_type IN \('Group', 'Sub Group'\)/);
  assert.match(accountQuery, /parent_legacy\.business_unit_id = \$3/);
  assert.match(accountQuery, /parent_legacy\.is_active = TRUE/);
  assert.match(accountQuery, /candidate_legacy\.is_active = TRUE/);
});

test('Sub Groups accept active Groups or rooted Sub Groups of the same organization and type', () => {
  assert.equal(validateParentAccountSelection('Sub Group', scope, [group], group.id), null);
  assert.equal(
    validateParentAccountSelection('Sub Group', scope, [subGroup, group], subGroup.id),
    null,
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', scope, [subGroup], subGroup.id),
    'Parent account hierarchy must lead to a top-level Group',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', scope, [], null),
    'Sub Group accounts must have a Group or Sub Group parent',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', scope, [], 'stale-id'),
    'Selected parent account does not exist or is no longer available',
  );
});

test('Accounts accept active Sub Groups at any depth beneath a valid Group', () => {
  assert.equal(validateParentAccountSelection('Account', scope, [subGroup, group], subGroup.id), null);
  assert.equal(
    validateParentAccountSelection('Account', scope, [nestedSubGroup, subGroup, group], nestedSubGroup.id),
    null,
  );
  assert.equal(
    validateParentAccountSelection('Account', scope, [group], group.id),
    'Parent account must be a Sub Group',
  );
  assert.equal(
    validateParentAccountSelection('Account', scope, [subGroup, { ...group, isActive: false }], subGroup.id),
    'Parent account is inactive',
  );
});

test('Group creation disallows parents and validation rejects inactive or out-of-scope parents', () => {
  assert.equal(validateParentAccountSelection('Group', scope, [], null), null);
  assert.equal(
    validateParentAccountSelection('Group', scope, [], 'stale-id'),
    'Group accounts cannot have a parent account',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', scope, [{ ...group, isActive: false }], group.id),
    'Parent account is inactive',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', scope, [{ ...group, organizationId: 'org-2' }], group.id),
    'Parent account must belong to the same organization',
  );
  assert.equal(
    validateParentAccountSelection('Sub Group', scope, [{ ...group, accountType: 'Liabilities' }], group.id),
    'Parent account type (Liabilities) does not match selected type (Assets)',
  );
});

test('parent lookup resolves the organization Business Unit alias to its database ID', async () => {
  const calls = [];
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    calls.push({ text, values });
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM public.organizations organization')) {
      return { rows: [{ id: databaseBusinessUnitId }], rowCount: 1 };
    }
    if (text.includes('FROM finance_accounts candidate')) return { rows: [], rowCount: 0 };
    throw new Error(`Unexpected Finance query: ${text}`);
  };

  const result = await finance.listChartAccountParentOptions(request({
    businessUnitId: requestedBusinessUnitId,
    accountType: 'Assets',
    subType: 'Sub Group',
  }));

  assert.deepEqual(result, []);
  const parentQuery = calls.find(({ text }) => text.includes('FROM finance_accounts candidate'));
  assert.deepEqual(parentQuery.values, [organizationId, 'Assets', databaseBusinessUnitId]);
});

test('account creation mirrors to the resolved database Business Unit ID', async () => {
  let mirroredBusinessUnitId;
  const transaction = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (text.includes('FROM public.organizations organization')) {
        return { rows: [{ id: databaseBusinessUnitId }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_accounts')) {
        return {
          rows: [{
            id: '00000000-0000-4000-8000-000000000003',
            code: 'AS1000',
            name: 'Current Assets',
            accountType: 'Assets',
            subType: 'Group',
            parentId: null,
            isActive: true,
          }],
          rowCount: 1,
        };
      }
      if (text.includes('INSERT INTO public.chart_of_accounts')) {
        mirroredBusinessUnitId = values[1];
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected transaction query: ${text}`);
    },
    release() {},
  };
  pool.connect = async () => transaction;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected Finance query: ${text}`);
  };

  await finance.createChartAccount(request({}, {
    org_id: organizationId,
    business_unit_id: requestedBusinessUnitId,
    account_type: 'Assets',
    sub_account_type: 'Group',
    account_number: 1000,
    name_en: 'Current Assets',
    parent_id: null,
  }));

  assert.equal(mirroredBusinessUnitId, databaseBusinessUnitId);
});
