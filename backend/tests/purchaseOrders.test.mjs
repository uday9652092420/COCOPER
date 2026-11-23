import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';

process.env.JWT_SECRET = 'purchase-order-scope-test-secret';

const [
  { default: express },
  { pool },
  { generateAuthToken },
  { listPurchaseOrdersRepo, getPurchaseOrderByIdRepo, createPurchaseOrderRepo },
  controller,
  routes,
  { errorHandler },
] = await Promise.all([
  import('express'),
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/purchase-orders/purchaseOrder.repository.ts'),
  import('../src/modules/purchase-orders/purchaseOrder.controller.ts'),
  import('../src/modules/purchase-orders/purchaseOrder.routes.ts'),
  import('../src/middleware/errorHandler.ts'),
]);

const originalQuery = pool.query;
const originalConnect = pool.connect;

function makeRequest(token, organizationId, body = {}) {
  return {
    query: {},
    body,
    params: {},
    header(name) {
      if (name.toLowerCase() === 'authorization') return `Bearer ${token}`;
      if (name.toLowerCase() === 'x-organization-id') return organizationId;
      return undefined;
    },
  };
}

function makeResponse() {
  return {
    statusCode: 0,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

const orgToken = generateAuthToken({
  id: 'user-a',
  username: 'user-a',
  role: 'Manager',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

const ownerToken = generateAuthToken({
  id: 'owner-a',
  username: 'owner-a',
  role: 'OWNER',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

async function startPurchaseOrderApi() {
  const app = express();
  app.use(express.json());
  app.use('/api/purchase-orders', routes.default);
  app.use(errorHandler);
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}/api`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

test.afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});

test('purchase-order listing is organization-scoped and retains converted records once', async () => {
  const persistedRows = [
    {
      id: 'web-po',
      poNumber: 'WPO-01',
      organizationId: 'org-a',
      convertedToSalesOrder: false,
      lines: [],
    },
    {
      id: 'mobile-po',
      poNumber: 'MPO-01',
      organizationId: 'org-a',
      convertedToSalesOrder: true,
      lines: [],
    },
  ];
  let listSql = '';
  let listParams = [];
  pool.query = async (query, params = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('ALTER TABLE purchase_order_items')) return { rows: [], rowCount: 0 };
    assert.match(sql, /FROM purchase_orders po/);
    listSql = sql;
    listParams = params;
    return { rows: persistedRows, rowCount: persistedRows.length };
  };

  const rows = await listPurchaseOrdersRepo('org-a');

  assert.deepEqual(rows.map((row) => row.id), ['web-po', 'mobile-po']);
  assert.equal(rows.find((row) => row.id === 'mobile-po').convertedToSalesOrder, true);
  assert.deepEqual(listParams, ['org-a']);
  assert.match(listSql, /WHERE po\.organization_id = \$1 GROUP BY po\.id/);
  assert.match(listSql, /so\.source_po_id = po\.id/);
  assert.match(listSql, /WHERE so\.source_po_id = po\.id/);
  assert.doesNotMatch(listSql, /po\.organization_id IS NULL/);
  assert.doesNotMatch(listSql, /po\.status\s*=/i);
});

test('new purchase orders defer branch stock changes until a purchase invoice is saved', async () => {
  let purchaseOrderInsertSql = '';
  let stockInsertExecuted = false;
  pool.query = async (query) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM purchase_orders po')) {
      return {
        rows: [{
          id: 'po-stock',
          poNumber: 'PO-STOCK',
          organizationId: 'org-a',
          supplierId: 'supplier-a',
          branchId: 'branch-a',
          purchaseOrderInvoiceStatus: false,
          lines: [],
        }],
        rowCount: 1,
      };
    }
    throw new Error(`Unexpected purchase-order query: ${sql}`);
  };
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql.includes('INSERT INTO purchase_orders')) purchaseOrderInsertSql = sql;
      if (sql.includes('INSERT INTO item_branch_stock')) stockInsertExecuted = true;
      if (sql.includes('FROM purchase_orders po') && sql.includes('inventory_stock_source')) {
        return { rows: [{ inventoryStockSource: 'none', converted: false }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  });

  await createPurchaseOrderRepo({
    id: 'po-stock',
    poNumber: 'PO-STOCK',
    organizationId: 'org-a',
    supplierId: 'supplier-a',
    branchId: 'branch-a',
    warehouseId: '',
    date: '2026-11-21',
    status: 'Draft',
    mode: 'tonage',
    lines: [{ itemId: 'item-a', quantity: 3 }],
  });

  assert.match(purchaseOrderInsertSql, /inventory_stock_source/);
  assert.match(purchaseOrderInsertSql, /'none'/);
  assert.equal(stockInsertExecuted, false);
});

test('purchase-order list rejects a client-selected organization outside token scope', async () => {
  let purchaseOrderQueryExecuted = false;
  pool.query = async (query) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM purchase_orders')) purchaseOrderQueryExecuted = true;
    return { rows: [], rowCount: 0 };
  };
  const response = makeResponse();
  let forwardedError;

  await controller.listPurchaseOrdersHandler(
    makeRequest(orgToken, 'org-b'),
    response,
    (error) => { forwardedError = error; },
  );

  assert.equal(purchaseOrderQueryExecuted, false);
  assert.equal(forwardedError?.statusCode, 403);
});

test('purchase-order detail API returns only the linked Sales Order for its organization', async (t) => {
  const persistedSalesOrder = {
    id: 'so-mobile',
    soNumber: 'RSO-02',
    organizationId: 'org-a',
    customerId: 'customer-a',
    customerName: 'Customer A',
    date: '2026-10-26',
    remarks: 'Mobile conversion',
    sourcePOId: 'po-mobile',
    poNumber: 'RPO-04',
    mode: 'tonage',
    status: 'Approved',
    totalAmount: 130500,
    lines: [{
      id: 'soi-1',
      itemId: 'item-a',
      itemName: 'Item A',
      quantity: 10,
      discount: 0,
      actualQuantity: 10,
      saleCost: 13050,
      saleAmount: 130500,
      amount: 130500,
    }],
  };
  let detailSql = '';
  let detailParams = [];
  let detailRecord = {
    id: 'po-mobile',
    poNumber: 'RPO-04',
    organizationId: 'org-a',
    supplierId: 'supplier-a',
    branchId: 'branch-a',
    warehouseId: '',
    date: '2026-10-26',
    remarks: '',
    status: 'Approved',
    purchaseOrderInvoiceStatus: false,
    convertedToSalesOrder: true,
    salesOrder: persistedSalesOrder,
    mode: 'tonage',
    lines: [],
  };
  const configureDetailQuery = () => {
    pool.query = async (query, values = []) => {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
      if (sql.includes('ALTER TABLE purchase_order_items')) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM purchase_orders po')) {
        detailSql = sql;
        detailParams = values;
        return {
          rows: detailRecord ? [detailRecord] : [],
          rowCount: detailRecord ? 1 : 0,
        };
      }
      throw new Error(`Unexpected purchase-order detail SQL: ${sql}`);
    };
  };

  await t.test('detail uses source_po_id and same-organization scope, returning persisted fields', async () => {
    configureDetailQuery();
    const record = await getPurchaseOrderByIdRepo('po-mobile', 'org-a');
    assert.deepEqual(record.salesOrder, persistedSalesOrder);
    assert.deepEqual(detailParams, ['po-mobile', 'org-a']);
    assert.match(detailSql, /so\.source_po_id = po\.id/);
    assert.match(detailSql, /so\.organization_id = po\.organization_id/);
    assert.match(detailSql, /po\.id = \$1 AND po\.organization_id = \$2/);
    assert.match(detailSql, /ORDER BY so\.created_at DESC NULLS LAST, so\.id DESC/);
    assert.match(detailSql, /LIMIT 1/);
    assert.match(detailSql, /'soNumber', so\.so_number/);
    assert.match(detailSql, /'branchId', po\.branch_id/);
    assert.match(detailSql, /'date', so\.so_date/);
    assert.match(detailSql, /'customerName', customer\.name/);
    assert.match(detailSql, /'remarks', so\.remarks/);
    assert.match(detailSql, /'sourcePOId', so\.source_po_id/);
    assert.match(detailSql, /CASE WHEN UPPER\(so\.status\) = 'APPROVED' THEN 'Approved' ELSE 'Draft' END/);
    assert.match(detailSql, /'totalAmount', COALESCE\([\s\S]*SELECT SUM\(sales_line\.sale_amount\)[\s\S]*sales_line\.sales_order_id = so\.id/);
    assert.match(detailSql, /'saleCost', soi\.sale_cost/);
    assert.match(detailSql, /'discount', soi\.discount/);
    assert.match(detailSql, /'saleAmount', soi\.sale_amount/);
    assert.match(detailSql, /'quantity', soi\.quantity/);
    assert.match(detailSql, /'itemName', item\.name/);
  });

  await t.test('Web edit detail endpoint returns the converted mobile Sales Order', async () => {
    configureDetailQuery();
    const api = await startPurchaseOrderApi();
    try {
      const response = await fetch(`${api.baseUrl}/purchase-orders/po-mobile`, {
        headers: { authorization: `Bearer ${ownerToken}` },
      });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.id, 'po-mobile');
      assert.deepEqual(body.salesOrder, persistedSalesOrder);
    } finally {
      await api.close();
    }
  });

  await t.test('a PO without a conversion returns null, not an unrelated or stale Sales Order', async () => {
    configureDetailQuery();
    detailRecord = {
      ...detailRecord,
      convertedToSalesOrder: false,
      salesOrder: null,
    };
    const record = await getPurchaseOrderByIdRepo('po-mobile', 'org-a');
    assert.equal(record.salesOrder, null);
    const api = await startPurchaseOrderApi();
    try {
      const response = await fetch(`${api.baseUrl}/purchase-orders/po-mobile`, {
        headers: { authorization: `Bearer ${ownerToken}` },
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).salesOrder, null);
    } finally {
      await api.close();
    }
  });

  await t.test('cross-organization detail requests are denied before querying Purchase Orders', async () => {
    let purchaseOrderQueryExecuted = false;
    pool.query = async (query) => {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
      if (sql.includes('FROM purchase_orders po')) purchaseOrderQueryExecuted = true;
      return { rows: [], rowCount: 0 };
    };
    const api = await startPurchaseOrderApi();
    try {
      const response = await fetch(`${api.baseUrl}/purchase-orders/po-mobile`, {
        headers: {
          authorization: `Bearer ${ownerToken}`,
          'x-organization-id': 'org-b',
        },
      });
      assert.equal(response.status, 403);
      assert.equal(purchaseOrderQueryExecuted, false);
    } finally {
      await api.close();
    }
  });
});

test('Web Purchase Order detail service returns the linked Sales Order from the detail API unchanged', async () => {
  const { getPurchaseOrder } = await import(
    '../../src/services/purchaseorderservices/purchaseOrder.service.ts'
  );
  const responseBody = {
    id: 'po-mobile',
    organizationId: 'org-a',
    salesOrder: {
      id: 'so-mobile',
      soNumber: 'RSO-02',
      sourcePOId: 'po-mobile',
      status: 'Approved',
      totalAmount: 130500,
      lines: [{ itemId: 'item-a', quantity: 10, saleCost: 13050, saleAmount: 130500 }],
    },
  };
  const originalFetch = globalThis.fetch;
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
    return { ok: true, json: async () => responseBody };
  };

  try {
    const result = await getPurchaseOrder('po-mobile');
    assert.equal(requestedUrl, 'http://localhost:4004/api/purchase-orders/po-mobile');
    assert.deepEqual(result.salesOrder, responseBody.salesOrder);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('purchase-order creation uses authenticated organization scope', async () => {
  let insertedOrganizationId;
  pool.query = async (query) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM purchase_orders po')) {
      return {
        rows: [{
          id: 'mobile-po',
          poNumber: 'MPO-01',
          organizationId: 'org-a',
          supplierId: 'supplier-a',
          branchId: null,
          warehouseId: '',
          date: '2026-10-26',
          remarks: '',
          status: 'Draft',
          purchaseOrderInvoiceStatus: false,
          convertedToSalesOrder: false,
          mode: 'tonage',
          lines: [],
        }],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  };
  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql.includes('INSERT INTO purchase_orders')) insertedOrganizationId = values[2];
      return { rows: [], rowCount: 1 };
    },
    release() {},
  });

  const response = makeResponse();
  let forwardedError;
  await controller.createPurchaseOrderHandler(
    makeRequest(orgToken, undefined, {
      id: 'mobile-po',
      poNumber: 'MPO-01',
      supplierId: 'supplier-a',
      organizationId: undefined,
      lines: [],
    }),
    response,
    (error) => { forwardedError = error; },
  );

  assert.equal(forwardedError, undefined);
  assert.equal(response.statusCode, 201);
  assert.equal(insertedOrganizationId, 'org-a');
  assert.equal(response.body.organizationId, 'org-a');
});

test('purchase-order updates validate the effective branch for mobile and web users', async (t) => {
  const mobileToken = generateAuthToken({
    id: 'user-a',
    username: 'user-a',
    role: 'Manager',
    isSuperAdmin: false,
    organizationId: 'org-a',
    client: 'mobile',
  }).token;

  async function updateOrder({ token, body, branchAssigned }) {
    let updateExecuted = false;
    let branchValidationParameters;
    const purchaseOrder = {
      id: 'po-a',
      poNumber: 'PO-01',
      organizationId: 'org-a',
      supplierId: 'supplier-a',
      branchId: 'branch-a',
      warehouseId: '',
      date: '2026-10-26',
      remarks: '',
      status: 'Draft',
      purchaseOrderInvoiceStatus: false,
      convertedToSalesOrder: false,
      mode: 'tonage',
      lines: [],
    };

    pool.query = async (query, values = []) => {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
      if (sql.includes('ALTER TABLE purchase_order_items')) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM purchase_orders po')) return { rows: [purchaseOrder], rowCount: 1 };
      if (sql.includes('FROM branches b')) {
        branchValidationParameters = values;
        return {
          rows: [{
            branch_exists: true,
            branch_assigned: values[3] ? branchAssigned : true,
          }],
          rowCount: 1,
        };
      }
      throw new Error(`Unexpected purchase-order controller SQL: ${sql}`);
    };
    pool.connect = async () => ({
      async query(query) {
        const sql = typeof query === 'string' ? query : query.text;
        if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
        if (sql.includes('FROM purchase_orders') && sql.includes('FOR UPDATE')) {
          return { rows: [{ id: 'po-a' }], rowCount: 1 };
        }
        if (sql.includes('FROM sales_orders') && sql.includes('source_po_id = $1')) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('SELECT poi.item_id')) return { rows: [], rowCount: 0 };
        if (sql.includes('UPDATE purchase_orders SET')) {
          updateExecuted = true;
          return { rows: [], rowCount: 1 };
        }
        throw new Error(`Unexpected purchase-order update SQL: ${sql}`);
      },
      release() {},
    });

    const request = makeRequest(token, undefined, body);
    request.params.id = 'po-a';
    const response = makeResponse();
    let forwardedError;
    await controller.updatePurchaseOrderHandler(
      request,
      response,
      (error) => { forwardedError = error; },
    );
    return { response, forwardedError, updateExecuted, branchValidationParameters };
  }

  await t.test('mobile user cannot update through an unassigned existing branch', async () => {
    const result = await updateOrder({
      token: mobileToken,
      body: { remarks: 'Mobile edit' },
      branchAssigned: false,
    });
    assert.equal(result.forwardedError?.statusCode, 403);
    assert.equal(result.updateExecuted, false);
    assert.deepEqual(result.branchValidationParameters, ['branch-a', 'org-a', 'user-a', true]);
  });

  await t.test('assigned mobile branch remains editable when branchId is omitted', async () => {
    const result = await updateOrder({
      token: mobileToken,
      body: { remarks: 'Mobile edit' },
      branchAssigned: true,
    });
    assert.equal(result.forwardedError, undefined);
    assert.equal(result.response.statusCode, 200);
    assert.equal(result.updateExecuted, true);
    assert.deepEqual(result.branchValidationParameters, ['branch-a', 'org-a', 'user-a', true]);
  });

  await t.test('Web branch selection remains unrestricted within the organization', async () => {
    const result = await updateOrder({
      token: orgToken,
      body: { branchId: 'branch-b', remarks: 'Web edit' },
      branchAssigned: false,
    });
    assert.equal(result.forwardedError, undefined);
    assert.equal(result.response.statusCode, 200);
    assert.equal(result.updateExecuted, true);
    assert.deepEqual(result.branchValidationParameters, ['branch-b', 'org-a', 'user-a', false]);
  });
});
