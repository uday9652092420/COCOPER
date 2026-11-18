import type { AuthUser } from '../context/AuthContext'
import { isPlanSelectorPlanType } from './planLimits'

/** Plan-selector / trial users (limited BU list on Work Flow). */
export function isPlanSelectorUser(planType?: string | null): boolean {
  return isPlanSelectorPlanType(planType || undefined)
}

/**
 * Plan Selector tenant customer (basic/pro/free-trial/etc.), not main ERP admin.
 * Uses plan_type plus subscription signals (trial_end_date) when plan_type is stale/missing.
 */
export function isPlanSelectorCustomer(user?: AuthUser | null): boolean {
  if (!user) return false
  if (isPlanSelectorUser(user.plan_type)) return true
  if (user.trial_end_date) return true
  return false
}

/** Super admin / org administrator — full business unit access on Work Flow. */
export function isSuperAdminUser(user?: AuthUser | null): boolean {
  if (!user) return false
  const role = String(user.role_name || user.role || '').toLowerCase()
  return (
    role === 'admin' ||
    role === 'administrator' ||
    role.includes('super admin') ||
    role.includes('superadmin')
  )
}

/** Whether the org/user plan includes document workflow approval (Pro / Advanced). */
export function hasWorkflowApprovalPlan(planType?: string | null): boolean {
  const p = (planType || '').toLowerCase().trim()
  return p === 'grow' || p === 'scale'
}

/** Scale plan only. */
export function hasAdvancedWorkflowEmailPlan(planType?: string | null): boolean {
  return (planType || '').toLowerCase().trim() === 'scale'
}

/**
 * Main ERP super admin — no plan-selector subscription and admin/super-admin role.
 * Plan-selector users (free-trial, basic, pro, etc.) are excluded even if role is Administrator.
 */
export function isMainErpSuperAdmin(user?: AuthUser | null): boolean {
  if (!user) return false
  if (isPlanSelectorCustomer(user)) return false
  const plan = (user.plan_type || '').toLowerCase().trim()
  if (plan && plan !== 'none') return false
  return isSuperAdminUser(user)
}

/** Org admin role (admin / administrator) — any plan, including plan-selector users. */
export function isAdminRoleUser(user?: AuthUser | null): boolean {
  if (!user) return false
  const role = String(user.role_name || user.role || '').toLowerCase()
  return role === 'admin' || role === 'administrator'
}

/**
 * Cost center field editable when:
 * - users.plan_type = 'scale', OR
 * - main ERP Administrator / Admin role (no plan-selector plan), OR
 * - main ERP super admin
 *
 * Plan-selector tenants remain disabled unless on the Scale plan.
 */
export function canEditCostCenterFeatures(user?: AuthUser | null): boolean {
  if (!user) return false
  if (hasAdvancedWorkflowEmailPlan(user.plan_type)) return true

  const plan = (user.plan_type || '').toLowerCase().trim()
  const isPlanTenant = isPlanSelectorUser(plan)

  // Main ERP administrator (admin user) — not a plan-selector subscription tier
  if (isAdminRoleUser(user) && !isPlanTenant) return true

  if (isMainErpSuperAdmin(user)) return true
  return false
}

/**
 * Opening Balance plan workflow — Advanced plan only, OR main ERP super admin.
 * Maker: Cancel + Update; approver: Cancel + Reject + Approved + Send Back + Post.
 * Pro and main ERP use legacy Save / Update / Post (no workflow email).
 */
export function useOpeningBalancePlanWorkflow(planTypeOrUser?: string | null | AuthUser, userArg?: AuthUser | null): boolean {
  // Support both old (planType) and new (user) calling conventions
  let planType: string | null | undefined;
  let user: AuthUser | null | undefined;
  
  if (typeof planTypeOrUser === 'string' || planTypeOrUser === null) {
    planType = planTypeOrUser;
    user = userArg;
  } else {
    user = planTypeOrUser;
    planType = user?.plan_type;
  }
  
  // Main ERP super admin (no plan_type + admin role) — enable workflow
  if (isMainErpSuperAdmin(user)) return true
  
  // Plan-selector advanced users — enable workflow
  if (!isPlanSelectorUser(planType)) return false
  return hasAdvancedWorkflowEmailPlan(planType)
}
