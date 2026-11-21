import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';

process.env.JWT_SECRET = 'sales-order-integration-test-secret';

const [
  { default: express },
  { pool },
  { generateAuthToken },
  routes,
  { errorHandler },
  { updateSalesOrderHandler },
  salesRepo,
  salesOrderService,
  { listSalesOrdersRepo },
  { validatePurchaseOrderBranchRepo, deletePurchaseOrderRepo },
] =
  await Promise.all([
    import('express'),
    import('../src/config/db.ts'),
    import('../src/modules/auth/auth.token.ts'),
    import('../src/modules/sales-orders/salesOrder.routes.ts'),
    import('../src/middleware/errorHandler.ts'),
    import('../src/modules/sales-orders/salesOrder.controller.ts'),
    import('../src/modules/sales-orders/salesOrder.repository.ts'),
    import('../src/modules/sales-orders/salesOrder.service.ts'),
    import('../src/modules/sales-orders/salesOrder.repository.ts'),
    import('../src/modules/purchase-orders/purchaseOrder.repository.ts'),
  ]);

const salesOrderApi = await import('../../src/services/salesorderservices/salesOrder.service.ts');
const originalQuery = pool.query;
const originalConnect = pool.connect;
const originalFetch = globalThis.fetch;
const originalWindow = globalThis.window;
const originalLocalStorage = globalThis.localStorage;

const salesToken = generateAuthToken({
  id: 'sales-user',
  username: 'sales-user',
  role: 'Manager',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

function responseOrder(id, sourcePoId, poNumber, organizationId = 'org-a', soNumber = `SO-${id}`) {
  return {
    id,
    soNumber,
    organizationId,
    customerId: 'customer-a',
    date: '2026-10-26',
    remarks: '',
    sourcePOId: sourcePoId,
    poNumber,
    mode: 'tonage',
    status: 'Draft',
    salesInvoiceStatus: false,
    totalAmount: 0,
    purchaseTotalAmount: null,
    profitLossAmount: null,
    lines: [],
  };
}

function makeTransactionDatabase({
  po = { id: 'po-a', po_number: 'PO-A', status: 'Approved', organization_id: 'org-a', branch_id: null },
  existingSalesOrders = [],
  branchValidation = { branch_exists: true, branch_assigned: true },
  failOnLineInsert = false,
} = {}) {
  const persisted = [...existingSalesOrders];
  const inserts = [];
  const branchAccessQueries = [];
  let nextId = 0;
  let lockHeld = false;
  const lockQueue = [];
  const acquire = async () => {
    if (!lockHeld) {
      lockHeld = true;
      return;
    }
    await new Promise((resolve) => lockQueue.push(resolve));
  };
  const release = () => {
    const next = lockQueue.shift();
    if (next) next();
    else lockHeld = false;
  };

  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('ALTER TABLE sales_order_items')) return { rows: [], rowCount: 0 };
    if (sql.includes('FROM sales_orders so') && sql.includes('so.id = $2')) {
      const row = persisted.find((order) =>
        order.id === values[1] && order.organizationId === values[0]);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    throw new Error(`Unexpected sales-order pool SQL: ${sql}`);
  };

  pool.connect = async () => {
    let pendingOrder;
    let ownsLock = false;
    let released = false;
    return {
      async query(query, values = []) {
        const sql = typeof query === 'string' ? query : query.text;
        if (sql === 'BEGIN') return { rows: [], rowCount: 0 };
        if (sql === 'COMMIT') {
          if (pendingOrder) {
            const existingIndex = persisted.findIndex((order) => order.id === pendingOrder.id);
            if (existingIndex >= 0) persisted[existingIndex] = pendingOrder;
            else persisted.push(pendingOrder);
          }
          if (ownsLock) {
            ownsLock = false;
            release();
          }
          return { rows: [], rowCount: 0 };
        }
        if (sql === 'ROLLBACK') {
          pendingOrder = undefined;
          if (ownsLock) {
            ownsLock = false;
            release();
          }
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('FROM purchase_orders') && sql.includes('FOR UPDATE')) {
          await acquire();
          ownsLock = true;
          const matchingPO = po.id === values[0] && po.organization_id === values[1];
          return { rows: matchingPO ? [po] : [], rowCount: matchingPO ? 1 : 0 };
        }
        if (sql.includes('FROM sales_orders') && sql.includes('source_po_id = $1')) {
          const duplicate = persisted.find((order) => order.sourcePOId === values[0]);
          return { rows: duplicate ? [duplicate] : [], rowCount: duplicate ? 1 : 0 };
        }
        if (sql.includes('FROM sales_orders so') && sql.includes('FOR UPDATE OF so')) {
          await acquire();
          ownsLock = true;
          const order = persisted.find((candidate) =>
            candidate.id === values[0] && candidate.organizationId === values[1]);
          return {
            rows: order ? [{
              source_po_id: order.sourcePOId,
              status: order.status,
              so_number: order.soNumber,
              mode: order.mode,
              branch_id: order.branchId ?? null,
            }] : [],
            rowCount: order ? 1 : 0,
          };
        }
        if (sql.includes('FROM sales_orders so') && sql.includes('WHERE so.id = $1')) {
          const order = persisted.find((candidate) =>
            candidate.id === values[0] && candidate.organizationId === values[1]);
          return { rows: order ? [order] : [], rowCount: order ? 1 : 0 };
        }
        if (sql.includes('FROM sales_orders') && sql.includes('FOR UPDATE')) {
          const order = persisted.find((candidate) =>
            candidate.id === values[0] && candidate.organizationId === values[1]);
          return {
            rows: order ? [{ source_po_id: order.sourcePOId, status: order.status }] : [],
            rowCount: order ? 1 : 0,
          };
        }
        if (sql.includes('FROM branches b') && sql.includes('branch_exists')) {
          branchAccessQueries.push({ sql, values });
          return { rows: [branchValidation], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO sales_orders')) {
          nextId += 1;
          pendingOrder = {
            ...responseOrder(values[0], values[6], values[7], values[2], values[1]),
            status: values[9],
            totalAmount: Number(values[10]),
          };
          inserts.push({ values, order: pendingOrder });
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO sales_order_items')) {
          if (failOnLineInsert) throw new Error('Simulated line-item insert failure');
          if (!pendingOrder) throw new Error('Sales Order header must be updated before inserting lines');
          pendingOrder.lines.push({
            id: values[0],
            itemId: values[2],
            quantity: values[3],
            discount: values[4],
            piecesPercentage: values[5],
            pieces: values[6],
            baseCost: values[7],
            actualQuantity: values[8],
            saleCost: values[9],
            saleAmount: values[10],
            amount: values[11],
          });
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('SELECT id FROM sales_order_items')) {
          if (!pendingOrder) {
            const existing = persisted.find((order) => order.id === values[0]);
            pendingOrder = existing ? { ...existing, lines: [...existing.lines] } : undefined;
          }
          return {
            rows: (pendingOrder?.lines ?? []).map((line, index) => ({ id: line.id ?? `existing-${index}` })),
            rowCount: pendingOrder?.lines.length ?? 0,
          };
        }
        if (sql.includes('UPDATE sales_order_items SET')) {
          const line = pendingOrder?.lines.find((candidate) => candidate.id === values[0]);
          if (!line) return { rows: [], rowCount: 0 };
          Object.assign(line, {
            itemId: values[2],
            quantity: values[3],
            discount: values[4],
            piecesPercentage: values[5],
            pieces: values[6],
            baseCost: values[7],
            actualQuantity: values[8],
            saleCost: values[9],
            saleAmount: values[10],
            amount: values[11],
          });
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes("SET status = 'Approved'")) {
          const existing = persisted.find((order) =>
            order.id === values[0] && order.organizationId === values[1]);
          if (!existing) return { rows: [], rowCount: 0 };
          pendingOrder = {
            ...existing,
            status: 'Approved',
            approvedBy: values[2],
            approvedAt: new Date().toISOString(),
            updatedBy: values[2],
          };
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('UPDATE sales_orders') && sql.includes('SET total_amount =')) {
          if (!pendingOrder) {
            const existing = persisted.find((order) =>
              order.id === values[0] && order.organizationId === values[1]);
            if (!existing) return { rows: [], rowCount: 0 };
            pendingOrder = { ...existing, lines: [...existing.lines] };
          }
          pendingOrder.totalAmount = pendingOrder.lines.reduce(
            (total, line) => total + Number(line.saleAmount ?? line.amount ?? 0),
            0,
          );
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('UPDATE sales_orders') && !sql.includes('SET total_amount =')) {
          const existing = persisted.find((order) =>
            order.id === values[0] && order.organizationId === values[6]);
          if (!existing) return { rows: [], rowCount: 0 };
          pendingOrder = {
            ...existing,
            customerId: values[1] ?? existing.customerId,
            date: values[2] ?? existing.date,
            remarks: values[3] ?? existing.remarks,
            mode: values[4] ?? existing.mode,
            updatedBy: values[5],
            lines: [...existing.lines],
          };
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('DELETE FROM sales_order_items')) {
          if (!pendingOrder) throw new Error('Sales Order must be loaded before deleting lines');
          const retainedLineIds = new Set(values[1]);
          pendingOrder.lines = pendingOrder.lines.filter((line, index) =>
            retainedLineIds.has(line.id ?? `existing-${index}`));
          return { rows: [], rowCount: 1 };
        }
        throw new Error(`Unexpected sales-order transaction SQL: ${sql}`);
      },
      release() {
        if (released) return;
        released = true;
        if (ownsLock) {
          ownsLock = false;
          release();
        }
      },
    };
  };
  return { persisted, inserts, branchAccessQueries };
}

function authorizationRequest(path, method = 'GET', body, token = salesToken) {
  return {
    path,
    method,
    body,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}),
    },
  };
}

async function startSalesApi() {
  const app = express();
  app.use(express.json());
  app.use('/sales-orders', routes.default);
  app.use(errorHandler);
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    }),
  };
}

test.afterEach(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
  globalThis.fetch = originalFetch;
  globalThis.window = originalWindow;
  globalThis.localStorage = originalLocalStorage;
});

test('Sales Order save and approval requests stay scoped to the saved order organization', async () => {
  const requests = [];
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (key) => key === 'cocoper_org_id' ? 'currently-selected-org' : null,
  };
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    return new Response(JSON.stringify(responseOrder('so-a', 'po-a', 'PO-A', 'saved-order-org')), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  await salesOrderApi.updateSalesOrder('so-a', {
    soNumber: 'SO-so-a',
    organizationId: 'saved-order-org',
    lines: [],
  });
  await salesOrderApi.approveSalesOrder('so-a', 'saved-order-org');

  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.match(request.url, /\/sales-orders\/so-a$/);
    assert.equal(request.options.headers['x-organization-id'], 'saved-order-org');
  }
  assert.equal(JSON.parse(requests[0].options.body).organizationId, 'saved-order-org');
  assert.deepEqual(JSON.parse(requests[1].options.body), { status: 'Approved' });
});

test('Sales Order API errors preserve duplicate conversion details and status', async () => {
  const persistedSalesOrder = {
    id: 'so-existing',
    soNumber: 'SO-EXISTING',
    organizationId: 'org-a',
    customerId: 'customer-a',
    date: '2026-10-26',
    remarks: null,
    sourcePOId: 'po-a',
    poNumber: 'PO-A',
    mode: 'tonage',
    status: 'Approved',
    totalAmount: '125',
    lines: [{
      itemId: 'item-a',
      quantity: 5,
      discount: 0,
      actualQuantity: 5,
      saleCost: 25,
      saleAmount: 125,
      amount: 125,
    }],
  };
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = String(url);
    requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({
      status: 'error',
      code: 'PURCHASE_ORDER_ALREADY_CONVERTED',
      message: 'This purchase order has already been converted to a sales order.',
      details: { sourcePOId: 'po-a', salesOrder: persistedSalesOrder },
    }), { status: 409, headers: { 'Content-Type': 'application/json' } });
  };

  await assert.rejects(
    salesOrderApi.createSalesOrder({
      soNumber: 'SO-RETRY',
      sourcePOId: 'po-a',
      lines: [],
    }),
    (error) => {
      assert.ok(error instanceof salesOrderApi.SalesOrderApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, 'PURCHASE_ORDER_ALREADY_CONVERTED');
      assert.equal(error.salesOrder.soNumber, 'SO-EXISTING');
      assert.equal(error.salesOrder.status, 'Approved');
      assert.equal(error.salesOrder.totalAmount, 125);
      assert.equal(error.salesOrder.remarks, '');
      assert.equal(error.details.salesOrder.id, 'so-existing');
      return true;
    },
  );
  assert.match(requestUrl, /\/sales-orders$/);
  assert.equal(requestBody.sourcePOId, 'po-a');
});

test('Sales Order creation rejects non-numeric line input before reaching PostgreSQL', async () => {
  let connectCalled = false;
  pool.connect = async () => {
    connectCalled = true;
    throw new Error('Database should not be reached for invalid input');
  };

  await assert.rejects(
    salesOrderService.createSalesOrder({
      soNumber: 'SO-INVALID-NUMBER',
      organizationId: 'org-a',
      lines: [{
        itemId: 'item-a',
        quantity: '6,000',
        discount: 50,
        actualQuantity: 5950,
        saleCost: 20,
        saleAmount: 119000,
        amount: 119000,
      }],
    }, { userId: 'sales-user', requireBranchAssignment: false }),
    (error) => error.statusCode === 400 &&
      error.message === 'Sales Order line 1 has an invalid quantity.',
  );
  assert.equal(connectCalled, false);
});

test('Sales Order update logs database details and returns a safe schema error', async () => {
  const databaseError = Object.assign(new Error('column updated_by does not exist'), {
    code: '42703',
    detail: 'internal PostgreSQL detail',
  });
  const loggedErrors = [];
  const originalConsoleError = console.error;
  console.error = (...args) => loggedErrors.push(args);
  pool.query = async (query) => {
    const sql = typeof query === 'string' ? query : query.text;
    return sql.includes('FROM auth_sessions')
      ? { rows: [{}], rowCount: 1 }
      : { rows: [], rowCount: 0 };
  };
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (sql.includes('FOR UPDATE OF so')) {
        return {
          rows: [{
            source_po_id: 'po-a',
            status: 'Draft',
            so_number: 'SO-A',
            mode: 'tonage',
            branch_id: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE sales_orders SET')) throw databaseError;
      throw new Error(`Unexpected update error-test SQL: ${sql}`);
    },
    release() {},
  });
  let responseError;
  try {
    await updateSalesOrderHandler({
      params: { id: 'so-a' },
      query: {},
      body: { remarks: 'updated' },
      header: (name) => name.toLowerCase() === 'authorization'
        ? `Bearer ${salesToken}`
        : undefined,
    }, {}, (error) => { responseError = error; });
  } finally {
    console.error = originalConsoleError;
  }

  assert.equal(responseError.statusCode, 503);
  assert.equal(responseError.message, 'Sales Order database schema is out of date. Contact support.');
  assert.equal(responseError.details, undefined);
  assert.equal(loggedErrors[0][1].error, databaseError);
  assert.equal(loggedErrors[0][1].salesOrderId, 'so-a');
});

test('Sales Order listing returns every order for the scoped organization with linked PO details', async () => {
  const persistedOrders = [
    {
      ...responseOrder('so-mobile-draft', 'po-a', 'stale-po-number'),
      date: '2026-10-26',
      status: 'Draft',
      branchId: 'branch-a',
      customerName: 'Customer A',
      totalAmount: 13750,
      lines: [{ itemId: 'item-a', itemName: 'Item A', quantity: 500, discount: 250, actualQuantity: 250, saleCost: 55, saleAmount: 13750, amount: 13750 }],
    },
    {
      ...responseOrder('so-mobile-approved', 'po-a', 'stale-po-number'),
      status: 'Approved',
      branchId: 'branch-a',
      customerName: 'Customer A',
      totalAmount: 20000,
      lines: [{ itemId: 'item-b', itemName: 'Item B', quantity: 1000, discount: 100, actualQuantity: 909, saleCost: 22, saleAmount: 20000, amount: 20000 }],
    },
  ];
  let listSql = '';
  let listParams = [];
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('ALTER TABLE sales_order_items')) {
      return { rows: [], rowCount: 0 };
    }
    listSql = sql;
    listParams = values;
    return { rows: persistedOrders, rowCount: persistedOrders.length };
  };

  const orders = await listSalesOrdersRepo('org-a');

  assert.deepEqual(orders, persistedOrders);
  assert.deepEqual(listParams, ['org-a', true, '']);
  assert.match(listSql, /WHERE so\.organization_id = \$1 AND[\s\S]*GROUP BY so\.id ORDER BY so\.created_at DESC/);
  assert.match(listSql, /so\.source_po_id AS "sourcePOId"/);
  assert.match(listSql, /CASE[\s\S]*po\.po_number[\s\S]*AS "poNumber"/);
  assert.match(listSql, /SELECT po\.branch_id[\s\S]*AS "branchId"/);
  assert.match(listSql, /customer\.organization_id = so\.organization_id/);
  assert.match(listSql, /COALESCE\(SUM\(soi\.sale_amount\), 0\) AS "totalAmount"/);
  assert.doesNotMatch(listSql, /WHERE so\.status/i);

  await listSalesOrdersRepo('org-a', { userId: 'branch-user', isSuperAdmin: false });
  assert.deepEqual(listParams, ['org-a', false, 'branch-user']);
  assert.match(listSql, /ub\.user_id::text = \$3::text/);
  assert.match(listSql, /ub\.branch_id::text = NULLIF\(scoped_po\.branch_id, ''\)/);
  assert.match(listSql, /scoped_po\.organization_id = so\.organization_id/);
});

test('Sales Order routes require authentication and action-specific permissions', async () => {
  const protectedSql = [];
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM user_permissions')) return { rows: [], rowCount: 0 };
    protectedSql.push(sql);
    return { rows: [], rowCount: 0 };
  };
  const api = await startSalesApi();
  try {
    const cases = [
      authorizationRequest('/sales-orders', 'GET', undefined, ''),
      authorizationRequest('/sales-orders', 'GET'),
      authorizationRequest('/sales-orders/so-a', 'GET'),
      authorizationRequest('/sales-orders', 'POST', { soNumber: 'SO-A' }),
      authorizationRequest('/sales-orders/so-a', 'PUT', { status: 'Draft' }),
      authorizationRequest('/sales-orders/so-a', 'PUT', { status: 'Approved' }),
      authorizationRequest('/sales-orders/so-a', 'DELETE'),
    ];
    const statuses = [];
    for (const request of cases) {
      const response = await fetch(`${api.baseUrl}${request.path}`, {
        method: request.method,
        headers: request.headers,
        ...(request.body ? { body: JSON.stringify(request.body) } : {}),
      });
      statuses.push(response.status);
    }
    assert.deepEqual(statuses, [401, 403, 403, 403, 403, 403, 403]);
    assert.deepEqual(protectedSql, []);
  } finally {
    await api.close();
  }

  let createdOrder;
  let allowedPermissions = new Set(['sales.read']);
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM user_permissions')) {
      const allowed = values[1].some((permission) => allowedPermissions.has(permission));
      return { rows: allowed ? [{}] : [], rowCount: allowed ? 1 : 0 };
    }
    if (sql.includes('ALTER TABLE sales_order_items')) return { rows: [], rowCount: 0 };
    if (sql.includes('FROM sales_orders so') && sql.includes('WHERE so.id = $1')) {
      return { rows: createdOrder ? [createdOrder] : [], rowCount: createdOrder ? 1 : 0 };
    }
    if (sql.includes('FROM sales_orders so') && sql.includes('WHERE so.organization_id = $1')) {
      return { rows: createdOrder ? [createdOrder] : [], rowCount: createdOrder ? 1 : 0 };
    }
    throw new Error(`Unexpected authorized sales-order SQL: ${sql}`);
  };
  pool.connect = async () => ({
    async query(query, values = []) {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('FROM purchase_orders') && sql.includes('FOR UPDATE')) {
        return {
          rows: [{ id: values[0], po_number: 'PO-A', status: 'Approved' }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM sales_orders') && sql.includes('source_po_id = $1')) {
        const existing = createdOrder?.sourcePOId === values[0] ? createdOrder : undefined;
        return { rows: existing ? [existing] : [], rowCount: existing ? 1 : 0 };
      }
      if (sql.includes('FROM sales_orders so') && sql.includes('WHERE so.id = $1')) {
        const existing = createdOrder?.id === values[0] &&
          createdOrder.organizationId === values[1] ? createdOrder : undefined;
        return { rows: existing ? [existing] : [], rowCount: existing ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO sales_orders')) {
        createdOrder = responseOrder(values[0], values[6], values[7], values[2], values[1]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('FROM sales_orders so') && sql.includes('FOR UPDATE OF so')) {
        return {
          rows: createdOrder
            ? [{
              source_po_id: createdOrder.sourcePOId,
              status: createdOrder.status,
              so_number: createdOrder.soNumber,
              mode: createdOrder.mode,
              branch_id: null,
            }]
            : [],
          rowCount: createdOrder ? 1 : 0,
        };
      }
      if (sql.includes('UPDATE sales_orders') && sql.includes('SET total_amount =')) {
        createdOrder = {
          ...createdOrder,
          totalAmount: createdOrder.lines.reduce(
            (total, line) => total + Number(line.saleAmount ?? line.amount ?? 0),
            0,
          ),
        };
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE sales_orders') && !sql.includes('SET total_amount =')) {
        if (sql.includes("SET status = 'Approved'")) {
          createdOrder = {
            ...createdOrder,
            status: 'Approved',
            approvedBy: values[2],
            approvedAt: new Date().toISOString(),
            updatedBy: values[2],
          };
        } else {
          createdOrder = {
            ...createdOrder,
            customerId: values[1] ?? createdOrder.customerId,
            date: values[2] ?? createdOrder.date,
            remarks: values[3] ?? createdOrder.remarks,
            mode: values[4] ?? createdOrder.mode,
            updatedBy: values[5],
          };
        }
        return { rows: [], rowCount: 1 };
      }
      if (sql.startsWith('DELETE FROM sales_orders')) {
        createdOrder = undefined;
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected authorized sales-order transaction SQL: ${sql}`);
    },
    release() {},
  });
  const authorizedApi = await startSalesApi();
  try {
    const allowedList = await fetch(`${authorizedApi.baseUrl}/sales-orders`, {
      headers: { authorization: `Bearer ${salesToken}` },
    });
    assert.equal(allowedList.status, 200);
    assert.deepEqual(await allowedList.json(), []);

    const crossOrganization = await fetch(
      `${authorizedApi.baseUrl}/sales-orders?organizationId=org-b`,
      { headers: { authorization: `Bearer ${salesToken}` } },
    );
    assert.equal(crossOrganization.status, 403);

    allowedPermissions = new Set(['sales.create']);
    const legacyPermissionCreate = await fetch(`${authorizedApi.baseUrl}/sales-orders`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ soNumber: 'SO-LEGACY-PERMISSION' }),
    });
    assert.equal(legacyPermissionCreate.status, 403);

    allowedPermissions = new Set(['sales-order.create']);
    const crossOrganizationCreate = await fetch(`${authorizedApi.baseUrl}/sales-orders`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ soNumber: 'SO-CROSS-ORG', organizationId: 'org-b' }),
    });
    assert.equal(crossOrganizationCreate.status, 403);
    assert.equal(createdOrder, undefined);

    const created = await fetch(`${authorizedApi.baseUrl}/sales-orders`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        soNumber: 'SO-WEB-API',
        organizationId: 'org-a',
        customerId: 'customer-a',
        sourcePoId: 'po-a',
        lines: [],
      }),
    });
    assert.equal(created.status, 201);
    const body = await created.json();
    assert.equal(body.soNumber, 'SO-WEB-API');
    assert.equal(body.organizationId, 'org-a');
    assert.equal(body.sourcePOId, 'po-a');
    assert.equal(body.poNumber, 'PO-A');
    assert.equal(body.status, 'Draft');

    const retriedConversion = await fetch(`${authorizedApi.baseUrl}/sales-orders`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        soNumber: 'SO-WEB-API-RETRY',
        organizationId: 'org-a',
        sourcePoId: 'po-a',
        lines: [],
      }),
    });
    const conflict = await retriedConversion.json();
    assert.equal(retriedConversion.status, 409);
    assert.equal(conflict.code, 'PURCHASE_ORDER_ALREADY_CONVERTED');
    assert.equal(conflict.details.salesOrder.soNumber, 'SO-WEB-API');

    allowedPermissions = new Set(['sales-order.read']);
    const detail = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      headers: { authorization: `Bearer ${salesToken}` },
    });
    assert.equal(detail.status, 200);

    allowedPermissions = new Set(['sales-order.edit']);
    const crossOrganizationUpdate = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ organizationId: 'org-b', remarks: 'Cross-organization edit' }),
    });
    assert.equal(crossOrganizationUpdate.status, 403);

    const emptyLinesUpdate = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: 'Bearer ' + salesToken,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ lines: [] }),
    });
    assert.equal(emptyLinesUpdate.status, 400);

    const edited = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ remarks: 'Web edit' }),
    });
    const editedBody = await edited.json();
    assert.equal(edited.status, 200, JSON.stringify(editedBody));
    assert.equal(editedBody.status, 'Draft');
    assert.equal(editedBody.sourcePOId, 'po-a');

    const editOnlyApproval = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(editOnlyApproval.status, 403);

    allowedPermissions = new Set(['sales-order.approve']);
    const approved = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ status: 'APPROVED' }),
    });
    assert.equal(approved.status, 200);
    const approvalBody = await approved.json();
    assert.equal(approvalBody.status, 'Approved');
    assert.equal(approvalBody.approvedBy, 'sales-user');
    assert.ok(approvalBody.approvedAt);

    const approvedAgain = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: 'Bearer ' + salesToken,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ status: 'Approved' }),
    });
    assert.equal(approvedAgain.status, 409);

    allowedPermissions = new Set(['sales-order.edit']);
    const editApproved = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ remarks: 'Must not change approved order' }),
    });
    assert.equal(editApproved.status, 409);

    allowedPermissions = new Set(['sales-order.delete']);
    const convertedDelete = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${salesToken}` },
    });
    assert.equal(convertedDelete.status, 409);

    allowedPermissions = new Set(['sales-order.create']);
    const plainOrder = await fetch(`${authorizedApi.baseUrl}/sales-orders`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        soNumber: 'SO-WEB-PLAIN',
        organizationId: 'org-a',
        customerId: 'customer-a',
        lines: [],
      }),
    });
    assert.equal(plainOrder.status, 201);
    const plainOrderBody = await plainOrder.json();

    allowedPermissions = new Set(['sales-order.delete']);
    const deleted = await fetch(`${authorizedApi.baseUrl}/sales-orders/${plainOrderBody.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${salesToken}` },
    });
    assert.equal(deleted.status, 200);
  } finally {
    await authorizedApi.close();
  }
});

test('valid conversion preserves its source PO reference and uses the persisted PO number', async () => {
  const database = makeTransactionDatabase();
  const created = await salesRepo.createSalesOrderRepo({
    soNumber: 'SO-MOBILE-1',
    organizationId: 'org-a',
    sourcePOId: 'po-a',
    poNumber: 'client-supplied-wrong-number',
    status: 'Draft',
    totalAmount: 123975,
    lines: [{
      itemId: 'item-a',
      quantity: 10,
      discount: 5,
      piecesPercentage: 2,
      pieces: 100,
      actualQuantity: 9.5,
      saleCost: 13050,
      saleAmount: 123975,
      amount: 123975,
    }],
  });

  assert.equal(created.sourcePOId, 'po-a');
  assert.equal(created.poNumber, 'PO-A');
  assert.equal(created.status, 'Draft');
  assert.equal(created.totalAmount, 129850.75);
  assert.deepEqual(created.lines.map(({ itemId, quantity, discount, piecesPercentage, pieces, actualQuantity, saleCost, saleAmount, amount }) => ({
    itemId,
    quantity,
    discount,
    piecesPercentage,
    pieces,
    actualQuantity,
    saleCost,
    saleAmount,
    amount,
  })), [{
    itemId: 'item-a',
    quantity: 10,
    discount: 5,
    piecesPercentage: 2,
    pieces: 100,
    actualQuantity: 9.950249,
    saleCost: 13050,
    saleAmount: 129850.75,
    amount: 129850.75,
  }]);
  assert.equal(database.inserts.length, 1);
  assert.equal(database.inserts[0].values[6], 'po-a');
  assert.equal(database.inserts[0].values[2], 'org-a');
  assert.equal(database.inserts[0].values[10], 0);
});

test('Sales Order creation recalculates line values and the header total on the server', async (t) => {
  const cases = [
    {
      name: 'zero supplied total on a Draft order',
      status: 'Draft',
      totalAmount: 0,
      line: {
        itemId: 'item-pieces',
        quantity: 500,
        discount: 250,
        pieces: 30,
        actualQuantity: 250,
        saleCost: 55,
        saleAmount: 13750,
        amount: 13750,
      },
    },
    {
      name: 'missing supplied total on a Draft order',
      status: 'Draft',
      totalAmount: undefined,
      line: {
        itemId: 'item-tonnage',
        quantity: 1000,
        discount: 100,
        actualQuantity: 909.090909,
        saleCost: 22,
        saleAmount: 20000,
        amount: 20000,
      },
    },
    {
      name: 'line amount fallback when saleAmount is absent',
      status: 'Draft',
      totalAmount: null,
      line: {
        itemId: 'item-legacy',
        quantity: 4,
        discount: 1,
        actualQuantity: 3,
        saleCost: 10,
        amount: 30,
      },
      expectedTotal: 39.96,
    },
  ];

  for (const [index, scenario] of cases.entries()) {
    await t.test(scenario.name, async () => {
      const database = makeTransactionDatabase();
      const created = await salesRepo.createSalesOrderRepo({
        soNumber: `SO-MOBILE-${index}`,
        organizationId: 'org-a',
        status: scenario.status,
        totalAmount: scenario.totalAmount,
        lines: [scenario.line],
      });

      const expectedActualQuantity = scenario.line.quantity * 1000 / (1000 + scenario.line.discount);
      const expectedTotal = scenario.expectedTotal ?? Number((scenario.line.saleCost * Number(expectedActualQuantity.toFixed(6))).toFixed(2));
      assert.equal(created.status, 'Draft');
      assert.equal(created.totalAmount, expectedTotal);
      assert.equal(database.inserts[0].values[10], 0);
      assert.equal(created.lines[0].actualQuantity, Number(expectedActualQuantity.toFixed(6)));
      assert.equal(created.lines[0].saleAmount ?? created.lines[0].amount, expectedTotal);
    });
  }
});

test('Sales Orders cannot be created as Approved', async () => {
  await assert.rejects(
    salesRepo.createSalesOrderRepo({
      soNumber: 'SO-CREATED-APPROVED',
      organizationId: 'org-a',
      status: 'Approved',
    }),
    (error) => error.statusCode === 400,
  );
});

test('updating a Sales Order recalculates a stale header total from its persisted lines', async () => {
  const existingOrder = {
    ...responseOrder('so-existing', '', ''),
    totalAmount: 0,
    lines: [{
      id: 'existing-line-1',
      itemId: 'item-pieces',
      quantity: 500,
      discount: 250,
      actualQuantity: 250,
      saleCost: 55,
      saleAmount: 13750,
      amount: 13750,
    }],
  };
  const database = makeTransactionDatabase({ existingSalesOrders: [existingOrder] });

  const updated = await salesRepo.updateSalesOrderRepo('so-existing', 'org-a', {
    remarks: 'Reviewed existing order',
  });

  assert.equal(updated.totalAmount, 13750);
  assert.equal(updated.status, 'Draft');
  assert.equal(database.persisted[0].totalAmount, 13750);
  assert.equal(updated.lines[0].saleAmount, 13750);
});

test('updating a Draft recalculates line amounts on the server and preserves its number and status', async () => {
  const existingOrder = {
    ...responseOrder('so-recalculate', 'po-source', 'PO-ORIGINAL', 'org-a', 'SO-ORIGINAL'),
    lines: [{
      id: 'existing-line-1',
      itemId: 'item-a',
      quantity: 800,
      discount: 0,
      actualQuantity: 800,
      saleCost: 10,
      saleAmount: 8000,
      amount: 8000,
    }],
  };
  makeTransactionDatabase({ existingSalesOrders: [existingOrder] });

  const updated = await salesRepo.updateSalesOrderRepo('so-recalculate', 'org-a', {
    soNumber: 'SO-ORIGINAL',
    mode: 'tonage',
    lines: [{
      itemId: 'item-a',
      id: 'existing-line-1',
      quantity: 1000,
      discount: 100,
      pieces: 0,
      actualQuantity: 1,
      saleCost: 22,
      saleAmount: 1,
      amount: 1,
    }],
  }, { userId: 'sales-user', requireBranchAssignment: false });

  assert.equal(updated.soNumber, 'SO-ORIGINAL');
  assert.equal(updated.sourcePOId, 'po-source');
  assert.equal(updated.poNumber, 'PO-ORIGINAL');
  assert.equal(updated.status, 'Draft');
  assert.equal(updated.lines[0].actualQuantity, 909.090909);
  assert.equal(updated.lines[0].saleAmount, 20000);
  assert.equal(updated.totalAmount, 20000);
  assert.equal(updated.updatedBy, 'sales-user');
  assert.equal(updated.lines[0].id, 'existing-line-1');
});

test('Sales Order number cannot be changed while editing a Draft', async () => {
  makeTransactionDatabase({
    existingSalesOrders: [responseOrder('so-number-lock', '', '', 'org-a', 'SO-LOCKED')],
  });
  await assert.rejects(
    salesRepo.updateSalesOrderRepo('so-number-lock', 'org-a', {
      soNumber: 'SO-CHANGED',
    }),
    (error) => error.statusCode === 409,
  );
});

test('approval serializes with Draft updates and locks the resulting order', async () => {
  const existingOrder = {
    ...responseOrder('so-race', '', ''),
    remarks: 'Original',
  };
  const database = makeTransactionDatabase({ existingSalesOrders: [existingOrder] });

  const approval = salesRepo.approveSalesOrderRepo('so-race', 'org-a', {
    userId: 'approver',
    requireBranchAssignment: false,
  });
  const concurrentUpdate = salesRepo.updateSalesOrderRepo('so-race', 'org-a', {
    remarks: 'Must not overwrite after approval',
  }, { userId: 'editor', requireBranchAssignment: false });
  const [approved, updateResult] = await Promise.allSettled([approval, concurrentUpdate]);

  assert.equal(approved.status, 'fulfilled');
  assert.equal(updateResult.status, 'rejected');
  assert.equal(updateResult.reason.statusCode, 409);
  assert.equal(database.persisted[0].status, 'Approved');
  assert.equal(database.persisted[0].approvedBy, 'approver');
  assert.equal(database.persisted[0].remarks, 'Original');
});

test('approved Sales Orders cannot be deleted even when they have no source PO', async () => {
  makeTransactionDatabase({
    existingSalesOrders: [{
      ...responseOrder('so-approved-delete', '', ''),
      status: 'Approved',
    }],
  });
  await assert.rejects(
    salesRepo.deleteSalesOrderRepo('so-approved-delete', 'org-a'),
    (error) => error.statusCode === 409,
  );
});

test('Mobile cannot edit or approve a Sales Order from an unassigned branch', async (t) => {
  for (const action of ['update', 'approve']) {
    await t.test(action, async () => {
      makeTransactionDatabase({
        branchValidation: { branch_exists: true, branch_assigned: false },
        existingSalesOrders: [{
          ...responseOrder(`so-mobile-${action}`, 'po-a', 'PO-A'),
          branchId: 'branch-a',
        }],
      });
      const requestContext = { userId: 'mobile-user', requireBranchAssignment: true };
      const operation = action === 'approve'
        ? salesRepo.approveSalesOrderRepo(`so-mobile-${action}`, 'org-a', requestContext)
        : salesRepo.updateSalesOrderRepo(`so-mobile-${action}`, 'org-a', { remarks: 'No access' }, requestContext);
      await assert.rejects(operation, (error) => error.statusCode === 403);
    });
  }
});

test('Sales Order save and approval safely authorize TEXT branch identifiers', async (t) => {
  const validBranchId = 'dea3d2a6-96b1-42fc-a4c6-827f994c1ff4';
  for (const action of ['update', 'approve']) {
    await t.test(`${action} accepts a valid legacy TEXT UUID and preserves authorization checks`, async () => {
      const database = makeTransactionDatabase({
        existingSalesOrders: [{
          ...responseOrder(`so-text-branch-${action}`, 'po-a', 'PO-A'),
          branchId: validBranchId,
        }],
      });
      const context = { userId: 'assigned-user', requireBranchAssignment: true };
      const result = action === 'approve'
        ? await salesRepo.approveSalesOrderRepo(`so-text-branch-${action}`, 'org-a', context)
        : await salesRepo.updateSalesOrderRepo(
          `so-text-branch-${action}`,
          'org-a',
          { remarks: 'Saved with legacy text branch' },
          context,
        );

      assert.equal(result.status, action === 'approve' ? 'Approved' : 'Draft');
      assert.equal(result.branchId, validBranchId);
      assert.equal(database.persisted[0].status, result.status);
      assert.equal(database.branchAccessQueries.length, 1);
      const [{ sql, values }] = database.branchAccessQueries;
      assert.match(sql, /b\.id::text = \$1::text/);
      assert.match(sql, /ub\.branch_id::text = \$1::text/);
      assert.doesNotMatch(sql, /(?:b\.id|ub\.branch_id)\s*=\s*\$1(?:\s|AND)/);
      assert.deepEqual(values, [validBranchId, 'org-a', 'assigned-user']);
    });

    await t.test(`${action} denies malformed legacy TEXT branch identifiers`, async () => {
      const database = makeTransactionDatabase({
        branchValidation: { branch_exists: false, branch_assigned: false },
        existingSalesOrders: [{
          ...responseOrder(`so-invalid-text-branch-${action}`, 'po-a', 'PO-A'),
          branchId: 'legacy-branch-key',
        }],
      });
      const context = { userId: 'assigned-user', requireBranchAssignment: true };
      const operation = action === 'approve'
        ? salesRepo.approveSalesOrderRepo(`so-invalid-text-branch-${action}`, 'org-a', context)
        : salesRepo.updateSalesOrderRepo(
          `so-invalid-text-branch-${action}`,
          'org-a',
          { remarks: 'Must not bypass invalid branch' },
          context,
        );

      await assert.rejects(operation, (error) =>
        error.statusCode === 404 &&
        error.message === 'Sales Order branch does not belong to this organization.');
      assert.equal(database.persisted[0].status, 'Draft');
      assert.equal(database.persisted[0].remarks, '');
      assert.equal(database.branchAccessQueries.length, 1);
      assert.deepEqual(database.branchAccessQueries[0].values, [
        'legacy-branch-key',
        'org-a',
        'assigned-user',
      ]);
    });
  }
});

test('Sales Order list/detail branch filtering compares UUID identifiers as text', async () => {
  const queries = [];
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('ALTER TABLE sales_order_items')) return { rows: [], rowCount: 0 };
    queries.push({ sql, values });
    return { rows: [], rowCount: 0 };
  };

  await salesRepo.getSalesOrderByIdRepo('so-detail', 'org-a');

  assert.equal(queries.length, 1);
  assert.match(queries[0].sql, /ub\.user_id::text = \$4::text/);
  assert.match(queries[0].sql, /ub\.branch_id::text = NULLIF\(scoped_po\.branch_id, ''\)/);
  assert.deepEqual(queries[0].values, ['org-a', 'so-detail', true, '']);
  assert.doesNotMatch(queries[0].sql, /ub\.user_id = \$4/);
});

test('nonexistent and cross-organization Purchase Orders cannot be converted', async (t) => {
  await t.test('nonexistent PO returns 404', async () => {
    makeTransactionDatabase({ po: { id: 'another-po', po_number: 'PO-X', status: 'Approved', organization_id: 'org-a' } });
    await assert.rejects(
      salesRepo.createSalesOrderRepo({
        soNumber: 'SO-NO-PO',
        organizationId: 'org-a',
        sourcePOId: 'missing',
      }),
      (error) => error.statusCode === 404,
    );
  });

  await t.test('PO in another organization is concealed as not found', async () => {
    makeTransactionDatabase({ po: { id: 'po-b', po_number: 'PO-B', status: 'Approved', organization_id: 'org-b' } });
    await assert.rejects(
      salesRepo.createSalesOrderRepo({
        soNumber: 'SO-CROSS-ORG',
        organizationId: 'org-a',
        sourcePOId: 'po-b',
      }),
      (error) => error.statusCode === 404,
    );
  });

  await t.test('invoiced PO can be converted', async () => {
    const database = makeTransactionDatabase({
      po: {
        id: 'po-invoiced',
        po_number: 'PO-INVOICED',
        status: 'Invoiced',
        purchase_order_invoice_status: true,
        organization_id: 'org-a',
      },
    });
    const salesOrder = await salesRepo.createSalesOrderRepo({
      soNumber: 'SO-FROM-INVOICED-PO',
      organizationId: 'org-a',
      sourcePOId: 'po-invoiced',
    });

    assert.equal(salesOrder.sourcePOId, 'po-invoiced');
    assert.equal(database.inserts.length, 1);
  });

  await t.test('unapproved PO is not eligible', async () => {
    makeTransactionDatabase({ po: { id: 'po-draft', po_number: 'PO-DRAFT', status: 'Draft', organization_id: 'org-a' } });
    await assert.rejects(
      salesRepo.createSalesOrderRepo({
        soNumber: 'SO-DRAFT',
        organizationId: 'org-a',
        sourcePOId: 'po-draft',
      }),
      (error) => error.statusCode === 409 &&
        error.code === 'PURCHASE_ORDER_NOT_APPROVED' &&
        error.details.status === 'Draft',
    );
  });
});

test('retrying a converted PO returns its existing Sales Order details without inserting another', async () => {
  const existing = responseOrder('so-existing', 'po-a', 'PO-A', 'org-a', 'SO-EXISTING');
  const database = makeTransactionDatabase({ existingSalesOrders: [existing] });

  await assert.rejects(
    salesRepo.createSalesOrderRepo({
      soNumber: 'SO-RETRY',
      organizationId: 'org-a',
      sourcePOId: 'po-a',
    }),
    (error) => error.statusCode === 409 &&
      error.code === 'PURCHASE_ORDER_ALREADY_CONVERTED' &&
      error.details.salesOrder.soNumber === 'SO-EXISTING',
  );
  assert.equal(database.inserts.length, 0);
  assert.equal(database.persisted.length, 1);
});

test('concurrent conversion attempts serialize on the PO and create only one Sales Order', async () => {
  const database = makeTransactionDatabase();
  const conversions = await Promise.allSettled([
    salesRepo.createSalesOrderRepo({
      soNumber: 'SO-CONCURRENT-1',
      organizationId: 'org-a',
      sourcePOId: 'po-a',
    }),
    salesRepo.createSalesOrderRepo({
      soNumber: 'SO-CONCURRENT-2',
      organizationId: 'org-a',
      sourcePOId: 'po-a',
    }),
  ]);

  assert.equal(conversions.filter((result) => result.status === 'fulfilled').length, 1);
  const rejected = conversions.find((result) => result.status === 'rejected');
  assert.equal(rejected.reason.statusCode, 409);
  assert.equal(database.inserts.length, 1);
  assert.equal(database.persisted.length, 1);
});

test('failed conversion rolls back the Sales Order header and any line changes', async () => {
  const database = makeTransactionDatabase({ failOnLineInsert: true });

  await assert.rejects(
    salesRepo.createSalesOrderRepo({
      soNumber: 'SO-ROLLBACK',
      organizationId: 'org-a',
      sourcePOId: 'po-a',
      lines: [{ itemId: 'item-a', quantity: 1 }],
    }),
    /Simulated line-item insert failure/,
  );
  assert.equal(database.persisted.length, 0);
  assert.equal(database.inserts.length, 1);
});

test('conversion validates the source PO branch for tenant ownership and mobile assignment', async (t) => {
  const po = {
    id: 'po-a',
    po_number: 'PO-A',
    status: 'Approved',
    organization_id: 'org-a',
    branch_id: 'branch-a',
  };

  await t.test('unassigned mobile user is rejected', async () => {
    makeTransactionDatabase({
      po,
      branchValidation: { branch_exists: true, branch_assigned: false },
    });
    await assert.rejects(
      salesRepo.createSalesOrderRepo(
        { soNumber: 'SO-UNASSIGNED', organizationId: 'org-a', sourcePOId: 'po-a' },
        { userId: 'user-a', requireBranchAssignment: true },
      ),
      (error) => error.statusCode === 403 &&
        error.code === 'PURCHASE_ORDER_BRANCH_NOT_ASSIGNED',
    );
  });

  await t.test('branch from another organization is rejected', async () => {
    makeTransactionDatabase({
      po,
      branchValidation: { branch_exists: false, branch_assigned: false },
    });
    await assert.rejects(
      salesRepo.createSalesOrderRepo(
        { soNumber: 'SO-FOREIGN-BRANCH', organizationId: 'org-a', sourcePOId: 'po-a' },
        { userId: 'user-a', requireBranchAssignment: false },
      ),
      (error) => error.statusCode === 422 &&
        error.code === 'PURCHASE_ORDER_BRANCH_ORGANIZATION_MISMATCH',
    );
  });
});

test('ordinary Web Sales Order creation remains supported without a source PO', async () => {
  makeTransactionDatabase();
  const created = await salesRepo.createSalesOrderRepo({
    soNumber: 'SO-WEB-1',
    organizationId: 'org-a',
    customerId: 'customer-a',
    lines: [],
  });

  assert.equal(created.soNumber, 'SO-WEB-1');
  assert.equal(created.sourcePOId, '');
});

test('converted Draft Sales Orders can be deleted without deleting their source Purchase Order', async () => {
  const statements = [];
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;
      statements.push(sql);
      if (sql === 'BEGIN' || sql === 'ROLLBACK' || sql === 'COMMIT') return { rows: [], rowCount: 0 };
      if (sql.includes('FROM sales_orders so') && sql.includes('FOR UPDATE OF so')) {
        return { rows: [{ source_po_id: 'po-a', status: 'Draft', branch_id: null }], rowCount: 1 };
      }
      if (sql.startsWith('DELETE FROM sales_orders')) return { rows: [], rowCount: 1 };
      throw new Error(`Unexpected converted deletion SQL: ${sql}`);
    },
    release() {},
  });

  assert.equal(await salesRepo.deleteSalesOrderRepo('so-a', 'org-a'), true);
  assert.equal(statements.some((sql) => sql.startsWith('DELETE FROM sales_orders')), true);
  assert.equal(statements.some((sql) => sql.startsWith('DELETE FROM purchase_orders')), false);
  assert.equal(statements.includes('COMMIT'), true);
});

test('converted Purchase Orders cannot be deleted from their organization', async () => {
  const statements = [];
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;
      statements.push(sql);
      if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (sql.includes('FROM purchase_orders') && sql.includes('FOR UPDATE')) {
        return { rows: [{ id: 'po-a' }], rowCount: 1 };
      }
      if (sql.includes('FROM sales_orders') && sql.includes('source_po_id = $1')) {
        return { rows: [{}], rowCount: 1 };
      }
      throw new Error(`Unexpected converted PO deletion SQL: ${sql}`);
    },
    release() {},
  });

  await assert.rejects(
    deletePurchaseOrderRepo('po-a', 'org-a'),
    (error) => error.statusCode === 409,
  );
  assert.equal(statements.some((sql) => sql.startsWith('DELETE FROM purchase_orders')), false);
});

test('converted Purchase Orders cannot be edited from their organization', async () => {
  const statements = [];
  pool.query = async (query) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('ALTER TABLE purchase_order_items')) return { rows: [], rowCount: 0 };
    throw new Error(`Unexpected purchase-order pool SQL: ${sql}`);
  };
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;
      statements.push(sql);
      if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (sql.includes('FROM purchase_orders') && sql.includes('FOR UPDATE')) {
        return { rows: [{ id: 'po-a' }], rowCount: 1 };
      }
      if (sql.includes('FROM sales_orders') && sql.includes('source_po_id = $1')) {
        return { rows: [{}], rowCount: 1 };
      }
      throw new Error(`Unexpected converted PO update SQL: ${sql}`);
    },
    release() {},
  });

  await assert.rejects(
    (await import('../src/modules/purchase-orders/purchaseOrder.repository.js'))
      .updatePurchaseOrderRepo('po-a', 'org-a', { remarks: 'Must remain unchanged' }),
    (error) => error.statusCode === 409,
  );
  assert.equal(statements.some((sql) => sql.startsWith('UPDATE purchase_orders')), false);
  assert.equal(statements.includes('ROLLBACK'), true);
});

test('purchase-order branch validation enforces tenant ownership and mobile assignment', async (t) => {
  await t.test('assigned branch in the authenticated organization is accepted', async () => {
    pool.query = async (query, values = []) => {
      const sql = typeof query === 'string' ? query : query.text;
      assert.match(sql, /b\.organization_id = \$2/);
      assert.match(sql, /ub\.user_id = \$3/);
      assert.deepEqual(values, ['branch-a', 'org-a', 'sales-user', true]);
      return { rows: [{ branch_exists: true, branch_assigned: true }], rowCount: 1 };
    };

    await validatePurchaseOrderBranchRepo('branch-a', 'org-a', 'sales-user', true);
  });

  await t.test('foreign tenant branch is rejected', async () => {
    pool.query = async () => ({
      rows: [{ branch_exists: false, branch_assigned: false }],
      rowCount: 1,
    });
    await assert.rejects(
      validatePurchaseOrderBranchRepo('branch-b', 'org-a', 'sales-user', false),
      (error) => error.statusCode === 422,
    );
  });

  await t.test('unassigned branch is rejected for mobile users', async () => {
    pool.query = async () => ({
      rows: [{ branch_exists: true, branch_assigned: false }],
      rowCount: 1,
    });
    await assert.rejects(
      validatePurchaseOrderBranchRepo('branch-a', 'org-a', 'sales-user', true),
      (error) => error.statusCode === 403,
    );
  });
});
