import { useTranslation } from 'react-i18next'
/**
 * @file UserPermissionPage.tsx
 * @description Assign permissions to individual users (scoped by role).
 */

import React, { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Save, ShieldCheck, UserRound } from 'lucide-react'
import { PageHeader } from '../../components/common/PageHeader'
import { LoadingSpinner } from '../../components/common/LoadingSpinner'
import { getRoles, type Role } from '../../services/rolesservices/roles.service'
import {
  getUsers,
  getPermissionOptions,
  getUserPermissions,
  setUserPermissions,
  type OrgUser,
  type PermissionOptions,
} from '../../services/usersservices/users.service'

/**
 * @description Frontend-only grouping of the permission modules into the
 *              same visual sections used by the application sidebar.
 *              Module codes map 1:1 to the backend permission list; this
 *              does NOT change the saved permission identifiers.
 */
const permissionSections: { title: string; codes: string[] }[] = [
  {
    title: 'MAIN',
    codes: ['dashboard', 'organization', 'roles', 'users', 'user-permission', 'branches'],
  },
  {
    title: 'MASTERS',
    codes: [
      'branch-master',
      'uom',
      'item',
      'gunnybag',
      'supplier',
      'customer',
      'labour',
      'bagpurchase',
    ],
  },
  {
    title: 'TRANSACTIONS',
    codes: [
      'purchase-order',
      'purchase-invoice',
      'sales-order',
      'sales',
      'loading-dispatch',
      'customer-receipt',
      'supplier-payment',
      'accounts-payable-payments',
      'labour-attendance',
      'cash-bank-expense',
    ],
  },
  {
    title: 'FINANCE',
    codes: [
      'finance-transactions',
      'finance-reports',
      'finance-settings',
      'accounts-mapping',
      'bank-cash-accounts',
      'vat-categories',
      'accounts-payable-payments',
    ],
  },
  {
    title: 'REPORTS',
    codes: [
      'purchase-register',
      'sales-register',
      'supplier-statement',
      'customer-statement',
      'labour-attendance-report',
      'pending-dispatch',
      'profit-loss',
      'outstanding',
    ],
  },
  {
    title: 'SETTINGS',
    codes: ['resources'],
  },
]

const UserPermissionPage: React.FC = () => {
  const { t } = useTranslation()
  const [roles, setRoles] = useState<Role[]>([])
  const [users, setUsers] = useState<OrgUser[]>([])
  const [options, setOptions] = useState<PermissionOptions>({
    modules: [],
    actions: [],
    capabilities: [],
  })

  const [selectedRole, setSelectedRole] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [selectedCodes, setSelectedCodes] = useState<string[]>([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    Promise.all([getRoles(), getUsers(), getPermissionOptions()])
      .then(([rolesList, usersList, optionsList]) => {
        setRoles(rolesList)
        setUsers(usersList)
        setOptions(optionsList)
      })
      .catch(() => toast.error(t('Failed to load permission data')))
      .finally(() => setLoading(false))
  }, [])

  const filteredUsers = useMemo(
    () =>
      selectedRole
        ? users.filter((u) => u.role === selectedRole)
        : users,
    [users, selectedRole]
  )

  // Reset user + permissions whenever the role changes.
  useEffect(() => {
    setSelectedUserId('')
    setSelectedCodes([])
  }, [selectedRole])

  useEffect(() => {
    if (!selectedUserId) {
      setSelectedCodes([])
      return
    }

    getUserPermissions(selectedUserId)
      .then(setSelectedCodes)
      .catch(() => setSelectedCodes([]))
  }, [selectedUserId])

  const togglePermission = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code)
        ? prev.filter((c) => c !== code)
        : [...prev, code]
    )
  }

  const toggleModule = (moduleCode: string) => {
    const codes = options.actions
      .filter((action) => !action.moduleCodes || action.moduleCodes.includes(moduleCode))
      .map((action) => `${moduleCode}.${action.code}`)

    setSelectedCodes((prev) => {
      const allChecked = codes.every((c) =>
        prev.includes(c)
      )

      if (allChecked) {
        return prev.filter((c) => !codes.includes(c))
      }

      return Array.from(new Set([...prev, ...codes]))
    })
  }

  const toggleAction = (actionCode: string) => {
    const action = options.actions.find((item) => item.code === actionCode)
    const codes = options.modules
      .filter((module) => !action?.moduleCodes || action.moduleCodes.includes(module.code))
      .map((module) => `${module.code}.${actionCode}`)

    setSelectedCodes((prev) => {
      const allChecked = codes.every((c) =>
        prev.includes(c)
      )

      if (allChecked) {
        return prev.filter((c) => !codes.includes(c))
      }

      return Array.from(new Set([...prev, ...codes]))
    })
  }

  const renderModuleRow = (module: { code: string; name: string }) => {
    const moduleActions = options.actions.filter(
      (action) => !action.moduleCodes || action.moduleCodes.includes(module.code)
    )
    const moduleCodes = moduleActions.map((action) => `${module.code}.${action.code}`)
    const allChecked = moduleCodes.every((c) =>
      selectedCodes.includes(c)
    )

    return (
      <tr
        key={module.code}
        className="border-b border-slate-50 transition-colors hover:bg-slate-50/60"
      >
        <td className="px-4 py-3 text-xs font-medium text-slate-700">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={allChecked}
              onChange={() =>
                toggleModule(module.code)
              }
              className="h-4 w-4 rounded border-slate-300 text-[#2E7D32] focus:ring-[#2E7D32]"
            />
            {module.name}
          </label>
        </td>

        {options.actions.map((action) => {
          if (action.moduleCodes && !action.moduleCodes.includes(module.code)) {
            return <td key={`${module.code}.${action.code}`} className="px-3 py-3 text-center" />
          }
          const code = `${module.code}.${action.code}`
          const checked = selectedCodes.includes(code)

          return (
            <td
              key={code}
              className="px-3 py-3 text-center"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  togglePermission(code)
                }
                className="h-4 w-4 cursor-pointer rounded border-slate-300 text-[#2E7D32] focus:ring-[#2E7D32]"
              />
            </td>
          )
        })}
      </tr>
    )
  }

  const handleSave = async () => {
    if (!selectedUserId) {
      toast.error(t('Please select a user'))
      return
    }

    try {
      setSaving(true)
      await setUserPermissions(selectedUserId, selectedCodes)
      toast.success(t('Permissions saved successfully'))
    } catch (error: any) {
      console.error(error)
      toast.error(error?.message || t('Failed to save permissions'))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div>
        <PageHeader
          title={t('User Permission')}
          breadcrumb={[t('Masters'), t('User Permission')]}
        />
        <LoadingSpinner label={t('Loading permissions...')} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={t('User Permission')}
        breadcrumb={[t('Masters'), t('User Permission')]}
      />

      {/* Role + User selectors */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div>
            <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              <ShieldCheck className="h-3 w-3" />
              Select Role
            </p>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="w-full min-w-[200px] rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#2E7D32] focus:outline-none focus:ring-1 focus:ring-[#2E7D32]"
            >
              <option value="">{t('All Roles')}</option>
              {roles.map((role) => (
                <option key={role.id} value={role.role_name}>
                  {role.role_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              <UserRound className="h-3 w-3" />
              Select User
            </p>
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full min-w-[200px] rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#2E7D32] focus:outline-none focus:ring-1 focus:ring-[#2E7D32]"
            >
              <option value="">{t('Select User')}</option>
              {filteredUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.full_name || user.username} ({user.username})
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !selectedUserId}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save Permissions'}
        </button>
      </div>

      {!selectedUserId ? (
        <div className="rounded-2xl border border-slate-100 bg-white/90 p-8 text-center text-xs text-slate-500 shadow-sm">
          {t('Select a role and a user to manage their permissions.')}
        </div>
      ) : (
        <>
        {options.capabilities.length > 0 && (
          <div className="mb-4 rounded-2xl border border-slate-100 bg-white/90 p-4 shadow-sm">
            <div className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {t('App Access')}
            </div>
            {options.capabilities.map((capability) => (
              <label
                key={capability.code}
                className="mr-6 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 last:mr-0"
              >
                <input
                  type="checkbox"
                  checked={selectedCodes.includes(capability.code)}
                  onChange={() => togglePermission(capability.code)}
                  className="h-4 w-4 rounded border-slate-300 text-[#2E7D32] focus:ring-[#2E7D32]"
                />
                {capability.name}
              </label>
            ))}
            <p className="mt-3 text-[11px] text-slate-500">
              {t('Mobile App Login grants access to the main Cocoper mobile application. Mobile App Labour Attendance independently grants access to the Labour Attendance module. Either permission can be enabled separately.')}
            </p>
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white/90 shadow-sm">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  {t('Module/Feature')}
                </th>

                {options.actions.map((action) => {
                  const actionCodes = options.modules
                    .filter((module) => !action.moduleCodes || action.moduleCodes.includes(module.code))
                    .map((module) => `${module.code}.${action.code}`)
                  const allChecked = actionCodes.every((c) =>
                    selectedCodes.includes(c)
                  )

                  return (
                    <th
                      key={action.code}
                      className="px-3 py-3 text-center"
                    >
                      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                        {action.name}
                      </div>

                      <input
                        type="checkbox"
                        checked={allChecked}
                        onChange={() =>
                          toggleAction(action.code)
                        }
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-[#2E7D32] focus:ring-[#2E7D32]"
                      />
                    </th>
                  )
                })}
              </tr>
            </thead>

            <tbody>
              {permissionSections.map((section) => {
                const sectionModules = options.modules.filter((module) =>
                  section.codes.includes(module.code)
                )

                if (sectionModules.length === 0) return null

                return (
                  <React.Fragment key={section.title}>
                    {/* Section heading row (visual grouping only) */}
                    <tr className="border-b border-slate-100 bg-slate-50">
                      <td
                        colSpan={options.actions.length + 1}
                        className="px-4 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400"
                      >
                        {section.title}
                      </td>
                    </tr>

                    {sectionModules.map((module) =>
                      renderModuleRow(module)
                    )}
                  </React.Fragment>
                )
              })}

              {/* Preserve any backend modules not listed in the sections above */}
              {(() => {
                const assignedCodes = new Set(
                  permissionSections.flatMap((section) => section.codes)
                )
                const leftover = options.modules.filter(
                  (module) => !assignedCodes.has(module.code)
                )

                if (leftover.length === 0) return null

                return (
                  <React.Fragment key="other">
                    <tr className="border-b border-slate-100 bg-slate-50">
                      <td
                        colSpan={options.actions.length + 1}
                        className="px-4 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400"
                      >
                        {t('Other')}
                      </td>
                    </tr>

                    {leftover.map((module) =>
                      renderModuleRow(module)
                    )}
                  </React.Fragment>
                )
              })()}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  )
}

export default UserPermissionPage
