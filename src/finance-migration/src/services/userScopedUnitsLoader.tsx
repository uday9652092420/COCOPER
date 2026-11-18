/**
 * File: src/services/userScopedUnitsLoader.ts
 * Purpose: Shared business-unit and branch loading filtered by user assignment scope.
 *
 * Scope comes from the stored login session (`erp_user`), aligned with `AuthProvider`.
 * Call {@link loadBusinessUnitsForUser} / {@link loadBranchesForUser} with no arguments.
 */

import { getStoredCocoperAuthUser, type AuthUser } from '../context/AuthContext'
import { BusinessUnitsApi, type BusinessUnitData } from './businessUnitsApi'
import BranchesApi, { type BranchData } from './branchesApi'

interface UserDto {
  id: string
  organizationId?: string | number | null
  businessUnitId?: string | number | null
  branchId?: string | number | null
  scopeType?: string | null
}

// Re-export types for use in components
export type { BusinessUnitData, BranchData }

/**
 * Context required to resolve which business units / branches a user may see.
 * Built from stored auth user via {@link userScopedUnitsContextFromAuthUser}.
 */
export interface UserScopedUnitsContext {
  userId: string
  organizationId?: string | number | null
  scopeType?: AuthUser['scope_type'] | string | null
  scopeValue?: string | number | null
  /** When scope is `branch`, the business unit that contains the assigned branch */
  userBusinessUnitId?: string | number | null
}

function normalizeId(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === '') return null
  return String(value)
}

function normalizeBranchList(result: unknown): BranchData[] {
  if (Array.isArray(result)) return result
  const data = (result as { data?: unknown })?.data
  return Array.isArray(data) ? data : []
}

/**
 * Parsed logged-in user from `localStorage` — same fields as `AuthProvider` initial state.
 */
export function getStoredAuthUser(): AuthUser | null {
  return getStoredCocoperAuthUser()
}

/**
 * Map stored / auth user to loader context (mirrors EInvoiceDetails / ImportInvoiceModal extraction).
 */
export function userScopedUnitsContextFromAuthUser(user: AuthUser): UserScopedUnitsContext {
  return {
    userId: String(user.id),
    organizationId: user.organization_id,
    scopeType: user.scope_type || 'organization',
    scopeValue: user.scope_value ?? null,
    userBusinessUnitId: user.business_unit_id ?? null,
  }
}

async function loadBusinessUnitsWithContext(ctx: UserScopedUnitsContext): Promise<BusinessUnitData[]> {
  const userId = normalizeId(ctx.userId)
  if (!userId) {
    console.warn('[userScopedUnitsLoader] loadBusinessUnitsForUser: missing userId')
    return []
  }

  const scopeType = (ctx.scopeType || 'organization') as string
  const orgId = normalizeId(ctx.organizationId)
  const scopeValue = normalizeId(ctx.scopeValue)
  const userBusinessUnitId = normalizeId(ctx.userBusinessUnitId)

  let buData: BusinessUnitData[] | unknown
  if (scopeType === 'organization' && orgId) {
    buData = await BusinessUnitsApi.getBusinessUnitsByOrg(orgId)
    console.log('[userScopedUnitsLoader] BUs by org', { userId, orgId })
  } else {
    buData = await BusinessUnitsApi.getAllBusinessUnits()
    console.log('[userScopedUnitsLoader] BUs fallback all', { userId, scopeType })
  }

  const buArray = Array.isArray(buData) ? buData : []

  if (scopeType === 'businessUnit' && scopeValue) {
    const filtered = buArray.filter((bu) => String(bu.id) === scopeValue)
    console.log('[userScopedUnitsLoader] Filtered to businessUnit scope', {
      userId,
      scopeValue,
      count: filtered.length,
    })
    return filtered
  }

  if (scopeType === 'branch' && userBusinessUnitId) {
    const filtered = buArray.filter((bu) => String(bu.id) === userBusinessUnitId)
    console.log('[userScopedUnitsLoader] Filtered to branch scope BU', {
      userId,
      userBusinessUnitId,
      count: filtered.length,
    })
    return filtered
  }

  console.log('[userScopedUnitsLoader] Organization (or unscoped) BU list', { userId, count: buArray.length })
  return buArray
}

/**
 * Load business units visible to the logged-in user (session scope). No arguments.
 */
export async function loadBusinessUnitsForUser(): Promise<BusinessUnitData[]> {
  const user = getStoredAuthUser()
  if (!user?.id) {
    console.warn('[userScopedUnitsLoader] loadBusinessUnitsForUser: no stored user session')
    return []
  }
  return loadBusinessUnitsWithContext(userScopedUnitsContextFromAuthUser(user))
}

async function loadBranchesForBusinessUnitScoped(
  ctx: UserScopedUnitsContext,
  businessUnitId: string
): Promise<BranchData[]> {
  const userId = normalizeId(ctx.userId)
  if (!userId) {
    console.warn('[userScopedUnitsLoader] loadBranchesForUser: missing userId')
    return []
  }

  const buId = normalizeId(businessUnitId)
  if (!buId) {
    return []
  }

  const scopeType = (ctx.scopeType || 'organization') as string
  const scopeValue = normalizeId(ctx.scopeValue)

  const branchData = await BranchesApi.getBranchesByBusinessUnit(buId)
  const branchesArray = normalizeBranchList(branchData)

  if (scopeType === 'branch' && scopeValue) {
                                                                  const filtered = branchesArray.filter((br) => String(br.id) === scopeValue)
    console.log('[userScopedUnitsLoader] Branches filtered to assigned branch', {
      userId,
      businessUnitId: buId,
      scopeValue,
      count: filtered.length,
    })
    return filtered
  }

  console.log('[userScopedUnitsLoader] Branches for BU', { userId, businessUnitId: buId, count: branchesArray.length })
  return branchesArray
}

/**
 * Load branches visible to the logged-in user (session scope).
 *
 * - organization:
 *   - when `businessUnitId` is provided: branches for that BU
 *   - otherwise: all branches for `organization_id`
 * - businessUnit: branches for scoped business unit (`scope_value`)
 * - branch: only the assigned branch within `business_unit_id`
 */
export async function loadBranchesForUser(businessUnitId?: string | null): Promise<BranchData[]> {
  const user = getStoredAuthUser()
  if (!user?.id) {
    console.warn('[userScopedUnitsLoader] loadBranchesForUser: no stored user session')
    return []
  }

  const ctx = userScopedUnitsContextFromAuthUser(user)
  const scopeType = (ctx.scopeType || 'organization') as string
  const orgId = normalizeId(ctx.organizationId)
  const scopeValue = normalizeId(ctx.scopeValue)
  const userBusinessUnitId = normalizeId(ctx.userBusinessUnitId)
  const selectedBusinessUnitId = normalizeId(businessUnitId)

  if (scopeType === 'organization' && selectedBusinessUnitId) {
    return loadBranchesForBusinessUnitScoped(ctx, selectedBusinessUnitId)
  }

  if (scopeType === 'organization' && orgId) {
    const raw = await BranchesApi.getBranchesByOrg(orgId)
    const branchesArray = normalizeBranchList(raw)
    console.log('[userScopedUnitsLoader] Branches by org', { userId: ctx.userId, orgId, count: branchesArray.length })
    return branchesArray
  }

  if (scopeType === 'businessUnit' && scopeValue) {
    return loadBranchesForBusinessUnitScoped(ctx, scopeValue)
  }

  if (scopeType === 'branch' && userBusinessUnitId) {
    return loadBranchesForBusinessUnitScoped(ctx, userBusinessUnitId)
  }

  console.warn('[userScopedUnitsLoader] loadBranchesForUser: cannot resolve scope', { scopeType, orgId, scopeValue, userBusinessUnitId })
  return []
}

/**
 * Load business units using an explicit `AuthUser` (e.g. from `useAuth().user`).
 * Optional `expectedUserId`: when provided, must match `user.id` or returns [].
 */
export async function loadBusinessUnitsForAuthUser(
  user: AuthUser | null | undefined,
  expectedUserId?: string | number | null
): Promise<BusinessUnitData[]> {
  if (!user?.id) {
    return loadBusinessUnitsForUser()
  }
  if (expectedUserId !== undefined && expectedUserId !== null && expectedUserId !== '') {
    if (String(user.id) !== String(expectedUserId)) {
      console.warn('[userScopedUnitsLoader] loadBusinessUnitsForAuthUser: user.id does not match expectedUserId')
      return []
    }
  }
  return loadBusinessUnitsWithContext(userScopedUnitsContextFromAuthUser(user))
}

/**
 * Load branches for a business unit using an explicit `AuthUser` (e.g. from `useAuth().user`).
 */
export async function loadBranchesForAuthUser(
  user: AuthUser | null | undefined,
  businessUnitId: string,
  expectedUserId?: string | number | null
): Promise<BranchData[]> {
  if (!user?.id) {
    console.warn('[userScopedUnitsLoader] loadBranchesForAuthUser: missing user')
    return []
  }
  if (expectedUserId !== undefined && expectedUserId !== null && expectedUserId !== '') {
    if (String(user.id) !== String(expectedUserId)) {
      console.warn('[userScopedUnitsLoader] loadBranchesForAuthUser: user.id does not match expectedUserId')
      return []
    }
  }
  return loadBranchesForBusinessUnitScoped(userScopedUnitsContextFromAuthUser(user), businessUnitId)
}

/**
 * Optional filters for list APIs (`business_unit_id` / `branch_id`) derived from logged-in user's scope.
 * Matches {@link loadBusinessUnitsWithContext} / branch visibility rules.
 */
export interface ScopeListFilters {
  businessUnitId?: string
  branchId?: string
}

function idEquals(
  a: string | number | undefined | null,
  b: string | number | undefined | null
): boolean {
  if (a === undefined || a === null || b === undefined || b === null) return false
  return String(a) === String(b)
}

/**
 * Filter user list rows visible to the logged-in user (same rules as EInvoiceDetails scope).
 */
export function filterUsersForViewerScope(
  users: UserDto[],
  viewer: AuthUser | null | undefined,
  branchesForLookup: BranchData[] = []
): UserDto[] {
  if (!viewer?.id) return users.filter((u) => !!normalizeId(u.organizationId))

  const viewerScope = (viewer.scope_type || 'organization') as string
  const viewerOrgId = normalizeId(viewer.organization_id)

  const branchToBu = new Map<string, string>()
  branchesForLookup.forEach((br) => {
    if (br.id && br.businessUnitId) {
      branchToBu.set(String(br.id), String(br.businessUnitId))
    }
  })

  const resolveUserBuId = (u: UserDto): string | null => {
    if (u.businessUnitId) return String(u.businessUnitId)
    if (u.scopeType === 'branch' && u.branchId) {
      return branchToBu.get(String(u.branchId)) ?? null
    }
    return null
  }

  return users.filter((u) => {
    const userOrgId = normalizeId(u.organizationId)
    // User rows without a database organization assignment are not visible in the grid.
    if (!userOrgId) return false

    if (viewerOrgId && userOrgId && !idEquals(userOrgId, viewerOrgId)) {
      return false
    }

    if (viewerScope === 'organization') {
      if (!viewerOrgId) return true
      return idEquals(userOrgId, viewerOrgId)
    }

    if (viewerScope === 'businessUnit') {
      const viewerBuId =
        normalizeId(viewer.business_unit_id) ?? normalizeId(viewer.scope_value)
      if (!viewerBuId) {
        return !viewerOrgId || !userOrgId || idEquals(userOrgId, viewerOrgId)
      }
      if (u.scopeType === 'organization') {
        return !viewerOrgId || !userOrgId || idEquals(userOrgId, viewerOrgId)
      }
      if (u.scopeType === 'businessUnit') {
        return idEquals(u.businessUnitId, viewerBuId)
      }
      if (u.scopeType === 'branch') {
        const userBu = resolveUserBuId(u)
        return idEquals(userBu, viewerBuId)
      }
      return false
    }

    if (viewerScope === 'branch') {
      const viewerBranchId = normalizeId(viewer.scope_value)
      const viewerBuId = normalizeId(viewer.business_unit_id)
      if (!viewerBranchId) return false
      if (u.scopeType === 'branch') {
        return idEquals(u.branchId, viewerBranchId)
      }
      if (u.scopeType === 'businessUnit' && viewerBuId) {
        return idEquals(u.businessUnitId, viewerBuId)
      }
      if (u.scopeType === 'organization' && viewerOrgId) {
        return idEquals(userOrgId, viewerOrgId)
      }
      return false
    }

    return true
  })
}

export function listFiltersFromAuthUser(user: AuthUser | null | undefined): ScopeListFilters {
  if (!user?.id) return {}
  const scopeType = (user.scope_type || 'organization') as string
  if (scopeType === 'businessUnit') {
    const bu = normalizeId(user.business_unit_id ?? user.scope_value ?? null)
    return bu ? { businessUnitId: bu } : {}
  }
  if (scopeType === 'branch') {
    const out: ScopeListFilters = {}
    const bu = normalizeId(user.business_unit_id ?? null)
    const br = normalizeId(user.scope_value ?? null)
    if (bu) out.businessUnitId = bu
    if (br) out.branchId = br
    return out
  }
  return {}
}

/** Resolved BU + branch for POS document sequencing (EInvoiceDetails / Payments scope pattern). */
export interface PosSessionScopeResolved {
  businessUnitId: string
  branchId: string
  orgId?: string
  businessUnitName?: string
  branchName?: string
}

/**
 * Resolve business unit and branch for POS checkout document sequencing.
 * Mirrors {@link EInvoiceDetails} scope rules: scoped users are fixed to assigned BU/branch;
 * organization users use the active POS session when it is in their allowed lists.
 */
export async function resolvePosSessionScopeForUser(
  sessionBusinessUnitId?: string | number | null,
  sessionBranchId?: string | number | null,
): Promise<PosSessionScopeResolved | null> {
  const user = getStoredAuthUser()
  if (!user?.id) return null

  const scopeType = (user.scope_type || 'organization') as string
  const buList = await loadBusinessUnitsForUser()
  if (!buList.length) return null

  let businessUnitId = ''
  let branchId = ''

  if (scopeType === 'branch') {
    businessUnitId = normalizeId(user.business_unit_id) ?? normalizeId(buList[0]?.id) ?? ''
    if (!businessUnitId) return null
    const branches = await loadBranchesForUser(businessUnitId)
    branchId = normalizeId(user.scope_value) ?? normalizeId(branches[0]?.id) ?? ''
  } else if (scopeType === 'businessUnit') {
    businessUnitId =
      normalizeId(user.scope_value) ??
      normalizeId(user.business_unit_id) ??
      normalizeId(buList[0]?.id) ??
      ''
    if (!businessUnitId || !buList.some((bu) => normalizeId(bu.id) === businessUnitId)) {
      return null
    }
    const branches = await loadBranchesForUser(businessUnitId)
    const sessionBr = normalizeId(sessionBranchId)
    if (sessionBr && branches.some((br) => normalizeId(br.id) === sessionBr)) {
      branchId = sessionBr
    } else {
      branchId = normalizeId(branches[0]?.id) ?? sessionBr ?? ''
    }
  } else {
    const sessionBu = normalizeId(sessionBusinessUnitId)
    if (sessionBu && buList.some((bu) => normalizeId(bu.id) === sessionBu)) {
      businessUnitId = sessionBu
    } else if (sessionBu) {
      businessUnitId = sessionBu
    } else {
      businessUnitId = normalizeId(buList[0]?.id) ?? ''
    }
    if (!businessUnitId) return null

    const branches = await loadBranchesForUser(businessUnitId)
    const sessionBr = normalizeId(sessionBranchId)
    if (sessionBr && branches.some((br) => normalizeId(br.id) === sessionBr)) {
      branchId = sessionBr
    } else if (sessionBr) {
      branchId = sessionBr
    } else {
      branchId = normalizeId(branches[0]?.id) ?? ''
    }
  }

  if (!businessUnitId) return null

  const bu =
    buList.find((b) => normalizeId(b.id) === businessUnitId) ?? buList[0]
  const branches = await loadBranchesForUser(businessUnitId)
  const branch =
    branches.find((br) => normalizeId(br.id) === branchId) ?? branches[0]
  const resolvedBranchId = branchId || normalizeId(branch?.id) || ''

  const orgRaw = (bu as { org_id?: string | number })?.org_id
  const orgId = orgRaw != null && orgRaw !== '' ? String(orgRaw) : undefined

  return {
    businessUnitId,
    branchId: resolvedBranchId,
    orgId,
    businessUnitName: bu?.name,
    branchName: branch?.name,
  }
}
