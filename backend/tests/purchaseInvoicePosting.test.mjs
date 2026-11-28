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

function mockPurchaseInvoiceVoucher(
  status = 'Approved',
  overrides = {},
  includeChargeMappings = true,
  includeInventoryMapping = true,
) {
  const seen = [];
  let insertedLines = 0;
  const insertedLineValues = [];
  let inventoryStockApplied = false;
  let postedJournal = false;
  const purchaseOrderInventoryStockSource = overrides.purchaseOrderInventoryStockSource ?? 'none';
  const invoice = {
    id: invoiceId,
    invoiceNo: 'PI-01',
    invoiceDate: '2026-03-01',
    grandTotal: '125.5000',
    loadingCost: '0',
    applyLoadingCostInventory: false,
    marketCess: '0',
    applyMarketCessInventory: false,
    bagsAndSticks: '0',
    applyBagsAndSticksInventory: false,
    freight: '0',
    applyFreightInventory: false,
    status,
    supplierId: 'SUP-1',
    supplierName: 'Supplier One',
    supplierAccountId: null,
    branchId,
    branchName: 'Main Branch',
    purchaseOrderId: null,
    ...overrides,
  };

  pool.connect = async () => ({
    async query(sql, values = []) {
      const text = typeof sql === 'string' ? sql : sql.text;
      seen.push({ text, values });
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(text)) return { rows: [], rowCount: 0 };
      if (text.includes('FROM purchase_invoices pi')) return { rows: [invoice], rowCount: 1 };
      if (text.includes('FROM branches b')) return { rows: [{ id: branchId }], rowCount: 1 };
      if (text.includes('FROM finance_journals') && text.includes("source_type = 'purchase-invoice'")) {
        return {
          rows: postedJournal ? [{
            id: 'journal-1',
            voucherNumber: 'JV-000014',
            date: '2026-03-01',
            reference: 'PI-01',
            description: 'Purchase Invoice through PI-01',
            status: 'Posted',
          }] : [],
          rowCount: postedJournal ? 1 : 0,
        };
      }
      if (text.includes('FROM finance_journal_lines line')) return { rows: [], rowCount: 0 };
      if (text.includes('FROM finance_periods')) return { rows: [], rowCount: 0 };
      if (text.includes('SELECT inventory_stock_applied AS "inventoryStockApplied"')) {
        return { rows: [{ inventoryStockApplied }], rowCount: 1 };
      }
      if (text.includes('FROM purchase_invoice_items')) {
        return {
          rows: [{ itemId: 'ITEM-1', quantity: '3', pieces: '6', purchaseAmount: '60' }],
          rowCount: 1,
        };
      }
      if (text.includes('SELECT code FROM items')) return { rows: [{ code: 'ITEM-1' }], rowCount: 1 };
      if (text.includes('FROM branches WHERE')) return { rows: [{ branchName: 'Main Branch' }], rowCount: 1 };
      if (text.includes('FROM purchase_orders') && text.includes('inventory_stock_source')) {
        return { rows: [{ inventoryStockSource: purchaseOrderInventoryStockSource }], rowCount: 1 };
      }
      if (text.includes('SELECT item_id AS "itemId", base_cost AS "baseCost"')) {
        return { rows: [{ itemId: 'ITEM-1', baseCost: '10' }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO item_branch_stock')) return { rows: [], rowCount: 1 };
      if (text.includes('UPDATE items SET branch_wise_stock')) return { rows: [], rowCount: 1 };
      if (text.includes('DELETE FROM item_stock_ledger')) return { rows: [], rowCount: 0 };
      if (text.includes('INSERT INTO item_stock_ledger')) return { rows: [], rowCount: 1 };
      if (text.includes('UPDATE purchase_orders') && text.includes('inventory_stock_source')) {
        return { rows: [], rowCount: 1 };
      }
      if (text.includes('finance_account_mappings mapping') && text.includes('suppliers supplier')) {
        const supplierAccountFallsBackToPurchaseMapping =
          text.includes('LEFT JOIN finance_accounts supplier_account')
          && text.includes('supplier_account.is_active = TRUE')
          && text.includes('COALESCE(supplier_account.id, mapping.credit_account_id)');
        if (invoice.supplierAccountId && !supplierAccountFallsBackToPurchaseMapping) {
          return { rows: [], rowCount: 0 };
        }
        return {
          rows: [{
            creditAccountId: 'payable-account',
            creditAccountCode: 'AP',
            creditAccountName: 'Accounts Payable',
          }],
          rowCount: 1,
        };
      }
      if (text.includes('FROM public.account_mappings mapping')) {
        if (values.length === 3) {
          return {
            rows: includeInventoryMapping ? [{
              mappingId: 4,
              accountId: 'inventory-account',
              accountCode: 'INV',
              accountName: 'Inventory',
              accountType: 'Assets',
            }] : [],
            rowCount: includeInventoryMapping ? 1 : 0,
          };
        }
        if (!includeChargeMappings) return { rows: [], rowCount: 0 };
        return {
          rows: [
            ...(values[1].includes(44) ? [{
              mappingId: 44,
              accountId: 'loading-account',
              accountCode: 'EX-LOAD',
              accountName: 'Loading Cost',
            }] : []),
            ...(values[1].includes(45) ? [{
              mappingId: 45,
              accountId: 'cess-account',
              accountCode: 'EX-CESS',
              accountName: 'Market Cess',
            }] : []),
            ...(values[1].includes(46) ? [{
              mappingId: 46,
              accountId: 'bags-account',
              accountCode: 'EX-BAGS',
              accountName: 'Bags & Sticks',
            }] : []),
            ...(values[1].includes(47) ? [{
              mappingId: 47,
              accountId: 'freight-account',
              accountCode: 'EX-FREIGHT',
              accountName: 'Freight',
            }] : []),
          ],
          rowCount: values[1].length,
        };
      }
      if (text.includes('FROM public.business_units')) {
        return { rows: [{ id: '00000000-0000-4000-8000-000000000002' }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO public.account_mappings')) {
        return { rows: [], rowCount: 4 };
      }
      if (text.includes('UPDATE public.account_mappings AS mapping')) {
        return { rows: [], rowCount: 4 };
      }
      if (text.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (text.includes('SELECT voucher_prefix FROM finance_settings')) {
        return { rows: [{ voucher_prefix: 'JV' }], rowCount: 1 };
      }
      if (text.includes('SELECT COALESCE(MAX(NULLIF(substring(voucher_number')) {
        return { rows: [{ next: 14 }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_journals')) {
        postedJournal = true;
        return { rows: [{ id: 'journal-1' }], rowCount: 1 };
      }
      if (text.includes('INSERT INTO finance_journal_lines')) {
        insertedLines += 1;
        insertedLineValues.push(values);
        return { rows: [], rowCount: 1 };
      }
      if (text.includes("UPDATE purchase_invoices SET status = 'Posted'")) {
        return { rows: [{ id: invoiceId }], rowCount: 1 };
      }
      if (text.includes('SET inventory_stock_applied = TRUE')) {
        inventoryStockApplied = true;
        return { rows: [], rowCount: 1 };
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
  return {
    seen,
    insertedLineValues,
    get insertedLines() { return insertedLines; },
    get inventoryStockApplied() { return inventoryStockApplied; },
  };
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
  const inventoryMappingQuery = mocked.seen.find(({ text, values }) => (
    text.includes('FROM public.account_mappings mapping')
    && text.includes('account_mapping_id = ANY($3::integer[])')
    && values[2]?.includes(4)
  ));
  assert.ok(inventoryMappingQuery);
  assert.equal(inventoryMappingQuery.values[2][0], 4);
  assert.equal(
    mocked.seen.some(({ text }) => text.includes("transaction_type = 'Inventory Adjustments'")),
    false,
  );
});

test('purchase voucher falls back to the active Purchase mapping when supplier account is inactive', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {
    supplierAccountId: 'inactive-supplier-account',
  });

  const voucher = await finance.getPurchaseInvoiceVoucher(request());

  assert.equal(voucher.lines.at(-1).accountName, 'Accounts Payable');
  const mappingQuery = mocked.seen.find(({ text }) => (
    text.includes('finance_account_mappings mapping') && text.includes('suppliers supplier')
  ));
  assert.ok(mappingQuery);
  assert.match(mappingQuery.text, /supplier_account\.is_active = TRUE/);
  assert.match(mappingQuery.text, /COALESCE\(supplier_account\.id, mapping\.credit_account_id\)/);
});

test('purchase voucher requires an active Inventory Account mapping', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {}, true, false);

  await assert.rejects(
    finance.getPurchaseInvoiceVoucher(request()),
    (error) => error.statusCode === 409 && /Inventory Account in Accounts Mapping/.test(error.message),
  );
  assert.equal(
    mocked.seen.some(({ text }) => text.includes('finance_account_mappings mapping')),
    false,
  );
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
  const quantityStockInsert = mocked.seen.find(({ text }) => (
    text.includes('INSERT INTO item_branch_stock') && text.includes('branch_name, stock)')
  ));
  assert.ok(quantityStockInsert);
  assert.equal(quantityStockInsert.values[4], branchId);
  assert.equal(quantityStockInsert.values[6], 3);
  assert.ok(mocked.seen.some(({ text }) => text.includes('UPDATE items SET branch_wise_stock')));
  assert.ok(mocked.seen.some(({ text }) => text.includes('INSERT INTO item_stock_ledger')));
  assert.equal(mocked.inventoryStockApplied, true);
  assert.ok(mocked.seen.some(({ text }) => text === 'COMMIT'));
});

test('posting a linked invoice does not double-count quantity already added by its purchase order', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {
    purchaseOrderId: 'PO-1',
    purchaseOrderInventoryStockSource: 'purchase_order',
  });

  await finance.postPurchaseInvoiceVoucher(request());

  assert.equal(
    mocked.seen.some(({ text }) => (
      text.includes('INSERT INTO item_branch_stock') && text.includes('branch_name, stock)')
    )),
    false
  );
  assert.equal(mocked.seen.some(({ text }) => text.includes('UPDATE items SET branch_wise_stock')), false);
  const purchaseOrderQuery = mocked.seen.find(({ text }) => (
    text.includes('FROM purchase_orders') && text.includes('inventory_stock_source')
  ));
  assert.ok(purchaseOrderQuery);
  assert.equal(purchaseOrderQuery.values[0], 'PO-1');
});

test('posting a linked invoice adds quantity when its purchase order has not added stock', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {
    purchaseOrderId: 'PO-1',
    purchaseOrderInventoryStockSource: 'none',
  });

  await finance.postPurchaseInvoiceVoucher(request());

  const quantityStockInsert = mocked.seen.find(({ text }) => (
    text.includes('INSERT INTO item_branch_stock') && text.includes('branch_name, stock)')
  ));
  assert.ok(quantityStockInsert);
  assert.equal(quantityStockInsert.values[6], 3);
  const markInvoiceStockSource = mocked.seen.find(({ text }) => text.includes('SET inventory_stock_source = $1'));
  assert.ok(markInvoiceStockSource);
  assert.equal(markInvoiceStockSource.values[0], 'purchase_invoice');
  assert.equal(markInvoiceStockSource.values[1], 'PO-1');
});

test('repeating purchase invoice posting does not add its stock a second time', async () => {
  const mocked = mockPurchaseInvoiceVoucher();

  await finance.postPurchaseInvoiceVoucher(request());
  await finance.postPurchaseInvoiceVoucher(request());

  assert.equal(
    mocked.seen.filter(({ text }) => text.includes('INSERT INTO item_branch_stock')).length,
    2
  );
  assert.equal(
    mocked.seen.filter(({ text }) => text.includes('SET inventory_stock_applied = TRUE')).length,
    1
  );
});

test('applied invoice charges are included in the inventory debit', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {
    grandTotal: '256000.0000',
    loadingCost: '5000.0000',
    applyLoadingCostInventory: true,
    freight: '6000.0000',
    applyFreightInventory: true,
  });

  const voucher = await finance.getPurchaseInvoiceVoucher(request());

  assert.deepEqual(
    voucher.lines.map(({ accountName, debit, credit }) => ({ accountName, debit, credit })),
    [
      { accountName: 'Inventory', debit: '256000.0000', credit: '0' },
      { accountName: 'Accounts Payable', debit: '0', credit: '256000.0000' },
    ],
  );
  assert.equal(voucher.debitTotal, '256000.0000');
  assert.equal(voucher.creditTotal, '256000.0000');
  assert.equal(mocked.seen.some(({ text, values }) => (
    text.includes('FROM public.account_mappings mapping') && Array.isArray(values[1])
  )), false);
});

test('non-inventory charges use their mapped debit accounts and keep the inventory total separate', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {
    grandTotal: '256000.0000',
    loadingCost: '5000.0000',
    applyLoadingCostInventory: true,
    marketCess: '1000.0000',
    applyMarketCessInventory: true,
    bagsAndSticks: '2000.0000',
    freight: '6000.0000',
  });

  const voucher = await finance.getPurchaseInvoiceVoucher(request());

  assert.deepEqual(
    voucher.lines.map(({ accountName, debit, credit }) => ({ accountName, debit, credit })),
    [
      { accountName: 'Inventory', debit: '248000.0000', credit: '0' },
      { accountName: 'Bags & Sticks', debit: '2000.0000', credit: '0' },
      { accountName: 'Freight', debit: '6000.0000', credit: '0' },
      { accountName: 'Accounts Payable', debit: '0', credit: '256000.0000' },
    ],
  );
  assert.equal(voucher.debitTotal, '256000.0000');
  assert.equal(voucher.creditTotal, '256000.0000');
  const chargeProvision = mocked.seen.find(({ text }) => text.includes('INSERT INTO public.account_mappings'));
  const chargeMappingLookup = mocked.seen.find(({ text, values }) => (
    text.includes('FROM public.account_mappings mapping') && Array.isArray(values[1])
  ));
  assert.ok(chargeProvision);
  assert.ok(chargeMappingLookup);
  assert.deepEqual(chargeMappingLookup.values[1], [46, 47]);
});

test('all unapplied charges post separately using the configured Accounts Mapping accounts', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {
    grandTotal: '256000.0000',
    loadingCost: '5000.0000',
    marketCess: '1000.0000',
    bagsAndSticks: '2000.0000',
    freight: '6000.0000',
  });

  const voucher = await finance.getPurchaseInvoiceVoucher(request());

  assert.deepEqual(
    voucher.lines.map(({ accountName, debit, credit }) => ({ accountName, debit, credit })),
    [
      { accountName: 'Inventory', debit: '242000.0000', credit: '0' },
      { accountName: 'Loading Cost', debit: '5000.0000', credit: '0' },
      { accountName: 'Market Cess', debit: '1000.0000', credit: '0' },
      { accountName: 'Bags & Sticks', debit: '2000.0000', credit: '0' },
      { accountName: 'Freight', debit: '6000.0000', credit: '0' },
      { accountName: 'Accounts Payable', debit: '0', credit: '256000.0000' },
    ],
  );
  const chargeMappingLookup = mocked.seen.find(({ text, values }) => (
    text.includes('FROM public.account_mappings mapping') && Array.isArray(values[1])
  ));
  assert.ok(chargeMappingLookup);
  assert.deepEqual(chargeMappingLookup.values[1], [44, 45, 46, 47]);
});

test('unapplied charges require an account selected in Accounts Mapping', async () => {
  const mocked = mockPurchaseInvoiceVoucher('Approved', {
    grandTotal: '130.5000',
    loadingCost: '5.0000',
  }, false);
  const chargeMappingQuery = mocked.seen;

  await assert.rejects(
    finance.getPurchaseInvoiceVoucher(request()),
    (error) => error.statusCode === 409 && /Loading Cost/.test(error.message),
  );
  assert.ok(chargeMappingQuery.some(({ text }) => text.includes('FROM public.account_mappings mapping')));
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
