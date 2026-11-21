import assert from 'node:assert/strict';
import test from 'node:test';

const [{ pool }, { getBagPurchaseRepo }, { getGunnyBagByIdRepo }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/bagpurchase/bagpurchase.repository.ts'),
  import('../src/modules/gunnybag/gunnybag.repository.ts'),
]);

const originalQuery = pool.query;

test.afterEach(() => {
  pool.query = originalQuery;
});

test('bag-purchase detail lookup always includes the organization', async () => {
  let captured;
  pool.query = async (query, params) => {
    captured = { sql: typeof query === 'string' ? query : query.text, params };
    return { rows: [] };
  };

  const purchase = await getBagPurchaseRepo('purchase-a', 'org-a');

  assert.equal(purchase, null);
  assert.match(captured.sql, /WHERE bp\.id = \$1 AND bp\.organization_id = \$2/);
  assert.deepEqual(captured.params, ['purchase-a', 'org-a']);
});

test('gunny-bag detail lookup always includes the organization', async () => {
  let captured;
  pool.query = async (query, params) => {
    captured = { sql: typeof query === 'string' ? query : query.text, params };
    return { rows: [] };
  };

  const bag = await getGunnyBagByIdRepo('bag-a', 'org-a');

  assert.equal(bag, null);
  assert.match(captured.sql, /WHERE gb\.id = \$1 AND gb\.organization_id = \$2/);
  assert.deepEqual(captured.params, ['bag-a', 'org-a']);
});
