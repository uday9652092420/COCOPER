import { useTranslation } from 'react-i18next'
import { useAuthStore } from '../store/authStore'

export interface AuthUser {
  id: string
  username: string
  email?: string | null
  full_name?: string | null
  fullName?: string | null
  role: string
  role_name?: string
  isSuperAdmin: boolean
  organization_id: string | null
  scope_type: 'organization' | 'branch'
  scope_value: string | null
  branch_id: string | null
  business_unit_id: string | null
  plan_type?: string | null
  trial_end_date?: string | null
}

export function getStoredCocoperAuthUser(): AuthUser | null {
  if (typeof localStorage === 'undefined') return null
  const persistedAuth = localStorage.getItem('cocoper_auth')
  if (!persistedAuth) return null

  try {
    const state = JSON.parse(persistedAuth)?.state
    const user = state?.user
    if (!user?.id) return null
    const organizationId =
      state.selectedOrganizationId ??
      user.organizationId ??
      localStorage.getItem('cocoper_org_id') ??
      null
    const branchId = localStorage.getItem('cocoper_branch_id')

    return {
      id: String(user.id),
      username: String(user.username ?? ''),
      email: user.email ?? null,
      full_name: user.fullName ?? null,
      fullName: user.fullName ?? null,
      role: String(user.role ?? ''),
      role_name: String(user.role ?? ''),
      isSuperAdmin: Boolean(user.isSuperAdmin),
      organization_id: organizationId ? String(organizationId) : null,
      scope_type: branchId ? 'branch' : 'organization',
      scope_value: branchId ?? (organizationId ? String(organizationId) : null),
      branch_id: branchId,
      business_unit_id: branchId && organizationId ? String(organizationId) : null,
      plan_type: null,
      trial_end_date: null,
    }
  } catch {
    return null
  }
}

export function useAuth() {
  const user = useAuthStore((state) => state.user)
  const selectedOrganizationId = useAuthStore((state) => state.selectedOrganizationId)
  const { i18n } = useTranslation()
  const organizationId = selectedOrganizationId ?? user?.organizationId ?? null
  const branchId = typeof window === 'undefined' ? null : localStorage.getItem('cocoper_branch_id')
  const language = i18n.resolvedLanguage ?? i18n.language ?? 'en'

  const mappedUser: AuthUser | null = user
    ? {
        id: user.id,
        username: user.username,
        full_name: user.fullName,
        fullName: user.fullName,
        role: user.role,
        isSuperAdmin: user.isSuperAdmin,
        organization_id: organizationId,
        scope_type: branchId ? 'branch' : 'organization',
        scope_value: branchId ?? organizationId,
        branch_id: branchId,
        business_unit_id: branchId ? organizationId : null,
      }
    : null

  return {
    user: mappedUser,
    organization: organizationId ? { id: organizationId } : null,
    language,
    rtl: language.toLowerCase().startsWith('ar'),
  }
}
