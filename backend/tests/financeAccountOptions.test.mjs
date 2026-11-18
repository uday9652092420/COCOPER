import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

const [{ pool }, { listFinanceAccountHierarchyOptionsRepo }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/finance/financeAccountOptions.repository.ts'),
]);

const originalQuery = pool.query;

afterEach(() => {
  pool.query = originalQuery;
});

test('account hierarchy options include only account nodes, not empty groups or subgroups', async () => {
  let executedQuery = '';
  let queryValues;
  pool.query = async (sql, values) => {
    executedQuery = typeof sql === 'string' ? sql : sql.text;
    queryValues = values;
    return { rows: [], rowCount: 0 };
  };

  const options = await listFinanceAccountHierarchyOptionsRepo(
    'organization-1',
    'Liabilities',
    ['accounts payable'],
  );

  assert.deepEqual(options, []);
  assert.match(executedQuery, /account\.sub_type = 'Account'/);
  assert.match(executedQuery, /AND account\.is_active = TRUE/);
  assert.deepEqual(queryValues, ['organization-1', 'Liabilities', ['%accounts payable%']]);
});

test('supplier payable account options retain the supplier assigned account', async () => {
  let executedQuery = '';
  pool.query = async (sql) => {
    executedQuery = typeof sql === 'string' ? sql : sql.text;
    return { rows: [], rowCount: 0 };
  };

  await listFinanceAccountHierarchyOptionsRepo(
    'organization-1',
    'Liabilities',
    ['accounts payable'],
    'suppliers',
  );

  assert.match(executedQuery, /FROM public\.suppliers assigned/);
  assert.match(executedQuery, /assigned\.account_id = account\.id/);
});

test('customer receivable account options retain the customer assigned account', async () => {
  let executedQuery = '';
  pool.query = async (sql) => {
    executedQuery = typeof sql === 'string' ? sql : sql.text;
    return { rows: [], rowCount: 0 };
  };

  await listFinanceAccountHierarchyOptionsRepo(
    'organization-1',
    'Assets',
    ['accounts receivable'],
    'customers',
  );

  assert.match(executedQuery, /FROM public\.customers assigned/);
  assert.match(executedQuery, /assigned\.account_receivable_id = account\.id/);
});
