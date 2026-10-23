/**
 * @file branches.repository.ts
 * @description Repository for the User Branches module.
 */

import { pool } from '../../config/db.js';
import type { Branch, BranchCreateDTO, BranchUpdateDTO } from './branches.types.js';
import { AppError } from '../../utils/AppError.js';

const SELECT = `
  SELECT id, organization_id, branch_code, branch_name, address, contact_no, status,
         latitude::double precision AS latitude, longitude::double precision AS longitude,
         attendance_radius_meters, attendance_geofence_enabled,
         created_at, updated_at
  FROM branches
`;

export async function listBranchesRepo(organizationId: string): Promise<Branch[]> {
  const { rows } = await pool.query(
    `${SELECT} WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return rows;
}

export async function getBranchByIdRepo(id: string, organizationId: string): Promise<Branch | null> {
  const { rows } = await pool.query(`${SELECT} WHERE id = $1 AND organization_id = $2`, [id, organizationId]);
  return rows[0] ?? null;
}

export async function listMyAssignedBranchesRepo(
  userId: string,
  organizationId: string,
): Promise<{ branches: Branch[]; default_branch_id: string | null }> {
  const { rows } = await pool.query(
    `SELECT b.id, b.organization_id, b.branch_code, b.branch_name, b.address, b.contact_no,
       b.status, b.latitude::double precision AS latitude,
       b.longitude::double precision AS longitude, b.attendance_radius_meters,
       b.attendance_geofence_enabled, b.created_at, b.updated_at, ub.is_default
     FROM user_branches ub
     INNER JOIN organization_users ou ON ou.id = ub.user_id
       AND ou.organization_id = ub.organization_id
     INNER JOIN branches b ON b.id = ub.branch_id AND b.organization_id = ou.organization_id
     WHERE ub.user_id = $1 AND ub.organization_id = $2
       AND LOWER(ou.status) = 'active' AND UPPER(b.status) = 'ACTIVE'
     ORDER BY ub.is_default DESC, b.branch_name ASC`,
    [userId, organizationId],
  );
  return {
    branches: rows.map(({ is_default: _isDefault, ...branch }) => branch),
    default_branch_id: rows.find((row) => row.is_default)?.id ?? null,
  };
}

/**
 * Derives the branch-code prefix for an organization:
 * first letter of the organization name + "B".
 *
 * Example: "Maiprosoft" -> "MB"
 */
async function getBranchPrefix(organizationId?: string | null): Promise<string> {
  if (!organizationId) {
    return 'BR';
  }

  const { rows } = await pool.query(
    `
    SELECT COALESCE(
      NULLIF(TRIM(organization_name), ''),
      NULLIF(TRIM(organization_code), '')
    ) AS org_label
    FROM organizations
    WHERE id = $1
    `,
    [organizationId]
  );

  const label = String(rows[0]?.org_label ?? '').trim();
  const firstLetter = label.match(/[A-Za-z]/)?.[0];

  return `${(firstLetter ?? 'B').toUpperCase()}B`;
}

export async function getNextBranchCodeRepo(organizationId: string): Promise<string> {
  const prefix = await getBranchPrefix(organizationId);

  // The next sequence number is based on the total number of branches
  // within the selected organization (not across the whole application).
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS total FROM branches WHERE organization_id = $1`,
    [organizationId]
  );

  const total = rows[0]?.total ?? 0;

  return `${prefix}-${String(total + 1).padStart(2, '0')}`;
}

export async function createBranchRepo(payload: BranchCreateDTO): Promise<Branch> {
  const { rows } = await pool.query(
    `
    INSERT INTO branches (
      organization_id, branch_code, branch_name, address, contact_no, status,
      latitude, longitude, attendance_radius_meters, attendance_geofence_enabled
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING id, organization_id, branch_code, branch_name, address, contact_no, status,
      latitude::double precision AS latitude, longitude::double precision AS longitude,
      attendance_radius_meters, attendance_geofence_enabled, created_at, updated_at
    `,
    [
      payload.organization_id ?? null,
      payload.branch_code ?? null,
      payload.branch_name,
      payload.address ?? null,
      payload.contact_no ?? null,
      payload.status ?? 'ACTIVE',
      payload.latitude ?? null,
      payload.longitude ?? null,
      payload.attendance_radius_meters ?? 100,
      payload.attendance_geofence_enabled ?? false,
    ]
  );
  return rows[0];
}

export async function updateBranchRepo(id: string, organizationId: string, payload: BranchUpdateDTO): Promise<Branch | null> {
  const { rows } = await pool.query(
    `
    UPDATE branches
    SET branch_code = $3, branch_name = $4, address = $5, contact_no = $6, status = $7,
        latitude = $8, longitude = $9, attendance_radius_meters = $10,
        attendance_geofence_enabled = $11, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND organization_id = $2
    RETURNING id, organization_id, branch_code, branch_name, address, contact_no, status,
      latitude::double precision AS latitude, longitude::double precision AS longitude,
      attendance_radius_meters, attendance_geofence_enabled, created_at, updated_at
    `,
    [
      id,
      organizationId,
      payload.branch_code ?? null,
      payload.branch_name,
      payload.address ?? null,
      payload.contact_no ?? null,
      payload.status ?? 'ACTIVE',
      payload.latitude ?? null,
      payload.longitude ?? null,
      payload.attendance_radius_meters ?? 100,
      payload.attendance_geofence_enabled ?? false,
    ]
  );
  return rows[0] ?? null;
}

export async function deleteBranchRepo(id: string, organizationId: string): Promise<boolean> {
  const result = await pool.query(`DELETE FROM branches WHERE id = $1 AND organization_id = $2`, [id, organizationId]);
  return (result.rowCount ?? 0) > 0;
}

export async function getUserBranchesRepo(userId: string, organizationId: string): Promise<{ branch_ids: string[]; default_branch_id: string | null }> {
  const { rows } = await pool.query(
    `SELECT ub.branch_id, ub.is_default
     FROM user_branches ub
     INNER JOIN organization_users ou ON ou.id = ub.user_id
       AND ou.organization_id = ub.organization_id
     INNER JOIN branches b ON b.id = ub.branch_id
     WHERE ub.user_id = $1 AND ub.organization_id = $2 AND b.organization_id = $2`,
    [userId, organizationId]
  );

  return {
    branch_ids: rows.map((r) => r.branch_id),
    default_branch_id: rows.find((r) => r.is_default)?.branch_id ?? null,
  };
}

export async function setUserBranchesRepo(
  userId: string,
  branchIds: string[],
  defaultBranchId: string | null,
  organizationId: string
): Promise<void> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const userResult = await client.query(
      `SELECT id FROM organization_users WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [userId, organizationId],
    );
    if (!userResult.rowCount) throw new AppError('User not found in this organization', 404);

    const branchResult = await client.query(
      `SELECT id FROM branches WHERE organization_id = $1 AND id = ANY($2::uuid[])`,
      [organizationId, branchIds],
    );
    if ((branchResult.rowCount ?? 0) !== branchIds.length) {
      throw new AppError('One or more branches do not belong to this organization', 422);
    }

    await client.query(
      `DELETE FROM user_branches WHERE user_id = $1 AND organization_id = $2`,
      [userId, organizationId],
    );

    for (const branchId of branchIds) {
      await client.query(
        `
        INSERT INTO user_branches (user_id, branch_id, organization_id, is_default)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, branch_id)
        DO UPDATE SET
          organization_id = EXCLUDED.organization_id,
          is_default = EXCLUDED.is_default,
          updated_at = CURRENT_TIMESTAMP
        `,
        [userId, branchId, organizationId, branchId === defaultBranchId]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
