import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';

process.env.JWT_SECRET = 'branch-master-permission-test-secret';

const [{ default: express }, { pool }, { generateAuthToken }, routes, { errorHandler }] =
  await Promise.all([
    import('express'),
    import('../src/config/db.ts'),
    import('../src/modules/auth/auth.token.ts'),
    import('../src/modules/branches/branches.routes.ts'),
    import('../src/middleware/errorHandler.ts'),
  ]);

const originalQuery = pool.query;
const token = generateAuthToken({
  id: 'branch-user',
  username: 'branch-user',
  role: 'Manager',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;

test('Branch Master CRUD uses its own permissions while branch lists remain available to other modules', async (context) => {
  let allowedPermissions = new Set(['branch-master.read']);
  const permissionChecks = [];
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    if (sql.includes('FROM user_permissions')) {
      permissionChecks.push(values[1]);
      const allowed = values[1].some((code) => allowedPermissions.has(code));
      return { rows: allowed ? [{}] : [], rowCount: allowed ? 1 : 0 };
    }
    if (sql.includes('FROM branches')) return { rows: [], rowCount: 0 };
    if (sql.includes('FROM organizations')) return { rows: [{ org_label: 'Maiprosoft' }], rowCount: 1 };
    throw new Error(`Unexpected branch permission test SQL: ${sql}`);
  };
  context.after(() => {
    pool.query = originalQuery;
  });

  const app = express();
  app.use(express.json());
  app.use('/branches', routes.default);
  app.use(errorHandler);
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/branches`;

  try {
    const headers = { authorization: `Bearer ${token}`, 'x-organization-id': 'org-a' };
    const branchMasterList = await fetch(baseUrl, { headers });
    assert.equal(branchMasterList.status, 200);
    assert.deepEqual(permissionChecks.at(-1), ['branch-master.read', 'branches.read']);

    allowedPermissions = new Set(['branches.read']);
    const sharedBranchList = await fetch(baseUrl, { headers });
    assert.equal(sharedBranchList.status, 200);

    allowedPermissions = new Set(['branches.create']);
    const deniedNextCode = await fetch(`${baseUrl}/next-code`, { headers });
    assert.equal(deniedNextCode.status, 403);

    allowedPermissions = new Set(['branch-master.create']);
    const allowedNextCode = await fetch(`${baseUrl}/next-code`, { headers });
    assert.equal(allowedNextCode.status, 200);
    assert.deepEqual(await allowedNextCode.json(), { code: 'MB-01' });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
