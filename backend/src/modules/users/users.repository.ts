/**
 * @file users.repository.ts
 * @description Repository for the User Master module (organization users).
 */

import { pool } from '../../config/db.js';
import type { OrgUser, UserCreateDTO, UserUpdateDTO } from './users.types.js';
import { getAllPermissionCodes } from './permissions.js';

const SELECT = `
  SELECT
    ou.id,
    ou.organization_id,
    ou.username,
    ou.full_name,
    ou.email,
    ou.mobile_no,
    ou.role,
    ou.branch_id,
    b.branch_name,
    ou.labour_id,
    l.labour_name,
    ou.status,
    ou.is_primary_user,
    ou.last_login_at,
    ou.created_at,
    ou.updated_at
  FROM organization_users ou
  LEFT JOIN branches b ON b.id = ou.branch_id AND b.organization_id = ou.organization_id
  LEFT JOIN labours l ON l.id = ou.labour_id AND l.organization_id = ou.organization_id
`;

export async function listUsersRepo(organizationId: string): Promise<OrgUser[]> {
  const { rows } = await pool.query(
    `${SELECT} WHERE ou.organization_id = $1 ORDER BY ou.created_at DESC`,
    [organizationId]
  );
  return rows;
}

export async function getUserByIdRepo(id: string, organizationId: string): Promise<OrgUser | null> {
  const { rows } = await pool.query(`${SELECT} WHERE ou.id = $1 AND ou.organization_id = $2`, [id, organizationId]);
  return rows[0] ?? null;
}

export async function validateLabourAssignmentRepo(
  labourId: string,
  organizationId: string,
  excludeUserId?: string,
): Promise<'not-found' | 'inactive' | 'already-assigned' | null> {
  const { rows } = await pool.query(
    `SELECT l.id, LOWER(l.status::text) <> 'active' AS inactive, EXISTS (
       SELECT 1 FROM organization_users ou
       WHERE ou.labour_id = l.id AND ($3::uuid IS NULL OR ou.id <> $3::uuid)
     ) AS already_assigned
     FROM labours l
     WHERE l.id = $1 AND l.organization_id = $2
     LIMIT 1`,
    [labourId, organizationId, excludeUserId ?? null],
  );
  if (!rows[0]) return 'not-found';
  if (rows[0].inactive) return 'inactive';
  return rows[0].already_assigned ? 'already-assigned' : null;
}

export async function isUserAssignedToLabourRepo(
  userId: string,
  labourId: string,
  organizationId: string,
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM organization_users
     WHERE id = $1 AND labour_id = $2 AND organization_id = $3`,
    [userId, labourId, organizationId],
  );
  return Boolean(rowCount);
}

export async function isBranchInOrganizationRepo(branchId: string, organizationId: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM branches WHERE id = $1 AND organization_id = $2`,
    [branchId, organizationId],
  );
  return Boolean(rowCount);
}

export async function isUsernameExistsRepo(username: string, excludeId?: string): Promise<boolean> {
  const params: string[] = [username.toLowerCase()];
  let sql = `SELECT id FROM organization_users WHERE LOWER(username) = $1`;
  if (excludeId) {
    params.push(excludeId);
    sql += ` AND id <> $2`;
  }
  sql += ` LIMIT 1`;

  const { rows } = await pool.query(sql, params);
  return rows.length > 0;
}

export async function isEmailExistsRepo(email: string, excludeId?: string): Promise<boolean> {
  const params: string[] = [email.toLowerCase()];
  let sql = `SELECT id FROM organization_users WHERE LOWER(email) = $1`;
  if (excludeId) {
    params.push(excludeId);
    sql += ` AND id <> $2`;
  }
  sql += ` LIMIT 1`;

  const { rows } = await pool.query(sql, params);
  return rows.length > 0;
}

export async function createUserRepo(payload: UserCreateDTO, passwordHash: string): Promise<OrgUser> {
  const { rows } = await pool.query(
    `
    INSERT INTO organization_users (
      organization_id, username, password_hash, full_name, email, mobile_no, role, branch_id, labour_id, status, is_primary_user
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, FALSE)
    RETURNING id
    `,
    [
      payload.organization_id,
      payload.username,
      passwordHash,
      payload.full_name ?? null,
      payload.email ?? null,
      payload.mobile_no ?? null,
      payload.role ?? 'STAFF',
      payload.branch_id ?? null,
      payload.labour_id ?? null,
      payload.status ?? 'ACTIVE',
    ]
  );

  return getUserByIdRepo(rows[0].id, payload.organization_id) as Promise<OrgUser>;
}

export async function updateUserRepo(
  id: string,
  organizationId: string,
  payload: UserUpdateDTO,
  passwordHash?: string
): Promise<OrgUser | null> {
  const values: unknown[] = [
    id,
    payload.full_name ?? null,
    payload.email ?? null,
    payload.mobile_no ?? null,
    payload.role ?? 'STAFF',
    payload.branch_id ?? null,
    payload.status ?? 'ACTIVE',
    payload.labour_id !== undefined,
    payload.labour_id ?? null,
    passwordHash ?? null,
    organizationId,
  ];

  let sql = `
    UPDATE organization_users
    SET
      full_name = $2,
      email = $3,
      mobile_no = $4,
      role = $5,
      branch_id = $6,
      status = $7,
      labour_id = CASE WHEN $8 THEN $9 ELSE labour_id END,
      password_hash = COALESCE($10, password_hash),
      updated_at = CURRENT_TIMESTAMP
  `;
  sql += ` WHERE id = $1 AND organization_id = $11`;

  const result = await pool.query(sql, values);

  if ((result.rowCount ?? 0) === 0) return null;

  return getUserByIdRepo(id, organizationId);
}

export async function deleteUserRepo(id: string, organizationId: string): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM organization_users WHERE id = $1 AND organization_id = $2 AND UPPER(role) <> 'OWNER'`,
    [id, organizationId]
  );
  return (result.rowCount ?? 0) > 0;
}

export async function getUserPermissionsRepo(userId: string, organizationId: string): Promise<string[]> {
  const ownerResult = await pool.query(
    `SELECT role FROM organization_users WHERE id = $1 AND organization_id = $2 LIMIT 1`,
    [userId, organizationId]
  );

  if (String(ownerResult.rows[0]?.role ?? '').trim().toUpperCase() === 'OWNER') {
    return getAllPermissionCodes();
  }
  if (!ownerResult.rows[0]) return [];

  const { rows } = await pool.query(
    `SELECT permission_code FROM user_permissions WHERE user_id = $1 ORDER BY permission_code`,
    [userId]
  );
  return rows.map((r) => r.permission_code);
}

/**
 * Grant every available permission to a user (used when creating a new user).
 */
export async function assignAllPermissionsRepo(userId: string): Promise<void> {
  const codes = getAllPermissionCodes();

  if (codes.length === 0) return;

  await pool.query(
    `
    INSERT INTO user_permissions (user_id, permission_code)
    SELECT $1, unnest($2::text[])
    ON CONFLICT (user_id, permission_code) DO NOTHING
    `,
    [userId, codes]
  );
}

export async function setUserPermissionsRepo(
  userId: string,
  permissionCodes: string[],
  organizationId: string,
): Promise<string[]> {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const userResult = await client.query(
      `SELECT id FROM organization_users WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [userId, organizationId],
    );
    if (!userResult.rowCount) {
      await client.query('ROLLBACK');
      return [];
    }
    await client.query(`DELETE FROM user_permissions WHERE user_id = $1`, [userId]);

    for (const code of permissionCodes) {
      await client.query(
        `INSERT INTO user_permissions (user_id, permission_code) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, code]
      );
    }

    await client.query('COMMIT');

    const { rows } = await client.query(
      `SELECT permission_code FROM user_permissions WHERE user_id = $1 ORDER BY permission_code`,
      [userId]
    );

    return rows.map((r) => r.permission_code);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
