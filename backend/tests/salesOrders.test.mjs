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
  salesRepo,
  { validatePurchaseOrderBranchRepo, deletePurchaseOrderRepo },
] =
  await Promise.all([
    import('express'),
    import('../src/config/db.ts'),
    import('../src/modules/auth/auth.token.ts'),
    import('../src/modules/sales-orders/salesOrder.routes.ts'),
    import('../src/middleware/errorHandler.ts'),
    import('../src/modules/sales-orders/salesOrder.repository.ts'),
    import('../src/modules/purchase-orders/purchaseOrder.repository.ts'),
  ]);

const originalQuery = pool.query;
const originalConnect = pool.connect;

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
    lines: [],
  };
}

function makeTransactionDatabase({
  po = { id: 'po-a', po_number: 'PO-A', status: 'Approved', organization_id: 'org-a' },
  existingSalesOrders = [],
} = {}) {
  const persisted = [...existingSalesOrders];
  const inserts = [];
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
    if (sql.includes('FROM sales_orders so') && sql.includes('WHERE so.id = $1')) {
      const row = persisted.find((order) =>
        order.id === values[0] && order.organizationId === values[1]);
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
          if (pendingOrder) persisted.push(pendingOrder);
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
          const duplicate = persisted.some((order) => order.sourcePOId === values[0]);
          return { rows: duplicate ? [{}] : [], rowCount: duplicate ? 1 : 0 };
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
  return { persisted, inserts };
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
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO sales_orders')) {
        createdOrder = responseOrder(values[0], values[6], values[7], values[2], values[1]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('SELECT source_po_id') && sql.includes('FOR UPDATE')) {
        return { rows: [{ source_po_id: createdOrder?.sourcePOId ?? '' }], rowCount: createdOrder ? 1 : 0 };
      }
      if (sql.includes('UPDATE sales_orders SET')) {
        createdOrder = { ...createdOrder, status: values[7] ?? createdOrder.status };
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('SELECT source_po_id')) {
        return { rows: [{ source_po_id: '' }], rowCount: 1 };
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

    allowedPermissions = new Set(['sales.read']);
    const detail = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      headers: { authorization: `Bearer ${salesToken}` },
    });
    assert.equal(detail.status, 200);

    allowedPermissions = new Set(['sales.edit']);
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

    const editOnlyApproval = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ status: 'approved' }),
    });
    assert.equal(editOnlyApproval.status, 403);

    allowedPermissions = new Set(['sales.approve']);
    const approved = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${salesToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ status: 'APPROVED' }),
    });
    assert.equal(approved.status, 200);

    allowedPermissions = new Set(['sales.delete']);
    const convertedDelete = await fetch(`${authorizedApi.baseUrl}/sales-orders/${body.id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${salesToken}` },
    });
    assert.equal(convertedDelete.status, 409);

    allowedPermissions = new Set(['sales.create']);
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

    allowedPermissions = new Set(['sales.delete']);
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
    status: 'Approved',
    totalAmount: 130500,
    lines: [{
      itemId: 'item-a',
      quantity: 10,
      discount: 0,
      actualQuantity: 10,
      saleCost: 13050,
      saleAmount: 130500,
      amount: 130500,
    }],
  });

  assert.equal(created.sourcePOId, 'po-a');
  assert.equal(created.poNumber, 'PO-A');
  assert.equal(created.status, 'Approved');
  assert.equal(created.totalAmount, 130500);
  assert.deepEqual(created.lines.map(({ itemId, saleCost, saleAmount }) => ({
    itemId,
    saleCost,
    saleAmount,
  })), [{ itemId: 'item-a', saleCost: 13050, saleAmount: 130500 }]);
  assert.equal(database.inserts.length, 1);
  assert.equal(database.inserts[0].values[6], 'po-a');
  assert.equal(database.inserts[0].values[2], 'org-a');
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

  await t.test('unapproved PO is not eligible', async () => {
    makeTransactionDatabase({ po: { id: 'po-draft', po_number: 'PO-DRAFT', status: 'Draft', organization_id: 'org-a' } });
    await assert.rejects(
      salesRepo.createSalesOrderRepo({
        soNumber: 'SO-DRAFT',
        organizationId: 'org-a',
        sourcePOId: 'po-draft',
      }),
      (error) => error.statusCode === 409,
    );
  });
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

test('converted Sales Orders cannot be deleted and lose the PO conversion link', async () => {
  const statements = [];
  pool.connect = async () => ({
    async query(query) {
      const sql = typeof query === 'string' ? query : query.text;
      statements.push(sql);
      if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (sql.includes('SELECT source_po_id')) {
        return { rows: [{ source_po_id: 'po-a' }], rowCount: 1 };
      }
      throw new Error(`Unexpected converted deletion SQL: ${sql}`);
    },
    release() {},
  });

  await assert.rejects(
    salesRepo.deleteSalesOrderRepo('so-a', 'org-a'),
    (error) => error.statusCode === 409,
  );
  assert.equal(statements.some((sql) => sql.startsWith('DELETE FROM sales_orders')), false);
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
