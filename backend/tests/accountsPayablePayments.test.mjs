import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

process.env.JWT_SECRET = 'accounts-payable-payment-test-secret';

const [{ pool }, { generateAuthToken }, service, finance] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/accounts-payable-payments/accountsPayablePayment.service.ts'),
  import('../src/modules/finance/finance.service.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;
const organizationId = 'org-ap-a';
const token = generateAuthToken({
  id: 'ap-user',
  username: 'ap-user',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId,
}).token;

function request(body = {}, query = {}) {
  return {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined,
    query,
    body,
  };
}

function mockCreatePayment({
  periodStatus = null,
  invoiceBalance = '40.0000',
  duplicate = false,
  currencyValid = true,
} = {}) {
  const calls = [];
  const client = {
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      calls.push({ text, values });
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(text)) return { rows: [], rowCount: 0 };
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (text.includes('FROM finance_periods')) {
        return { rows: periodStatus ? [{ status: periodStatus }] : [], rowCount: periodStatus ? 1 : 0 };
      }
      if (text.includes('FROM suppliers WHERE id = $1')) {
        return { rows: [{ name: 'Supplier A', contactNo: '123' }], rowCount: 1 };
      }
      if (text.includes('FROM finance_currencies') && text.includes('code = \'INR\'')) {
        return { rows: currencyValid ? [{}] : [], rowCount: currencyValid ? 1 : 0 };
      }
      if (text.includes('FROM finance_settings WHERE organization_id = $1')) {
        return { rows: [{ baseCurrencyId: 'currency-a' }], rowCount: 1 };
      }
      if (text.includes('FROM purchase_invoices') && text.includes('FOR UPDATE') && text.includes('SELECT CASE')) {
        return { rows: [{ outstanding: invoiceBalance }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_ap_payments')) {
        if (duplicate) {
          const error = new Error('duplicate');
          error.code = '23505';
          error.constraint = 'finance_ap_payments_organization_id_payment_number_key';
          throw error;
        }
        return {
          rows: [{
            id: 'payment-ap-a',
            paymentNumber: values[2],
            supplierId: values[3],
            amount: values[10],
            advanceAmount: values[11],
            isAdvance: values[12],
            status: 'Recorded',
          }],
          rowCount: 1,
        };
      }
      if (text.includes('SELECT id, grand_total')) {
        return { rows: [{ id: 'invoice-a', grand_total: '100.0000' }], rowCount: 1 };
      }
      if (text.includes('SELECT purchase_invoice_id AS "invoiceId"')) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT invoice_id AS "invoiceId"')) {
        return { rows: [{ invoiceId: 'invoice-a', amount: '25.0000' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  pool.connect = async () => client;
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    calls.push({ text, values });
    throw new Error(`Unexpected pool query: ${text}`);
  };
  return calls;
}

afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

function paymentBody(overrides = {}) {
  return {
    paymentNumber: 'AP-000001',
    supplierId: 'supplier-a',
    date: '2026-03-14',
    paymentMode: 'Cash',
    currencyId: 'currency-a',
    amount: '100.0000',
    isAdvance: true,
    allocations: [],
    ...overrides,
  };
}

test('creates an AP advance in its own table and scopes it to the authenticated organization', async () => {
  const calls = mockCreatePayment();
  const result = await service.createPayment(request(paymentBody({ isAdvance: true })));
  assert.equal(result.status, 'Recorded');
  assert.ok(calls.some(({ text, values }) =>
    text.includes('INSERT INTO finance_ap_payments') && values[1] === organizationId,
  ));
  assert.ok(!calls.some(({ text }) => text.includes('INSERT INTO supplier_payments')));
  assert.ok(calls.some(({ text }) => text === 'COMMIT'));
});

test('rejects AP payments in currencies other than INR', async () => {
  mockCreatePayment({ currencyValid: false });
  await assert.rejects(
    service.createPayment(request(paymentBody({ currencyId: 'currency-usd' }))),
    /Active currency not found/,
  );
});

test('allocates invoice amounts exactly and recalculates the scoped invoice balance transactionally', async () => {
  const calls = mockCreatePayment();
  const result = await service.createPayment(request(paymentBody({
    isAdvance: false,
    allocations: [{ invoiceId: 'invoice-a', amount: '25.0000' }],
  })));
  assert.equal(result.advanceAmount, '75.0000');
  const insertAllocation = calls.find(({ text }) => text.includes('INSERT INTO finance_invoice_allocations'));
  assert.equal(insertAllocation.values[0], organizationId);
  assert.equal(insertAllocation.values[3], '25.0000');
  const updateInvoice = calls.find(({ text }) => text.includes('UPDATE purchase_invoices'));
  assert.equal(updateInvoice.values[0], '75.0000');
  assert.equal(updateInvoice.values[3], organizationId);
});

test('rejects invoice allocations beyond the payment amount before opening a transaction', async () => {
  pool.connect = async () => {
    throw new Error('transaction must not start');
  };
  pool.query = async (sql) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };
  await assert.rejects(
    service.createPayment(request(paymentBody({
      amount: '10.0000',
      isAdvance: false,
      allocations: [{ invoiceId: 'invoice-a', amount: '10.0001' }],
    }))),
    (error) => error.code === 'PAYMENT_ALLOCATION_LIMIT',
  );
});

test('rejects an invoice amount beyond its current outstanding balance and rolls back', async () => {
  const calls = mockCreatePayment({ invoiceBalance: '20.0000' });
  await assert.rejects(
    service.createPayment(request(paymentBody({
      isAdvance: false,
      allocations: [{ invoiceId: 'invoice-a', amount: '20.0001' }],
    }))),
    (error) => error.code === 'INVOICE_ALLOCATION_LIMIT',
  );
  assert.ok(calls.some(({ text }) => text === 'ROLLBACK'));
  assert.ok(!calls.some(({ text }) => text.includes('INSERT INTO finance_ap_payments')));
});

test('rejects payments in closed periods without leaving a payment record', async () => {
  const calls = mockCreatePayment({ periodStatus: 'Closed' });
  await assert.rejects(
    service.createPayment(request(paymentBody())),
    (error) => error.code === 'FINANCE_PERIOD_CLOSED',
  );
  assert.ok(calls.some(({ text }) => text === 'ROLLBACK'));
  assert.ok(!calls.some(({ text }) => text.includes('INSERT INTO finance_ap_payments')));
});

test('rejects duplicate AP payment numbers with a specific conflict error and rollback', async () => {
  const calls = mockCreatePayment({ duplicate: true });
  await assert.rejects(
    service.createPayment(request(paymentBody())),
    (error) => error.code === 'AP_PAYMENT_NUMBER_EXISTS',
  );
  assert.ok(calls.some(({ text }) => text === 'ROLLBACK'));
});

test('makes unallocated AP payment balances available in the finance allocation workflow', async () => {
  const calls = [];
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    calls.push({ text, values });
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (text.includes('FROM purchase_invoices pi')) return { rows: [], rowCount: 0 };
    if (text.includes('FROM supplier_payments p') && text.includes('UNION ALL')) {
      return {
        rows: [
          { id: 'legacy-payment', reference: 'SP-01', partyId: 'supplier-a', available: '5.0000' },
          { id: 'payment-ap-a', reference: 'AP-000001', partyId: 'supplier-a', available: '75.0000' },
        ],
        rowCount: 2,
      };
    }
    throw new Error(`Unexpected pool query: ${text}`);
  };
  const result = await finance.getAllocationData(request({}, { accountType: 'AP' }));
  assert.equal(result.payments.length, 2);
  assert.equal(result.payments[1].id, 'payment-ap-a');
  assert.ok(calls.every(({ text, values }) => text.includes('auth_sessions') || values[0] === organizationId));
});

test('applies a saved AP advance in the finance allocation workflow and reduces its available advance', async () => {
  const calls = [];
  pool.query = async (sql, values = []) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    throw new Error(`Unexpected pool query: ${text}`);
  };
  pool.connect = async () => ({
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      calls.push({ text, values });
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(text)) return { rows: [], rowCount: 0 };
      if (text.includes('FROM purchase_invoices WHERE id = $1')) {
        return { rows: [{ partyId: 'supplier-a', balance: '40.0000' }], rowCount: 1 };
      }
      if (text.includes('FROM supplier_payments WHERE id = $1')) return { rows: [], rowCount: 0 };
      if (text.includes('FROM finance_ap_payments')) {
        return { rows: [{ partyId: 'supplier-a', amount: '60.0000' }], rowCount: 1 };
      }
      if (text.includes('SELECT COALESCE(SUM(amount), 0)::text AS amount')) {
        return { rows: [{ amount: '20.0000' }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_invoice_allocations')) {
        return { rows: [{ id: 'allocation-a', amount: '10.0000' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    release() {},
  });
  const result = await finance.createInvoiceAllocation(request({
    accountType: 'AP',
    invoiceId: 'invoice-a',
    paymentId: 'payment-ap-a',
    amount: '10.0000',
  }));
  assert.equal(result.id, 'allocation-a');
  const advanceUpdate = calls.find(({ text }) => text.includes('UPDATE finance_ap_payments'));
  assert.equal(advanceUpdate.values[0], '10.0000');
  assert.equal(advanceUpdate.values[1], 'payment-ap-a');
  assert.equal(advanceUpdate.values[2], organizationId);
  assert.ok(calls.some(({ text }) => text === 'COMMIT'));
});
