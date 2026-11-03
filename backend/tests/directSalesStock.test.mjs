import assert from 'node:assert/strict';
import test from 'node:test';

const [{ pool }, { createDirectSale }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/direct-sales/directSale.repository.ts'),
]);

test('direct sale linked to a Sales Order deducts item stock', async (context) => {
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

      if (sql === 'SELECT invoice_no FROM direct_sales WHERE invoice_no LIKE $1') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT id, code FROM items')) {
        return { rows: [{ id: 'item-1', code: 'ITEM-1' }], rowCount: 1 };
      }
      if (sql.includes('SELECT stock FROM item_branch_stock')) {
        return { rows: [{ stock: 50 }], rowCount: 1 };
      }
      if (sql.includes('SELECT base_cost AS "baseCost"')) {
        return { rows: [{ baseCost: 10 }], rowCount: 1 };
      }
      if (sql.includes('UPDATE items SET branch_wise_stock')) {
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  });

  await createDirectSale({
    id: 'sale-1',
    directSaleNo: 'SSO-01',
    salesOrderNo: 'SO-01',
    organizationId: '00000000-0000-0000-0000-000000000001',
    branchId: '00000000-0000-0000-0000-000000000002',
    customerId: 'customer-1',
    invoiceDate: '03/11/2026',
    invoiceTotal: 20,
    lines: [{
      itemId: 'item-1',
      quantity: 2,
      discount: 0,
      actualQuantity: 2,
      salesPrice: 10,
      salesAmount: 20,
    }],
  });

  assert.ok(
    queries.some(({ sql, values }) =>
      sql.includes('UPDATE item_branch_stock SET stock = stock -') && values[0] === 2),
    'branch stock should be reduced by the quantity sold',
  );
  assert.ok(
    queries.some(({ sql, values }) =>
      sql.includes('UPDATE items SET branch_wise_stock = branch_wise_stock -') && values[0] === 2),
    'item total stock should be reduced by the quantity sold',
  );
  assert.ok(
    queries.some(({ sql }) => sql.includes('item_stock_posted')),
    'sale should record that stock was posted',
  );
});
