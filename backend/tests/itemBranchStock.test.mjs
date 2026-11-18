import assert from 'node:assert/strict';
import test from 'node:test';

const [{ pool }, { replaceItemBranchStockRepo }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/item/item.repository.ts'),
]);

test('item branch stock accepts explicit opening pieces and base cost', async (context) => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const queries = [];

  context.after(() => {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  });

  pool.query = async () => ({ rows: [], rowCount: 0 });
  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      queries.push({ sql, values });
      return { rows: [], rowCount: 0 };
    },
    release() {},
  });

  await replaceItemBranchStockRepo('item-1', 'org-1', 'AI-01', [{
    branch_id: 'branch-1',
    branch_name: 'Manikonda',
    stock: 10000,
    pieces: 12,
    base_cost: 4.25,
  }]);

  const upsert = queries.find(({ sql }) => sql.includes('INSERT INTO item_branch_stock'));
  assert.ok(upsert);
  assert.equal(upsert.values[6], 10000);
  assert.equal(upsert.values[7], 12);
  assert.equal(upsert.values[8], 4.25);
  assert.match(upsert.sql, /pieces = COALESCE\(\$8, item_branch_stock\.pieces\)/);
  assert.match(upsert.sql, /base_cost = COALESCE\(\$9, item_branch_stock\.base_cost\)/);
});
