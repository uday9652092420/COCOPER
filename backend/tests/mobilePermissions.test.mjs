import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';

process.env.JWT_SECRET = 'mobile-permission-test-secret';

const [{ default: express }, { default: bcrypt }, { pool }, { default: authRoutes }, { default: mobileRoutes }, { default: labourAttendanceRoutes }, { default: branchesRoutes }, { errorHandler }, { requireMobileAppCapability }] =
  await Promise.all([
    import('express'),
    import('bcryptjs'),
    import('../src/config/db.ts'),
    import('../src/modules/auth/auth.routes.ts'),
    import('../src/modules/mobile/mobile.routes.ts'),
    import('../src/modules/labour-attendance/labourAttendance.routes.ts'),
    import('../src/modules/branches/branches.routes.ts'),
    import('../src/middleware/errorHandler.ts'),
    import('../src/middleware/mobileAppCapability.ts'),
  ]);

const loginCode = 'mobile-app.login';
const attendanceCode = 'mobile-app.labour-attendance';
const password = 'permission-test-password';
const passwordHash = await bcrypt.hash(password, 4);
const originalQuery = pool.query;
const originalConnect = pool.connect;

function createUser(id, organizationId, email, permissions, role = 'Labour', branches = []) {
  return {
    id,
    organization_id: organizationId,
    email,
    username: email,
    full_name: `Test ${id}`,
    role,
    status: 'ACTIVE',
    password_hash: passwordHash,
    permissions: new Set(permissions),
    branches,
  };
}

function installDatabaseStub(users) {
  const usersById = new Map(users.map((user) => [user.id, user]));

  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;

    if (sql.includes('FROM app_users')) return { rows: [], rowCount: 0 };

    if (sql.includes('FROM user_permissions') && sql.includes('ANY($2::text[])')) {
      const user = usersById.get(values[0]);
      const hasPermission = [...(user?.permissions ?? [])].some((permission) =>
        values[1].includes(permission),
      );
      return { rows: hasPermission ? [{}] : [], rowCount: hasPermission ? 1 : 0 };
    }

    if (sql.includes('ORDER BY ou.created_at DESC')) return { rows: [], rowCount: 0 };

    if (sql.includes('WITH business_day AS')) {
      const user = usersById.get(values[0]);
      const branch = user?.branches.find((assigned) => assigned.id === values[2]);
      return {
        rows: [{
          business_date: '2026-10-23',
          ...(branch?.attendance ?? {
            id: null,
            labour_id: null,
            labour_name: null,
            user_id: null,
            attendance_date: null,
            in_time: null,
            out_time: null,
            total_working_hours: null,
            organization_id: null,
            branch_id: null,
          }),
        }],
        rowCount: 1,
      };
    }

    if (sql.includes('FROM labour_attendance')) return { rows: [], rowCount: 0 };

    if (sql.includes('FROM mobile_labour_attendance')) return { rows: [], rowCount: 0 };

    if (sql.includes('FROM organization_users ou') && sql.includes('INNER JOIN user_branches ub')) {
      const user = usersById.get(values[0]);
      const branch = user?.branches.find((assigned) => assigned.id === values[2]);
      const inScope = user?.organization_id === values[1]
        && user.status.toLowerCase() === 'active'
        && (!branch?.organization_id || branch.organization_id === user.organization_id)
        && branch;
      const geofence = branch?.geofence;
      return {
        rows: inScope ? [{
          organization_id: user.organization_id,
          branch_id: branch.id,
          branch_name: branch.name,
          branch_status: 'ACTIVE',
          ...geofence,
          labour_id: null,
          labour_name: user.full_name || user.username,
        }] : [],
        rowCount: inScope ? 1 : 0,
      };
    }

    if (sql.includes('FROM user_branches ub') && sql.includes('ORDER BY ub.is_default')) {
      return { rows: [], rowCount: 0 };
    }

    if (sql.includes('BOOL_OR(up.permission_code')) {
      const [userId, organizationId, loginPermission, attendancePermission] = values;
      const user = usersById.get(userId);
      const scoped = user && user.organization_id === organizationId;
      const resolvedValues = user?.permissionResolution;
      return {
        rows: [{
          mobile_app_login: scoped
            ? resolvedValues?.mobile_app_login ?? user.permissions.has(loginPermission)
            : false,
          mobile_app_labour_attendance: scoped
            ? resolvedValues?.mobile_app_labour_attendance ?? user.permissions.has(attendancePermission)
            : false,
        }],
        rowCount: 1,
      };
    }

    if (sql.includes('FROM organization_users') && sql.includes('organization_id = $2')) {
      const user = usersById.get(values[0]);
      const inScope = user?.organization_id === values[1] && user.status.toLowerCase() === 'active';
      return { rows: inScope ? [{}] : [], rowCount: inScope ? 1 : 0 };
    }

    if (sql.includes('AS user_id') && sql.includes('FROM organization_users ou')) {
      const user = usersById.get(values[0]);
      if (!user) return { rows: [], rowCount: 0 };
      const branchRows = user.branches.length > 0
        ? user.branches.map((branch, index) => ({
          user_id: user.id,
          username: user.username,
          full_name: user.full_name,
          email: user.email,
          role: user.role,
          organization_id: user.organization_id,
          organization_name: `Organization ${user.organization_id}`,
          branch_id: branch.id,
          branch_code: branch.code,
          branch_name: branch.name,
          branch_status: 'ACTIVE',
          is_default: index === 0,
        }))
        : [{
          user_id: user.id,
          username: user.username,
          full_name: user.full_name,
          email: user.email,
          role: user.role,
          organization_id: user.organization_id,
          organization_name: `Organization ${user.organization_id}`,
          branch_id: null,
          branch_code: null,
          branch_name: null,
          branch_status: null,
          is_default: null,
        }];
      return {
        rows: branchRows,
        rowCount: branchRows.length,
      };
    }

    if (sql.includes('LOWER(ou.email)')) {
      const user = users.find((item) => item.email.toLowerCase() === values[0].toLowerCase());
      if (!user || user.status.toLowerCase() !== 'active') {
        return { rows: [], rowCount: 0 };
      }
      const { id, username, password_hash, full_name, role, status, organization_id } = user;
      return { rows: [{ id, username, password_hash, full_name, role, status, organization_id }], rowCount: 1 };
    }

    if (sql.includes('SELECT role FROM organization_users')) {
      const user = usersById.get(values[0]);
      return { rows: user ? [{ role: user.role }] : [], rowCount: user ? 1 : 0 };
    }

    if (sql.includes('SELECT permission_code') && sql.includes('FROM user_permissions')) {
      const user = usersById.get(values[0]);
      return {
        rows: [...(user?.permissions ?? [])].map((permission_code) => ({ permission_code })),
        rowCount: user?.permissions.size ?? 0,
      };
    }

    if (sql.includes('UPDATE organization_users SET last_login_at')) return { rows: [], rowCount: 1 };
    if (sql.includes('DELETE FROM auth_sessions WHERE expires_at')) return { rows: [], rowCount: 0 };
    if (sql.includes('INSERT INTO auth_sessions')) return { rows: [], rowCount: 1 };
    if (sql.includes('SELECT 1 FROM auth_sessions')) return { rows: [{}], rowCount: 1 };

    throw new Error(`Unexpected test SQL: ${sql}`);
  };

  pool.connect = async () => ({
    query: async (query, values = []) => {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('DELETE FROM user_permissions WHERE user_id = $1')) {
        usersById.get(values[0])?.permissions.clear();
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO user_permissions (user_id, permission_code)')) {
        usersById.get(values[0])?.permissions.add(values[1]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('SELECT permission_code FROM user_permissions WHERE user_id = $1')) {
        const user = usersById.get(values[0]);
        return {
          rows: [...(user?.permissions ?? [])].map((permission_code) => ({ permission_code })),
          rowCount: user?.permissions.size ?? 0,
        };
      }
      throw new Error(`Unexpected test transaction SQL: ${sql}`);
    },
    release: () => {},
  });
}

async function startApi() {
  const app = express();
  app.use(express.json());
  app.use('/api', requireMobileAppCapability);
  app.get('/api/main-app-probe', (_req, res) => res.status(200).json({ success: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/mobile', mobileRoutes);
  app.use('/api/labour-attendance', labourAttendanceRoutes);
  app.use('/api/branches', branchesRoutes);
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

function assertBooleanPermissions(user, expected) {
  assert.equal(typeof user.mobile_app_login, 'boolean');
  assert.equal(typeof user.mobile_app_labour_attendance, 'boolean');
  assert.deepEqual(
    [user.mobile_app_login, user.mobile_app_labour_attendance],
    expected,
  );
}

test('mobile permission response contract and access rules', async (t) => {
  const scenarios = [
    {
      name: 'both capabilities return true on login and bootstrap',
      user: createUser('user-both', 'org-a', 'both@example.test', [loginCode, attendanceCode]),
      expected: [true, true],
      mobileLoginStatus: 200,
    },
    {
      name: 'login-only account returns false for attendance',
      user: createUser('user-login', 'org-a', 'login@example.test', [loginCode]),
      expected: [true, false],
      mobileLoginStatus: 200,
    },
    {
      name: 'missing permission rows deny mobile login',
      user: createUser('user-none', 'org-a', 'none@example.test', []),
      expected: [false, false],
      mobileLoginStatus: 403,
    },
    {
      name: 'attendance-only account can log into mobile and bootstrap without login capability',
      user: createUser('user-attendance', 'org-a', 'attendance@example.test', [attendanceCode]),
      expected: [false, true],
      mobileLoginStatus: 200,
    },
    {
      name: 'invalid permission values fail closed',
      user: {
        ...createUser('user-invalid', 'org-a', 'invalid@example.test', []),
        permissionResolution: {
          mobile_app_login: 'true',
          mobile_app_labour_attendance: 1,
        },
      },
      expected: [false, false],
      mobileLoginStatus: 403,
    },
    {
      name: 'role does not grant mobile capabilities by default',
      user: createUser('owner-no-capabilities', 'org-a', 'owner@example.test', [], 'OWNER'),
      expected: [false, false],
      mobileLoginStatus: 403,
    },
  ];

  for (const scenario of scenarios) {
    await t.test(scenario.name, async () => {
      installDatabaseStub([scenario.user]);
      const api = await startApi();
      try {
        const loginResponse = await fetch(`${api.baseUrl}/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: scenario.user.email,
            password,
            client: 'mobile',
            user_id: 'attacker-selected-user',
            organization_id: 'attacker-selected-org',
          }),
        });

        assert.equal(loginResponse.status, scenario.mobileLoginStatus);
        if (scenario.mobileLoginStatus === 403) {
          const denied = await loginResponse.json();
          assert.equal(denied.status, 'error');
          return;
        }

        const login = await loginResponse.json();
        assert.ok(loginResponse.headers.get('x-request-id'));
        assert.equal(login.success, true);
        assert.equal(login.user.id, scenario.user.id);
        assertBooleanPermissions(login.user, scenario.expected);
        const tokenClaims = JSON.parse(
          Buffer.from(login.token.split('.')[1], 'base64url').toString('utf8'),
        );
        assert.equal(tokenClaims.client, 'mobile');

        const mainAppResponse = await fetch(`${api.baseUrl}/main-app-probe`, {
          headers: { authorization: `Bearer ${login.token}` },
        });
        assert.equal(
          mainAppResponse.status,
          scenario.expected[0] ? 200 : 403,
          'main app access follows only Mobile App Login',
        );
        const crossOrganizationMainAppResponse = await fetch(
          `${api.baseUrl}/main-app-probe`,
          {
            headers: {
              authorization: `Bearer ${login.token}`,
              'x-organization-id': 'org-other',
            },
          },
        );
        assert.equal(crossOrganizationMainAppResponse.status, 403);

        const bootstrapResponse = await fetch(
          `${api.baseUrl}/mobile/bootstrap?userId=attacker-selected-user`,
          { headers: { authorization: `Bearer ${login.token}` } },
        );
        assert.equal(bootstrapResponse.status, 200);
        const bootstrap = await bootstrapResponse.json();
        assert.ok(bootstrapResponse.headers.get('x-request-id'));
        assert.equal(bootstrap.success, true);
        assert.equal(bootstrap.user.id, scenario.user.id);
        assertBooleanPermissions(bootstrap.user, scenario.expected);
      } finally {
        await api.close();
      }
    });
  }

  await t.test('explicit web login preserves its existing response shape', async () => {
    const user = createUser('user-web', 'org-a', 'web@example.test', [
      'dashboard.read',
      'item.read',
    ]);
    installDatabaseStub([user]);
    const api = await startApi();
    try {
      const response = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: user.email, password, client: 'web' }),
      });
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.equal('mobile_app_login' in result.user, false);
      assert.equal('mobile_app_labour_attendance' in result.user, false);
      assert.deepEqual(result.user.permissions, ['dashboard.read', 'item.read']);

      const bootstrapResponse = await fetch(`${api.baseUrl}/mobile/bootstrap`, {
        headers: { authorization: `Bearer ${result.token}` },
      });
      assert.equal(bootstrapResponse.status, 403);
    } finally {
      await api.close();
    }
  });

  await t.test('omitting the client preserves existing non-mobile login behavior', async () => {
    const user = createUser('user-unspecified-client', 'org-a', 'unspecified@example.test', []);
    installDatabaseStub([user]);
    const api = await startApi();
    try {
      const response = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: user.email, password }),
      });
      assert.equal(response.status, 200);
    } finally {
      await api.close();
    }
  });

  await t.test('invalid credentials do not issue a mobile session', async () => {
    const user = createUser('user-invalid-password', 'org-a', 'invalid-password@example.test', [loginCode]);
    installDatabaseStub([user]);
    const api = await startApi();
    try {
      const response = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: user.email, password: 'wrong-password', client: 'mobile' }),
      });
      assert.equal(response.status, 401);
      assert.equal(response.headers.get('x-request-id') !== null, true);
    } finally {
      await api.close();
    }
  });

  await t.test('inactive organization users cannot obtain mobile access', async () => {
    const user = createUser('user-inactive', 'org-a', 'inactive@example.test', [loginCode, attendanceCode]);
    user.status = 'INACTIVE';
    installDatabaseStub([user]);
    const api = await startApi();
    try {
      const response = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: user.email, password, client: 'mobile' }),
      });
      assert.equal(response.status, 401);
      assert.equal(response.headers.get('x-request-id') !== null, true);
    } finally {
      await api.close();
    }
  });

  await t.test('mobile attendance APIs require attendance permission even for owner roles', async () => {
    const assignedBranch = {
      id: '123e4567-e89b-42d3-a456-426614174000',
      code: 'WAR',
      name: 'Warangal Branch',
      geofence: {
        latitude: 12.3456,
        longitude: 67.8901,
        attendance_radius_meters: 321,
        attendance_geofence_enabled: true,
      },
    };
    const users = [
      createUser('attendance-enabled', 'org-a', 'attendance-enabled@example.test', [loginCode, attendanceCode], 'Labour', [assignedBranch]),
      createUser('attendance-disabled', 'org-a', 'attendance-disabled@example.test', [loginCode], 'OWNER'),
      createUser('attendance-only', 'org-a', 'attendance-only@example.test', [attendanceCode], 'Labour', [assignedBranch]),
      createUser('attendance-missing', 'org-a', 'attendance-missing@example.test', []),
    ];
    installDatabaseStub(users);
    const api = await startApi();
    try {
      const tokens = new Map();
      for (const user of users) {
        const response = await fetch(`${api.baseUrl}/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: user.email,
            password,
            client: 'mobile',
          }),
        });
        const expectedStatus = user === users[3] ? 403 : 200;
        assert.equal(response.status, expectedStatus);
        if (response.ok) tokens.set(user.id, (await response.json()).token);
      }

      const allowed = await fetch(`${api.baseUrl}/mobile/labour-attendance`, {
        headers: { authorization: `Bearer ${tokens.get(users[0].id)}` },
      });
      assert.equal(allowed.status, 422);

      const attendanceOnlyAllowed = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: 'Bearer ' + tokens.get('attendance-only'),
            'x-branch-id': assignedBranch.id,
          },
        },
      );
      assert.equal(attendanceOnlyAllowed.status, 200);

      const todayWithoutLabourLink = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: `Bearer ${tokens.get(users[0].id)}`,
            'x-branch-id': assignedBranch.id,
          },
        },
      );
      assert.equal(todayWithoutLabourLink.status, 200);
      const todayBody = await todayWithoutLabourLink.json();
      assert.equal(todayBody.data.status, 'NOT_CHECKED_IN');
      assert.equal(todayBody.data.attendance, null);
      assert.deepEqual(todayBody.data.branch_geofence, {
        enabled: assignedBranch.geofence.attendance_geofence_enabled,
        latitude: assignedBranch.geofence.latitude,
        longitude: assignedBranch.geofence.longitude,
        radius_meters: assignedBranch.geofence.attendance_radius_meters,
      });

      assignedBranch.attendance = {
        id: 'attendance-123',
        labour_id: null,
        labour_name: 'Test attendance-enabled',
        user_id: 'attendance-enabled',
        attendance_date: '2026-10-23',
        in_time: '2026-10-23T08:00:00.000Z',
        out_time: '2026-10-23T16:00:00.000Z',
        total_working_hours: '8.00',
        organization_id: 'org-a',
        branch_id: assignedBranch.id,
      };
      const todayWithAttendance = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: 'Bearer ' + tokens.get('attendance-enabled'),
            'x-branch-id': assignedBranch.id,
          },
        },
      );
      assert.equal(todayWithAttendance.status, 200);
      const todayWithAttendanceBody = await todayWithAttendance.json();
      assert.equal(todayWithAttendanceBody.data.status, 'CHECKED_OUT');
      assert.deepEqual(todayWithAttendanceBody.data.attendance, {
        ...assignedBranch.attendance,
        business_date: '2026-10-23',
        total_working_hours: 8,
        is_working: false,
      });

      const secondAssignedBranch = {
        id: '123e4567-e89b-42d3-a456-426614174005',
        code: 'ALT',
        name: 'Second Assigned Branch',
        geofence: {
          latitude: -23.4567,
          longitude: 145.6789,
          attendance_radius_meters: 876,
          attendance_geofence_enabled: true,
        },
      };
      users[0].branches.push(secondAssignedBranch);
      const secondBranchToday = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: 'Bearer ' + tokens.get('attendance-enabled'),
            'x-branch-id': secondAssignedBranch.id,
          },
        },
      );
      assert.equal(secondBranchToday.status, 200);
      const secondBranchTodayBody = await secondBranchToday.json();
      assert.equal(secondBranchTodayBody.data.branch_id, secondAssignedBranch.id);
      assert.deepEqual(secondBranchTodayBody.data.branch_geofence, {
        enabled: secondAssignedBranch.geofence.attendance_geofence_enabled,
        latitude: secondAssignedBranch.geofence.latitude,
        longitude: secondAssignedBranch.geofence.longitude,
        radius_meters: secondAssignedBranch.geofence.attendance_radius_meters,
      });
      assert.notDeepEqual(
        secondBranchTodayBody.data.branch_geofence,
        todayBody.data.branch_geofence,
      );

      const unassignedBranch = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: `Bearer ${tokens.get(users[0].id)}`,
            'x-branch-id': '123e4567-e89b-42d3-a456-426614174001',
          },
        },
      );
      assert.equal(unassignedBranch.status, 403);
      assert.equal((await unassignedBranch.json()).success, false);

      const anotherOrganization = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: `Bearer ${tokens.get(users[0].id)}`,
            'x-organization-id': 'org-b',
            'x-branch-id': assignedBranch.id,
          },
        },
      );
      assert.equal(anotherOrganization.status, 403);
      assert.equal((await anotherOrganization.json()).success, false);

      const crossOrganizationBranch = {
        id: '123e4567-e89b-42d3-a456-426614174002',
        code: 'FOREIGN',
        name: 'Foreign Organization Branch',
        organization_id: 'org-b',
      };
      users[0].branches.push(crossOrganizationBranch);
      const foreignBranch = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: `Bearer ${tokens.get(users[0].id)}`,
            'x-branch-id': crossOrganizationBranch.id,
          },
        },
      );
      assert.equal(foreignBranch.status, 403);
      assert.equal((await foreignBranch.json()).success, false);

      const unconfiguredBranch = {
        id: '123e4567-e89b-42d3-a456-426614174003',
        code: 'UNCONFIGURED',
        name: 'Unconfigured Branch',
        geofence: {
          latitude: null,
          longitude: null,
          attendance_radius_meters: 100,
          attendance_geofence_enabled: false,
        },
      };
      users[0].branches.push(unconfiguredBranch);
      const unconfigured = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: `Bearer ${tokens.get(users[0].id)}`,
            'x-branch-id': unconfiguredBranch.id,
          },
        },
      );
      assert.equal(unconfigured.status, 200);
      const unconfiguredBody = await unconfigured.json();
      assert.deepEqual(unconfiguredBody.data.branch_geofence, {
        enabled: false,
        latitude: null,
        longitude: null,
        radius_meters: 100,
      });

      const invalidBranch = {
        id: '123e4567-e89b-42d3-a456-426614174004',
        code: 'INVALID',
        name: 'Invalid Geofence Branch',
        geofence: {
          latitude: null,
          longitude: null,
          attendance_radius_meters: 100,
          attendance_geofence_enabled: true,
        },
      };
      users[0].branches.push(invalidBranch);
      const invalidConfiguration = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
        {
          headers: {
            authorization: 'Bearer ' + tokens.get('attendance-enabled'),
            'x-branch-id': invalidBranch.id,
          },
        },
      );
      assert.equal(invalidConfiguration.status, 409);
      assert.equal((await invalidConfiguration.json()).error.code, 'BRANCH_GEOFENCE_NOT_CONFIGURED');

      const unauthenticatedToday = await fetch(
        `${api.baseUrl}/mobile/labour-attendance/today`,
      );
      assert.equal(unauthenticatedToday.status, 401);

      const deniedRequests = [
        { method: 'GET', path: '/mobile/labour-attendance/today' },
        { method: 'GET', path: '/mobile/labour-attendance' },
        { method: 'POST', path: '/mobile/labour-attendance' },
        { method: 'PATCH', path: '/mobile/labour-attendance/not-a-uuid/checkout' },
      ];
      for (const user of [users[1]]) {
        const token = tokens.get(user.id);
        for (const request of deniedRequests) {
          const response = await fetch(`${api.baseUrl}${request.path}`, {
            method: request.method,
            headers: { authorization: `Bearer ${token}` },
          });
          assert.equal(response.status, 403);
        }
      }
    } finally {
      await api.close();
    }
  });

  await t.test('bootstrap rejects unauthenticated requests', async () => {
    installDatabaseStub([]);
    const api = await startApi();
    try {
      const response = await fetch(`${api.baseUrl}/mobile/bootstrap`);
      assert.equal(response.status, 401);
    } finally {
      await api.close();
    }
  });

  await t.test('login and bootstrap use the token identity, not supplied IDs or another tenant', async () => {
    const userA = createUser('user-a', 'org-a', 'a@example.test', [loginCode, attendanceCode]);
    const userB = createUser('user-b', 'org-b', 'b@example.test', [loginCode]);
    installDatabaseStub([userA, userB]);
    const api = await startApi();
    try {
      const loginResponse = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: userB.email,
          password,
          client: 'mobile',
          user_id: userA.id,
          organization_id: userA.organization_id,
        }),
      });
      assert.equal(loginResponse.status, 200);
      const login = await loginResponse.json();
      assert.equal(login.user.id, userB.id);
      assert.equal(login.user.organization_id, userB.organization_id);
      assertBooleanPermissions(login.user, [true, false]);

      const userALoginResponse = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: userA.email, password, client: 'mobile' }),
      });
      assert.equal(userALoginResponse.status, 200);
      const userALogin = await userALoginResponse.json();
      assert.equal(userALogin.user.id, userA.id);
      assertBooleanPermissions(userALogin.user, [true, true]);

      const bootstrapResponse = await fetch(
        `${api.baseUrl}/mobile/bootstrap?userId=${userA.id}&organizationId=${userA.organization_id}`,
        { headers: { authorization: `Bearer ${login.token}` } },
      );
      assert.equal(bootstrapResponse.status, 200);
      const bootstrap = await bootstrapResponse.json();
      assert.equal(bootstrap.user.id, userB.id);
      assert.equal(bootstrap.organization.id, userB.organization_id);
      assertBooleanPermissions(bootstrap.user, [true, false]);
    } finally {
      await api.close();
    }
  });

  await t.test('permissions remain scoped to the authenticated organization user across assigned branches', async () => {
    const user = createUser(
      'user-multiple-branches',
      'org-a',
      'multiple-branches@example.test',
      [loginCode, attendanceCode],
      'Labour',
      [
        { id: 'branch-a', code: 'A', name: 'Branch A' },
        { id: 'branch-b', code: 'B', name: 'Branch B' },
      ],
    );
    installDatabaseStub([user]);
    const api = await startApi();
    try {
      const loginResponse = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: user.email, password, client: 'mobile' }),
      });
      assert.equal(loginResponse.status, 200);
      const login = await loginResponse.json();

      for (const branchId of ['branch-a', 'branch-b']) {
        const bootstrapResponse = await fetch(`${api.baseUrl}/mobile/bootstrap`, {
          headers: {
            authorization: 'Bearer ' + login.token,
            'x-branch-id': branchId,
          },
        });
        assert.equal(bootstrapResponse.status, 200);
        const bootstrap = await bootstrapResponse.json();
        assert.equal(bootstrap.user.id, user.id);
        assert.equal(bootstrap.organization.id, user.organization_id);
        assert.deepEqual(
          bootstrap.branches.map((branch) => branch.id),
          ['branch-a', 'branch-b'],
        );
        assertBooleanPermissions(bootstrap.user, [
          login.user.mobile_app_login,
          login.user.mobile_app_labour_attendance,
        ]);
      }
    } finally {
      await api.close();
    }
  });

});

test('web and mobile Labour Attendance authorization remain independent', async (t) => {
  const users = [
    createUser('web-attendance-granted', 'org-a', 'web-granted@example.test', [
      'labour-attendance.read',
    ]),
    createUser('web-attendance-denied', 'org-a', 'web-denied@example.test', [
      loginCode,
      attendanceCode,
    ]),
    createUser('mobile-attendance-granted', 'org-a', 'mobile-granted@example.test', [
      attendanceCode,
    ]),
    createUser('mobile-attendance-denied', 'org-a', 'mobile-denied@example.test', [
      loginCode,
    ]),
  ];
  installDatabaseStub(users);
  const api = await startApi();

  async function login(user, client = 'web') {
    const response = await fetch(`${api.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: user.email, password, client }),
    });
    return { response, body: await response.json() };
  }

  try {
    await t.test('Web Labour Attendance allows only its existing Web permission', async () => {
      const granted = await login(users[0]);
      assert.equal(granted.response.status, 200);
      assert.equal('mobile_app_login' in granted.body.user, false);
      const webAllowed = await fetch(`${api.baseUrl}/labour-attendance`, {
        headers: {
          authorization: `Bearer ${granted.body.token}`,
          'x-organization-id': 'org-a',
        },
      });
      assert.equal(webAllowed.status, 200);

      const mobileOnly = await login(users[1]);
      assert.equal(mobileOnly.response.status, 200);
      const webDenied = await fetch(`${api.baseUrl}/labour-attendance`, {
        headers: {
          authorization: `Bearer ${mobileOnly.body.token}`,
          'x-organization-id': 'org-a',
        },
      });
      assert.equal(webDenied.status, 403);
    });

    await t.test('mobile Labour Attendance uses only mobile capabilities', async () => {
      const granted = await login(users[2], 'mobile');
      assert.equal(granted.response.status, 200);
      assertBooleanPermissions(granted.body.user, [false, true]);
      const mobileAllowed = await fetch(`${api.baseUrl}/mobile/labour-attendance`, {
        headers: { authorization: `Bearer ${granted.body.token}` },
      });
      assert.equal(mobileAllowed.status, 422);

      const denied = await login(users[3], 'mobile');
      assert.equal(denied.response.status, 200);
      assertBooleanPermissions(denied.body.user, [true, false]);
      const mobileDenied = await fetch(`${api.baseUrl}/mobile/labour-attendance`, {
        headers: { authorization: `Bearer ${denied.body.token}` },
      });
      assert.equal(mobileDenied.status, 403);
    });
  } finally {
    await api.close();
  }
});

test('branch geofence updates require permission and cannot change organization scope', async () => {
  const unauthorized = createUser(
    'branch-no-edit',
    'org-a',
    'branch-no-edit@example.test',
    [],
  );
  const authorized = createUser(
    'branch-edit',
    'org-a',
    'branch-edit@example.test',
    ['branches.edit'],
  );
  installDatabaseStub([unauthorized, authorized]);
  const api = await startApi();

  try {
    const login = async (user) => {
      const response = await fetch(`${api.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: user.email, password, client: 'web' }),
      });
      assert.equal(response.status, 200);
      return (await response.json()).token;
    };
    const unauthorizedToken = await login(unauthorized);
    const authorizedToken = await login(authorized);
    const branchId = '123e4567-e89b-42d3-a456-426614174000';

    const denied = await fetch(`${api.baseUrl}/branches/${branchId}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${unauthorizedToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ branch_name: 'North', latitude: 17, longitude: 78 }),
    });
    assert.equal(denied.status, 403);

    const crossOrganization = await fetch(`${api.baseUrl}/branches/${branchId}`, {
      method: 'PUT',
      headers: {
        authorization: `Bearer ${authorizedToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        organization_id: 'org-b',
        branch_name: 'North',
        latitude: 17,
        longitude: 78,
      }),
    });
    assert.equal(crossOrganization.status, 403);
  } finally {
    await api.close();
  }
});

test.after(() => {
  pool.query = originalQuery;
  pool.connect = originalConnect;
});
