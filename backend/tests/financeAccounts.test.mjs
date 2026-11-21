import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

process.env.JWT_SECRET = 'finance-account-test-secret';

const [{ pool }, { generateAuthToken }, finance] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/finance/finance.service.ts'),
]);
const { isDefaultFinanceChartAccount } = await import('../../src/utils/financeAccounts.ts');

const originalQuery = pool.query;
const originalConnect = pool.connect;
const organizationId = '00000000-0000-4000-8000-000000000001';
const accountId = '00000000-0000-4000-8000-000000000002';
const parentId = '00000000-0000-4000-8000-000000000003';
const groupId = '00000000-0000-4000-8000-000000000004';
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

test('hides seeded Finance defaults from Chart of Accounts without hiding regular accounts', () => {
  assert.equal(isDefaultFinanceChartAccount('SYS-ASSET', 'Default Assets'), true);
  assert.equal(isDefaultFinanceChartAccount('EX7010', 'Default inventory adjustment mapping account.'), true);
  assert.equal(isDefaultFinanceChartAccount('EX7000', 'Direct Expenses'), false);
  assert.equal(isDefaultFinanceChartAccount('EX7010', 'Inventory Adjustments'), false);
});

function mockTransaction(queryHandler) {
  const statements = [];
  const tx = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push(text);
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      return queryHandler(text, values);
    },
    release() {},
  };
  pool.connect = async () => tx;
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected finance query: ${text}`);
  };
  return statements;
}

test('updates a scoped account with validated parent and account fields', async () => {
  const statements = mockTransaction((text, values) => {
    if (text.includes('SELECT id, code, account_type AS "accountType"') && text.includes('FOR UPDATE')) {
      return { rows: [{ id: accountId, code: 'AS1010', accountType: 'Assets', subType: 'Account', parentId: null }], rowCount: 1 };
    }
    if (text.includes('SELECT EXISTS') && text.includes('public.chart_of_accounts')) {
      return { rows: [{ is_cloned: false }], rowCount: 1 };
    }
    if (text.includes('SELECT id, code, organization_id AS "organizationId"')) {
      return values[0] === parentId
        ? { rows: [{ id: parentId, code: 'AS1010-G', organizationId, accountType: 'Assets', subType: 'Sub Group', parentId: groupId, isActive: true }], rowCount: 1 }
        : { rows: [{ id: groupId, code: 'AS1000', organizationId, accountType: 'Assets', subType: 'Group', parentId: null, isActive: true }], rowCount: 1 };
    }
    if (text.includes('has_incompatible_children')) {
      return { rows: [{ has_incompatible_children: false }], rowCount: 1 };
    }
    if (text.includes('WITH RECURSIVE parent_chain')) {
      return { rows: [{ creates_cycle: false }], rowCount: 1 };
    }
    if (text.includes('UPDATE finance_accounts')) {
      return {
        rows: [{
          id: accountId,
          code: 'AS1011',
          name: 'Cash Account Updated',
          accountType: 'Assets',
          subType: 'Account',
          parentId,
          description: 'Updated account',
          isActive: true,
        }],
        rowCount: 1,
      };
    }
    if (text.includes('UPDATE public.chart_of_accounts legacy')) {
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`Unexpected finance query: ${text}`);
  });

  const result = await finance.updateAccount(request(
    { id: accountId },
    {
      organizationId,
      code: 'AS1011',
      name: 'Cash Account Updated',
      accountType: 'Assets',
      subType: 'Account',
      parentId,
      description: 'Updated account',
      isActive: true,
    },
  ));

  assert.equal(result.code, 'AS1011');
  assert.equal(result.name, 'Cash Account Updated');
  assert.ok(statements.includes('COMMIT'));
  assert.equal(statements.includes('ROLLBACK'), false);
});

test('rejects an account hierarchy cycle without applying an update', async () => {
  const statements = mockTransaction((text, values) => {
    if (text.includes('SELECT id, code, account_type AS "accountType"') && text.includes('FOR UPDATE')) {
      return { rows: [{ id: accountId, code: 'AS1010', accountType: 'Assets', subType: 'Account', parentId: null }], rowCount: 1 };
    }
    if (text.includes('SELECT EXISTS') && text.includes('public.chart_of_accounts')) {
      return { rows: [{ is_cloned: false }], rowCount: 1 };
    }
    if (text.includes('has_incompatible_children')) {
      return { rows: [{ has_incompatible_children: false }], rowCount: 1 };
    }
    if (text.includes('SELECT id, code, organization_id AS "organizationId"')) {
      return values[0] === parentId
        ? { rows: [{ id: parentId, code: 'AS1010-G', organizationId, accountType: 'Assets', subType: 'Sub Group', parentId: groupId, isActive: true }], rowCount: 1 }
        : { rows: [{ id: groupId, code: 'AS1000', organizationId, accountType: 'Assets', subType: 'Group', parentId: null, isActive: true }], rowCount: 1 };
    }
    if (text.includes('WITH RECURSIVE parent_chain')) {
      return { rows: [{ creates_cycle: true }], rowCount: 1 };
    }
    throw new Error(`Unexpected finance query: ${text}`);
  });

  await assert.rejects(
    finance.updateAccount(request(
      { id: accountId },
      {
        code: 'AS1010',
        name: 'Cash',
        accountType: 'Assets',
        subType: 'Account',
        parentId,
      },
    )),
    (error) => error.statusCode === 400 && /circular/i.test(error.message),
  );
  assert.ok(statements.includes('ROLLBACK'));
  assert.equal(statements.some((text) => text.includes('UPDATE finance_accounts')), false);
});

test('deletes an unreferenced custom account within the organization', async () => {
  const statements = mockTransaction((text) => {
    if (text.includes('SELECT id, code FROM finance_accounts')) {
      return { rows: [{ id: accountId, code: 'AS1010' }], rowCount: 1 };
    }
    if (text.includes('SELECT EXISTS') && text.includes('public.chart_of_accounts')) {
      return { rows: [{ is_cloned: false }], rowCount: 1 };
    }
    if (text.includes('DELETE FROM public.chart_of_accounts')) {
      return { rows: [], rowCount: 1 };
    }
    if (text.includes('DELETE FROM finance_accounts')) {
      return { rows: [{ id: accountId }], rowCount: 1 };
    }
    throw new Error(`Unexpected finance query: ${text}`);
  });

  const result = await finance.deleteAccount(request({ id: accountId }, { organizationId }));
  assert.deepEqual(result, { id: accountId });
  assert.ok(statements.includes('COMMIT'));
});

test('prevents deleting template accounts', async () => {
  const statements = mockTransaction((text) => {
    if (text.includes('SELECT id, code FROM finance_accounts')) {
      return { rows: [{ id: accountId, code: 'AS1000' }], rowCount: 1 };
    }
    if (text.includes('SELECT EXISTS') && text.includes('public.chart_of_accounts')) {
      return { rows: [{ is_cloned: true }], rowCount: 1 };
    }
    throw new Error(`Unexpected finance query: ${text}`);
  });

  await assert.rejects(
    finance.deleteAccount(request({ id: accountId }, { organizationId })),
    (error) => error.statusCode === 409 && error.code === 'TEMPLATE_ACCOUNT',
  );
  assert.ok(statements.includes('ROLLBACK'));
  assert.equal(statements.some((text) => text.includes('DELETE FROM finance_accounts')), false);
});

test('returns a conflict when financial records still reference the account', async () => {
  const statements = mockTransaction((text) => {
    if (text.includes('SELECT id, code FROM finance_accounts')) {
      return { rows: [{ id: accountId, code: 'AS1010' }], rowCount: 1 };
    }
    if (text.includes('SELECT EXISTS') && text.includes('public.chart_of_accounts')) {
      return { rows: [{ is_cloned: false }], rowCount: 1 };
    }
    if (text.includes('DELETE FROM public.chart_of_accounts')) {
      return { rows: [], rowCount: 1 };
    }
    if (text.includes('DELETE FROM finance_accounts')) {
      throw Object.assign(new Error('foreign key violation'), { code: '23503' });
    }
    throw new Error(`Unexpected finance query: ${text}`);
  });

  await assert.rejects(
    finance.deleteAccount(request({ id: accountId }, { organizationId })),
    (error) => error.statusCode === 409 && error.code === 'ACCOUNT_IN_USE',
  );
  assert.ok(statements.includes('ROLLBACK'));
});
