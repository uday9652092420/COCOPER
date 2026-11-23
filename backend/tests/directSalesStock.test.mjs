import assert from 'node:assert/strict';
import test from 'node:test';

const [{ pool }, { createDirectSale }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/direct-sales/directSale.repository.ts'),
]);

test('direct sale linked to a Sales Order skips stock checks and remains unapproved until posted', async (context) => {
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
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT base_cost AS "baseCost"')) {
        return { rows: [{ baseCost: 10 }], rowCount: 1 };
      }
      if (sql.includes('UPDATE items SET branch_wise_stock = branch_wise_stock -')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('UPDATE items SET branch_wise_stock')) {
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  });

  const sale = await createDirectSale({
    id: 'sale-1',
    directSaleNo: 'SSO-01',
    salesOrderNo: 'SO-01',
    organizationId: '00000000-0000-0000-0000-000000000001',
    branchId: '00000000-0000-0000-0000-000000000002',
    customerId: 'customer-1',
    invoiceDate: '03/11/2026',
    invoiceTotal: 20,
    applyLoadingChargesToCustomer: false,
    charges: { gunnyBags: 0, transportation: 0, loadingCharges: 5 },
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
    !queries.some(({ sql }) =>
      sql.includes('SELECT stock FROM item_branch_stock') ||
      sql.includes('UPDATE item_branch_stock SET stock = stock -')),
    'Sales Order-linked sales should not inspect or deduct selected-branch stock',
  );
  assert.ok(
    !queries.some(({ sql }) => sql.includes('UPDATE items SET branch_wise_stock = branch_wise_stock -')),
    'Sales Order-linked sales should not check or deduct organization-wide stock',
  );
  assert.ok(
    !queries.some(({ sql }) => sql.includes('INSERT INTO item_stock_ledger')),
    'Sales Order-linked sales should not create a selected-branch stock movement',
  );
  assert.ok(
    queries.some(({ sql }) => sql.includes('item_stock_posted')),
    'sale should record that stock was posted',
  );
  const saleInsert = queries.find(({ sql }) => sql.includes('INSERT INTO direct_sales'));
  assert.ok(saleInsert);
  assert.equal(saleInsert.values[11], false, 'loading charge application choice should be persisted');
  assert.equal(saleInsert.values[13], false, 'Sales Order-linked sales should not be marked as stock-posted');
  assert.ok(
    !queries.some(({ sql }) => sql.includes('INSERT INTO finance_journals')),
    'a journal should not be created before the sale is approved and posted',
  );
  assert.equal(sale.approved, false);
  assert.equal(sale.itemStockPosted, false);
});

test('direct sale rejects pieces when the separate piece balance is insufficient', async (context) => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;

  context.after(() => {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  });

  pool.query = async () => ({ rows: [], rowCount: 0 });
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;

      if (sql === 'SELECT invoice_no FROM direct_sales WHERE invoice_no LIKE $1') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT id, code FROM items')) {
        return { rows: [{ id: 'item-1', code: 'AI-01' }], rowCount: 1 };
      }
      if (sql.includes('SELECT pieces FROM item_branch_stock')) {
        return { rows: [{ pieces: 0 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  });

  await assert.rejects(
    createDirectSale({
      id: 'sale-piece-stock-1',
      directSaleNo: 'SSO-02',
      organizationId: '00000000-0000-0000-0000-000000000001',
      branchId: '00000000-0000-0000-0000-000000000002',
      customerId: 'customer-1',
      invoiceDate: '03/11/2026',
      invoiceTotal: 20,
      lines: [{
        itemId: 'item-1',
        quantity: 1,
        pieces: 2,
        actualQuantity: 1,
        salesPrice: 20,
        salesAmount: 20,
      }],
    }),
    /Insufficient piece stock for item AI-01: 0 available, 2 required.*Piece stock is separate from general stock/,
  );
});
