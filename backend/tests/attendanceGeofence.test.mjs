import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { pool } from '../src/config/db.ts';
import { validateBranchGeofence } from '../src/modules/branches/branches.validation.ts';
import { createBranch, updateBranch } from '../src/modules/branches/branches.service.ts';
import { isWithinAttendanceGeofence, parseCoordinates } from '../src/modules/mobile/geofence.ts';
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
    { statusCode: 500 },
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

test('resolves a mobile user only through their selected assigned branch and labour link', async () => {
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
  } finally {
    pool.query = originalQuery;
  }
});

test('mobile history query binds authenticated user, organization, assigned branch and linked labour', async () => {
  const originalQuery = pool.query;
  let captured;
  pool.query = async (query, values) => {
    captured = { sql: typeof query === 'string' ? query : query.text, values };
    return { rows: [], rowCount: 0 };
  };

  try {
    await listMyMobileAttendanceRepo('user-a', 'org-a', 'branch-a', 'labour-a');
    assert.deepEqual(captured.values, ['user-a', 'org-a', 'branch-a', 'labour-a']);
    assert.match(captured.sql, /WHERE user_id = \$1 AND organization_id = \$2 AND branch_id = \$3/);
    assert.match(captured.sql, /\(labour_id = \$4 OR labour_id IS NULL\)/);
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
    const today = await getTodayMobileAttendanceRepo('user-a', 'org-a', 'branch-a', 'labour-a');
    assert.deepEqual(today, { business_date: '2026-10-23', attendance: null });
    assert.deepEqual(captured.values, ['user-a', 'org-a', 'branch-a', 'labour-a']);
    assert.match(captured.sql, /a\.user_id = \$1 AND a\.organization_id = \$2 AND a\.branch_id = \$3/);
    assert.match(captured.sql, /a\.labour_id = \$4/);
  } finally {
    pool.query = originalQuery;
  }
});

test('checkout updates only an open record within authenticated user, org, branch and labour scope', async () => {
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
    const first = await checkoutMobileAttendanceRepo('user-a', 'org-a', 'branch-a', 'labour-a');
    assert.equal(first.is_working, false);
    open = false;
    const second = await checkoutMobileAttendanceRepo('user-a', 'org-a', 'branch-a', 'labour-a');
    assert.equal(second, null);
    for (const call of calls) {
      assert.deepEqual(call.values, ['user-a', 'org-a', 'branch-a', 'labour-a']);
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
  const deployWorkflow = await readFile(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');

  assert.match(runnerMigration, /\\ir \.\.\/27_branch_attendance_geofence\.sql/);
  assert.match(deployWorkflow, /cp db\/migrate\/\*[\s\S]*cp db\/27_branch_attendance_geofence\.sql/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS latitude/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS labour_id TEXT/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS idx_mobile_attendance_labour_branch_date_unique/);
  assert.match(migration, /RAISE EXCEPTION[\s\S]*no historical attendance was changed/);
  assert.doesNotMatch(migration, /UPDATE mobile_labour_attendance/);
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
