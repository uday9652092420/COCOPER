import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

process.env.JWT_SECRET = 'finance-permission-test-secret';

const { PERMISSION_MODULES, PERMISSION_ACTIONS, getAllPermissionCodes } =
  await import('../src/modules/users/permissions.ts');
const { ALL_PERMISSION_CODES: rolePermissionCodes } =
  await import('../src/modules/roles/permissions.ts');
const [{ pool }, { generateAuthToken }, { requireModulePermission }] = await Promise.all([
  import('../src/config/db.ts'),
  import('../src/modules/auth/auth.token.ts'),
  import('../src/middleware/modulePermission.ts'),
]);
const originalQuery = pool.query;
const userToken = generateAuthToken({
  id: 'finance-user',
  username: 'finance-user',
  role: 'USER',
  isSuperAdmin: false,
  organizationId: 'org-a',
}).token;
afterEach(() => {
  pool.query = originalQuery;
});

test('finance screens expose the permission codes required by their routes and APIs', () => {
  const moduleCodes = new Set(PERMISSION_MODULES.map((module) => module.code));
  const actionCodes = new Set(PERMISSION_ACTIONS.map((action) => action.code));
  const requiredPermissions = [
    ['finance-transactions', 'read'],
    ['finance-transactions', 'create'],
    ['finance-transactions', 'approve'],
    ['finance-transactions', 'post'],
    ['finance-reports', 'read'],
    ['finance-settings', 'read'],
    ['finance-settings', 'edit'],
    ['accounts-mapping', 'read'],
    ['accounts-mapping', 'edit'],
    ['bank-cash-accounts', 'read'],
    ['bank-cash-accounts', 'edit'],
    ['vat-categories', 'read'],
    ['vat-categories', 'edit'],
    ['accounts-payable-payments', 'read'],
    ['accounts-payable-payments', 'create'],
  ];

  for (const [module, action] of requiredPermissions) {
    assert.ok(moduleCodes.has(module), `missing permission module: ${module}`);
    assert.ok(actionCodes.has(action), `missing permission action: ${action}`);
  }

  const allCodes = new Set(getAllPermissionCodes());
  for (const [module, action] of requiredPermissions) {
    assert.ok(allCodes.has(`${module}.${action}`), `missing generated permission: ${module}.${action}`);
    assert.ok(rolePermissionCodes.includes(`${module}.${action}`), `missing role permission: ${module}.${action}`);
  }
  assert.ok(!allCodes.has('finance-reports.post'), 'Post should only be available for Finance Transactions');
  assert.ok(!rolePermissionCodes.includes('finance-settings.post'), 'Post should not be generated for Finance Settings');
});

test('journal posting requires the Finance Transactions Post permission, not Approve', async () => {
  let grantedPermissions = new Set(['finance-transactions.post']);
  let queriedPermissions = [];
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    queriedPermissions = values[1];
    return {
      rows: queriedPermissions.some((permission) => grantedPermissions.has(permission)) ? [{}] : [],
      rowCount: queriedPermissions.some((permission) => grantedPermissions.has(permission)) ? 1 : 0,
    };
  };
  const req = {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${userToken}` : undefined,
  };
  const allowedResponse = {
    statusCode: 0,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let passed = false;

  await requireModulePermission('finance-transactions', 'post')(req, allowedResponse, () => { passed = true; });

  assert.equal(passed, true);
  assert.deepEqual(queriedPermissions, ['finance-transactions.post']);

  grantedPermissions = new Set(['finance-transactions.approve']);
  const deniedResponse = {
    statusCode: 0,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  passed = false;

  await requireModulePermission('finance-transactions', 'post')(req, deniedResponse, () => { passed = true; });

  assert.equal(passed, false);
  assert.equal(deniedResponse.statusCode, 403);
});

test('legacy payment read permission does not grant finance settings access', async () => {
  let queriedPermissions = [];
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    queriedPermissions = values[1];
    return { rows: [], rowCount: 0 };
  };
  const req = {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${userToken}` : undefined,
  };
  const response = {
    statusCode: 0,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let passed = false;

  await requireModulePermission('finance-settings', 'read')(req, response, () => { passed = true; });

  assert.equal(passed, false);
  assert.equal(response.statusCode, 403);
  assert.deepEqual(queriedPermissions, ['finance-settings.read']);
});

test('legacy supplier-payment read permission remains valid for AP payments only', async () => {
  let queriedPermissions = [];
  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    queriedPermissions = values[1];
    return { rows: [{}], rowCount: queriedPermissions.includes('supplier-payment.read') ? 1 : 0 };
  };
  const req = {
    header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${userToken}` : undefined,
  };
  let passed = false;

  await requireModulePermission('accounts-payable-payments', 'read')(req, {}, () => { passed = true; });

  assert.equal(passed, true);
  assert.ok(queriedPermissions.includes('supplier-payment.read'));
});

test('supplier statement read permission grants read access to ledger source transactions', async () => {
  const grantedPermissions = new Set(['supplier-statement.read']);
  const checks = [
    requireModulePermission('purchase-invoice', 'read', ['supplier-statement']),
    requireModulePermission('supplier-payment', 'read', ['supplier-statement']),
  ];

  pool.query = async (sql, values) => {
    const text = typeof sql === 'string' ? sql : sql.text;
    if (text.includes('FROM auth_sessions')) return { rows: [{}], rowCount: 1 };
    const hasPermission = values[1].some((permission) => grantedPermissions.has(permission));
    return { rows: hasPermission ? [{}] : [], rowCount: hasPermission ? 1 : 0 };
  };

  for (const checkPermission of checks) {
    let passed = false;
    await checkPermission(
      { header: (name) => name.toLowerCase() === 'authorization' ? `Bearer ${userToken}` : undefined },
      {},
      () => { passed = true; },
    );
    assert.equal(passed, true);
  }
});
