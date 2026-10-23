/**
 * @file branches.service.ts
 * @description Business logic for the User Branches module.
 */

import type { Branch, BranchCreateDTO, BranchUpdateDTO } from './branches.types.js';
import {
  createBranchRepo,
  deleteBranchRepo,
  getBranchByIdRepo,
  getNextBranchCodeRepo,
  listMyAssignedBranchesRepo,
  getUserBranchesRepo,
  listBranchesRepo,
  setUserBranchesRepo,
  updateBranchRepo,
} from './branches.repository.js';
import { validateBranchGeofence } from './branches.validation.js';
import { AppError } from '../../utils/AppError.js';

function normalizeCreate(payload: BranchCreateDTO, organizationId: string): BranchCreateDTO {
  const geofence = validateBranchGeofence(payload);
  return {
    organization_id: organizationId,
    branch_code: payload.branch_code ? String(payload.branch_code).trim() : null,
    branch_name: String(payload.branch_name).trim(),
    address: payload.address ? String(payload.address).trim() : null,
    contact_no: payload.contact_no ? String(payload.contact_no).trim() : null,
    status: payload.status ?? 'ACTIVE',
    ...geofence,
  };
}

function normalizeUpdate(payload: BranchUpdateDTO): BranchUpdateDTO {
  const geofence = validateBranchGeofence(payload);
  return {
    branch_code: payload.branch_code ? String(payload.branch_code).trim() : null,
    branch_name: String(payload.branch_name).trim(),
    address: payload.address ? String(payload.address).trim() : null,
    contact_no: payload.contact_no ? String(payload.contact_no).trim() : null,
    status: payload.status ?? 'ACTIVE',
    ...geofence,
  };
}

export async function listBranches(organizationId: string): Promise<Branch[]> {
  return listBranchesRepo(organizationId);
}

export async function getBranchById(id: string, organizationId: string): Promise<Branch | null> {
  return getBranchByIdRepo(id, organizationId);
}

export async function listMyAssignedBranches(
  userId: string,
  organizationId: string,
): Promise<{ branches: Branch[]; default_branch_id: string | null }> {
  return listMyAssignedBranchesRepo(userId, organizationId);
}

export async function getNextBranchCode(organizationId: string): Promise<string> {
  return getNextBranchCodeRepo(organizationId);
}

export async function createBranch(payload: BranchCreateDTO, organizationId: string): Promise<Branch> {
  const normalized = normalizeCreate(payload, organizationId);

  if (!normalized.branch_code) {
    normalized.branch_code = await getNextBranchCodeRepo(organizationId);
  }

  return createBranchRepo(normalized);
}

export async function updateBranch(id: string, organizationId: string, payload: BranchUpdateDTO): Promise<Branch | null> {
  const existing = await getBranchByIdRepo(id, organizationId);
  if (!existing) return null;
  return updateBranchRepo(id, organizationId, normalizeUpdate({
    ...payload,
    latitude: payload.latitude !== undefined ? payload.latitude : existing.latitude,
    longitude: payload.longitude !== undefined ? payload.longitude : existing.longitude,
    attendance_radius_meters:
      payload.attendance_radius_meters !== undefined
        ? payload.attendance_radius_meters
        : existing.attendance_radius_meters,
    attendance_geofence_enabled:
      payload.attendance_geofence_enabled !== undefined
        ? payload.attendance_geofence_enabled
        : existing.attendance_geofence_enabled,
  }));
}

export async function deleteBranch(id: string, organizationId: string): Promise<boolean> {
  return deleteBranchRepo(id, organizationId);
}

export async function getUserBranches(userId: string, organizationId: string): Promise<{ branch_ids: string[]; default_branch_id: string | null }> {
  return getUserBranchesRepo(userId, organizationId);
}

export async function setUserBranches(
  userId: string,
  branchIds: string[],
  defaultBranchId: string | null,
  organizationId: string
): Promise<{ branch_ids: string[]; default_branch_id: string | null }> {
  const unique = Array.from(new Set(branchIds.map((id) => String(id).trim()).filter(Boolean)));

  if (defaultBranchId && !unique.includes(defaultBranchId)) {
    throw new AppError('The default branch must be one of the assigned branches', 422);
  }

  await setUserBranchesRepo(userId, unique, defaultBranchId, organizationId);
  return getUserBranchesRepo(userId, organizationId);
}
