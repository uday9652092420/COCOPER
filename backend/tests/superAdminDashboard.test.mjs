import assert from 'node:assert/strict';
import test from 'node:test';

process.env.JWT_SECRET = 'super-admin-dashboard-test-secret';

const [{ pool }, { generateAuthToken }, { requireSuperAdmin }, { getSuperAdminDashboardSummaryHandler }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/middleware/requireSuperAdmin.ts'),
  import('../src/modules/dashboard/dashboard.controller.ts'),
]);

const originalQuery = pool.query;
const superAdminToken = generateAuthToken({
  id: 'super-admin',
  username: 'admin',
  role: 'Super Admin',
  isSuperAdmin: true,
  organizationId: null,
}).token;
const organizationUserToken = generateAuthToken({
  id: 'organization-user',
  username: 'user',
  role: 'Manager',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

test.afterEach(() => {
  pool.query = originalQuery;
});

test('super-admin dashboard access rejects missing and organization-user credentials', async () => {
  pool.query = async () => ({ rowCount: 1, rows: [{}] });
  const createRequest = (token) => ({
    header(name) {
      return name.toLowerCase() === 'authorization' && token ? `Bearer ${token}` : undefined;
    },
  });

  let passedError;
  await requireSuperAdmin(createRequest(superAdminToken), {}, (error) => { passedError = error; });
  assert.equal(passedError, undefined);

  let organizationError;
  await requireSuperAdmin(createRequest(organizationUserToken), {}, (error) => { organizationError = error; });
  assert.equal(organizationError.statusCode, 403);

  let authenticationError;
  await requireSuperAdmin(createRequest(''), {}, (error) => { authenticationError = error; });
  assert.equal(authenticationError.statusCode, 401);
});

test('dashboard summary aggregates all organizations and keeps chart values in thousands', async () => {
  const calls = [];
  pool.query = async (query, params) => {
    const sql = String(query);
    calls.push({ sql, params });
    if (sql.includes('FROM auth_sessions')) return { rowCount: 1, rows: [{}] };
    if (sql.includes('AS "todaysPurchase"')) {
      return {
        rows: [{
          suppliers: '7',
          customers: '9',
          todaysPurchase: '1200',
          todaysSales: '2300',
          pendingDispatch: '2',
          customerOutstanding: '450',
        }],
      };
    }
    if (sql.includes('WITH invoices')) return { rows: [{ month: 1, total: '3000' }] };
    if (sql.includes('EXTRACT(MONTH FROM sale_date)')) return { rows: [{ month: 2, total: '4000' }] };
    if (sql.includes('SELECT c.name')) return { rows: [{ name: 'Customer A', total: '5000' }] };
    if (sql.includes('SELECT s.name')) return { rows: [{ name: 'Supplier A', total: '6000' }] };
    throw new Error(`Unexpected dashboard query: ${sql}`);
  };

  const req = { query: { date: '2026-12-02' } };
  let statusCode;
  let responseBody;
  let forwardedError;
  const res = {
    status(status) {
      statusCode = status;
      return this;
    },
    json(body) {
      responseBody = body;
      return this;
    },
  };

  await getSuperAdminDashboardSummaryHandler(req, res, (error) => { forwardedError = error; });

  assert.equal(forwardedError, undefined);
  assert.equal(statusCode, 200);
  assert.equal(calls.find((call) => call.sql.includes('AS "todaysPurchase"')).params[0], '2026-12-02');
  assert.equal(responseBody.data.stats.suppliers, 7);
  assert.deepEqual(responseBody.data.monthlyPurchase.slice(0, 2), [3, 0]);
  assert.deepEqual(responseBody.data.monthlySales.slice(0, 2), [0, 4]);
  assert.deepEqual(responseBody.data.topCustomers, [{ name: 'Customer A', value: 5 }]);
  assert.deepEqual(responseBody.data.topSuppliers, [{ name: 'Supplier A', value: 6 }]);
});

test('dashboard summary rejects invalid dates before querying data', async () => {
  let queryCount = 0;
  pool.query = async () => {
    queryCount += 1;
    return { rowCount: 1, rows: [{}] };
  };

  let forwardedError;
  await getSuperAdminDashboardSummaryHandler(
    { query: { date: '2026-02-30' } },
    {},
    (error) => { forwardedError = error; },
  );

  assert.equal(forwardedError.statusCode, 400);
  assert.equal(queryCount, 0);
});
