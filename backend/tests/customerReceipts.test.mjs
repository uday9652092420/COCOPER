import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const [{ pool, initializeDatabase }, receiptRepo, receiptService, receiptController] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/customer-receipts/customerReceipt.repository.ts'),
  import('../src/modules/customer-receipts/customerReceipt.service.ts'),
  import('../src/modules/customer-receipts/customerReceipt.controller.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;

function createReceiptDatabase({
  receipts: initialReceipts = [],
  directSales: initialSales = [],
  organizations = ['org-a', 'org-b'],
  bankAccounts = [{ id: 'cash-a', accountType: 'Cash', ledgerAccountId: 'cash-ledger' }],
} = {}) {
  const receipts = initialReceipts.map((receipt) => ({ ...receipt }));
  const directSales = initialSales.map((sale) => ({ ...sale }));
  const customerUpdates = [];
  const lockQueues = new Map();
  const heldLocks = new Set();

  const acquireOrganizationLock = async (organizationId) => {
    if (!heldLocks.has(organizationId)) {
      heldLocks.add(organizationId);
      return;
    }
    await new Promise((resolve) => {
      const queue = lockQueues.get(organizationId) ?? [];
      queue.push(resolve);
      lockQueues.set(organizationId, queue);
    });
  };

  const releaseOrganizationLock = (organizationId) => {
    const queue = lockQueues.get(organizationId) ?? [];
    const next = queue.shift();
    if (next) next();
    else heldLocks.delete(organizationId);
  };

  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM finance_bank_accounts bank_account')) {
      const automaticSelection = sql.includes('bank_account.account_type = $2');
      const matchingAccounts = automaticSelection
        ? bankAccounts.filter((account) =>
          account.accountType === values[1] && account.ledgerAccountId)
        : bankAccounts.filter((account) => account.id === values[0]);
      return {
        rows: matchingAccounts.map((account) => ({
          id: account.id,
          accountType: account.accountType,
          ledgerAccountId: account.ledgerAccountId,
        })),
        rowCount: matchingAccounts.length,
      };
    }
    if (sql.includes('SELECT id, invoice_no, total_amount, sale_date, created_at')) {
      const rows = directSales
        .filter((sale) => sale.customer_id === values[0]
          && sale.organization_id === values[1]
          && sale.approved === true
          && sale.voucherPosted !== false)
        .map(({ id, invoice_no, total_amount, sale_date, created_at }) => ({
          id,
          invoice_no,
          total_amount,
          sale_date,
          created_at,
        }));
      return { rows, rowCount: rows.length };
    }
    if (
      sql.includes('SELECT invoice_no, amount, invoice_mode')
      && sql.includes('id <> $3')
    ) {
      const rows = receipts
        .filter((receipt) => receipt.customer_id === values[0]
          && receipt.organization_id === values[1]
          && (!values[2] || receipt.id !== values[2]))
        .map(({ invoice_no, amount, invoice_mode }) => ({ invoice_no, amount, invoice_mode }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM direct_sales') && sql.includes('invoice_no = $1')) {
      const sale = directSales.find((candidate) =>
        candidate.invoice_no === values[0] &&
        candidate.customer_id === values[1] &&
        candidate.organization_id === values[2] &&
        candidate.approved === true &&
        candidate.voucherPosted !== false);
      return { rows: sale ? [{ id: sale.id }] : [], rowCount: sale ? 1 : 0 };
    }
    if (sql.includes('FROM customers') && sql.includes('organization_id = $2')) {
      const exists = values[1] === 'org-a' || values[1] === 'org-b';
      return { rows: exists ? [{ id: values[0] }] : [], rowCount: exists ? 1 : 0 };
    }
    if (sql.includes('SELECT id, invoice_no, customer_id, total_amount, sale_date')) {
      const rows = directSales
        .filter((sale) =>
          sale.customer_id === values[0] &&
          (values[1] === null || sale.organization_id === values[1]))
        .map((sale) => ({
          id: sale.id,
          invoice_no: sale.invoice_no,
          customer_id: sale.customer_id,
          total_amount: sale.total_amount,
          sale_date: sale.sale_date,
        }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('SELECT invoice_no, amount, invoice_mode')) {
      const rows = receipts
        .filter((receipt) =>
          receipt.customer_id === values[0] &&
          (values[1] === null || receipt.organization_id === values[1]))
        .map(({ invoice_no, amount, invoice_mode }) => ({ invoice_no, amount, invoice_mode }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM finance_invoice_allocations')) {
      return { rows: [], rowCount: 0 };
    }
    if (sql.includes('UPDATE direct_sales') && sql.includes('outstanding_amount')) {
      const sale = directSales.find((candidate) => candidate.id === values[2]);
      if (sale) {
        sale.outstanding_amount = values[0];
        sale.customer_receipt_status = values[1];
        customerUpdates.push({ id: sale.id, outstanding: values[0], paid: values[1] });
      }
      return { rows: [], rowCount: sale ? 1 : 0 };
    }
    if (sql.includes('FROM customer_receipts cr') && sql.includes('WHERE cr.organization_id = $1')) {
      const rows = receipts.filter((receipt) => receipt.organization_id === values[0]);
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM customer_receipts') && sql.includes('WHERE organization_id = $1')) {
      const max = receipts
        .filter((receipt) => receipt.organization_id === values[0])
        .reduce((current, receipt) => {
          const suffix = Number(/(\d+)$/.exec(receipt.receipt_no)?.[1] ?? 0);
          return Math.max(current, suffix);
        }, 0);
      return { rows: [{ next_no: max + 1 }], rowCount: 1 };
    }
    throw new Error(`Unexpected customer-receipt pool SQL: ${sql}`);
  };

  pool.connect = async () => {
    let pendingReceipt;
    let lockedOrganization;
    let released = false;
    return {
      async query(query, values = []) {
        const sql = typeof query === 'string' ? query : query.text;
        if (sql === 'BEGIN') return { rows: [], rowCount: 0 };
        if (sql === 'COMMIT') {
          if (pendingReceipt) receipts.push(pendingReceipt);
          if (lockedOrganization) {
            releaseOrganizationLock(lockedOrganization);
            lockedOrganization = undefined;
          }
          return { rows: [], rowCount: 0 };
        }
        if (sql === 'ROLLBACK') {
          pendingReceipt = undefined;
          if (lockedOrganization) {
            releaseOrganizationLock(lockedOrganization);
            lockedOrganization = undefined;
          }
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('FROM organizations') && sql.includes('FOR UPDATE')) {
          await acquireOrganizationLock(values[0]);
          lockedOrganization = values[0];
          const exists = organizations.includes(values[0]);
          return { rows: exists ? [{ id: values[0] }] : [], rowCount: exists ? 1 : 0 };
        }
        if (sql.includes('SELECT COALESCE(MAX(CAST(SUBSTRING(receipt_no')) {
          const max = receipts
            .filter((receipt) => receipt.organization_id === values[0])
            .reduce((current, receipt) => {
              const suffix = Number(/(\d+)$/.exec(receipt.receipt_no)?.[1] ?? 0);
              return Math.max(current, suffix);
            }, 0);
          return { rows: [{ next_no: max + 1 }], rowCount: 1 };
        }
        if (sql.includes('SELECT 1 FROM customer_receipts')) {
          const duplicate = receipts.some((receipt) =>
            receipt.organization_id === values[0] && receipt.receipt_no === values[1]);
          return { rows: duplicate ? [{ '?column?': 1 }] : [], rowCount: duplicate ? 1 : 0 };
        }
        if (sql.includes('INSERT INTO customer_receipts')) {
          pendingReceipt = {
            id: `receipt-${receipts.length + 1}`,
            receipt_no: values[0],
            customer_id: values[1],
            customer_name: 'Customer',
            receipt_date: values[2],
            invoice_mode: values[3],
            invoice_no: values[4],
            amount: values[5],
            payment_mode: values[6],
            bank_account_id: values[7],
            remarks: values[8],
            approved: false,
            organization_id: values[11],
          };
          return { rows: [pendingReceipt], rowCount: 1 };
        }
        throw new Error(`Unexpected customer-receipt transaction SQL: ${sql}`);
      },
      release() {
        if (released) return;
        released = true;
        if (lockedOrganization) releaseOrganizationLock(lockedOrganization);
      },
    };
  };

  return { receipts, directSales, customerUpdates };
}

function receiptPayload(overrides = {}) {
  return {
    receipt_no: 'RCP-01',
    customer_id: 'customer-a',
    receipt_date: '2026-10-27',
    invoice_mode: 'Cumulative',
    invoice_no: null,
    amount: 5000,
    payment_mode: 'Cash',
    bank_account_id: 'cash-a',
    organization_id: 'org-a',
    ...overrides,
  };
}

function requestFor(organizationId, body = {}) {
  return {
    body,
    header(name) {
      return name.toLowerCase() === 'x-organization-id' ? organizationId : undefined;
    },
  };
}

test.afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

test('receipt numbering is organization-scoped and keeps historical receipts', async () => {
  const historical = {
    id: 'old-receipt',
    receipt_no: 'RCP-01',
    customer_id: 'customer-a',
    organization_id: 'org-a',
    amount: 100,
  };
  const database = createReceiptDatabase({ receipts: [historical] });

  assert.equal(await receiptRepo.getNextReceiptNoRepo('org-a'), 'RCP-02');
  assert.equal(await receiptRepo.getNextReceiptNoRepo('org-b'), 'RCP-01');

  const nextA = await receiptRepo.createCustomerReceiptRepo(receiptPayload({
    receipt_no: 'RCP-02',
    amount: 250,
  }));
  const firstB = await receiptRepo.createCustomerReceiptRepo(receiptPayload({
    organization_id: 'org-b',
    receipt_no: 'RCP-01',
    amount: 300,
  }));

  assert.equal(nextA.receipt_no, 'RCP-02');
  assert.equal(firstB.receipt_no, 'RCP-01');
  assert.equal(database.receipts.length, 3);
  assert.deepEqual(database.receipts[0], historical);
});

test('duplicate receipt number in the same organization returns HTTP 409', async () => {
  createReceiptDatabase({
    receipts: [{
      id: 'existing',
      receipt_no: 'RCP-01',
      customer_id: 'customer-a',
      organization_id: 'org-a',
      amount: 100,
    }],
  });
  let statusCode;
  let responseBody;
  const response = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  await receiptController.createCustomerReceiptHandler(
    requestFor('org-a', receiptPayload()),
    response,
  );

  assert.equal(statusCode, 409);
  assert.equal(responseBody.code, 'CUSTOMER_RECEIPT_NUMBER_CONFLICT');
  assert.match(responseBody.message, /already exists in this organization/i);
});

test('concurrent requests with the same generated number cannot create duplicate receipts', async () => {
  const database = createReceiptDatabase();
  const [numberA, numberB] = await Promise.all([
    receiptRepo.getNextReceiptNoRepo('org-a'),
    receiptRepo.getNextReceiptNoRepo('org-a'),
  ]);
  assert.equal(numberA, 'RCP-01');
  assert.equal(numberB, 'RCP-01');

  const results = await Promise.allSettled([
    receiptRepo.createCustomerReceiptRepo(receiptPayload({ receipt_no: numberA })),
    receiptRepo.createCustomerReceiptRepo(receiptPayload({ receipt_no: numberB })),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
  assert.equal(database.receipts.length, 1);
});

test('concurrent server-generated numbers are allocated sequentially within the organization', async () => {
  const database = createReceiptDatabase();
  const [first, second] = await Promise.all([
    receiptRepo.createCustomerReceiptRepo(receiptPayload({ receipt_no: '' })),
    receiptRepo.createCustomerReceiptRepo(receiptPayload({ receipt_no: '' })),
  ]);

  assert.deepEqual(
    [first.receipt_no, second.receipt_no].sort(),
    ['RCP-01', 'RCP-02'],
  );
  assert.equal(database.receipts.length, 2);
});

test('request organization scope overrides a client-supplied organization ID', async () => {
  const database = createReceiptDatabase();
  const created = await receiptService.createCustomerReceiptService(
    requestFor('org-a', receiptPayload({ organization_id: 'org-b' })),
  );

  assert.equal(created.organization_id, 'org-a');
  assert.equal(database.receipts[0].organization_id, 'org-a');
});

test('receipt creation rejects an invoice belonging to another organization', async () => {
  const database = createReceiptDatabase({
    directSales: [{
      id: 'sale-b',
      invoice_no: 'GSO-01',
      customer_id: 'customer-a',
      organization_id: 'org-b',
      approved: true,
      total_amount: 10000,
      sale_date: '2026-10-20',
    }],
  });

  await assert.rejects(
    receiptService.createCustomerReceiptService(
      requestFor('org-a', receiptPayload({
        invoice_mode: 'Invoice by Invoice',
        invoice_no: 'GSO-01',
      })),
    ),
    /Only a posted sales invoice for the selected customer can be used/,
  );
  assert.equal(database.receipts.length, 0);
});

test('receipt creation rejects an approved but unposted sales invoice', async () => {
  const database = createReceiptDatabase({
    directSales: [{
      id: 'sale-unposted',
      invoice_no: 'GSO-02',
      customer_id: 'customer-a',
      organization_id: 'org-a',
      approved: true,
      voucherPosted: false,
      total_amount: 10000,
      sale_date: '2026-10-20',
    }],
  });

  await assert.rejects(
    receiptService.createCustomerReceiptService(
      requestFor('org-a', receiptPayload({
        invoice_mode: 'Invoice by Invoice',
        invoice_no: 'GSO-02',
      })),
    ),
    /Only a posted sales invoice for the selected customer can be used/,
  );
  assert.equal(database.receipts.length, 0);
});

test('receipt creation updates invoice outstanding balance and remains visible to the scoped receipt list', async () => {
  const database = createReceiptDatabase({
    directSales: [{
      id: 'sale-a',
      invoice_no: 'GSO-01',
      customer_id: 'customer-a',
      organization_id: 'org-a',
      approved: true,
      total_amount: 10000,
      sale_date: '2026-10-20',
    }],
  });

  const created = await receiptService.createCustomerReceiptService(
    requestFor('org-a', receiptPayload({
      invoice_mode: 'Invoice by Invoice',
      invoice_no: 'GSO-01',
    })),
  );
  const listed = await receiptRepo.listCustomerReceiptsRepo('org-a');

  assert.equal(created.amount, 5000);
  assert.equal(database.directSales[0].outstanding_amount, '5000.0000');
  assert.deepEqual(database.customerUpdates, [{ id: 'sale-a', outstanding: '5000.0000', paid: false }]);
  assert.deepEqual(listed, [created]);
});

test('advance receipts are saved without invoice links and do not reduce invoice balances', async () => {
  const database = createReceiptDatabase({
    directSales: [{
      id: 'sale-a',
      invoice_no: 'GSO-01',
      customer_id: 'customer-a',
      organization_id: 'org-a',
      approved: true,
      total_amount: 10000,
      sale_date: '2026-10-20',
    }],
  });

  const created = await receiptService.createCustomerReceiptService(
    requestFor('org-a', receiptPayload({
      invoice_mode: 'Advance',
      invoice_no: 'GSO-01',
      amount: 2500,
    })),
  );

  assert.equal(created.invoice_mode, 'Advance');
  assert.equal(created.invoice_no, null);
  assert.equal(created.amount, 2500);
  assert.equal(database.directSales[0].outstanding_amount, '10000.0000');
});

test('customer receipt service rejects unsupported invoice modes', async () => {
  createReceiptDatabase();
  await assert.rejects(
    receiptService.createCustomerReceiptService(
      requestFor('org-a', receiptPayload({ invoice_mode: 'Unsupported' })),
    ),
    /Invoice mode must be Invoice by Invoice, Cumulative, or Advance/,
  );
});

test('receipt creation requires a bank or cash account that matches its payment mode', async () => {
  createReceiptDatabase({
    bankAccounts: [{ id: 'bank-a', accountType: 'Bank', ledgerAccountId: 'bank-ledger' }],
  });

  await assert.rejects(
    receiptService.createCustomerReceiptService(
      requestFor('org-a', receiptPayload({ bank_account_id: 'bank-a', payment_mode: 'Cash' })),
    ),
    /Select an active Cash account from Bank & Cash Accounts/,
  );

  await assert.rejects(
    receiptService.createCustomerReceiptService(
      requestFor('org-a', receiptPayload({ payment_mode: 'Wire' })),
    ),
    /Payment mode must be Cash or UPI/,
  );
});

test('receipt creation automatically selects the only active account matching payment mode', async () => {
  const cashDatabase = createReceiptDatabase();
  const cashReceipt = await receiptService.createCustomerReceiptService(
    requestFor('org-a', receiptPayload({ bank_account_id: null })),
  );
  assert.equal(cashReceipt.bank_account_id, 'cash-a');
  assert.equal(cashDatabase.receipts[0].bank_account_id, 'cash-a');

  createReceiptDatabase({
    bankAccounts: [
      { id: 'cash-a', accountType: 'Cash', ledgerAccountId: 'cash-ledger' },
      { id: 'bank-a', accountType: 'Bank', ledgerAccountId: 'bank-ledger' },
    ],
  });
  const bankReceipt = await receiptService.createCustomerReceiptService(
    requestFor('org-a', receiptPayload({
      bank_account_id: null,
      payment_mode: 'UPI',
    })),
  );
  assert.equal(bankReceipt.bank_account_id, 'bank-a');
});

test('receipt creation rejects automatic account selection when none or multiple accounts match', async () => {
  createReceiptDatabase({ bankAccounts: [] });
  await assert.rejects(
    receiptService.createCustomerReceiptService(
      requestFor('org-a', receiptPayload({ bank_account_id: null })),
    ),
    /No active Cash account with a valid ledger is configured in Bank & Cash Accounts/,
  );

  createReceiptDatabase({
    bankAccounts: [
      { id: 'cash-a', accountType: 'Cash', ledgerAccountId: 'cash-ledger-a' },
      { id: 'cash-b', accountType: 'Cash', ledgerAccountId: 'cash-ledger-b' },
    ],
  });
  await assert.rejects(
    receiptService.createCustomerReceiptService(
      requestFor('org-a', receiptPayload({ bank_account_id: null })),
    ),
    /More than one active Cash account is configured/,
  );
});

test('receipt approval posts one balanced finance journal and retries are idempotent', async () => {
  const receipt = {
    id: 'receipt-a',
    receipt_no: 'RCP-01',
    customer_id: 'customer-a',
    customer_name: 'Customer A',
    receipt_date: '2026-10-27',
    amount: '700.0000',
    payment_mode: 'Cash',
    bank_account_id: 'cash-a',
    approved: false,
    invoice_mode: 'Cumulative',
    invoice_no: null,
    remarks: null,
    attachment_names: null,
    attachment_files: null,
    organization_id: 'org-a',
    created_at: '2026-10-27 12:00:00',
  };
  const journals = [];
  const journalLines = [];
  const approvalInput = {
    id: receipt.id,
    organizationId: 'org-a',
    userId: 'user-a',
    branchId: 'branch-a',
  };

  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM customer_receipts receipt')) {
        return { rows: [{ ...receipt }], rowCount: 1 };
      }
      if (sql.includes('SELECT id, status FROM finance_journals')) {
        const found = journals.filter((journal) =>
          journal.organizationId === values[0]
          && journal.sourceType === values[1]
          && journal.sourceId === values[2]);
        return {
          rows: found.map((journal) => ({ id: journal.id, status: journal.status })),
          rowCount: found.length,
        };
      }
      if (sql.includes('FROM finance_bank_accounts bank_account')) {
        return {
          rows: [{
            id: 'cash-a',
            name: 'Cash Drawer',
            accountType: 'Cash',
            currencyId: 'inr',
            ledgerAccountId: 'cash-ledger',
            ledgerAccountCode: '1001',
            ledgerAccountName: 'Cash',
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM customers party')) {
        return {
          rows: [{
            partyName: 'Customer A',
            accountId: 'receivable-ledger',
            accountCode: '1200',
            accountName: 'Accounts Receivable',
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
          branchId: values[2],
          voucherNumber: values[3],
          status: 'Posted',
          sourceType: values[7],
          sourceId: values[8],
        });
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO finance_journal_lines')) {
        journalLines.push(values);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE customer_receipts')) {
        receipt.approved = true;
        return { rows: [{ ...receipt }], rowCount: 1 };
      }
      throw new Error(`Unexpected receipt approval SQL: ${sql}`);
    },
    release() {},
  });

  const approved = await receiptRepo.approveCustomerReceiptRepo(approvalInput);
  assert.equal(approved.approved, true);
  assert.equal(journals.length, 1);
  assert.equal(approved.journal_id, journals[0].id);
  assert.equal(journals[0].sourceType, 'customer-receipt');
  assert.equal(journals[0].sourceId, receipt.id);
  assert.equal(journalLines.length, 2);
  assert.deepEqual(
    journalLines.map((line) => ({ accountId: line[3], debit: line[7], credit: line[8] })),
    [
      { accountId: 'cash-ledger', debit: '700.0000', credit: '0' },
      { accountId: 'receivable-ledger', debit: '0', credit: '700.0000' },
    ],
  );

  await receiptRepo.approveCustomerReceiptRepo(approvalInput);
  assert.equal(journals.length, 1);
  assert.equal(journalLines.length, 2);
});

test('supplier receipt approval credits the supplier payable account', async () => {
  const receipt = {
    id: 'supplier-receipt-a',
    receipt_no: 'SRCP-01',
    supplier_id: 'supplier-a',
    supplier_name: 'Supplier A',
    receipt_date: '2026-10-27',
    amount: '250.0000',
    payment_mode: 'UPI',
    bank_account_id: 'bank-a',
    approved: false,
    invoice_mode: 'Advance',
    invoice_no: null,
    remarks: null,
    attachment_names: null,
    attachment_files: null,
    organization_id: 'org-a',
    created_at: '2026-10-27 12:00:00',
  };
  const journals = [];
  const journalLines = [];

  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM supplier_receipts receipt')) {
        return { rows: [{ ...receipt }], rowCount: 1 };
      }
      if (sql.includes('SELECT id, status FROM finance_journals')) {
        const found = journals.filter((journal) =>
          journal.organizationId === values[0]
          && journal.sourceType === values[1]
          && journal.sourceId === values[2]);
        return {
          rows: found.map((journal) => ({ id: journal.id, status: journal.status })),
          rowCount: found.length,
        };
      }
      if (sql.includes('FROM finance_bank_accounts bank_account')) {
        return {
          rows: [{
            id: 'bank-a',
            name: 'Operating Bank',
            accountType: 'Bank',
            currencyId: 'inr',
            ledgerAccountId: 'bank-ledger',
            ledgerAccountCode: '1002',
            ledgerAccountName: 'Bank',
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM suppliers party')) {
        return {
          rows: [{
            partyName: 'Supplier A',
            accountId: 'payable-ledger',
            accountCode: '2100',
            accountName: 'Accounts Payable',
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
          status: 'Posted',
          sourceType: values[7],
          sourceId: values[8],
        });
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO finance_journal_lines')) {
        journalLines.push(values);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE supplier_receipts')) {
        receipt.approved = true;
        return { rows: [{ ...receipt }], rowCount: 1 };
      }
      throw new Error(`Unexpected supplier receipt approval SQL: ${sql}`);
    },
    release() {},
  });

  await receiptRepo.approveSupplierReceiptRepo({
    id: receipt.id,
    organizationId: 'org-a',
    userId: 'user-a',
    branchId: null,
  });

  assert.equal(journals[0].sourceType, 'supplier-receipt');
  assert.equal(journals[0].sourceId, receipt.id);
  assert.deepEqual(
    journalLines.map((line) => ({ accountId: line[3], debit: line[7], credit: line[8] })),
    [
      { accountId: 'bank-ledger', debit: '250.0000', credit: '0' },
      { accountId: 'payable-ledger', debit: '0', credit: '250.0000' },
    ],
  );
});

test('cumulative customer receipt summary is organization-scoped and supports excluding an edited receipt', async () => {
  createReceiptDatabase({
    directSales: [
      { id: 'sale-1', invoice_no: 'SO-01', customer_id: 'customer-a', organization_id: 'org-a', approved: true, total_amount: 1000, sale_date: '2026-10-20' },
      { id: 'sale-2', invoice_no: 'SO-02', customer_id: 'customer-a', organization_id: 'org-a', approved: true, total_amount: 500, sale_date: '2026-10-21' },
      { id: 'unposted-sale', invoice_no: 'SO-05', customer_id: 'customer-a', organization_id: 'org-a', approved: true, voucherPosted: false, total_amount: 8000, sale_date: '2026-10-22' },
      { id: 'foreign-sale', invoice_no: 'SO-03', customer_id: 'customer-a', organization_id: 'org-b', approved: true, total_amount: 9000, sale_date: '2026-10-22' },
      { id: 'draft-sale', invoice_no: 'SO-04', customer_id: 'customer-a', organization_id: 'org-a', approved: false, total_amount: 8000, sale_date: '2026-10-23' },
    ],
    receipts: [
      { id: 'direct', customer_id: 'customer-a', organization_id: 'org-a', invoice_no: 'SO-01', invoice_mode: 'Invoice by Invoice', amount: 200 },
      { id: 'cumulative', customer_id: 'customer-a', organization_id: 'org-a', invoice_no: null, invoice_mode: 'Cumulative', amount: 300 },
      { id: 'advance', customer_id: 'customer-a', organization_id: 'org-a', invoice_no: null, invoice_mode: 'Advance', amount: 500 },
      { id: 'current', customer_id: 'customer-a', organization_id: 'org-a', invoice_no: null, invoice_mode: 'Cumulative', amount: 100 },
      { id: 'foreign-receipt', customer_id: 'customer-a', organization_id: 'org-b', invoice_no: null, invoice_mode: 'Cumulative', amount: 8000 },
    ],
  });

  const summary = await receiptService.getCumulativeCustomerReceiptSummaryService(
    'customer-a',
    requestFor('org-a'),
  );
  const editSummary = await receiptService.getCumulativeCustomerReceiptSummaryService(
    'customer-a',
    requestFor('org-a'),
    'current',
  );

  assert.deepEqual(summary, {
    customerId: 'customer-a',
    totalInvoices: 1500,
    paid: 600,
    outstanding: 900,
  });
  assert.deepEqual(editSummary, {
    customerId: 'customer-a',
    totalInvoices: 1500,
    paid: 500,
    outstanding: 1000,
  });
});

test('forward migration guards scoped duplicates and replaces only the legacy global constraint', async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(
    fileURLToPath(new URL('../../db/migrate/34_customer_receipt_number_organization_scope.sql', import.meta.url)),
    'utf8',
    ),
    readFile(fileURLToPath(new URL('../../db/deploy_fresh.sql', import.meta.url)), 'utf8'),
  ]);
  const duplicateGuard = migration.indexOf('HAVING COUNT(*) > 1');
  const constraintDrop = migration.indexOf('DROP CONSTRAINT IF EXISTS customer_receipts_receipt_no_key');
  const scopedIndex = migration.indexOf('CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_receipts_org_receipt_no');

  assert.notEqual(duplicateGuard, -1);
  assert.ok(duplicateGuard < constraintDrop);
  assert.ok(constraintDrop < scopedIndex);
  assert.match(migration, /ON customer_receipts \(organization_id, receipt_no\)/);
  assert.match(migration, /WHERE organization_id IS NOT NULL/);
  assert.equal((migration.match(/DROP CONSTRAINT/g) ?? []).length, 1);
  assert.doesNotMatch(migration, /DROP INDEX|DROP TABLE|DROP COLUMN/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM|UPDATE\s+customer_receipts/i);
  assert.match(freshSchema, /migrate\/34_customer_receipt_number_organization_scope\.sql/);
});

test('advance invoice mode is constrained in the database and included in fresh installs', async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(fileURLToPath(new URL('../../db/migrate/54_customer_receipt_advance_mode.sql', import.meta.url)), 'utf8'),
    readFile(fileURLToPath(new URL('../../db/deploy_fresh.sql', import.meta.url)), 'utf8'),
  ]);

  assert.match(migration, /customer_receipts_invoice_mode_check/);
  assert.match(migration, /'Invoice by Invoice'/);
  assert.match(migration, /'Cumulative'/);
  assert.match(migration, /'Advance'/);
  assert.match(freshSchema, /migrate\/54_customer_receipt_advance_mode\.sql/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|DELETE\s+FROM/i);
});

test('receipt bank-account migration keeps references organization-scoped and is included in fresh installs', async () => {
  const [migration, freshSchema] = await Promise.all([
    readFile(fileURLToPath(new URL('../../db/migrate/69_receipt_bank_accounts.sql', import.meta.url)), 'utf8'),
    readFile(fileURLToPath(new URL('../../db/deploy_fresh.sql', import.meta.url)), 'utf8'),
  ]);

  assert.match(migration, /customer_receipts[\s\S]*bank_account_id UUID/);
  assert.match(migration, /supplier_receipts[\s\S]*bank_account_id UUID/);
  assert.match(migration, /REFERENCES public\.finance_bank_accounts\(id, organization_id\)/);
  assert.match(freshSchema, /migrate\/69_receipt_bank_accounts\.sql/);
});

test('backend startup rejects globally unique customer receipt numbers', async () => {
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
          has_global_receipt_number_unique: true,
          has_org_scoped_receipt_number_index: true,
        }],
      };
    }
    return { rows: [] };
  };

  await assert.rejects(
    initializeDatabase(),
    /Customer receipt numbers must be organization-scoped/,
  );
});
