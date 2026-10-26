import assert from 'node:assert/strict';
import test from 'node:test';

process.env.JWT_SECRET = 'purchase-order-scope-test-secret';

const [{ pool }, { generateAuthToken }, { listPurchaseOrdersRepo }, controller] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/modules/purchase-orders/purchaseOrder.repository.ts'),
  import('../src/modules/purchase-orders/purchaseOrder.controller.ts'),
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
