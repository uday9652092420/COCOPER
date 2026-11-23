import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

const [{ pool }, purchaseInvoiceRepository] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/purchase-invoices/purchaseInvoice.repository.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;

afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

test('new purchase invoices default to pending until their outstanding balance is settled', async () => {
  let insertedInvoiceValues;
  let listQuery;

  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('ALTER TABLE purchase_invoices')) return { rows: [], rowCount: 0 };
    if (sql.includes('FROM purchase_invoices pi')) {
      listQuery = sql;
      return {
        rows: [{
          id: values[0],
          invoiceNo: 'PI-UNPAID',
          organizationId: 'org-a',
          supplierId: 'supplier-a',
          branchId: 'branch-a',
          grandTotal: '100.00',
          outstandingAmount: '100.00',
          supplierPaymentReceiptStatus: false,
          status: 'Draft',
          lines: [],
        }],
        rowCount: 1,
      };
    }
    throw new Error(`Unexpected purchase invoice query: ${sql}`);
  };

  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO purchase_invoices')) {
        insertedInvoiceValues = values;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('DELETE FROM item_stock_ledger')) return { rows: [], rowCount: 0 };
      throw new Error(`Unexpected purchase invoice transaction query: ${sql}`);
    },
    release() {},
  });

  const invoice = await purchaseInvoiceRepository.createPurchaseInvoiceRepo({
    id: 'pi-unpaid',
    invoiceNo: 'PI-UNPAID',
    organizationId: 'org-a',
    supplierId: 'supplier-a',
    branchId: 'branch-a',
    invoiceDate: '2026-11-21',
    grandTotal: 100,
    lines: [],
  });

  assert.equal(insertedInvoiceValues[17], false);
  assert.equal(invoice.supplierPaymentReceiptStatus, false);
  assert.match(listQuery, /COALESCE\(pi\.grand_total, 0\) > 0/);
  assert.match(listQuery, /COALESCE\(pi\.outstanding_amount, pi\.grand_total, 0\) <= 0/);
  assert.match(listQuery, /COALESCE\(pi\.supplier_payment_receipt_status, false\)/);
});

async function createInvoiceWithOrderStockSource(inventoryStockSource) {
  const queries = [];

  pool.query = async (query) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM purchase_invoices pi')) {
      return {
        rows: [{
          id: 'pi-stock',
          invoiceNo: 'PI-STOCK',
          organizationId: 'org-a',
          supplierId: 'supplier-a',
          branchId: 'branch-a',
          purchaseOrderId: 'po-a',
          lines: [],
        }],
        rowCount: 1,
      };
    }
    throw new Error(`Unexpected purchase invoice query: ${sql}`);
  };

  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      queries.push({ sql, values });
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('FROM purchase_orders') && sql.includes('inventory_stock_source')) {
        return { rows: [{ inventoryStockSource }], rowCount: 1 };
      }
      if (sql.includes('SELECT code FROM items')) {
        return { rows: [{ code: 'ITEM-A' }], rowCount: 1 };
      }
      if (sql.includes('SELECT branch_name AS "branchName" FROM branches')) {
        return { rows: [{ branchName: 'Branch A' }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO item_branch_stock')) return { rows: [], rowCount: 1 };
      if (sql.includes('UPDATE items SET branch_wise_stock')) return { rows: [], rowCount: 1 };
      if (sql.includes('SELECT item_id AS "itemId", base_cost AS "baseCost"')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO item_stock_ledger')) return { rows: [], rowCount: 1 };
      if (sql.includes('DELETE FROM item_stock_ledger')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO purchase_invoices')
        || sql.includes('INSERT INTO purchase_invoice_items')
        || sql.includes('UPDATE purchase_orders')) {
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected purchase invoice transaction query: ${sql}`);
    },
    release() {},
  });

  await purchaseInvoiceRepository.createPurchaseInvoiceRepo({
    id: 'pi-stock',
    invoiceNo: 'PI-STOCK',
    organizationId: 'org-a',
    supplierId: 'supplier-a',
    branchId: 'branch-a',
    invoiceDate: '2026-11-21',
    purchaseOrderId: 'po-a',
    grandTotal: 50,
    lines: [{ itemId: 'item-a', quantityTons: 3 }],
  });
  return queries;
}

test('saving an invoice adds linked purchase-order quantity to branch stock', async () => {
  const queries = await createInvoiceWithOrderStockSource('none');

  const stockInsert = queries.find(({ sql }) => sql.includes('INSERT INTO item_branch_stock'));
  assert.ok(stockInsert);
  assert.equal(stockInsert.values[6], 3);
  assert.ok(queries.some(({ sql, values }) =>
    sql.includes('SET inventory_stock_source = $1')
      && values[0] === 'purchase_invoice'
      && values[1] === 'po-a'
  ));
});

test('saving an invoice does not double-count stock already recorded by an existing purchase order', async () => {
  const queries = await createInvoiceWithOrderStockSource('purchase_order');

  assert.ok(!queries.some(({ sql }) => sql.includes('INSERT INTO item_branch_stock')));
  assert.ok(!queries.some(({ sql }) => sql.includes('UPDATE items SET branch_wise_stock')));
});
