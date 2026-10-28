/**
 * @file users.service.ts
 * @description Business logic for the User Master module.
 */

import bcrypt from 'bcryptjs';
import { AppError } from '../../utils/AppError.js';
import { normalizeUserMobileNo } from './users.validation.js';
import type { OrgUser, UserCreateDTO, UserUpdateDTO } from './users.types.js';
import {
  createUserRepo,
  deleteUserRepo,
  getUserByIdRepo,
  getUserPermissionsRepo,
  isUsernameExistsRepo,
  isEmailExistsRepo,
  listUsersRepo,
  setUserPermissionsRepo,
  updateUserRepo,
  assignAllPermissionsRepo,
  isBranchInOrganizationRepo,
  isUserAssignedToLabourRepo,
  validateLabourAssignmentRepo,
} from './users.repository.js';

export async function listUsers(organizationId: string): Promise<OrgUser[]> {
  return listUsersRepo(organizationId);
}

export async function getUserById(id: string, organizationId: string): Promise<OrgUser | null> {
  return getUserByIdRepo(id, organizationId);
}

async function validateUserAssignments(
  organizationId: string,
  branchId: string | null | undefined,
  labourId: string | null | undefined,
  userId?: string,
): Promise<void> {
  if (branchId && !(await isBranchInOrganizationRepo(branchId, organizationId))) {
    throw new AppError('Branch does not belong to this organization', 422);
  }
  if (labourId) {
    const result = await validateLabourAssignmentRepo(labourId, organizationId, userId);
    if (result === 'not-found') {
      throw new AppError('Labour must be an active record in this organization', 422);
    }
    if (result === 'inactive' && (!userId || !(await isUserAssignedToLabourRepo(userId, labourId, organizationId)))) {
      throw new AppError('Labour must be an active record in this organization', 422);
    }
    if (result === 'already-assigned') {
      throw new AppError('This labour is already linked to another user', 409);
    }
  }
}

export async function createUser(payload: UserCreateDTO): Promise<OrgUser> {
  const username = String(payload.username).trim();
  const email = String(payload.email ?? '').trim().toLowerCase();
  const password = String(payload.password ?? '');
  const mobileNo = normalizeUserMobileNo(payload.mobile_no);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!username) throw new AppError('Username is required', 400);
  if (!emailRegex.test(username)) throw new AppError('Username must be a valid email address (example: name@example.com)', 400);
  if (!email) throw new AppError('Email is required', 400);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new AppError('Enter a valid email address', 400);
  if (!password || password.length < 6) throw new AppError('Password must be at least 6 characters', 400);
  await validateUserAssignments(payload.organization_id, payload.branch_id, payload.labour_id);

  if (await isUsernameExistsRepo(username)) {
    throw new AppError('Username already exists', 409);
  }
  if (await isEmailExistsRepo(email)) {
    throw new AppError('Email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const created = await createUserRepo(
    {
      organization_id: payload.organization_id,
      username,
      password,
      full_name: payload.full_name ? String(payload.full_name).trim() : null,
      email,
      mobile_no: mobileNo,
      role: payload.role ? String(payload.role).trim() : 'STAFF',
      branch_id: payload.branch_id ?? null,
      labour_id: payload.labour_id ?? null,
      status: payload.status ?? 'ACTIVE',
    },
    passwordHash
  );

  // New users start with all permissions by default.
  await assignAllPermissionsRepo(created.id);

  return created;
}

export async function updateUser(id: string, organizationId: string, payload: UserUpdateDTO): Promise<OrgUser | null> {
  let passwordHash: string | undefined;
  const email = String(payload.email ?? '').trim().toLowerCase();
  const mobileNo = normalizeUserMobileNo(payload.mobile_no);

  if (!email) throw new AppError('Email is required', 400);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new AppError('Enter a valid email address', 400);
  if (await isEmailExistsRepo(email, id)) {
    throw new AppError('Email already exists', 409);
  }
  await validateUserAssignments(organizationId, payload.branch_id, payload.labour_id, id);

  if (payload.password) {
    if (String(payload.password).length < 6) {
      throw new AppError('Password must be at least 6 characters', 400);
    }
    passwordHash = await bcrypt.hash(String(payload.password), 12);
  }

  return updateUserRepo(
    id,
    organizationId,
    {
      full_name: payload.full_name ? String(payload.full_name).trim() : null,
      email,
      mobile_no: mobileNo,
      role: payload.role ? String(payload.role).trim() : 'STAFF',
      branch_id: payload.branch_id ?? null,
      ...(payload.labour_id !== undefined ? { labour_id: payload.labour_id } : {}),
      status: payload.status ?? 'ACTIVE',
    },
    passwordHash
  );
}

export async function deleteUser(id: string, organizationId: string): Promise<boolean> {
  return deleteUserRepo(id, organizationId);
}

export async function getUserPermissions(userId: string, organizationId: string): Promise<string[]> {
  return getUserPermissionsRepo(userId, organizationId);
}

export async function setUserPermissions(userId: string, permissionCodes: string[], organizationId: string): Promise<string[]> {
  const unique = Array.from(new Set(permissionCodes.map((c) => String(c).trim()).filter(Boolean)));
  return setUserPermissionsRepo(userId, unique, organizationId);
}
