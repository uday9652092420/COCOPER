import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test, { afterEach, beforeEach } from 'node:test';

process.env.JWT_SECRET = 'supplier-payment-scope-test-secret';

const [
  { default: express },
  { pool },
  { generateAuthToken },
  routes,
  { errorHandler },
] = await Promise.all([
  import('express'),
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/supplier-payments/supplierPayment.routes.ts'),
  import('../src/middleware/errorHandler.ts'),
]);

const originalQuery = pool.query;
let payments;
let invoices;
let forceUniqueViolation;

const orgAToken = generateAuthToken({
  id: 'owner-a',
  username: 'owner-a',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

const orgBToken = generateAuthToken({
  id: 'owner-b',
  username: 'owner-b',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId: 'org-b',
}).token;

function paymentFromValues(values) {
  return {
    id: values[0],
    paymentNumber: values[1],
    supplierId: values[2],
    supplierName: values[3],
    date: values[4],
    invoiceMode: values[5],
    paymentMode: values[6],
    amount: values[7],
    purchaseInvoiceId: values[8],
    remarks: values[9],
    attachmentNames: values[10],
    attachmentFiles: values[11],
    approved: false,
    organizationId: values[12],
    createdAt: new Date().toISOString(),
  };
}

function configurePaymentStore() {
  payments = [];
  invoices = [];
  forceUniqueViolation = false;
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM purchase_invoices')) {
      const rows = invoices.filter((invoice) => invoice.supplierId === values[0]
        && invoice.organizationId === values[1])
        .map((invoice) => ({
          ...invoice,
          grand_total: invoice.grand_total ?? invoice.grandTotal,
          grandTotal: invoice.grandTotal ?? invoice.grand_total,
        }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM finance_invoice_allocations')) {
      return { rows: [], rowCount: 0 };
    }
    if (sql.includes('UPDATE purchase_invoices')) {
      const invoice = invoices.find((item) => item.id === values[2]
        && item.organizationId === values[3]);
      if (invoice) {
        invoice.outstandingAmount = values[0];
        invoice.supplierPaymentReceiptStatus = values[1];
      }
      return { rows: [], rowCount: invoice ? 1 : 0 };
    }

    if (
      sql.includes('FROM supplier_payments')
      && sql.includes('supplier_id = $1')
      && sql.includes('organization_id = $2')
      && sql.includes('invoice_mode')
    ) {
      const rows = payments
        .filter((payment) => payment.supplierId === values[0]
          && payment.organizationId === values[1]
          && (!values[2] || payment.id !== values[2]))
        .map((payment) => ({
          id: payment.id,
          purchaseInvoiceId: payment.purchaseInvoiceId,
          amount: payment.amount,
          invoiceMode: payment.invoiceMode,
        }));
      return { rows, rowCount: rows.length };
    }

    if (
      sql.includes('FROM supplier_payments')
      && sql.includes('payment_number = $2')
    ) {
      return {
        rows: payments
          .filter((payment) => payment.organizationId === values[0]
            && payment.paymentNumber === values[1]
            && (!values[2] || payment.id !== values[2]))
          .map(({ id }) => ({ id })),
        rowCount: payments.filter((payment) => payment.organizationId === values[0]
          && payment.paymentNumber === values[1]
          && (!values[2] || payment.id !== values[2])).length,
      };
    }

    if (sql.includes('INSERT INTO supplier_payments')) {
      if (forceUniqueViolation || payments.some((payment) => (
        payment.organizationId === values[12] && payment.paymentNumber === values[1]
      ))) {
        const error = new Error('duplicate key');
        error.code = '23505';
        error.constraint = 'idx_supplier_payments_org_number';
        throw error;
      }
      const payment = paymentFromValues(values);
      payments.push(payment);
      return { rows: [payment], rowCount: 1 };
    }

    if (sql.includes('UPDATE supplier_payments SET payment_number')) {
      const payment = payments.find((item) => item.id === values[0]
        && item.organizationId === values[12]);
      if (!payment) return { rows: [], rowCount: 0 };
      Object.assign(payment, {
        paymentNumber: values[1],
        supplierId: values[2],
        supplierName: values[3],
        date: values[4],
        invoiceMode: values[5],
        paymentMode: values[6],
        amount: values[7],
        purchaseInvoiceId: values[8],
        remarks: values[9],
        attachmentNames: values[10],
        attachmentFiles: values[11],
      });
      return { rows: [payment], rowCount: 1 };
    }

    if (sql.includes('UPDATE supplier_payments SET approved=TRUE')) {
      const payment = payments.find((item) => item.id === values[0]
        && item.organizationId === values[1]);
      if (!payment) return { rows: [], rowCount: 0 };
      payment.approved = true;
      return {
        rows: [{ id: payment.id, paymentNumber: payment.paymentNumber, approved: true }],
        rowCount: 1,
      };
    }

    if (sql.includes('DELETE FROM supplier_payments')) {
      const index = payments.findIndex((item) => item.id === values[0]
        && item.organizationId === values[1]);
      if (index < 0) return { rows: [], rowCount: 0 };
      payments.splice(index, 1);
      return { rows: [], rowCount: 1 };
    }

    if (
      sql.includes('FROM supplier_payments')
      && sql.includes('WHERE id = $1 AND organization_id = $2')
    ) {
      const payment = payments.find((item) => item.id === values[0]
        && item.organizationId === values[1]);
      return {
        rows: payment ? [{ supplierId: payment.supplierId }] : [],
        rowCount: payment ? 1 : 0,
      };
    }

    if (sql.includes('FROM supplier_payments') && sql.includes('WHERE organization_id = $1')) {
      const rows = payments.filter((payment) => payment.organizationId === values[0]);
      return { rows, rowCount: rows.length };
    }

    throw new Error(`Unexpected Supplier Payment SQL: ${sql}`);
  };
}

async function startSupplierPaymentApi() {
  const app = express();
  app.use(express.json());
  app.use('/api/supplier-payments', routes.default);
  app.use(errorHandler);
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}/api/supplier-payments`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

function headers(token, organizationId) {
  return {
    authorization: `Bearer ${token}`,
    'x-organization-id': organizationId,
    'content-type': 'application/json',
  };
}

function createPayload(id, paymentNumber, organizationId) {
  return {
    id,
    paymentNumber,
    supplierId: 'supplier-a',
    supplierName: 'Supplier A',
    amount: 100,
    organizationId,
  };
}

beforeEach(configurePaymentStore);
afterEach(() => {
  pool.query = originalQuery;
});

test('allows the same payment number in different organizations but rejects duplicates within each', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const orgACreate = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(createPayload('a-1', 'SP-01', 'org-a')),
    });
    const orgBCreate = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgBToken, 'org-b'),
      body: JSON.stringify(createPayload('b-1', 'SP-01', 'org-b')),
    });
    assert.equal(orgACreate.status, 201);
    assert.equal(orgBCreate.status, 201);

    const orgADuplicate = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(createPayload('a-2', 'SP-01', 'org-a')),
    });
    const orgBDuplicate = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgBToken, 'org-b'),
      body: JSON.stringify(createPayload('b-2', 'SP-01', 'org-b')),
    });
    assert.equal(orgADuplicate.status, 409);
    assert.equal(orgBDuplicate.status, 409);
    assert.equal((await orgADuplicate.json()).code, 'SUPPLIER_PAYMENT_NUMBER_EXISTS');
    assert.equal((await orgBDuplicate.json()).code, 'SUPPLIER_PAYMENT_NUMBER_EXISTS');
    assert.deepEqual(payments.map(({ organizationId, paymentNumber }) => [organizationId, paymentNumber]), [
      ['org-a', 'SP-01'],
      ['org-b', 'SP-01'],
    ]);
  } finally {
    await api.close();
  }
});

test('rejects a client organization that conflicts with authenticated organization scope', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(createPayload('a-foreign', 'SP-01', 'org-b')),
    });
    assert.equal(response.status, 403);
    assert.equal((await response.json()).message, 'Organization access is not allowed.');
    assert.deepEqual(payments, []);
  } finally {
    await api.close();
  }
});

test('maps a concurrent scoped-index violation to HTTP 409', async () => {
  forceUniqueViolation = true;
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(createPayload('a-race', 'SP-01', 'org-a')),
    });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, 'SUPPLIER_PAYMENT_NUMBER_EXISTS');
  } finally {
    await api.close();
  }
});

test('preserves create, list, edit, and approval workflows within organization scope', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const created = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(createPayload('workflow-1', 'SP-10', 'org-a')),
    });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).data.organizationId, 'org-a');

    const listed = await fetch(api.baseUrl, {
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(listed.status, 200);
    assert.equal((await listed.json()).data.length, 1);

    const updated = await fetch(`${api.baseUrl}/workflow-1`, {
      method: 'PUT',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('workflow-1', 'SP-11', 'org-a'),
        date: '2026-10-27',
        paymentMode: 'Bank',
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).data.paymentNumber, 'SP-11');

    const approved = await fetch(`${api.baseUrl}/workflow-1/approve`, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(approved.status, 200);
    assert.equal((await approved.json()).data.approved, true);
  } finally {
    await api.close();
  }
});

test('advance payments are saved without invoice links and do not reduce invoice balances', async () => {
  invoices = [{
    id: 'invoice-advance',
    supplierId: 'supplier-a',
    organizationId: 'org-a',
    grand_total: '1000.0000',
    grandTotal: '1000.0000',
  }];
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('advance-1', 'SP-20', 'org-a'),
        invoiceMode: 'Advance',
        purchaseInvoiceId: 'invoice-advance',
        amount: 250,
      }),
    });

    assert.equal(response.status, 201);
    const payment = (await response.json()).data;
    assert.equal(payment.invoiceMode, 'Advance');
    assert.equal(payment.purchaseInvoiceId, null);
    assert.equal(payment.amount, 250);
    assert.equal(invoices[0].outstandingAmount, '1000.0000');
    assert.equal(invoices[0].supplierPaymentReceiptStatus, false);
  } finally {
    await api.close();
  }
});

test('rejects unsupported supplier payment invoice modes', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('invalid-mode', 'SP-21', 'org-a'),
        invoiceMode: 'Unsupported',
      }),
    });

    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /Invoice mode must be/);
    assert.deepEqual(payments, []);
  } finally {
    await api.close();
  }
});

test('returns organization-scoped cumulative invoice, paid, and outstanding totals', async () => {
  invoices = [
    { id: 'invoice-1', supplierId: 'supplier-a', organizationId: 'org-a', grandTotal: 1000 },
    { id: 'invoice-2', supplierId: 'supplier-a', organizationId: 'org-a', grandTotal: 500 },
    { id: 'foreign-invoice', supplierId: 'supplier-a', organizationId: 'org-b', grandTotal: 9000 },
  ];
  payments = [
    { id: 'direct', supplierId: 'supplier-a', organizationId: 'org-a', purchaseInvoiceId: 'invoice-1', amount: 200, invoiceMode: 'Invoice by Invoice' },
    { id: 'cumulative', supplierId: 'supplier-a', organizationId: 'org-a', purchaseInvoiceId: null, amount: 300, invoiceMode: 'Cumulative' },
    { id: 'current', supplierId: 'supplier-a', organizationId: 'org-a', purchaseInvoiceId: null, amount: 100, invoiceMode: 'Cumulative' },
    { id: 'foreign-payment', supplierId: 'supplier-a', organizationId: 'org-b', purchaseInvoiceId: null, amount: 8000, invoiceMode: 'Cumulative' },
  ];

  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(`${api.baseUrl}/cumulative/supplier-a`, {
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).data, {
      supplierId: 'supplier-a',
      totalInvoices: 1500,
      paid: 600,
      outstanding: 900,
    });

    const excludingCurrent = await fetch(
      `${api.baseUrl}/cumulative/supplier-a?excludePaymentId=current`,
      { headers: headers(orgAToken, 'org-a') },
    );
    assert.equal(excludingCurrent.status, 200);
    assert.deepEqual((await excludingCurrent.json()).data, {
      supplierId: 'supplier-a',
      totalInvoices: 1500,
      paid: 500,
      outstanding: 1000,
    });
  } finally {
    await api.close();
  }
});

test('migration preflights scoped duplicates and runner records migrations in filename order', async () => {
  const migration = await readFile(
    new URL('../../db/migrate/33_supplier_payment_number_organization_scope.sql', import.meta.url),
    'utf8',
  );
  const runner = await readFile(
    new URL('../../db/migrate/run-migrations.sh', import.meta.url),
    'utf8',
  );
  const workflow = await readFile(
    new URL('../../.github/workflows/deploy.yml', import.meta.url),
    'utf8',
  );
  const freshSchema = await readFile(
    new URL('../../db/supplier_payment.sql', import.meta.url),
    'utf8',
  );
  const startupSchema = await readFile(
    new URL('../../db/migrate/30_startup_schema_compatibility.sql', import.meta.url),
    'utf8',
  );
  const initializationDump = await readFile(
    new URL('../../db/initial/backup.sql', import.meta.url),
    'utf8',
  );
  const historicalDump = await readFile(
    new URL('../../backup-2-10-2026.sql', import.meta.url),
    'utf8',
  );

  assert.match(migration, /GROUP BY organization_id, payment_number\s+HAVING COUNT\(\*\) > 1/);
  assert.match(migration, /DROP CONSTRAINT IF EXISTS supplier_payments_payment_number_key/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_payments_org_number\s+ON supplier_payments\s*\(organization_id, payment_number\)\s+WHERE organization_id IS NOT NULL/);
  assert.match(runner, /"\$MIGRATE_DIR"\/\*\.sql/);
  assert.match(runner, /psql_exec -1 -f "\$file"/);
  assert.match(runner, /INSERT INTO schema_migrations \(version\) VALUES \('\$filename'\)/);
  assert.match(workflow, /cp db\/migrate\/\*\s+"\$\{ROOT\}\/db\/migrate\/"/);
  assert.match(freshSchema, /CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_payments_org_number/);
  assert.match(startupSchema, /CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_payments_org_number/);
  assert.doesNotMatch(freshSchema, /payment_number\s+TEXT\s+NOT NULL\s+UNIQUE/i);
  assert.doesNotMatch(startupSchema, /payment_number\s+TEXT\s+NOT NULL\s+UNIQUE/i);
  assert.doesNotMatch(initializationDump, /ADD CONSTRAINT supplier_payments_payment_number_key UNIQUE\s*\(payment_number\)/i);
  assert.doesNotMatch(historicalDump, /ADD CONSTRAINT supplier_payments_payment_number_key UNIQUE\s*\(payment_number\)/i);
});

test('advance supplier payments are constrained in the database and included in fresh installs', async () => {
  const migration = await readFile(
    new URL('../../db/migrate/55_supplier_payment_advance_mode.sql', import.meta.url),
    'utf8',
  );
  const freshSchema = await readFile(
    new URL('../../db/deploy_fresh.sql', import.meta.url),
    'utf8',
  );

  assert.match(migration, /supplier_payments_invoice_mode_check/);
  assert.match(migration, /'Invoice by Invoice'/);
  assert.match(migration, /'Cumulative'/);
  assert.match(migration, /'Advance'/);
  assert.match(migration, /supplier_payments_advance_unlinked_check/);
  assert.match(migration, /invoice_mode <> 'Advance' OR purchase_invoice_id IS NULL/);
  assert.match(freshSchema, /migrate\/55_supplier_payment_advance_mode\.sql/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|DELETE\s+FROM/i);
});
