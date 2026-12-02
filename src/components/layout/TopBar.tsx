/**
 * @file TopBar.tsx
 * @description Application top navigation bar with logo, language selector and user profile.
 */

import type React from 'react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bell, Building2, LogOut, Network } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '../../store/authStore'
import { useUIStore, type LanguageCode } from '../../store/uiStore'
import {
  getCurrentOrganization,
  getOrganizations,
  type OrganizationSummary,
} from '../../services/organizationservices/organization.service'
import {
  getBranches,
  getMyAssignedBranches,
  type Branch,
} from '../../services/branchesservices/branches.service'
import { notifyScopeChange } from '../../utils/scopeEvents'
import { ProfileMenu } from './ProfileMenu'
import { getResourceLanguages, type ResourceLanguage } from '../../services/resourceservices/resources.service'

/**
 * @description Language option representation.
 */
const defaultLanguageOptions: { code: LanguageCode; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'te', name: 'Telugu' },
  { code: 'ta', name: 'Tamil' },
  { code: 'kn', name: 'Kannada' },
  { code: 'hi', name: 'Hindi' },
]

/**
 * @component TopBar
 * @description Top navigation bar used inside MainLayout.
 */
export const TopBar: React.FC = () => {
  const { t } = useTranslation()
  const {
    user,
    logout,
    selectedOrganizationId,
    setSelectedOrganization,
  } = useAuthStore()

  const { language, setLanguage } = useUIStore()
  const [availableLanguages, setAvailableLanguages] = useState<ResourceLanguage[]>(defaultLanguageOptions)

  const [organizations, setOrganizations] = useState<
    OrganizationSummary[]
  >([])

  const [currentOrg, setCurrentOrg] = useState<
    OrganizationSummary | null
  >(null)

  const [branches, setBranches] = useState<Branch[]>([])

  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    () => localStorage.getItem('cocoper_branch_id') ?? ''
  )

  useEffect(() => {
    if (!user) return
    getResourceLanguages()
      .then(setAvailableLanguages)
      .catch(() => setAvailableLanguages(defaultLanguageOptions))
    void setLanguage(language)
  }, [user?.id, selectedOrganizationId])

  useEffect(() => {
    const refreshLanguages = () => {
      getResourceLanguages().then(setAvailableLanguages).catch(() => undefined)
    }
    window.addEventListener('cocoper-resource-languages-changed', refreshLanguages)
    return () => window.removeEventListener('cocoper-resource-languages-changed', refreshLanguages)
  }, [])

  useEffect(() => {
    if (!user) return

    if (user.isSuperAdmin) {
      getOrganizations()
        .then(setOrganizations)
        .catch(() => setOrganizations([]))
      return
    }

    // Organization users: show their own organization in the header.
    getCurrentOrganization()
      .then((org) =>
        setCurrentOrg({
          id: org.id,
          organization_code: org.organization_code,
          organization_name: org.organization_name,
        })
      )
      .catch(() => setCurrentOrg(null))
  }, [user?.isSuperAdmin, user?.id])

  useEffect(() => {
    if (!user) return

    const setActiveBranch = (assigned: Branch[], defaultId: string | null) => {
      setBranches(assigned)
      const assignedIds = new Set(assigned.map((branch) => branch.id))
      const storedBranchId = localStorage.getItem('cocoper_branch_id') ?? ''

      if (defaultId && assignedIds.has(defaultId)) {
        setSelectedBranchId(defaultId)
        localStorage.setItem('cocoper_branch_id', defaultId)
      } else if (storedBranchId && assignedIds.has(storedBranchId)) {
        setSelectedBranchId(storedBranchId)
      } else if (assigned.length === 1) {
        setSelectedBranchId(assigned[0].id)
        localStorage.setItem('cocoper_branch_id', assigned[0].id)
      } else {
        setSelectedBranchId('')
        localStorage.removeItem('cocoper_branch_id')
      }
      notifyScopeChange()
    }

    if (user.isSuperAdmin && !selectedOrganizationId) {
      setBranches([])
      setSelectedBranchId('')
      localStorage.removeItem('cocoper_branch_id')
      return
    }

    if (user.isSuperAdmin) {
      getBranches()
        .then((list) => setBranches(list))
        .catch(() => setBranches([]))
      return
    }

    getMyAssignedBranches()
      .then(({ branches: assigned, default_branch_id: defaultId }) =>
        setActiveBranch(assigned, defaultId),
      )
      .catch(() => {
        setBranches([])
        setSelectedBranchId('')
        localStorage.removeItem('cocoper_branch_id')
      })
  }, [user?.id, user?.isSuperAdmin, selectedOrganizationId])

  const handleOrganizationChange = (value: string) => {
    setSelectedOrganization(value || null)

    // Reset branch selection when the organization changes so that a
    // branch from a previous organization is not carried over.
    setSelectedBranchId('')
    localStorage.removeItem('cocoper_branch_id')

    notifyScopeChange()
  }

  const handleBranchChange = (value: string) => {
    setSelectedBranchId(value)

    if (value) {
      localStorage.setItem('cocoper_branch_id', value)
    } else {
      localStorage.removeItem('cocoper_branch_id')
    }

    notifyScopeChange()
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-100 bg-white/80 px-3 backdrop-blur md:px-5">
      <div className="flex items-center gap-2 md:gap-3">
        {/* Logo */}
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-md">
          <img
            src="logo.jpg"
            alt={t('COCOPER Logo')}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col leading-tight">
          <span className="text-xs font-semibold text-slate-900 md:text-sm">
            COCOPER
          </span>
          <span className="text-[10px] text-slate-500 md:text-[11px]">
            {t('Coconut Wholesale Management System')}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 md:gap-4">
        <select
          value={language}
          onChange={(event) => {
            void setLanguage(event.target.value as LanguageCode).catch((error: unknown) => {
              console.error('Failed to change application language.', error)
              toast.error(t('Failed to change application language.'))
            })
          }}
          className="hidden rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 shadow-sm focus:border-[#2E7D32] focus:outline-none focus:ring-1 focus:ring-[#2E7D32] md:block"
        >
          {availableLanguages.map((option) => (
            <option key={option.code} value={option.code}>
              {option.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="relative flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 shadow-sm hover:bg-emerald-100"
        >
          <Bell className="h-4 w-4" />

          <span className="absolute -right-0.5 -top-0.5 inline-flex h-3 w-3 items-center justify-center rounded-full bg-red-500 text-[8px] text-white">
            3
          </span>
        </button>

        <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2 py-1">
          <Network className="h-3.5 w-3.5 text-emerald-600" />

          <select
            value={selectedBranchId}
            onChange={(e) => handleBranchChange(e.target.value)}
            className="max-w-[180px] rounded-full border-0 bg-transparent text-[11px] font-medium text-slate-700 focus:outline-none"
            title={t('Select branch')}
          >
            {user?.isSuperAdmin ? (
              <option value="">{t('All Branches')}</option>
            ) : null}

            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.branch_name}
              </option>
            ))}
          </select>
        </div>

        {user?.isSuperAdmin ? (
          <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/60 px-2 py-1">
            <Building2 className="h-3.5 w-3.5 text-emerald-600" />

            <select
              value={selectedOrganizationId ?? ''}
              onChange={(e) =>
                handleOrganizationChange(e.target.value)
              }
              className="max-w-[220px] rounded-full border-0 bg-transparent text-[11px] font-medium text-slate-700 focus:outline-none"
              title={t('Select organization')}
            >
              <option value="">
                {t('All Organizations')}
              </option>

              {organizations.map((org) => (
                <option
                  key={org.id}
                  value={org.id}
                >
                  {org.organization_code} -{' '}
                  {org.organization_name}
                </option>
              ))}
            </select>
          </div>
        ) : currentOrg ? (
          <div
            className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/60 px-2 py-1"
            title={t('Organization')}
          >
            <Building2 className="h-3.5 w-3.5 text-emerald-600" />

            <span className="text-[11px] font-medium text-slate-700">
              {currentOrg.organization_code} -{' '}
              {currentOrg.organization_name}
            </span>
          </div>
        ) : null}

        <div className="hidden flex-col text-right leading-tight md:flex">
          <span className="text-[11px] font-medium text-slate-800">
            {user?.fullName || (user?.username ? user.username.split('@')[0] : t('Guest'))}
          </span>

          <span className="text-[10px] text-slate-400">
            {user?.isSuperAdmin
              ? t('Super Admin')
              : user?.role ?? t('Administrator')}
          </span>
        </div>

        <ProfileMenu />

        <button
          type="button"
          onClick={logout}
          className="ml-1 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 shadow-sm hover:bg-slate-50 md:px-3 md:text-xs"
        >
          <LogOut className="h-3.5 w-3.5" />
          {t('Logout')}
        </button>
      </div>
    </header>
  )
}