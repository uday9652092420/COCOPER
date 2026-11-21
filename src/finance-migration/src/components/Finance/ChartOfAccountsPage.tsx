
/**
 * File: src/components/Finance/ChartOfAccountsPage.tsx
 * Purpose: Manage the Chart of Accounts with full localization support.
 */

import React, { useState, useEffect, useMemo } from 'react'
import { ChevronRight, Search, TreePine, Trash2, Plus, Pencil } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog'
import { useTranslation } from '../../i18n/useTranslation'
import { useAuth } from '../../context/AuthContext'
import { useUserPermissions } from '../../hooks/useUserPermissions'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import { isDefaultFinanceChartAccount, isSystemFinanceAccount } from '@/utils/financeAccounts'
import { useChartOfAccountsStore, type AccountType } from '../../stores/chartOfAccountsStore'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import AccountModal from './AccountModal'
import AccountsTreeModal from './AccountsTreeModal'
import { AqPagination } from '../ui/AqPagination'
import { deleteFinanceChartAccount, updateFinanceChartAccount } from '../../services/chartOfAccountsApi'
import { toast } from 'sonner'

export default function ChartOfAccountsPage() {
  const t = useTranslation()
  const { rtl, organization, language, user } = useAuth()
  const scopeType = user?.scope_type || 'organization'
  const { canRead, canCreate, canEdit, canDelete, isLoading: permissionsLoading, lastChecked: permissionsLastChecked, error: permissionError } = useUserPermissions('Chart of Accounts')
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } = useGlobalSearchTarget('finance-chart-of-accounts')
  const { accounts, loading, fetchAccounts } = useChartOfAccountsStore()
  const [businesses, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [businessUnitsLoading, setBusinessUnitsLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedBusinessUnit, setSelectedBusinessUnit] = useState<string>('')
  const [currentPage, setCurrentPage] = useState(1)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isTreeOpen, setIsTreeOpen] = useState(false)
  const [treeRefreshAccount, setTreeRefreshAccount] = useState<{
    businessUnitId: string
    type: AccountType
    parentAccountId?: string
  } | null>(null)
  const [editingAccount, setEditingAccount] = useState<any>(null)
  const [isLoadingAccount, setIsLoadingAccount] = useState(false)
  const [resources, setResources] = useState<Record<string, string>>({})
  const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, accountId: '', accountCode: '', accountName: '' })
  const [isDeleting, setIsDeleting] = useState(false)
  const [successMessage, setSuccessMessage] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [errorMessage, setErrorMessage] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [failedLoadMessage, setFailedLoadMessage] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [openedFromTree, setOpenedFromTree] = useState(false)
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null)
  const recordsPerPage = 10

  // Helper function to get resource value with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Load translations from database
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = 1101 // Chart of Accounts menu ID
      
      if (!orgId) {
        console.warn('[ChartOfAccountsPage] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[ChartOfAccountsPage] Error loading resources:', err)
    }
  }

  // Load resources when organization or language changes
  useEffect(() => {
    loadResources()
  }, [language, organization])

  // Load business units visible to the logged-in user (same pattern as EInvoiceDetails)
  useEffect(() => {
    const loadBusinessUnits = async () => {
      setBusinessUnitsLoading(true)
      try {
        const buData = await loadBusinessUnitsForUser()
        console.log('[ChartOfAccountsPage] Loaded scoped business units:', buData?.length)
        setBusinessUnits(buData || [])

        if (scopeType === 'organization' || scopeType === 'branch') {
          setSelectedBusinessUnit(buData[0]?.id ? String(buData[0].id) : '')
        } else {
          setSelectedBusinessUnit((prev) =>
            buData.some((bu) => String(bu.id) === prev)
              ? prev
              : buData[0]?.id
                ? String(buData[0].id)
                : ''
          )
        }
      } catch (err) {
        console.error('[ChartOfAccountsPage] Error loading business units:', err)
        setBusinessUnits([])
        setSelectedBusinessUnit('')
      } finally {
        setBusinessUnitsLoading(false)
      }
    }

    loadBusinessUnits()
  }, [scopeType, organization?.id, user?.id, user?.business_unit_id, user?.scope_value])

  // Fetch accounts when business unit is selected (scoped BU only — avoids loading all org COA into store)
  useEffect(() => {
    if (selectedBusinessUnit) {
      console.log('[ChartOfAccountsPage] Fetching accounts for businessUnitId:', selectedBusinessUnit)
      fetchAccounts(selectedBusinessUnit)
    }
  }, [selectedBusinessUnit, fetchAccounts])

  const visibleBusinessUnitIds = useMemo(
    () => new Set(businesses.map((bu) => String(bu.id))),
    [businesses]
  )

  const filteredAccounts = accounts
    .filter(acc =>
      !isDefaultFinanceChartAccount(acc.code, acc.description) &&
      visibleBusinessUnitIds.has(String(acc.businessUnitId)) &&
      String(acc.businessUnitId) === String(selectedBusinessUnit) &&
      (acc.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        acc.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (acc.subType && acc.subType.toLowerCase().includes(searchTerm.toLowerCase())))
    )
    .sort((a, b) => {
      const aActive = a.isActive !== false
      const bActive = b.isActive !== false
      if (aActive !== bActive) {
        return aActive ? -1 : 1
      }
      return a.code.localeCompare(b.code)
    })

  // Pagination logic
  const totalPages = Math.ceil(filteredAccounts.length / recordsPerPage)
  const paginatedAccounts = filteredAccounts.slice(
    (currentPage - 1) * recordsPerPage,
    currentPage * recordsPerPage
  )

  useEffect(() => {
    // Reset to first page if filter changes and current page is out of range
    if (currentPage > totalPages) setCurrentPage(1)
  }, [filteredAccounts, totalPages])

  function handleEditClick(account: (typeof accounts)[number]) {
    if (isSystemFinanceAccount(account.code)) return

    const orgId = organization?.id?.toString() || ''
    if (!orgId) {
      setFailedLoadMessage({
        isOpen: true,
        message: getResource('messageOrganizationNotSet', 'Organization not set. Please select an organization first.')
      })
      return
    }

    setEditingAccount({
      id: account.id,
      businessUnitId: account.businessUnitId,
      businessUnitName: account.businessUnitName,
      type: account.type,
      subType: account.subType,
      parentAccountId: account.parentAccountId,
      number: account.number,
      name: account.name,
      nameAr: account.nameAr,
      description: account.description,
      isActive: account.isActive,
      isClonedFromTemplate: account.isClonedFromTemplate,
    })
    setIsModalOpen(true)
  }

  useEffect(() => {
    if (!globalSearchTarget || businessUnitsLoading) return
    if (permissionsLoading || permissionsLastChecked === null) {
      if (permissionError) clearGlobalSearchTarget()
      return
    }
    const businessUnit = businesses.find((item) => String(item.id) === globalSearchTarget.businessUnitId)
    if (!businessUnit || !canRead) {
      clearGlobalSearchTarget()
      return
    }
    if (String(selectedBusinessUnit) !== String(businessUnit.id)) {
      setSelectedBusinessUnit(String(businessUnit.id))
      return
    }
    if (loading) return

    const account = accounts.find((item) => String(item.id) === String(globalSearchTarget.recordId))
    if (!account) {
      clearGlobalSearchTarget()
      return
    }
    setSearchTerm(account.code || globalSearchTarget.sequenceCode || account.name || globalSearchTarget.recordName || '')
    clearGlobalSearchTarget()
  }, [globalSearchTarget, businessUnitsLoading, businesses, canRead, selectedBusinessUnit, loading, accounts, permissionsLoading, permissionsLastChecked, permissionError, clearGlobalSearchTarget])

  function handleCloseModal() {
    setIsModalOpen(false)
    setEditingAccount(null)
    setOpenedFromTree(false)
  }

  function handleDeleteClick(account: any) {
    setDeleteConfirm({ isOpen: true, accountId: account.id, accountCode: account.code, accountName: account.name })
  }

  async function handleStatusDoubleClick(account: { id: string; code: string; name: string; businessUnitId: string; isActive?: boolean }) {
    if (!canEdit || togglingStatusId || isSystemFinanceAccount(account.code)) return

    const orgId = organization?.id?.toString() || ''
    if (!orgId) {
      setErrorMessage({
        isOpen: true,
        message: getResource('messageOrganizationNotSet', 'Organization not set. Please select an organization first.')
      })
      return
    }

    const nextIsActive = account.isActive === false
    setTogglingStatusId(account.id)

    try {
      const currentAccount = accounts.find((item) => item.id === account.id)
      if (!currentAccount) throw new Error('Account was not found in the current Chart of Accounts.')
      await updateFinanceChartAccount(account.id, orgId, {
        code: currentAccount.code,
        name: currentAccount.name,
        nameAr: currentAccount.nameAr || '',
        accountType: currentAccount.type,
        subType: currentAccount.subType || 'Account',
        parentId: currentAccount.parentAccountId || null,
        description: currentAccount.description || '',
        isActive: nextIsActive,
      })

      await fetchAccounts(selectedBusinessUnit)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update account status'
      console.error('[ChartOfAccountsPage] Error toggling account status:', err)
      setErrorMessage({
        isOpen: true,
        message: getResource('messageFailedUpdateAccountStatus', `Failed to update account status: ${msg}`).replace('{error}', msg)
      })
    } finally {
      setTogglingStatusId(null)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteConfirm.accountId) return
    setIsDeleting(true)
    try {
      const orgId = organization?.id?.toString() || ''
      if (!orgId) throw new Error(getResource('messageOrganizationNotSet', 'Organization not set. Please select an organization first.'))
      await deleteFinanceChartAccount(deleteConfirm.accountId, orgId)
      const msg = getResource('toastAccountDeletedSuccess', `Account ${deleteConfirm.accountCode} deleted successfully`)
      setSuccessMessage({ isOpen: true, message: msg })
      setDeleteConfirm({ isOpen: false, accountId: '', accountCode: '', accountName: '' })
      
      // Refresh the accounts list
      const { fetchAccounts } = useChartOfAccountsStore.getState()
      await fetchAccounts(selectedBusinessUnit)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete account'
      console.error('[ChartOfAccountsPage] Error deleting account:', err)
      const errorMsg = getResource('messageFailedDeleteAccount', `Failed to delete account: ${msg}`).replace('{error}', msg)
      setErrorMessage({ isOpen: true, message: errorMsg })
      setDeleteConfirm({ isOpen: false, accountId: '', accountCode: '', accountName: '' })
    } finally {
      setIsDeleting(false)
    }
  }

  // Memoize initial prop to prevent unnecessary object reference changes on parent re-renders
  const memoizedInitial = useMemo(() => {
    return editingAccount || (isModalOpen && !editingAccount ? { businessUnitId: selectedBusinessUnit } : undefined)
  }, [editingAccount, isModalOpen, selectedBusinessUnit])

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={rtl ? 'rtl' : 'ltr'}>
      <div>
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
          <span>Workspace</span><ChevronRight size={12} className={rtl ? 'rotate-180' : ''} aria-hidden="true" />
          <span>Finance</span><ChevronRight size={12} className={rtl ? 'rotate-180' : ''} aria-hidden="true" />
          <strong aria-current="page" className="font-normal">{getResource('pageTitle', 'Chart Of Accounts')}</strong>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="aq-heading !text-2xl">{getResource('pageTitle', 'Chart Of Accounts')}</h1>
            <p className="aq-muted mt-[5px] !text-xs !leading-[18px]">{getResource('pageDescription', 'Manage your financial account structure and hierarchy')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setIsTreeOpen(true)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
              <TreePine size={15} aria-hidden="true" />{getResource('buttonViewTree', 'View Tree')}
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingAccount(null)
                  setIsModalOpen(true)
                }}
                className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]"
              >
                <Plus size={15} aria-hidden="true" />{getResource('buttonNew', 'New')}
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="aq-surface flex min-h-[320px] min-w-0 flex-col gap-4 overflow-hidden p-4">
        <div className="flex shrink-0 flex-wrap items-center gap-[9px]">
          <div className="flex h-[38px] min-w-[220px] flex-1 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
            <Search size={15} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
          <input
            type="text"
            placeholder={getResource('searchPlaceholder', 'Search by code or name or sub account type...')}
            className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] !font-[var(--aq-font-sans)] placeholder:!text-[var(--aq-color-muted)] focus:!outline-none focus-visible:!outline-none"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setCurrentPage(1)
            }}
            aria-label={getResource('searchPlaceholder', 'Search accounts')}
          />
          </div>
        <select
          value={selectedBusinessUnit}
          onChange={(e) => {
            setSelectedBusinessUnit(e.target.value)
            setCurrentPage(1)
          }}
          disabled={
            businessUnitsLoading ||
            scopeType === 'organization' ||
            scopeType === 'branch'
          }
          className="aq-input h-[38px] !min-h-[38px] min-w-[180px] !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px] disabled:!cursor-not-allowed"
          aria-label={getResource('placeholderBusinessUnit', 'Select Business Unit')}
        >
          {businesses.length === 0 ? (
            <option value="">{getResource('placeholderBusinessUnit', 'Select Business Unit')}</option>
          ) : (
            businesses.map((bu) => (
              <option key={bu.id} value={bu.id}>{bu.name}</option>
            ))
          )}
        </select>
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-[var(--aq-radius-card)] border border-[var(--aq-color-border)]">
          <table className="aq-table w-full min-w-[700px] border-collapse whitespace-nowrap text-xs text-left rtl:text-right">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderCode', 'Code')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderName', 'Name')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderAccountType', 'Account Type')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderSubType', 'Sub Type')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderStatus', 'Status')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderActions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {paginatedAccounts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-[17px] py-8 text-center aq-muted">
                    {getResource('messageNoAccountsFound', 'No accounts found matching your search.')}
                  </td>
                </tr>
              ) : (
                paginatedAccounts.map((account) => (
                <tr key={account.id} data-record-id={account.id}>
                  <td className="aq-code px-[17px] py-2 text-xs text-[var(--aq-color-primary)]">{account.code}</td>
                  <td className="px-[17px] py-2 font-medium">{account.name}</td>
                  <td className="px-[17px] py-2">
                    <span className="inline-flex rounded-[var(--aq-radius-control)] bg-[var(--aq-color-surface-subtle)] px-2 py-1 text-[11px] uppercase text-[var(--aq-color-muted)]">
                      {account.type}
                    </span>
                  </td>
                  <td className="px-[17px] py-2">
                    {(() => {
                      let label = getResource('subTypeLabelAccount', 'Account')
                      let bgColor = 'bg-emerald-100'
                      let textColor = 'text-emerald-700'
                      
                      if (account.isGroup) {
                        if (account.parentAccountId) {
                          label = getResource('subTypeLabelSubGroup', 'Sub Group')
                          bgColor = 'bg-[var(--aq-color-primary-soft)]'
                          textColor = 'text-[var(--aq-color-primary)]'
                        } else {
                          label = getResource('subTypeLabelGroup', 'Group')
                          bgColor = 'bg-[var(--aq-color-primary-soft)]'
                          textColor = 'text-[var(--aq-color-primary)]'
                        }
                      }
                      
                      return (
                        <span className={`inline-flex rounded-[var(--aq-radius-control)] px-2 py-1 text-[11px] font-medium ${bgColor} ${textColor}`}>
                          {label}
                        </span>
                      )
                    })()}
                  </td>
                  <td className="px-[17px] py-2">
                    {(() => {
                      const isActive = account.isActive !== false
                      return (
                        <span
                          role={canEdit && !isSystemFinanceAccount(account.code) ? 'button' : undefined}
                          tabIndex={canEdit && !isSystemFinanceAccount(account.code) ? 0 : undefined}
                          title={
                            canEdit && !isSystemFinanceAccount(account.code)
                              ? getResource('tooltipToggleStatus', 'Double-click to toggle Active / Inactive')
                              : undefined
                          }
                          onDoubleClick={() => {
                            if (canEdit && !isSystemFinanceAccount(account.code)) {
                              handleStatusDoubleClick(account)
                            }
                          }}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium select-none ${
                            togglingStatusId === account.id
                              ? 'opacity-60 cursor-wait'
                              : canEdit && !isSystemFinanceAccount(account.code)
                                ? 'cursor-pointer'
                                : ''
                          } ${
                            isActive
                              ? 'bg-[var(--aq-color-success-soft)] text-[var(--aq-color-success)]'
                              : 'bg-[var(--aq-color-surface-subtle)] text-[var(--aq-color-muted)]'
                          }`}
                        >
                          {isActive
                            ? getResource('statusActive', 'Active')
                            : getResource('statusInactive', 'Inactive')}
                        </span>
                      )
                    })()}
                  </td>
                  <td className="px-[17px] py-2">
                    <div className="flex items-center gap-1">
                      {canEdit && !isSystemFinanceAccount(account.code) && (
                        <button
                          type="button"
                          onClick={() => handleEditClick(account)}
                          disabled={isLoadingAccount}
                          className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)] disabled:opacity-50"
                          title={getResource('tooltipEditAccount', 'Edit this account')}
                          aria-label={getResource('tooltipEditAccount', 'Edit this account')}
                        >
                          <Pencil size={18} strokeWidth={1.65} aria-hidden="true" />
                        </button>
                      )}
                      {canDelete && !isSystemFinanceAccount(account.code) && !account.isClonedFromTemplate ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(account)}
                          className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)]"
                          title={getResource('tooltipDeleteAccount', 'Delete this account')}
                          aria-label={getResource('tooltipDeleteAccount', 'Delete this account')}
                        >
                          <Trash2 size={18} strokeWidth={1.65} aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
            </tbody>
          </table>
        </div>
      {filteredAccounts.length > 0 && (
        <AqPagination
          currentPage={currentPage}
          pageSize={recordsPerPage}
          totalItems={filteredAccounts.length}
          onPageChange={setCurrentPage}
          onInvalidPage={(message) => toast.error(message)}
          labels={{
            showing: getResource('pagination.showing', 'Showing'),
            of: getResource('pagination.of', 'of'),
            itemLabel: getResource('pagination.accounts', 'Accounts'),
            previous: getResource('pagination.previous', 'Previous'),
            next: getResource('pagination.next', 'Next'),
            page: getResource('pagination.page', 'Page'),
            goToPage: getResource('pagination.goToPage', 'Go to page'),
            goToPagePlaceholder: getResource('pagination.goToPagePlaceholder', 'Go to page.'),
            go: getResource('pagination.go', 'Go'),
            invalidPage: (totalPages) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${totalPages}`),
          }}
        />
      )}
      </div>

      <AccountModal 
        open={isModalOpen} 
        initial={memoizedInitial}
        onClose={handleCloseModal} 
        onSave={() => handleCloseModal()}
        onAccountCreated={(account) => {
          if (isTreeOpen) setTreeRefreshAccount(account)
        }}
        openedFromTree={openedFromTree}
      />
      <AccountsTreeModal 
        open={isTreeOpen} 
        onClose={() => setIsTreeOpen(false)}
        createdAccount={treeRefreshAccount}
        onCreateAccount={(initial) => {
          setEditingAccount(initial as any)
          setOpenedFromTree(true)
          setIsModalOpen(true)
        }}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirm.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle>{getResource('titleDeleteConfirm', 'Delete Account')}</AlertDialogTitle>
            <AlertDialogDescription className="aq-muted">
              {getResource('messageConfirmDeleteAccountFull', `Are you sure you want to delete account ${deleteConfirm.accountCode} - ${deleteConfirm.accountName}?`).replace('{code}', deleteConfirm.accountCode).replace('{name}', deleteConfirm.accountName)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteConfirm({ isOpen: false, accountId: '', accountCode: '', accountName: '' })}>
              {getResource('buttonCancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="aq-button aq-button--danger" disabled={isDeleting}>
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Success Message Dialog */}
      <AlertDialog open={successMessage.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle>{getResource('titleSuccess', 'Success')}</AlertDialogTitle>
            <AlertDialogDescription className="aq-muted">
              {successMessage.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setSuccessMessage({ isOpen: false, message: '' })} className="aq-button aq-button--primary">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Error Message Dialog */}
      <AlertDialog open={errorMessage.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle>{getResource('titleError', 'Error')}</AlertDialogTitle>
            <AlertDialogDescription className="aq-muted">
              {errorMessage.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setErrorMessage({ isOpen: false, message: '' })} className="aq-button aq-button--danger">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Failed Load Message Dialog */}
      <AlertDialog open={failedLoadMessage.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle>{getResource('titleLoadError', 'Failed to Load')}</AlertDialogTitle>
            <AlertDialogDescription className="aq-muted">
              {failedLoadMessage.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setFailedLoadMessage({ isOpen: false, message: '' })} className="aq-button aq-button--danger">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
