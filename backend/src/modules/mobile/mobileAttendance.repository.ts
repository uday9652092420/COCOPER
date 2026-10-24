import { pool } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import type {
  MobileAttendanceBranchConfiguration,
  MobileAttendanceBranchScope,
  MobileAttendanceRecord,
  MobileAttendanceToday,
  OpenMobileAttendanceContext,
} from './mobileAttendance.types.js';

interface AttendanceRow extends Omit<MobileAttendanceRecord, 'total_working_hours'> {
  total_working_hours: string | number;
}

export async function resolveAssignedBranchRepo(
  userId: string,
  organizationId: string,
  branchId: string,
): Promise<MobileAttendanceBranchScope | null> {
  const { rows } = await pool.query<MobileAttendanceBranchScope>(
    `
    SELECT ou.organization_id, b.id AS branch_id, b.branch_name,
      b.status AS branch_status,
      b.latitude::double precision AS latitude,
      b.longitude::double precision AS longitude,
      b.attendance_radius_meters, b.attendance_geofence_enabled,
      CASE
        WHEN l.organization_id = ou.organization_id
          AND LOWER(l.status::text) = 'active'
          AND NULLIF(BTRIM(l.labour_name), '') IS NOT NULL
        THEN l.id
        ELSE NULL
      END AS labour_id,
      COALESCE(
        CASE
          WHEN l.organization_id = ou.organization_id
            AND LOWER(l.status::text) = 'active'
          THEN NULLIF(BTRIM(l.labour_name), '')
        END,
        NULLIF(BTRIM(ou.full_name), ''),
        NULLIF(BTRIM(ou.username), ''),
        'Mobile User'
      ) AS labour_name
    FROM organization_users ou
    INNER JOIN user_branches ub ON ub.user_id = ou.id
      AND ub.organization_id = ou.organization_id
    INNER JOIN branches b ON b.id = ub.branch_id
    LEFT JOIN labours l ON l.id = ou.labour_id
    WHERE ou.id = $1
      AND ou.organization_id = $2
      AND b.id = $3
      AND b.organization_id = ou.organization_id
      AND LOWER(ou.status) = 'active'
    LIMIT 1
    `,
    [userId, organizationId, branchId],
  );
  return rows[0] ?? null;
}

function mapAttendanceRow(row: AttendanceRow): MobileAttendanceRecord {
  return {
    ...row,
    total_working_hours: Number(row.total_working_hours),
    is_working: row.out_time === null,
  };
}

export async function createMobileAttendanceRepo(
  userId: string,
  organizationId: string,
  branchId: string,
  labourId: string | null,
  labourName: string,
): Promise<MobileAttendanceRecord> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `SELECT pg_advisory_xact_lock(hashtextextended(
        $1::text || ':' || $2::text || ':' || CURRENT_DATE::text, 0
      ))`,
      [userId, branchId],
    );
    const existing = await client.query(
      `SELECT id FROM mobile_labour_attendance
       WHERE user_id = $1 AND organization_id = $2 AND branch_id = $3
         AND attendance_date = CURRENT_DATE
       LIMIT 1`,
      [userId, organizationId, branchId],
    );
    if (existing.rows.length > 0) {
      throw new AppError(
        'Attendance has already been recorded for this branch and business date',
        409,
        { code: 'ATTENDANCE_ALREADY_RECORDED' },
      );
    }

    const { rows } = await client.query<AttendanceRow>(
      `
      INSERT INTO mobile_labour_attendance
        (labour_id, labour_name, user_id, organization_id, branch_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, labour_id, labour_name, user_id, attendance_date, in_time, out_time,
        total_working_hours, organization_id, branch_id
      `,
      [labourId, labourName, userId, organizationId, branchId],
    );
    await client.query('COMMIT');
    return mapAttendanceRow(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      throw new AppError(
        'Attendance has already been recorded for this branch and business date',
        409,
        { code: 'ATTENDANCE_ALREADY_RECORDED' },
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function getOpenMobileAttendanceContextRepo(
  userId: string,
  organizationId: string,
  attendanceId: string,
): Promise<OpenMobileAttendanceContext | null> {
  const { rows } = await pool.query<OpenMobileAttendanceContext>(
    `
    SELECT a.id, a.branch_id, a.organization_id, a.user_id, a.out_time,
      b.latitude::double precision AS latitude,
      b.longitude::double precision AS longitude,
      b.attendance_radius_meters, b.attendance_geofence_enabled
    FROM mobile_labour_attendance a
    INNER JOIN organization_users ou
      ON ou.id = a.user_id AND ou.organization_id = a.organization_id
    INNER JOIN branches b ON b.id = a.branch_id AND b.organization_id = a.organization_id
    WHERE a.id = $1 AND a.user_id = $2 AND a.organization_id = $3
      AND a.out_time IS NULL
    LIMIT 1
    `,
    [attendanceId, userId, organizationId],
  );
  return rows[0] ?? null;
}

export async function checkoutMobileAttendanceRepo(
  userId: string,
  organizationId: string,
  branchId: string,
  attendanceId?: string,
): Promise<MobileAttendanceRecord | null> {
  const idClause = attendanceId ? 'AND id = $4' : '';
  const dateClause = attendanceId ? '' : 'AND attendance_date = CURRENT_DATE';
  const { rows } = await pool.query<AttendanceRow>(
    `
    UPDATE mobile_labour_attendance
    SET
      out_time = CURRENT_TIMESTAMP,
      total_working_hours = ROUND((EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - in_time)) / 3600)::numeric, 2),
      updated_at = CURRENT_TIMESTAMP
    WHERE user_id = $1
      AND organization_id = $2
      AND branch_id = $3
      ${dateClause}
      AND out_time IS NULL
      ${idClause}
    RETURNING id, labour_id, labour_name, user_id, attendance_date, in_time, out_time,
      total_working_hours, organization_id, branch_id
    `,
    attendanceId
      ? [userId, organizationId, branchId, attendanceId]
      : [userId, organizationId, branchId],
  );
  return rows[0] ? mapAttendanceRow(rows[0]) : null;
}

export async function getTodayMobileAttendanceRepo(
  userId: string,
  organizationId: string,
  branchId: string,
): Promise<MobileAttendanceToday> {
  const { rows } = await pool.query<AttendanceRow & { business_date: string }>(
    `
    WITH business_day AS (SELECT CURRENT_DATE AS attendance_date)
    SELECT business_day.attendance_date::text AS business_date,
      a.id, a.labour_id, a.labour_name, a.user_id, a.attendance_date, a.in_time, a.out_time,
      a.total_working_hours, a.organization_id, a.branch_id
    FROM business_day
    LEFT JOIN mobile_labour_attendance a
      ON a.user_id = $1 AND a.organization_id = $2 AND a.branch_id = $3
      AND a.attendance_date = business_day.attendance_date
    ORDER BY a.in_time DESC
    `,
    [userId, organizationId, branchId],
  );
  const attendanceRows = rows.filter((row) => row.id !== null);
  if (attendanceRows.length > 1) {
    throw new AppError(
      'Multiple attendance records exist for this branch and business date; administrator review is required',
      409,
      { code: 'ATTENDANCE_DATA_CONFLICT' },
    );
  }
  return {
    business_date: rows[0].business_date,
    attendance: attendanceRows[0] ? mapAttendanceRow(attendanceRows[0]) : null,
  };
}

export async function listMyMobileAttendanceRepo(
  userId: string,
  organizationId: string,
  branchId: string,
): Promise<MobileAttendanceRecord[]> {
  const { rows } = await pool.query<AttendanceRow>(
    `
    SELECT id, labour_id, labour_name, user_id, attendance_date, in_time, out_time,
      total_working_hours, organization_id, branch_id
    FROM mobile_labour_attendance
    WHERE user_id = $1 AND organization_id = $2 AND branch_id = $3
    ORDER BY attendance_date DESC, in_time DESC
    `,
    [userId, organizationId, branchId],
  );
  return rows.map(mapAttendanceRow);
}

export async function listAssignedAttendanceBranchesRepo(
  userId: string,
  organizationId: string,
): Promise<MobileAttendanceBranchConfiguration[]> {
  const { rows } = await pool.query<MobileAttendanceBranchConfiguration>(
    `
    SELECT b.organization_id, b.id AS branch_id, b.branch_name,
      b.latitude::double precision AS latitude,
      b.longitude::double precision AS longitude,
      b.attendance_radius_meters, b.attendance_geofence_enabled,
      ub.is_default
    FROM user_branches ub
    INNER JOIN organization_users ou ON ou.id = ub.user_id
      AND ou.organization_id = ub.organization_id
    INNER JOIN branches b ON b.id = ub.branch_id
      AND b.organization_id = ub.organization_id
    WHERE ub.user_id = $1
      AND ub.organization_id = $2
      AND LOWER(ou.status) = 'active'
      AND UPPER(b.status) = 'ACTIVE'
    ORDER BY ub.is_default DESC, b.branch_name ASC
    `,
    [userId, organizationId],
  );
  return rows;
}

export async function listMobileAttendanceRepo(
  organizationId: string,
  branchIds?: string[],
): Promise<MobileAttendanceRecord[]> {
  const branchFilter = branchIds === undefined ? '' : 'AND branch_id = ANY($2::uuid[])';
  const params = branchIds === undefined ? [organizationId] : [organizationId, branchIds];
  const { rows } = await pool.query<AttendanceRow>(
    `
    SELECT id, labour_id, labour_name, user_id, attendance_date, in_time, out_time,
      total_working_hours, organization_id, branch_id
    FROM mobile_labour_attendance
    WHERE organization_id = $1 ${branchFilter}
    ORDER BY attendance_date DESC, in_time DESC
    `,
    params,
  );
  return rows.map(mapAttendanceRow);
}
