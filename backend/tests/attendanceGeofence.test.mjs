import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { pool } from '../src/config/db.ts';
import { validateBranchGeofence } from '../src/modules/branches/branches.validation.ts';
import { createBranch, updateBranch } from '../src/modules/branches/branches.service.ts';
import {
  getUserPermissionsRepo,
  setUserPermissionsRepo,
  updateUserRepo,
  validateLabourAssignmentRepo,
} from '../src/modules/users/users.repository.ts';
import { setUserBranchesRepo } from '../src/modules/branches/branches.repository.ts';
import { isWithinAttendanceGeofence, parseCoordinates } from '../src/modules/mobile/geofence.ts';
import {
  resolveAttendanceBranchScopeForBranch,
  validateAttendanceLocation,
} from '../src/modules/mobile/mobile.controller.ts';
import {
  checkoutMobileAttendanceRepo,
  listAssignedAttendanceBranchesRepo,
  createMobileAttendanceRepo,
  getTodayMobileAttendanceRepo,
  listMyMobileAttendanceRepo,
  resolveAssignedBranchRepo,
} from '../src/modules/mobile/mobileAttendance.repository.ts';

test('accepts configured branch coordinates and a valid attendance radius', () => {
  assert.deepEqual(
    validateBranchGeofence({
      latitude: 17.385,
      longitude: 78.4867,
      attendance_radius_meters: 250,
      attendance_geofence_enabled: true,
    }),
    {
      latitude: 17.385,
      longitude: 78.4867,
      attendance_radius_meters: 250,
      attendance_geofence_enabled: true,
    },
  );
});

test('preserves legacy branches without coordinates when geofencing is disabled', () => {
  assert.deepEqual(
    validateBranchGeofence({ attendance_geofence_enabled: false }),
    {
      latitude: null,
      longitude: null,
      attendance_radius_meters: 100,
      attendance_geofence_enabled: false,
    },
  );
});

test('rejects out-of-range coordinates and invalid radii', () => {
  for (const input of [
    { latitude: 90.1, longitude: 0 },
    { latitude: 0, longitude: -180.1 },
    { latitude: true, longitude: 0 },
    { latitude: 0, longitude: 0, attendance_radius_meters: 0 },
    { latitude: 0, longitude: 0, attendance_radius_meters: ' ' },
    { latitude: 0, longitude: 0, attendance_radius_meters: 5001 },
    { latitude: 0, longitude: 0, attendance_radius_meters: 2.5 },
  ]) {
    assert.throws(() => validateBranchGeofence(input), { statusCode: 422 });
  }
});

test('requires coordinates when branch geofencing is enabled', () => {
  assert.throws(
    () => validateBranchGeofence({ attendance_geofence_enabled: true }),
    { statusCode: 422 },
  );
});

test('rejects invalid client coordinates', () => {
  assert.throws(() => parseCoordinates('', 0), { statusCode: 422 });
  assert.throws(() => parseCoordinates(91, 0), { statusCode: 422 });
  assert.throws(() => parseCoordinates(true, 0), { statusCode: 422 });
  assert.throws(() => parseCoordinates(0, Number.NaN), { statusCode: 422 });
});

test('enforces geofence radius using server-configured branch coordinates', () => {
  const geofence = {
    latitude: 17.385,
    longitude: 78.4867,
    attendance_radius_meters: 100,
    attendance_geofence_enabled: true,
  };

  assert.equal(isWithinAttendanceGeofence({ latitude: 17.385, longitude: 78.4867 }, geofence), true);
  assert.equal(isWithinAttendanceGeofence({ latitude: 17.385, longitude: 78.489 }, geofence), false);
});

test('rejects enabled geofences with missing stored coordinates', () => {
  assert.throws(
    () => isWithinAttendanceGeofence(
      { latitude: 0, longitude: 0 },
      {
        latitude: null,
        longitude: null,
        attendance_radius_meters: 100,
        attendance_geofence_enabled: true,
      },
    ),
    (error) => error.statusCode === 409 && error.details?.code === 'BRANCH_GEOFENCE_NOT_CONFIGURED',
  );
});

test('does not treat a disabled attendance geofence as permission to bypass location checks', () => {
  assert.throws(
    () => isWithinAttendanceGeofence(
      { latitude: 0, longitude: 0 },
      {
        latitude: 0,
        longitude: 0,
        attendance_radius_meters: 100,
        attendance_geofence_enabled: false,
      },
    ),
    (error) => error.statusCode === 409 && error.details?.code === 'BRANCH_GEOFENCE_NOT_CONFIGURED',
  );
});

test('creates and edits a branch using validated geofence configuration', async () => {
  const originalQuery = pool.query;
  const calls = [];
  const savedRow = {
    id: 'branch-uuid',
    organization_id: 'organization-a',
    branch_code: 'ORG-B01',
    branch_name: 'North Branch',
    address: null,
    contact_no: null,
    status: 'ACTIVE',
    latitude: 17.385,
    longitude: 78.4867,
    attendance_radius_meters: 250,
    attendance_geofence_enabled: true,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
  };

  pool.query = async (query, values) => {
    const sql = typeof query === 'string' ? query : query.text;
    calls.push({ sql, values });
    if (sql.includes('INSERT INTO branches')) return { rows: [savedRow], rowCount: 1 };
    if (sql.includes('FROM branches') && sql.includes('WHERE id = $1 AND organization_id = $2')) {
      return { rows: [savedRow], rowCount: 1 };
    }
    if (sql.includes('UPDATE branches')) return { rows: [{ ...savedRow, latitude: 17.4 }], rowCount: 1 };
    throw new Error(`Unexpected branch test SQL: ${sql}`);
  };

  try {
    const created = await createBranch({
      branch_code: 'ORG-B01',
      branch_name: 'North Branch',
      latitude: 17.385,
      longitude: 78.4867,
      attendance_radius_meters: 250,
      attendance_geofence_enabled: true,
    }, 'organization-a');
    assert.equal(created.latitude, 17.385);
    assert.equal(calls[0].values[0], 'organization-a');

    const updated = await updateBranch('branch-uuid', 'organization-a', {
      branch_name: 'North Branch',
      latitude: 17.4,
      longitude: 78.4867,
      attendance_radius_meters: 300,
      attendance_geofence_enabled: true,
    });
    assert.equal(updated.latitude, 17.4);
    assert.equal(calls[1].values[1], 'organization-a');
  } finally {
    pool.query = originalQuery;
  }
});

test('does not update a branch outside the resolved organization', async () => {
  const originalQuery = pool.query;
  const calls = [];
  pool.query = async (query, values) => {
    const sql = typeof query === 'string' ? query : query.text;
    calls.push({ sql, values });
    return { rows: [], rowCount: 0 };
  };

  try {
    const result = await updateBranch('branch-uuid', 'organization-a', {
      branch_name: 'Other Organization Branch',
      latitude: 17.4,
      longitude: 78.4867,
      attendance_radius_meters: 100,
      attendance_geofence_enabled: true,
    });
    assert.equal(result, null);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].values, ['branch-uuid', 'organization-a']);
  } finally {
    pool.query = originalQuery;
  }
});

test('resolves attendance scope for a mobile user with or without a valid labour mapping', async () => {
  const originalQuery = pool.query;
  let captured;
  pool.query = async (query, values) => {
    const sql = typeof query === 'string' ? query : query.text;
    captured = { sql, values };
    return {
      rows: [{
        organization_id: 'organization-a',
        branch_id: 'branch-uuid',
        branch_name: 'North Branch',
        branch_status: 'ACTIVE',
        latitude: 17.385,
        longitude: 78.4867,
        attendance_radius_meters: 250,
        attendance_geofence_enabled: true,
        labour_id: 'labour-1',
        labour_name: 'Worker One',
      }],
      rowCount: 1,
    };
  };

  try {
    const scope = await resolveAssignedBranchRepo('organization-user-1', 'organization-a', 'branch-uuid');
    assert.equal(scope.labour_id, 'labour-1');
    assert.deepEqual(captured.values, ['organization-user-1', 'organization-a', 'branch-uuid']);
    assert.match(captured.sql, /ub\.user_id = ou\.id/);
    assert.match(captured.sql, /ub\.organization_id = ou\.organization_id/);
    assert.match(captured.sql, /b\.organization_id = ou\.organization_id/);
    assert.match(captured.sql, /ou\.id = \$1/);
    assert.match(captured.sql, /ou\.organization_id = \$2/);
    assert.match(captured.sql, /b\.id = \$3/);
    assert.match(captured.sql, /b\.latitude::double precision AS latitude/);
    assert.match(captured.sql, /b\.longitude::double precision AS longitude/);
    assert.match(captured.sql, /b\.attendance_radius_meters/);
    assert.match(captured.sql, /b\.attendance_geofence_enabled/);
    assert.match(captured.sql, /l\.organization_id = ou\.organization_id/);
    assert.match(captured.sql, /LOWER\(l\.status::text\) = 'active'/);
  } finally {
    pool.query = originalQuery;
  }
});

test('attendance scope does not require a labour mapping and still rejects an invalid branch', async () => {
  const originalQuery = pool.query;
  const validScope = {
    organization_id: 'organization-a',
    branch_id: 'branch-uuid',
    branch_name: 'North Branch',
    branch_status: 'ACTIVE',
    latitude: 17.385,
    longitude: 78.4867,
    attendance_radius_meters: 250,
    attendance_geofence_enabled: true,
    labour_id: 'labour-1',
    labour_name: 'Worker One',
  };

  try {
    pool.query = async () => ({
      rows: [{ ...validScope, labour_id: null, labour_name: 'Account Name' }],
      rowCount: 1,
    });
    const unmapped = await resolveAttendanceBranchScopeForBranch('user-a', 'organization-a', 'branch-uuid');
    assert.equal(unmapped.labour_id, null);
    assert.equal(unmapped.labour_name, 'Account Name');

    pool.query = async () => ({ rows: [{ ...validScope, branch_status: 'INACTIVE' }], rowCount: 1 });
    await assert.rejects(
      resolveAttendanceBranchScopeForBranch('user-a', 'organization-a', 'branch-uuid'),
      (error) => error.details?.code === 'BRANCH_INACTIVE',
    );

    pool.query = async () => ({ rows: [], rowCount: 0 });
    await assert.rejects(
      resolveAttendanceBranchScopeForBranch('user-a', 'organization-a', 'branch-uuid'),
      (error) => error.details?.code === 'BRANCH_NOT_ASSIGNED',
    );

    pool.query = async () => ({ rows: [validScope], rowCount: 1 });
    const resolved = await resolveAttendanceBranchScopeForBranch('user-a', 'organization-a', 'branch-uuid');
    assert.equal(resolved.labour_id, 'labour-1');
    assert.equal(resolved.labour_name, 'Worker One');
  } finally {
    pool.query = originalQuery;
  }
});

test('User Master validates one explicit labour ID and rejects duplicate login mappings', async () => {
  const originalQuery = pool.query;
  let captured;
  pool.query = async (query, values) => {
    captured = { sql: typeof query === 'string' ? query : query.text, values };
    return { rows: [{ id: 'labour-1', inactive: false, already_assigned: true }], rowCount: 1 };
  };

  try {
    const result = await validateLabourAssignmentRepo(
      'labour-1',
      'organization-a',
      'current-user',
    );
    assert.equal(result, 'already-assigned');
    assert.deepEqual(captured.values, ['labour-1', 'organization-a', 'current-user']);
    assert.match(captured.sql, /l\.id = \$1 AND l\.organization_id = \$2/);
    assert.match(captured.sql, /ou\.labour_id = l\.id/);
    assert.doesNotMatch(captured.sql, /labour_name|email|contact_number/);

    const mappingMigration = await readFile(
      new URL('../../db/27_branch_attendance_geofence.sql', import.meta.url),
      'utf8',
    );
    assert.match(mappingMigration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_organization_users_unique_labour/);
  } finally {
    pool.query = originalQuery;
  }
});

test('user detail, permission, and branch updates preserve the labour mapping', async () => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const mappedLabourId = 'labour-1';
  const transactionStatements = [];
  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('UPDATE organization_users')) {
      assert.equal(values[7], false);
      assert.equal(values[8], null);
      assert.match(sql, /labour_id = CASE WHEN \$8 THEN \$9 ELSE labour_id END/);
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('FROM organization_users ou')) {
      return {
        rows: [{
          id: 'user-1',
          organization_id: 'organization-a',
          labour_id: mappedLabourId,
          labour_name: 'Worker One',
        }],
        rowCount: 1,
      };
    }
    throw new Error(`Unexpected user mapping preservation SQL: ${sql}`);
  };
  pool.connect = async () => ({
    query: async (query) => {
      const sql = typeof query === 'string' ? query : query.text;
      transactionStatements.push(sql);
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT id FROM organization_users')) {
        return { rows: [{ id: 'user-1' }], rowCount: 1 };
      }
      if (sql.includes('SELECT id FROM branches')) {
        return { rows: [{ id: 'branch-1' }], rowCount: 1 };
      }
      if (sql.includes('SELECT permission_code FROM user_permissions')) {
        return { rows: [{ permission_code: 'mobile-app.labour-attendance' }], rowCount: 1 };
      }
      if (
        sql.includes('DELETE FROM user_permissions')
        || sql.includes('INSERT INTO user_permissions')
        || sql.includes('DELETE FROM user_branches')
        || sql.includes('INSERT INTO user_branches')
      ) {
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unexpected mapping preservation transaction SQL: ${sql}`);
    },
    release: () => {},
  });

  try {
    const updated = await updateUserRepo('user-1', 'organization-a', {
      full_name: 'Updated name',
      email: 'user@example.test',
      mobile_no: null,
      role: 'Labour',
      status: 'ACTIVE',
    });
    assert.equal(updated.labour_id, mappedLabourId);

    const permissions = await setUserPermissionsRepo(
      'user-1',
      ['mobile-app.labour-attendance'],
      'organization-a',
    );
    assert.deepEqual(permissions, ['mobile-app.labour-attendance']);

    await setUserBranchesRepo('user-1', ['branch-1'], 'branch-1', 'organization-a');

    assert.equal(
      transactionStatements.some((sql) => /UPDATE\s+organization_users|DELETE\s+FROM\s+organization_users/i.test(sql)),
      false,
    );
    assert.equal(mappedLabourId, updated.labour_id);
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  }
});

test('mobile capability permissions persist and reload independently', async () => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const persistedPermissions = new Set();

  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('SELECT role FROM organization_users')) {
      return { rows: [{ role: 'Labour' }], rowCount: 1 };
    }
    if (sql.includes('SELECT permission_code FROM user_permissions')) {
      return {
        rows: [...persistedPermissions].sort().map((permission_code) => ({ permission_code })),
        rowCount: persistedPermissions.size,
      };
    }
    throw new Error(`Unexpected permission reload SQL: ${sql}; values=${values}`);
  };
  pool.connect = async () => ({
    query: async (query, values = []) => {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT id FROM organization_users')) {
        return { rows: [{ id: 'user-1' }], rowCount: 1 };
      }
      if (sql.includes('DELETE FROM user_permissions')) {
        persistedPermissions.clear();
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO user_permissions')) {
        persistedPermissions.add(values[1]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('SELECT permission_code FROM user_permissions')) {
        return {
          rows: [...persistedPermissions].sort().map((permission_code) => ({ permission_code })),
          rowCount: persistedPermissions.size,
        };
      }
      throw new Error(`Unexpected permission save SQL: ${sql}; values=${values}`);
    },
    release: () => {},
  });

  try {
    for (const expected of [
      ['mobile-app.login'],
      ['mobile-app.labour-attendance'],
      ['mobile-app.login', 'mobile-app.labour-attendance'],
      [],
    ]) {
      const saved = await setUserPermissionsRepo('user-1', expected, 'organization-a');
      const reloaded = await getUserPermissionsRepo('user-1', 'organization-a');
      assert.deepEqual(saved, expected.slice().sort());
      assert.deepEqual(reloaded, expected.slice().sort());
    }
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  }
});

test('unmapped active user can check in, read today and check out by authenticated user identity', async () => {
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const scope = {
    organization_id: 'organization-a',
    branch_id: 'branch-uuid',
    branch_name: 'North Branch',
    branch_status: 'ACTIVE',
    latitude: 17.385,
    longitude: 78.4867,
    attendance_radius_meters: 250,
    attendance_geofence_enabled: true,
    labour_id: null,
    labour_name: 'Account Name',
  };
  const attendance = {
    id: 'attendance-uuid',
    labour_id: null,
    labour_name: 'Account Name',
    user_id: 'organization-user-1',
    attendance_date: '2026-10-23',
    in_time: '2026-10-23T08:00:00.000Z',
    out_time: null,
    total_working_hours: 0,
    organization_id: 'organization-a',
    branch_id: 'branch-uuid',
  };
  let currentAttendance = null;

  pool.query = async (query, values = []) => {
    const sql = typeof query === 'string' ? query : query.text;
    if (sql.includes('FROM organization_users ou') && sql.includes('INNER JOIN user_branches ub')) {
      return { rows: [scope], rowCount: 1 };
    }
    if (sql.includes('WITH business_day AS')) {
      return {
        rows: [{
          business_date: '2026-10-23',
          ...(currentAttendance ?? {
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
    if (sql.includes('UPDATE mobile_labour_attendance')) {
      currentAttendance = { ...attendance, out_time: '2026-10-23T16:00:00.000Z', total_working_hours: '8.00' };
      return { rows: [currentAttendance], rowCount: 1 };
    }
    throw new Error(`Unexpected attendance flow SQL: ${sql}; values=${values}`);
  };
  pool.connect = async () => ({
    query: async (query, values = []) => {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (sql.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (sql.includes('SELECT id FROM mobile_labour_attendance')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO mobile_labour_attendance')) {
        assert.deepEqual(values, [null, 'Account Name', 'organization-user-1', 'organization-a', 'branch-uuid']);
        currentAttendance = { ...attendance };
        return { rows: [currentAttendance], rowCount: 1 };
      }
      throw new Error(`Unexpected attendance transaction SQL: ${sql}`);
    },
    release: () => {},
  });

  try {
    const resolved = await resolveAttendanceBranchScopeForBranch(
      'organization-user-1',
      'organization-a',
      'branch-uuid',
    );
    assert.equal(resolved.labour_id, null);
    assert.equal(resolved.branch_id, 'branch-uuid');

    const checkedIn = await createMobileAttendanceRepo(
      'organization-user-1',
      resolved.organization_id,
      resolved.branch_id,
      resolved.labour_id,
      resolved.labour_name,
    );
    assert.equal(checkedIn.user_id, 'organization-user-1');

    const today = await getTodayMobileAttendanceRepo(
      'organization-user-1', resolved.organization_id, resolved.branch_id,
    );
    assert.equal(today.attendance?.id, 'attendance-uuid');
    assert.equal(today.attendance?.labour_id, null);
    assert.equal(today.attendance?.labour_name, 'Account Name');

    const checkedOut = await checkoutMobileAttendanceRepo(
      'organization-user-1', resolved.organization_id, resolved.branch_id,
    );
    assert.equal(checkedOut?.out_time, '2026-10-23T16:00:00.000Z');
    assert.equal(checkedOut?.is_working, false);
  } finally {
    pool.query = originalQuery;
    pool.connect = originalConnect;
  }
});

test('retains a valid labour link as optional mobile attendance metadata', async () => {
  const originalConnect = pool.connect;
  const attendance = {
    id: 'attendance-mapped',
    labour_id: 'labour-1',
    labour_name: 'Worker One',
    user_id: 'organization-user-1',
    attendance_date: '2026-10-23',
    in_time: '2026-10-23T08:00:00.000Z',
    out_time: null,
    total_working_hours: 0,
    organization_id: 'organization-a',
    branch_id: 'branch-uuid',
  };
  pool.connect = async () => ({
    query: async (query, values = []) => {
      const sql = typeof query === 'string' ? query : query.text;
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [], rowCount: 0 };
      if (sql.includes('pg_advisory_xact_lock')) return { rows: [], rowCount: 1 };
      if (sql.includes('SELECT id FROM mobile_labour_attendance')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO mobile_labour_attendance')) {
        assert.deepEqual(values, [
          'labour-1', 'Worker One', 'organization-user-1', 'organization-a', 'branch-uuid',
        ]);
        return { rows: [attendance], rowCount: 1 };
      }
      throw new Error(`Unexpected mapped attendance SQL: ${sql}`);
    },
    release: () => {},
  });

  try {
    const created = await createMobileAttendanceRepo(
      'organization-user-1', 'organization-a', 'branch-uuid', 'labour-1', 'Worker One',
    );
    assert.equal(created.user_id, 'organization-user-1');
    assert.equal(created.labour_id, 'labour-1');
  } finally {
    pool.connect = originalConnect;
  }
});

test('requires a complete configured geofence for mobile attendance writes', () => {
  const request = { body: { latitude: 17.385, longitude: 78.4867 } };
  const configuredBranch = {
    latitude: 17.385,
    longitude: 78.4867,
    attendance_radius_meters: 100,
    attendance_geofence_enabled: true,
  };

  assert.doesNotThrow(() => validateAttendanceLocation(request, configuredBranch));
  assert.throws(
    () => validateAttendanceLocation(request, { ...configuredBranch, attendance_geofence_enabled: false }),
    (error) => error.details?.code === 'BRANCH_GEOFENCE_NOT_CONFIGURED',
  );
  assert.throws(
    () => validateAttendanceLocation(request, { ...configuredBranch, latitude: null }),
    (error) => error.details?.code === 'BRANCH_GEOFENCE_NOT_CONFIGURED',
  );
  assert.throws(
    () => validateAttendanceLocation({ body: { latitude: 17.385, longitude: 78.49 } }, configuredBranch),
    (error) => error.details?.code === 'GEOFENCE_VIOLATION',
  );
});

test('mobile history query binds authenticated user, organization and assigned branch only', async () => {
  const originalQuery = pool.query;
  let captured;
  pool.query = async (query, values) => {
    captured = { sql: typeof query === 'string' ? query : query.text, values };
    return { rows: [], rowCount: 0 };
  };

  try {
    await listMyMobileAttendanceRepo('user-a', 'org-a', 'branch-a');
    assert.deepEqual(captured.values, ['user-a', 'org-a', 'branch-a']);
    assert.match(captured.sql, /WHERE user_id = \$1 AND organization_id = \$2 AND branch_id = \$3/);
    assert.doesNotMatch(captured.sql, /labour_id\s*=/);
  } finally {
    pool.query = originalQuery;
  }
});

test('today lookup returns no attendance and scopes any result to the caller', async () => {
  const originalQuery = pool.query;
  let captured;
  pool.query = async (query, values) => {
    captured = { sql: typeof query === 'string' ? query : query.text, values };
    return {
      rows: [{
        business_date: '2026-10-23',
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
      }],
      rowCount: 1,
    };
  };

  try {
    const today = await getTodayMobileAttendanceRepo('user-a', 'org-a', 'branch-a');
    assert.deepEqual(today, { business_date: '2026-10-23', attendance: null });
    assert.deepEqual(captured.values, ['user-a', 'org-a', 'branch-a']);
    assert.match(captured.sql, /a\.user_id = \$1 AND a\.organization_id = \$2 AND a\.branch_id = \$3/);
    assert.doesNotMatch(captured.sql, /a\.labour_id\s*=/);
  } finally {
    pool.query = originalQuery;
  }
});

test('checkout updates only an open record within authenticated user, org and branch scope', async () => {
  const originalQuery = pool.query;
  const calls = [];
  let open = true;
  const attendanceRow = {
    id: 'attendance-1',
    labour_id: 'labour-a',
    labour_name: 'Worker',
    user_id: 'user-a',
    attendance_date: '2026-10-23',
    in_time: '2026-10-23T08:00:00.000Z',
    out_time: '2026-10-23T16:00:00.000Z',
    total_working_hours: '8.00',
    organization_id: 'org-a',
    branch_id: 'branch-a',
  };
  pool.query = async (query, values) => {
    const sql = typeof query === 'string' ? query : query.text;
    calls.push({ sql, values });
    return { rows: open ? [attendanceRow] : [], rowCount: open ? 1 : 0 };
  };

  try {
    const first = await checkoutMobileAttendanceRepo('user-a', 'org-a', 'branch-a');
    assert.equal(first.is_working, false);
    open = false;
    const second = await checkoutMobileAttendanceRepo('user-a', 'org-a', 'branch-a');
    assert.equal(second, null);
    for (const call of calls) {
      assert.deepEqual(call.values, ['user-a', 'org-a', 'branch-a']);
      assert.match(call.sql, /user_id = \$1/);
      assert.match(call.sql, /organization_id = \$2/);
      assert.match(call.sql, /branch_id = \$3/);
      assert.match(call.sql, /out_time IS NULL/);
      assert.match(call.sql, /attendance_date = CURRENT_DATE/);
    }
  } finally {
    pool.query = originalQuery;
  }
});

test('check-in transaction serializes duplicate concurrent requests', async () => {
  const originalConnect = pool.connect;
  const records = [];
  let lockTail = Promise.resolve();
  pool.connect = async () => {
    let releaseLock = () => {};
    let lockHeld = false;
    const release = () => {
      if (lockHeld) {
        lockHeld = false;
        releaseLock();
      }
    };
    return {
      query: async (query, values = []) => {
        const sql = typeof query === 'string' ? query : query.text;
        if (sql === 'BEGIN') return { rows: [], rowCount: 0 };
        if (sql === 'COMMIT' || sql === 'ROLLBACK') {
          release();
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes('pg_advisory_xact_lock')) {
          const prior = lockTail;
          let unlock;
          lockTail = new Promise((resolve) => { unlock = resolve; });
          await prior;
          releaseLock = unlock;
          lockHeld = true;
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('SELECT id FROM mobile_labour_attendance')) {
          const matches = records.filter((record) =>
            record.user_id === values[0] &&
            record.organization_id === values[1] &&
            record.branch_id === values[2]
          );
          return { rows: matches.map((record) => ({ id: record.id })), rowCount: matches.length };
        }
        if (sql.includes('INSERT INTO mobile_labour_attendance')) {
          if (records.some((record) =>
            record.labour_id === values[0] &&
            record.branch_id === values[4])) {
            const error = new Error('duplicate attendance');
            error.code = '23505';
            throw error;
          }
          const record = {
            id: `attendance-${records.length + 1}`,
            labour_id: values[0],
            labour_name: values[1],
            user_id: values[2],
            attendance_date: '2026-10-23',
            in_time: '2026-10-23T08:00:00.000Z',
            out_time: null,
            total_working_hours: 0,
            organization_id: values[3],
            branch_id: values[4],
          };
          records.push(record);
          return { rows: [record], rowCount: 1 };
        }
        throw new Error(`Unexpected attendance SQL: ${sql}`);
      },
      release: () => release(),
    };
  };

  try {
    const results = await Promise.allSettled([
      createMobileAttendanceRepo('user-a', 'org-a', 'branch-a', 'labour-a', 'Worker'),
      createMobileAttendanceRepo('user-a', 'org-a', 'branch-a', 'labour-a', 'Worker'),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    const rejected = results.find((result) => result.status === 'rejected');
    assert.equal(rejected.reason.statusCode, 409);
    assert.equal(records.length, 1);
  } finally {
    pool.connect = originalConnect;
  }
});

test('migration runner stages and applies idempotent schema without rewriting history', async () => {
  const migration = await readFile(new URL('../../db/27_branch_attendance_geofence.sql', import.meta.url), 'utf8');
  const runnerMigration = await readFile(new URL('../../db/migrate/27_branch_attendance_geofence.sql', import.meta.url), 'utf8');
  const tenantMappingMigration = await readFile(new URL('../../db/31_labour_mapping_organization_constraint.sql', import.meta.url), 'utf8');
  const tenantMappingRunnerMigration = await readFile(new URL('../../db/migrate/31_labour_mapping_organization_constraint.sql', import.meta.url), 'utf8');
  const attendanceScopeMigration = await readFile(new URL('../../db/32_mobile_attendance_organization_constraints.sql', import.meta.url), 'utf8');
  const attendanceScopeRunnerMigration = await readFile(new URL('../../db/migrate/32_mobile_attendance_organization_constraints.sql', import.meta.url), 'utf8');
  const deployWorkflow = await readFile(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');

  assert.match(runnerMigration, /ADD COLUMN IF NOT EXISTS latitude/);
  assert.match(deployWorkflow, /cp -R db\/migrate\/\*[\s\S]*cp db\/27_branch_attendance_geofence\.sql/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS latitude/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS labour_id TEXT/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_mobile_attendance_labour_branch_date_unique/);
  assert.match(migration, /RAISE EXCEPTION[\s\S]*no historical attendance was changed/);
  assert.doesNotMatch(migration, /UPDATE mobile_labour_attendance/);
  assert.match(tenantMappingMigration, /FOREIGN KEY \(labour_id, organization_id\)/);
  assert.match(attendanceScopeMigration, /FOREIGN KEY \(labour_id, organization_id\)/);
  assert.match(attendanceScopeMigration, /FOREIGN KEY \(branch_id, organization_id\)/);
  assert.match(tenantMappingMigration, /IS DISTINCT FROM ou\.organization_id/);
  assert.equal(tenantMappingRunnerMigration, tenantMappingMigration);
  assert.doesNotMatch(tenantMappingRunnerMigration, /^\\(?:i|ir)\s/m);
  assert.match(deployWorkflow, /cp db\/31_labour_mapping_organization_constraint\.sql/);
  assert.match(attendanceScopeMigration, /IS DISTINCT FROM a\.organization_id/);
  assert.equal(attendanceScopeRunnerMigration, attendanceScopeMigration);
  assert.doesNotMatch(attendanceScopeRunnerMigration, /^\\(?:i|ir)\s/m);
  assert.match(deployWorkflow, /cp db\/32_mobile_attendance_organization_constraints\.sql/);

  const migrationRunner = await readFile(new URL('../../db/migrate/run-migrations.sh', import.meta.url), 'utf8');
  const compose = await readFile(new URL('../../docker/compose/app.yml', import.meta.url), 'utf8');
  const orderedMigrations = [
    '31_labour_mapping_organization_constraint.sql',
    '32_mobile_attendance_organization_constraints.sql',
  ].sort();
  assert.match(compose, /- \$\{DB_MIGRATE_DIR\}:\/migrations:ro/);
  assert.match(migrationRunner, /for file in "\$MIGRATE_DIR"\/\*\.sql/);
  assert.match(migrationRunner, /psql_exec -1 -f "\$file"/);
  assert.ok(
    migrationRunner.indexOf('for file in "$MIGRATE_DIR"/*.sql') <
      migrationRunner.indexOf('psql_exec -1 -f "$file"'),
  );
  assert.match(migrationRunner, /schema_migrations WHERE version = '\$filename'/);
  assert.match(migrationRunner, /INSERT INTO schema_migrations \(version\) VALUES \('\$filename'\)/);
  assert.match(migrationRunner, /psql_exec -1 -f "\$file"[\s\S]*INSERT INTO schema_migrations/);
  assert.deepEqual(orderedMigrations, [
    '31_labour_mapping_organization_constraint.sql',
    '32_mobile_attendance_organization_constraints.sql',
  ]);
});

test('returns every assigned branch with default status for explicit multi-branch selection', async () => {
  const originalQuery = pool.query;
  pool.query = async () => ({
    rows: [
      { organization_id: 'organization-a', branch_id: 'branch-1', branch_name: 'One', is_default: true },
      { organization_id: 'organization-a', branch_id: 'branch-2', branch_name: 'Two', is_default: false },
    ],
    rowCount: 2,
  });

  try {
    const branches = await listAssignedAttendanceBranchesRepo(
      'organization-user-1',
      'organization-a',
    );
    assert.deepEqual(branches.map(({ branch_id, is_default }) => ({ branch_id, is_default })), [
      { branch_id: 'branch-1', is_default: true },
      { branch_id: 'branch-2', is_default: false },
    ]);
  } finally {
    pool.query = originalQuery;
  }
});
