/**
 * @file roles.service.ts
 * @description Business logic for the Roles Master module.
 */

import type { Role, RoleCreateDTO, RoleUpdateDTO } from './roles.types.js';
import {
  createRoleRepo,
  deleteRoleRepo,
  getRoleByIdRepo,
  getRolePermissionsRepo,
  listRolesRepo,
  setRolePermissionsRepo,
  updateRoleRepo,
} from './roles.repository.js';

export async function listRoles(organizationId: string): Promise<Role[]> {
  return listRolesRepo(organizationId);
}

export async function getRoleById(id: string, organizationId: string): Promise<Role | null> {
  return getRoleByIdRepo(id, organizationId);
}

export async function createRole(payload: RoleCreateDTO, organizationId: string): Promise<Role> {
  return createRoleRepo({
    organization_id: organizationId,
    role_name: String(payload.role_name).trim(),
    description: payload.description ?? null,
    status: payload.status ?? 'ACTIVE',
  });
}

export async function updateRole(id: string, payload: RoleUpdateDTO, organizationId: string): Promise<Role | null> {
  return updateRoleRepo(id, {
    role_name: String(payload.role_name).trim(),
    description: payload.description ?? null,
    status: payload.status ?? 'ACTIVE',
  }, organizationId);
}

export async function deleteRole(id: string, organizationId: string): Promise<boolean> {
  return deleteRoleRepo(id, organizationId);
}

export async function getRolePermissions(id: string, organizationId: string): Promise<string[] | null> {
  return getRolePermissionsRepo(id, organizationId);
}

export async function setRolePermissions(id: string, permissionCodes: string[], organizationId: string): Promise<string[] | null> {
  const unique = Array.from(new Set(permissionCodes.map((c) => String(c).trim()).filter(Boolean)));
  return setRolePermissionsRepo(id, unique, organizationId);
}
