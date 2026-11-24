import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

process.env.JWT_SECRET = 'direct-sale-voucher-test-secret';

const [{ pool }, { generateAuthToken }, finance] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/finance/finance.service.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;
const organizationId = '00000000-0000-4000-8000-000000000001';
const branchId = '00000000-0000-4000-8000-000000000002';
const token = generateAuthToken({
  id: 'direct-sale-owner',
  username: 'direct-sale-owner',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId,
}).token;

const source = {
  id: 'DS-100',
  directSaleNo: 'MDS-01',
  invoiceDate: '2026-11-17',
  totalAmount: '120.00',
  loadingCharges: '10.00',
  applyLoadingChargesToCustomer: false,
  approved: true,
  customerId: 'customer-1',
  customerName: 'Customer One',
  branchId,
  branchName: 'Main Branch',
};
const defaultSource = { ...source };

function request() {
  return {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined,
    params: { id: source.id },
    query: {},
    body: {},
  };
}

function mockTransaction(queryHandler) {
  const statements = [];
  pool.connect = async () => ({
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      statements.push(text);
      if (text === 'BEGIN' || text === 'COMMIT' || text === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      return queryHandler(text, values);
    },
    release() {},
  });
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected direct-sale voucher query: ${text}`);
  };
  return statements;
}

function previewQueries(text, values) {
  if (text.includes('FROM direct_sales ds')) return { rows: [source], rowCount: 1 };
  if (text.includes('FROM direct_sales sale') && text.includes('direct_sale_items item')) {
    return { rows: [{ cost: '25.00' }], rowCount: 1 };
  }
  if (text.includes('FROM branches b')) return { rows: [{ id: branchId }], rowCount: 1 };
  if (text.includes('FROM finance_journals') && text.includes("source_type = 'direct-sale'")) {
    return { rows: [], rowCount: 0 };
  }
  if (text.includes('FROM finance_periods')) return { rows: [], rowCount: 0 };
  if (text.includes('FROM customers customer')) {
    return {
      rows: [{
        debitAccountId: 'receivable-account',
        debitAccountCode: 'AS-100',
        debitAccountName: 'Customer Receivable',
      }],
      rowCount: 1,
    };
  }
  if (text.includes('FROM public.business_units')) {
    return { rows: [{ id: 'business-unit-1' }], rowCount: 1 };
  }
  if (text.includes('FROM public.account_mappings mapping')) {
    return {
      rows: [
        { mappingId: 7, accountId: 'sales-account', accountCode: 'IN-100', accountName: 'Sales Revenue' },
        { mappingId: 2, accountId: 'cogs-account', accountCode: 'EX-100', accountName: 'Cost of Goods Sold' },
        { mappingId: 4, accountId: 'inventory-account', accountCode: 'AS-200', accountName: 'Inventory' },
        { mappingId: 44, accountId: 'loading-account', accountCode: 'EX-200', accountName: 'Loading Cost' },
      ],
      rowCount: 4,
    };
  }
  if (text.includes('FROM finance_settings')) return { rows: [{ voucher_prefix: 'JV' }], rowCount: 1 };
  if (text.includes('FROM finance_journals')) return { rows: [{ next: 8 }], rowCount: 1 };
  throw new Error(`Unexpected direct-sale voucher transaction query: ${text} ${JSON.stringify(values)}`);
}

afterEach(() => {
  Object.assign(source, defaultSource);
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

test('previews loading cost, sales, COGS, inventory, and customer voucher lines', async () => {
  const statements = mockTransaction(previewQueries);
  const voucher = await finance.getDirectSaleVoucher(request());

  assert.equal(voucher.voucherNumber, 'JV-000008');
  assert.equal(voucher.directSaleNo, source.directSaleNo);
  assert.equal(voucher.branchName, source.branchName);
  assert.deepEqual(voucher.lines.map(({ accountId, debit, credit }) => ({
    accountId,
    debit: Number(debit),
    credit: Number(credit),
  })), [
    { accountId: 'receivable-account', debit: 120, credit: 0 },
    { accountId: 'loading-account', debit: 10, credit: 0 },
    { accountId: 'cogs-account', debit: 25, credit: 0 },
    { accountId: 'sales-account', debit: 0, credit: 130 },
    { accountId: 'inventory-account', debit: 0, credit: 25 },
  ]);
  assert.equal(voucher.debitTotal, voucher.creditTotal);
  assert.equal(voucher.debitTotal, '155.0000');
  assert.ok(statements.some((sql) => sql.includes('pg_advisory_xact_lock')));
});

test('applied loading charges are included in the customer and sales accounts', async () => {
  Object.assign(source, { totalAmount: '130.00', applyLoadingChargesToCustomer: true });
  mockTransaction(previewQueries);

  const voucher = await finance.getDirectSaleVoucher(request());

  assert.equal(voucher.lines.find(({ accountId }) => accountId === 'receivable-account')?.debit, '130.0000');
  assert.equal(voucher.lines.find(({ accountId }) => accountId === 'sales-account')?.credit, '130.0000');
  assert.equal(voucher.lines.some(({ accountId }) => accountId === 'loading-account'), false);
  assert.equal(voucher.lines.find(({ accountId }) => accountId === 'cogs-account')?.debit, '25.0000');
  assert.equal(voucher.lines.find(({ accountId }) => accountId === 'inventory-account')?.credit, '25.0000');
  assert.equal(voucher.debitTotal, '155.0000');
  assert.equal(voucher.creditTotal, '155.0000');
});

test('posts the voucher once and returns the saved voucher on a repeat request', async () => {
  const inserted = mockTransaction((text, values) => {
    if (text.includes('INSERT INTO finance_journals')) {
      assert.equal(values[7], source.id);
      return { rows: [{ id: values[0] }], rowCount: 1 };
    }
    if (text.includes('INSERT INTO finance_journal_lines')) return { rows: [], rowCount: 1 };
    return previewQueries(text, values);
  });

  const postedVoucher = await finance.postDirectSaleVoucher(request());
  assert.equal(postedVoucher.status, 'Posted');
  assert.equal(postedVoucher.canPost, false);
  assert.equal(postedVoucher.lines.length, 5);
  assert.equal(postedVoucher.lines.find(({ accountId }) => accountId === 'cogs-account')?.debit, '25.0000');
  assert.equal(postedVoucher.lines.find(({ accountId }) => accountId === 'inventory-account')?.credit, '25.0000');
  assert.equal(postedVoucher.debitTotal, '155.0000');
  assert.equal(postedVoucher.creditTotal, '155.0000');
  assert.equal(inserted.filter((sql) => sql.includes('INSERT INTO finance_journal_lines')).length, 5);

  const duplicate = mockTransaction((text) => {
    if (text.includes('FROM direct_sales ds')) return { rows: [source], rowCount: 1 };
    if (text.includes('FROM branches b')) return { rows: [{ id: branchId }], rowCount: 1 };
    if (text.includes('FROM finance_journals') && text.includes("source_type = 'direct-sale'")) {
      return {
        rows: [{
          id: postedVoucher.id,
          voucherNumber: postedVoucher.voucherNumber,
          date: postedVoucher.date,
          reference: postedVoucher.reference,
          description: postedVoucher.description,
          status: 'Posted',
        }],
        rowCount: 1,
      };
    }
    if (text.includes('FROM finance_journal_lines line')) {
      return {
        rows: postedVoucher.lines
          .filter((line) => Number(line.debit) > 0 || Number(line.credit) > 0)
          .map((line) => ({
            ...line,
            costCenter: null,
          })),
        rowCount: 5,
      };
    }
    if (text.includes('FROM public.business_units') || text.includes('FROM public.account_mappings mapping')) {
      return previewQueries(text);
    }
    throw new Error(`Unexpected duplicate-post query: ${text}`);
  });

  const repeatedVoucher = await finance.postDirectSaleVoucher(request());
  assert.equal(repeatedVoucher.id, postedVoucher.id);
  assert.equal(repeatedVoucher.status, 'Posted');
  assert.equal(repeatedVoucher.lines.length, 5);
  assert.equal(repeatedVoucher.lines.find(({ accountId }) => accountId === 'cogs-account')?.debit, '25.0000');
  assert.equal(repeatedVoucher.lines.find(({ accountId }) => accountId === 'inventory-account')?.credit, '25.0000');
  assert.equal(duplicate.some((sql) => sql.includes('INSERT INTO finance_journals')), false);
});
