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
  assert.match(listQuery, /CASE WHEN COALESCE\(pi\.supplier_payment_receipt_status, false\) THEN 0 ELSE pi\.grand_total END/);
  assert.match(listQuery, /pi\.outstanding_amount IS NULL OR pi\.outstanding_amount <= 0/);
  assert.match(listQuery, /GREATEST\(/);
  assert.match(listQuery, /COALESCE\(pi\.supplier_payment_receipt_status, false\)/);
});

async function createInvoiceWithoutApplyingStock() {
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
    lines: [{ itemId: 'item-a', quantityTons: 3, pieces: 6, purchaseAmount: 60 }],
  });
  return queries;
}

test('saving a purchase invoice leaves quantity, piece, and ledger stock unchanged until posting', async () => {
  const queries = await createInvoiceWithoutApplyingStock();

  assert.ok(queries.some(({ sql }) => sql.includes('inventory_stock_applied')));
  assert.ok(queries.some(({ sql }) => sql.includes('UPDATE purchase_orders SET purchase_order_invoice_status')));
  assert.ok(!queries.some(({ sql }) => sql.includes('INSERT INTO item_branch_stock')));
  assert.ok(!queries.some(({ sql }) => sql.includes('UPDATE items SET branch_wise_stock')));
  assert.ok(!queries.some(({ sql }) => sql.includes('item_stock_ledger')));
  assert.ok(!queries.some(({ sql }) => sql.includes('SET inventory_stock_source = $1')));
});

test('editing an unposted invoice does not change stock', async () => {
  const queries = [];
  const currentInvoice = {
    id: 'pi-draft',
    invoiceNo: 'PI-DRAFT',
    organizationId: 'org-a',
    supplierId: 'supplier-a',
    branchId: 'branch-a',
    purchaseOrderId: null,
    status: 'Draft',
    lines: [{ itemId: 'item-a', quantityTons: 2, pieces: 4, purchaseAmount: 40 }],
  };
  pool.query = async (query) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM purchase_invoices pi')) return { rows: [currentInvoice], rowCount: 1 };
    throw new Error(`Unexpected purchase invoice query: ${sql}`);
  };
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;
      queries.push(sql);
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT organization_id AS "organizationId"')) {
        return {
          rows: [{
            organizationId: 'org-a',
            branchId: 'branch-a',
            purchaseOrderId: null,
            invoiceNo: 'PI-DRAFT',
            invoiceDate: '2026-11-21',
            status: 'Draft',
            inventoryStockApplied: false,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM purchase_invoice_items')) {
        return {
          rows: [{ itemId: 'item-a', quantity: 2, pieces: 4, purchaseAmount: 40 }],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE purchase_invoices SET')) return { rows: [], rowCount: 1 };
      if (sql.includes('SELECT id FROM purchase_invoices')) return { rows: [{ id: 'pi-draft' }], rowCount: 1 };
      if (sql.includes('DELETE FROM purchase_invoice_items')
        || sql.includes('INSERT INTO purchase_invoice_items')) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected purchase invoice transaction query: ${sql}`);
    },
    release() {},
  });

  await purchaseInvoiceRepository.updatePurchaseInvoiceRepo(
    'pi-draft',
    { lines: [{ itemId: 'item-a', quantityTons: 3, pieces: 5, purchaseAmount: 50 }] },
    'org-a'
  );

  assert.ok(!queries.some((sql) => sql.includes('item_branch_stock')));
  assert.ok(!queries.some((sql) => sql.includes('branch_wise_stock')));
  assert.ok(!queries.some((sql) => sql.includes('item_stock_ledger')));
});
