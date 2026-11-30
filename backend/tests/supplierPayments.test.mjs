import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test, { afterEach, beforeEach } from 'node:test';

process.env.JWT_SECRET = 'supplier-payment-scope-test-secret';

const [
  { default: express },
  { pool, initializeDatabase },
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
const originalConnect = pool.connect;
let payments;
let invoices;
let customerSales;
let customerReceipts;
let paymentAccounts;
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
    partyType: values[13] ?? 'Supplier',
    customerId: values[14] ?? null,
    bankAccountId: values[15] ?? null,
    customerInvoiceId: values[16] ?? null,
    createdAt: new Date().toISOString(),
  };
}

function configurePaymentStore() {
  payments = [];
  invoices = [];
  customerSales = [];
  customerReceipts = [];
  paymentAccounts = [
    { id: 'cash-a', name: 'Cash Drawer', type: 'Cash', bankName: '', ledgerAccountId: 'cash-ledger', isActive: true },
    { id: 'bank-a', name: 'Main Bank', type: 'Bank', bankName: 'Example Bank', ledgerAccountId: 'bank-ledger', isActive: true },
  ];
  forceUniqueViolation = false;
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM finance_bank_accounts bank_account')) {
      if (sql.includes('bank_account.account_type = $2')) {
        const accountType = values[1];
        const rows = values[0] === 'org-a'
          ? paymentAccounts
            .filter((account) => account.type === accountType && account.isActive && account.ledgerAccountId)
            .map((account) => ({
              id: account.id,
              accountType: account.type,
              ledgerAccountId: account.ledgerAccountId,
            }))
          : [];
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('SELECT bank_account.id')) {
        const rows = values[0] === 'org-a' ? paymentAccounts : [];
        return { rows, rowCount: rows.length };
      }
      const selectedAccount = paymentAccounts.find((account) => account.id === values[0]);
      const bankAccount = selectedAccount
        ? { accountType: selectedAccount.type, ledgerAccountId: selectedAccount.ledgerAccountId }
        : null;
      return { rows: bankAccount ? [bankAccount] : [], rowCount: bankAccount ? 1 : 0 };
    }
    if (sql.includes('SELECT id, name FROM suppliers')) {
      const supplierName = values[0] === 'supplier-a' && values[1] === 'org-a'
        ? 'Supplier A'
        : values[0] === 'supplier-b' && values[1] === 'org-b'
          ? 'Supplier B'
          : null;
      return {
        rows: supplierName ? [{ id: values[0], name: supplierName }] : [],
        rowCount: supplierName ? 1 : 0,
      };
    }
    if (sql.includes('SELECT id, name FROM customers')) {
      const exists = values[0] === 'customer-a' && values[1] === 'org-a';
      return {
        rows: exists ? [{ id: values[0], name: 'Customer A' }] : [],
        rowCount: exists ? 1 : 0,
      };
    }
    if (sql.includes('FROM direct_sales')) {
      const rows = customerSales
        .filter((sale) => sale.customerId === values[0]
          && sale.organizationId === values[1]
          && sale.approved
          && sale.voucherPosted !== false)
        .map((sale) => ({
          id: sale.id,
          invoiceNo: sale.invoiceNo,
          date: sale.date,
          total: String(sale.total),
        }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM customer_receipts')) {
      const rows = customerReceipts.filter((receipt) => (
        receipt.customerId === values[0]
        && receipt.organizationId === values[1]
        && (values[2] === true || receipt.approved === true)
      ));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM supplier_payments')
      && sql.includes('customer_id = $1 AND organization_id = $2')
      && sql.includes('customer_invoice_id AS "customerInvoiceId"')) {
      const rows = payments
        .filter((payment) => payment.customerId === values[0]
          && payment.organizationId === values[1]
          && payment.partyType === 'Customer'
          && (!values[2] || payment.id !== values[2])
          && (values[3] === true || payment.approved === true))
        .map((payment) => ({
          customerInvoiceId: payment.customerInvoiceId,
          amount: String(payment.amount),
          invoiceMode: payment.invoiceMode,
        }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM purchase_invoices')) {
      const rows = invoices.filter((invoice) => invoice.supplierId === values[0]
        && invoice.organizationId === values[1]
        && (!sql.includes("status = 'Posted'") || invoice.status === 'Posted'))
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
        partyType: values[13],
        customerId: values[14],
        bankAccountId: values[15],
        customerInvoiceId: values[16],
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
        rows: payment ? [{ supplierId: payment.supplierId, partyType: payment.partyType }] : [],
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
    paymentMode: 'Cash',
    bankAccountId: 'cash-a',
  };
}

function configurePaymentApprovalClient() {
  const journals = [];
  const journalLines = [];
  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM supplier_payments payment')) {
        const payment = payments.find((item) => item.id === values[0]
          && item.organizationId === values[1]);
        if (!payment) return { rows: [], rowCount: 0 };
        return {
          rows: [{
            id: payment.id,
            paymentNumber: payment.paymentNumber,
            partyType: payment.partyType ?? 'Supplier',
            supplierId: payment.supplierId,
            customerId: payment.customerId,
            partyName: payment.supplierName,
            date: '2026-10-27',
            paymentMode: payment.paymentMode,
            amount: String(payment.amount),
            bankAccountId: payment.bankAccountId,
            approved: payment.approved,
            invoiceMode: payment.invoiceMode,
            purchaseInvoiceId: payment.purchaseInvoiceId,
            customerInvoiceId: payment.customerInvoiceId,
            remarks: payment.remarks,
            attachmentNames: payment.attachmentNames,
            attachmentFiles: payment.attachmentFiles,
            organizationId: payment.organizationId,
            journalId: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM finance_journals') && sql.includes("source_type = 'supplier-payment'")) {
        const found = journals.filter((journal) => journal.organizationId === values[0]
          && journal.sourceId === values[1]);
        return {
          rows: found.map(({ id, status }) => ({ id, status })),
          rowCount: found.length,
        };
      }
      if (sql.includes('FROM direct_sales')) {
        const rows = customerSales
          .filter((sale) => sale.customerId === values[0]
            && sale.organizationId === values[1]
            && sale.approved
            && sale.voucherPosted !== false)
          .map((sale) => ({
            id: sale.id,
            invoiceNo: sale.invoiceNo,
            date: sale.date,
            total: String(sale.total),
          }));
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('FROM customer_receipts')) {
        const rows = customerReceipts.filter((receipt) => (
          receipt.customerId === values[0]
          && receipt.organizationId === values[1]
          && (values[2] === true || receipt.approved === true)
        ));
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('FROM supplier_payments')
        && sql.includes('customer_invoice_id AS "customerInvoiceId"')) {
        const rows = payments
          .filter((payment) => payment.customerId === values[0]
            && payment.organizationId === values[1]
            && payment.partyType === 'Customer'
            && (!values[2] || payment.id !== values[2])
            && (values[3] === true || payment.approved === true))
          .map((payment) => ({
            customerInvoiceId: payment.customerInvoiceId,
            amount: String(payment.amount),
            invoiceMode: payment.invoiceMode,
          }));
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('FROM finance_invoice_allocations')) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM finance_bank_accounts bank_account')) {
        const account = values[0] === 'cash-a'
          ? { id: 'cash-a', name: 'Cash Drawer', accountType: 'Cash', ledgerAccountId: 'cash-ledger' }
          : values[0] === 'bank-a'
            ? { id: 'bank-a', name: 'Main Bank', accountType: 'Bank', ledgerAccountId: 'bank-ledger' }
            : null;
        return { rows: account ? [account] : [], rowCount: account ? 1 : 0 };
      }
      if (sql.includes('FROM suppliers party') || sql.includes('FROM customers party')) {
        const isCustomer = sql.includes('FROM customers party');
        return {
          rows: [{
            partyName: isCustomer ? 'Customer A' : 'Supplier A',
            accountId: isCustomer ? 'receivable-ledger' : 'payable-ledger',
            accountCode: isCustomer ? '1200' : '2100',
            accountName: isCustomer ? 'Accounts Receivable' : 'Accounts Payable',
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM finance_periods')) return { rows: [], rowCount: 0 };
      if (sql.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (sql.includes('SELECT voucher_prefix FROM finance_settings')) return { rows: [], rowCount: 0 };
      if (sql.includes('SELECT COALESCE(MAX(NULLIF(substring(voucher_number')) {
        return { rows: [{ next: 1 }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO finance_journals')) {
        journals.push({
          id: values[0],
          organizationId: values[1],
          voucherNumber: values[3],
          status: 'Posted',
          sourceType: 'supplier-payment',
          sourceId: values[7],
        });
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO finance_journal_lines')) {
        journalLines.push(values);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE supplier_payments') && sql.includes('SET approved = TRUE')) {
        const payment = payments.find((item) => item.id === values[0]
          && item.organizationId === values[1]);
        if (!payment) return { rows: [], rowCount: 0 };
        payment.approved = true;
        return {
          rows: [{
            id: payment.id,
            paymentNumber: payment.paymentNumber,
            partyType: payment.partyType,
            supplierId: payment.supplierId,
            customerId: payment.customerId,
            partyName: payment.supplierName,
            date: '2026-10-27',
            invoiceMode: payment.invoiceMode,
            paymentMode: payment.paymentMode,
            amount: payment.amount,
            bankAccountId: payment.bankAccountId,
            purchaseInvoiceId: payment.purchaseInvoiceId,
            customerInvoiceId: payment.customerInvoiceId,
            approved: true,
            organizationId: payment.organizationId,
          }],
          rowCount: 1,
        };
      }
      throw new Error(`Unexpected Supplier Payment approval SQL: ${sql}`);
    },
    release() {},
  });
  return { journals, journalLines };
}

beforeEach(configurePaymentStore);
afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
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
      body: JSON.stringify({ ...createPayload('b-1', 'SP-01', 'org-b'), supplierId: 'supplier-b' }),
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
      body: JSON.stringify({ ...createPayload('b-2', 'SP-01', 'org-b'), supplierId: 'supplier-b' }),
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
        bankAccountId: 'bank-a',
      }),
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).data.paymentNumber, 'SP-11');
    assert.equal(payments.find((payment) => payment.id === 'workflow-1').bankAccountId, 'bank-a');

    const posting = configurePaymentApprovalClient();
    const approved = await fetch(`${api.baseUrl}/workflow-1/approve`, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(approved.status, 200);
    const approvalData = (await approved.json()).data;
    assert.equal(approvalData.approved, true);
    assert.ok(approvalData.journalId);
    assert.equal(posting.journals.length, 1);
    assert.equal(posting.journals[0].sourceType, 'supplier-payment');
    assert.equal(posting.journals[0].sourceId, 'workflow-1');
    assert.deepEqual(
      posting.journalLines.map((line) => ({ accountId: line[3], debit: line[7], credit: line[8] })),
      [
        { accountId: 'payable-ledger', debit: '100.0000', credit: '0' },
        { accountId: 'bank-ledger', debit: '0', credit: '100.0000' },
      ],
    );

    const retry = await fetch(`${api.baseUrl}/workflow-1/approve`, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(retry.status, 200);
    assert.equal((await retry.json()).data.journalId, approvalData.journalId);
    assert.equal(posting.journals.length, 1);
  } finally {
    await api.close();
  }
});

test('lists only payment account fields scoped to the supplier payment organization', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(`${api.baseUrl}/bank-accounts`, {
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(response.status, 200);
    const accounts = (await response.json()).data;
    assert.deepEqual(accounts.map(({ id, type, ledgerAccountId }) => ({ id, type, ledgerAccountId })), [
      { id: 'cash-a', type: 'Cash', ledgerAccountId: 'cash-ledger' },
      { id: 'bank-a', type: 'Bank', ledgerAccountId: 'bank-ledger' },
    ]);
    assert.equal(Object.hasOwn(accounts[0], 'accountNumber'), false);

    const otherOrganization = await fetch(`${api.baseUrl}/bank-accounts`, {
      headers: headers(orgBToken, 'org-b'),
    });
    assert.equal(otherOrganization.status, 200);
    assert.deepEqual((await otherOrganization.json()).data, []);
  } finally {
    await api.close();
  }
});

test('saves customer payments as customer parties without purchase invoice allocations', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        id: 'customer-payment-1',
        paymentNumber: 'SP-12',
        partyType: 'Customer',
        customerId: 'customer-a',
        amount: 125,
        invoiceMode: 'Advance',
        purchaseInvoiceId: 'should-not-be-saved',
      }),
    });

    assert.equal(response.status, 201);
    const payment = (await response.json()).data;
    assert.equal(payment.partyType, 'Customer');
    assert.equal(payment.customerId, 'customer-a');
    assert.equal(payment.supplierId, null);
    assert.equal(payment.invoiceMode, 'Advance');
    assert.equal(payment.purchaseInvoiceId, null);
    assert.equal(payments[0].customerId, 'customer-a');

    const updated = await fetch(`${api.baseUrl}/customer-payment-1`, {
      method: 'PUT',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        paymentNumber: 'SP-14',
        partyType: 'Customer',
        customerId: 'customer-a',
        amount: 150,
        invoiceMode: 'Advance',
        purchaseInvoiceId: 'also-not-saved',
      }),
    });
    assert.equal(updated.status, 200);
    const updatedPayment = (await updated.json()).data;
    assert.equal(updatedPayment.paymentNumber, 'SP-14');
    assert.equal(updatedPayment.partyType, 'Customer');
    assert.equal(updatedPayment.purchaseInvoiceId, null);
    assert.equal(payments[0].amount, 150);
  } finally {
    await api.close();
  }
});

test('automatically selects the matching Cash or Bank account when none is supplied', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const cashPayload = createPayload('auto-cash', 'SP-AUTO-CASH', 'org-a');
    delete cashPayload.bankAccountId;
    const cashResponse = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(cashPayload),
    });
    assert.equal(cashResponse.status, 201);
    assert.equal((await cashResponse.json()).data.bankAccountId, 'cash-a');

    const upiPayload = createPayload('auto-upi', 'SP-AUTO-UPI', 'org-a');
    upiPayload.paymentMode = 'UPI';
    delete upiPayload.bankAccountId;
    const upiResponse = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(upiPayload),
    });
    assert.equal(upiResponse.status, 201);
    assert.equal((await upiResponse.json()).data.bankAccountId, 'bank-a');
  } finally {
    await api.close();
  }
});

test('rejects automatic account selection when multiple matching accounts are active', async () => {
  paymentAccounts.push({
    id: 'cash-b',
    name: 'Secondary Cash',
    type: 'Cash',
    bankName: '',
    ledgerAccountId: 'cash-ledger-b',
    isActive: true,
  });
  const api = await startSupplierPaymentApi();
  try {
    const payload = createPayload('ambiguous-cash', 'SP-AMBIG-CASH', 'org-a');
    delete payload.bankAccountId;
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify(payload),
    });
    assert.equal(response.status, 409);
    assert.match((await response.json()).message, /More than one active Cash account/);
  } finally {
    await api.close();
  }
});

test('posts customer advances by debiting Accounts Receivable and crediting Cash', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const saved = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('customer-refund-1', 'SP-15', 'org-a'),
        partyType: 'Customer',
        customerId: 'customer-a',
        supplierId: null,
        bankAccountId: 'cash-a',
        invoiceMode: 'Advance',
      }),
    });
    assert.equal(saved.status, 201);

    const posting = configurePaymentApprovalClient();
    const response = await fetch(`${api.baseUrl}/customer-refund-1/approve`, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(response.status, 200);
    assert.ok((await response.json()).data.journalId);
    assert.deepEqual(
      posting.journalLines.map((line) => ({ accountId: line[3], debit: line[7], credit: line[8] })),
      [
        { accountId: 'receivable-ledger', debit: '100.0000', credit: '0' },
        { accountId: 'cash-ledger', debit: '0', credit: '100.0000' },
      ],
    );
  } finally {
    await api.close();
  }
});

test('customer invoice payments show outstanding and post a debit to Customer and credit to Cash', async () => {
  const api = await startSupplierPaymentApi();
  customerSales = [{
    id: 'sale-a',
    invoiceNo: 'DS-01',
    date: '2026-10-25',
    total: 125,
    customerId: 'customer-a',
    organizationId: 'org-a',
    approved: true,
  }, {
    id: 'unposted-sale',
    invoiceNo: 'DS-02',
    date: '2026-10-26',
    total: 500,
    customerId: 'customer-a',
    organizationId: 'org-a',
    approved: true,
    voucherPosted: false,
  }];
  customerReceipts = [{
    customerId: 'customer-a',
    organizationId: 'org-a',
    invoiceNo: 'DS-01',
    amount: '25',
    invoiceMode: 'Invoice by Invoice',
    approved: true,
  }];
  const posting = configurePaymentApprovalClient();
  try {
    const listed = await fetch(`${api.baseUrl}/customer-invoices/customer-a`, {
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(listed.status, 200);
    assert.deepEqual((await listed.json()).data, [{
      id: 'sale-a',
      invoiceNo: 'DS-01',
      date: '2026-10-25',
      total: 125,
      paid: 25,
      outstanding: 100,
    }]);

    const overpayment = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('customer-overpayment', 'SP-17', 'org-a'),
        partyType: 'Customer',
        customerId: 'customer-a',
        supplierId: null,
        invoiceMode: 'Invoice by Invoice',
        customerInvoiceId: 'sale-a',
        amount: 101,
      }),
    });
    assert.equal(overpayment.status, 400);
    assert.deepEqual(payments, []);

    const saved = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('customer-invoice-payment', 'SP-17', 'org-a'),
        partyType: 'Customer',
        customerId: 'customer-a',
        supplierId: null,
        invoiceMode: 'Invoice by Invoice',
        customerInvoiceId: 'sale-a',
        amount: 100,
      }),
    });
    assert.equal(saved.status, 201);
    assert.equal((await saved.json()).data.customerInvoiceId, 'sale-a');

    const approved = await fetch(`${api.baseUrl}/customer-invoice-payment/approve`, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(approved.status, 200);
    assert.deepEqual(
      posting.journalLines.map((line) => ({ accountId: line[3], debit: line[7], credit: line[8] })),
      [
        { accountId: 'receivable-ledger', debit: '100.0000', credit: '0' },
        { accountId: 'cash-ledger', debit: '0', credit: '100.0000' },
      ],
    );

    const updatedBalances = await fetch(`${api.baseUrl}/customer-invoices/customer-a`, {
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal((await updatedBalances.json()).data[0].outstanding, 0);
  } finally {
    await api.close();
  }
});

test('allows cumulative customer payments above current invoices and carries the credit forward', async () => {
  const api = await startSupplierPaymentApi();
  const posting = configurePaymentApprovalClient();
  try {
    const saved = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('customer-credit-1', 'SP-18', 'org-a'),
        partyType: 'Customer',
        customerId: 'customer-a',
        supplierId: null,
        invoiceMode: 'Cumulative',
        amount: 50000,
      }),
    });
    assert.equal(saved.status, 201);
    assert.equal((await saved.json()).data.invoiceMode, 'Cumulative');

    const approved = await fetch(`${api.baseUrl}/customer-credit-1/approve`, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(approved.status, 200);
    assert.deepEqual(
      posting.journalLines.map((line) => ({ accountId: line[3], debit: line[7], credit: line[8] })),
      [
        { accountId: 'receivable-ledger', debit: '50000.0000', credit: '0' },
        { accountId: 'cash-ledger', debit: '0', credit: '50000.0000' },
      ],
    );

    customerSales = [{
      id: 'future-sale',
      invoiceNo: 'DS-03',
      date: '2026-10-28',
      total: 20000,
      customerId: 'customer-a',
      organizationId: 'org-a',
      approved: true,
    }];
    const balances = await fetch(`${api.baseUrl}/customer-invoices/customer-a`, {
      headers: headers(orgAToken, 'org-a'),
    });
    assert.deepEqual((await balances.json()).data, [{
      id: 'future-sale',
      invoiceNo: 'DS-03',
      date: '2026-10-28',
      total: 20000,
      paid: 20000,
      outstanding: 0,
    }]);
  } finally {
    await api.close();
  }
});

test('customer invoice balances ignore unapproved receipts and payments', async () => {
  const api = await startSupplierPaymentApi();
  customerSales = [{
    id: 'sale-a',
    invoiceNo: 'DS-01',
    date: '2026-10-25',
    total: 125,
    customerId: 'customer-a',
    organizationId: 'org-a',
    approved: true,
  }];
  customerReceipts = [{
    customerId: 'customer-a',
    organizationId: 'org-a',
    invoiceNo: 'DS-01',
    amount: '25',
    invoiceMode: 'Invoice by Invoice',
    approved: true,
  }];
  payments = [{
    id: 'draft-customer-payment',
    customerId: 'customer-a',
    organizationId: 'org-a',
    partyType: 'Customer',
    customerInvoiceId: 'sale-a',
    amount: 100,
    invoiceMode: 'Invoice by Invoice',
    approved: false,
  }];
  configurePaymentApprovalClient();

  try {
    const listed = await fetch(`${api.baseUrl}/customer-invoices/customer-a`, {
      headers: headers(orgAToken, 'org-a'),
    });
    assert.equal(listed.status, 200);
    assert.deepEqual((await listed.json()).data, [{
      id: 'sale-a',
      invoiceNo: 'DS-01',
      date: '2026-10-25',
      total: 125,
      paid: 25,
      outstanding: 100,
    }]);

    const duplicateDraft = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('duplicate-draft', 'SP-18', 'org-a'),
        partyType: 'Customer',
        customerId: 'customer-a',
        supplierId: null,
        invoiceMode: 'Invoice by Invoice',
        customerInvoiceId: 'sale-a',
        amount: 1,
      }),
    });
    assert.equal(duplicateDraft.status, 409);
  } finally {
    await api.close();
  }
});

test('rejects a Cash payment linked to a Bank account', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgAToken, 'org-a'),
      body: JSON.stringify({
        ...createPayload('wrong-account-type', 'SP-16', 'org-a'),
        bankAccountId: 'bank-a',
      }),
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /Select an active Cash account/);
    assert.deepEqual(payments, []);
  } finally {
    await api.close();
  }
});

test('rejects customer IDs from outside the payment organization', async () => {
  const api = await startSupplierPaymentApi();
  try {
    const response = await fetch(api.baseUrl, {
      method: 'POST',
      headers: headers(orgBToken, 'org-b'),
      body: JSON.stringify({
        ...createPayload('foreign-customer-payment', 'SP-13', 'org-b'),
        partyType: 'Customer',
        customerId: 'customer-a',
      }),
    });

    assert.equal(response.status, 404);
    assert.match((await response.json()).message, /Customer was not found in this organization/);
    assert.deepEqual(payments, []);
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
    { id: 'invoice-1', supplierId: 'supplier-a', organizationId: 'org-a', status: 'Posted', grandTotal: 1000 },
    { id: 'invoice-2', supplierId: 'supplier-a', organizationId: 'org-a', status: 'Posted', grandTotal: 500 },
    { id: 'approved-invoice', supplierId: 'supplier-a', organizationId: 'org-a', status: 'Approved', grandTotal: 700 },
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

test('supplier payments support organization-validated customer parties in fresh installs', async () => {
  const migration = await readFile(
    new URL('../../db/migrate/70_supplier_payment_customers.sql', import.meta.url),
    'utf8',
  );
  const freshSchema = await readFile(
    new URL('../../db/deploy_fresh.sql', import.meta.url),
    'utf8',
  );

  assert.match(migration, /ALTER COLUMN supplier_id DROP NOT NULL/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS party_type TEXT NOT NULL DEFAULT 'Supplier'/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS customer_id TEXT/);
  assert.match(migration, /FOREIGN KEY \(customer_id\)\s+REFERENCES public\.customers\(id\)/);
  assert.match(migration, /party_type = 'Customer' AND supplier_id IS NULL AND customer_id IS NOT NULL/);
  assert.match(freshSchema, /migrate\/70_supplier_payment_customers\.sql/);
});

test('supplier payment bank accounts are persisted and included in fresh installs', async () => {
  const migration = await readFile(
    new URL('../../db/migrate/71_supplier_payment_bank_accounts.sql', import.meta.url),
    'utf8',
  );
  const freshSchema = await readFile(
    new URL('../../db/deploy_fresh.sql', import.meta.url),
    'utf8',
  );

  assert.match(migration, /ADD COLUMN IF NOT EXISTS bank_account_id UUID/);
  assert.match(migration, /FOREIGN KEY \(bank_account_id, organization_id\)/);
  assert.match(migration, /REFERENCES public\.finance_bank_accounts\(id, organization_id\)/);
  assert.match(freshSchema, /migrate\/71_supplier_payment_bank_accounts\.sql/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|DELETE\s+FROM/i);
});

test('supplier payments persist customer invoice links in fresh installs', async () => {
  const migration = await readFile(
    new URL('../../db/migrate/72_supplier_payment_customer_invoice.sql', import.meta.url),
    'utf8',
  );
  const freshSchema = await readFile(
    new URL('../../db/deploy_fresh.sql', import.meta.url),
    'utf8',
  );

  assert.match(migration, /ADD COLUMN IF NOT EXISTS customer_invoice_id TEXT/);
  assert.match(migration, /idx_supplier_payments_customer_invoice/);
  assert.match(freshSchema, /migrate\/72_supplier_payment_customer_invoice\.sql/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|DELETE\s+FROM/i);
});

test('backend startup requires the supplier payment customer invoice migration', async () => {
  pool.query = async (query) => {
    if (String(query).includes('information_schema.columns')) {
      return {
        rows: [
          { table_name: 'supplier_payments', column_name: 'party_type' },
          { table_name: 'supplier_payments', column_name: 'customer_id' },
          { table_name: 'supplier_payments', column_name: 'bank_account_id' },
          { table_name: 'supplier_payments', column_name: 'customer_invoice_id' },
        ],
      };
    }
    return { rows: [] };
  };

  try {
    await assert.rejects(
      initializeDatabase(),
      /supplier_payments\.customer_invoice_id.*Apply the pending versioned SQL migrations/,
    );
  } finally {
    pool.query = originalQuery;
  }
});

test('backend startup rejects global supplier payment number uniqueness', async () => {
  pool.query = async (query) => {
    const sql = String(query);
    if (sql.includes('information_schema.columns')) return { rows: [] };
    if (sql.includes('global_code_indexes')) {
      return {
        rows: [{
          has_global_supplier_code_unique: false,
          has_supplier_scoped_code_index: true,
          has_global_customer_code_unique: false,
          has_customer_scoped_code_index: true,
          has_global_item_code_unique: false,
          has_item_scoped_code_index: true,
          has_item_global_code_index: true,
        }],
      };
    }
    if (sql.includes('global_receipt_number_indexes')) {
      return {
        rows: [{
          has_global_receipt_number_unique: false,
          has_org_scoped_receipt_number_index: true,
        }],
      };
    }
    if (sql.includes('global_supplier_payment_number_indexes')) {
      return {
        rows: [{
          has_global_supplier_payment_number_unique: true,
          has_org_scoped_supplier_payment_number_index: true,
        }],
      };
    }
    return { rows: [] };
  };

  try {
    await assert.rejects(
      initializeDatabase(),
      /Supplier payment numbers must be organization-scoped.*33_supplier_payment_number_organization_scope\.sql/,
    );
  } finally {
    pool.query = originalQuery;
  }
});
