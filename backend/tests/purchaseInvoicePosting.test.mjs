import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

process.env.JWT_SECRET = 'purchase-invoice-posting-test-secret';

const [{ pool }, { generateAuthToken }, finance] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/finance/finance.service.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;
const organizationId = 'purchase-org';
const invoiceId = 'PINV-1';
const branchId = '00000000-0000-4000-8000-000000000001';
const token = generateAuthToken({
  id: 'purchase-invoice-owner',
  username: 'purchase-invoice-owner',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId,
}).token;

afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

function request() {
  return {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined,
    params: { id: invoiceId },
    query: {},
    body: {},
  };
}

function mockPurchaseInvoiceVoucher(status = 'Approved') {
  const seen = [];
  let insertedLines = 0;
  const invoice = {
    id: invoiceId,
    invoiceNo: 'PI-01',
    invoiceDate: '2026-03-01',
    grandTotal: '125.5000',
    status,
    supplierId: 'SUP-1',
    supplierName: 'Supplier One',
    supplierAccountId: null,
    branchId,
    branchName: 'Main Branch',
  };

  pool.connect = async () => ({
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      seen.push({ text, values });
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(text)) return { rows: [], rowCount: 0 };
      if (text.includes('FROM purchase_invoices pi')) return { rows: [invoice], rowCount: 1 };
      if (text.includes('FROM branches b')) return { rows: [{ id: branchId }], rowCount: 1 };
      if (text.includes('FROM finance_journals') && text.includes("source_type = 'purchase-invoice'")) {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('FROM finance_journal_lines line')) return { rows: [], rowCount: 0 };
      if (text.includes('FROM finance_periods')) return { rows: [], rowCount: 0 };
      if (text.includes('FROM finance_account_mappings mapping')) {
        return {
          rows: [{
            debitAccountId: 'purchase-account',
            debitAccountCode: 'INV',
            debitAccountName: 'Inventory',
            creditAccountId: 'payable-account',
            creditAccountCode: 'AP',
            creditAccountName: 'Accounts Payable',
          }],
          rowCount: 1,
        };
      }
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (text.includes('SELECT voucher_prefix FROM finance_settings')) {
        return { rows: [{ voucher_prefix: 'JV' }], rowCount: 1 };
      }
      if (text.includes('SELECT COALESCE(MAX(NULLIF(substring(voucher_number')) {
        return { rows: [{ next: 14 }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_journals')) {
        return { rows: [{ id: 'journal-1' }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_journal_lines')) {
        insertedLines += 1;
        return { rows: [], rowCount: 1 };
      }
      if (text.includes("UPDATE purchase_invoices SET status = 'Posted'")) {
        return { rows: [{ id: invoiceId }], rowCount: 1 };
      }
      throw new Error(`Unexpected purchase invoice finance query: ${text}`);
    },
    release() {},
  });

  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  };
  return { seen, get insertedLines() { return insertedLines; } };
}

test('previews a balanced purchase voucher using the next finance journal number', async () => {
  const mocked = mockPurchaseInvoiceVoucher();

  const voucher = await finance.getPurchaseInvoiceVoucher(request());

  assert.equal(voucher.voucherNumber, 'JV-000014');
  assert.equal(voucher.invoiceNo, 'PI-01');
  assert.equal(voucher.supplierName, 'Supplier One');
  assert.equal(voucher.description, 'Purchase Invoice through PI-01');
  assert.equal(voucher.debitTotal, voucher.creditTotal);
  assert.equal(voucher.lines[0].accountName, 'Inventory');
  assert.equal(voucher.canPost, true);
  assert.equal(mocked.insertedLines, 0);
  assert.ok(mocked.seen.some(({ text }) => (
    text.includes("inventory_mapping.transaction_type = 'Inventory Adjustments'")
    && text.includes('inventory_mapping.credit_account_id')
    && text.includes("mapping.transaction_type = 'Purchase'")
  )));
});

test('posting an approved invoice saves its posted finance journal and voucher lines', async () => {
  const mocked = mockPurchaseInvoiceVoucher();

  const voucher = await finance.postPurchaseInvoiceVoucher(request());

  assert.equal(voucher.id, 'journal-1');
  assert.equal(voucher.status, 'Posted');
  assert.equal(voucher.canPost, false);
  assert.equal(mocked.insertedLines, 2);
  assert.ok(mocked.seen.some(({ text }) => text.includes("source_type, source_id") && text.includes("'purchase-invoice'")));
  assert.ok(mocked.seen.some(({ text }) => text.includes("UPDATE purchase_invoices SET status = 'Posted'")));
  assert.ok(mocked.seen.some(({ text }) => text === 'COMMIT'));
});

test('posting a draft purchase invoice is rejected without saving a journal', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Draft');

  await assert.rejects(
    finance.postPurchaseInvoiceVoucher(request()),
    (error) => error.statusCode === 409,
  );

  assert.equal(mocked.insertedLines, 0);
  assert.ok(mocked.seen.some(({ text }) => text === 'ROLLBACK'));
  assert.equal(mocked.seen.some(({ text }) => text.includes('INSERT INTO finance_journals')), false);
});
