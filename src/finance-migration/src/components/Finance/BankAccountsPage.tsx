// C:\D\SVN\GulfERPPro\src\components\Finance\BankAccountsPage.tsx

import React, { useEffect, useState, useMemo } from 'react'
import { Plus, Landmark, Wallet, CreditCard, Pencil, Trash2, Search, X, ChevronRight } from 'lucide-react'
import { AqPagination } from '../ui/AqPagination'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
} from '../ui/alert-dialog'
import { BankAccount } from '../../stores/bankAccountStore'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getBankAccounts, deleteBankAccount, type BankAccountPayload } from '../../services/bankAccountsApi'
import { useUserPermissions } from '../../hooks/useUserPermissions'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import { useAuth } from '../../context/AuthContext'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import BankAccountModal from './BankAccountModal'
import { toast } from 'sonner'
import { getLocalization } from '../../services/localizationApi'

function toBankAccountView(
  account: BankAccountPayload,
  businessUnitId: string,
  businessUnitName: string,
): BankAccount {
  const isActive = account.isActive ?? account.is_active ?? account.status !== 'Inactive'
  return {
    id: String(account.id),
    name: String(account.name ?? ''),
    accountNumber: String(account.accountNumber ?? account.account_number ?? ''),
    bankName: String(account.bankName ?? account.bank_name ?? ''),
    type: account.type as BankAccount['type'],
    currency: String(account.currencyCode ?? account.currency ?? ''),
    balance: Number(account.openingBalance ?? account.balance ?? 0),
    status: isActive ? 'Active' : 'Inactive',
    businessUnitId,
    businessUnitName,
    currencyId: account.currencyId ? String(account.currencyId) : undefined,
    ledgerAccountId: account.ledgerAccountId ? String(account.ledgerAccountId) : undefined,
    chartName: String(account.ledgerAccountName ?? account.chartName ?? ''),
    chartCode: String(account.ledgerAccountCode ?? account.chartCode ?? ''),
  }
}

/**
 * BankAccountsPage - Management view for liquidity sources.
 * All text resources load from resources_meta table (menu_id 4032)
 */
export default function BankAccountsPage() {
  const { language, organization, user } = useAuth()
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } = useGlobalSearchTarget('finance-masters-bank-accounts')
  const scopeType = user?.scope_type || 'organization'
  
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }
  
  const { canCreate, canEdit, canDelete } = useUserPermissions('Bank & Cash Accounts')
  
  const [resources, setResources] = useState<Record<string, string>>({})
  const baseCurrency = 'INR'
  const [decimalPlaces, setDecimalPlaces] = useState<number>(2)

  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedAcc, setSelectedAcc] = useState<BankAccount | null>(null)
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [defaultBusinessUnitId, setDefaultBusinessUnitId] = useState<string>('')
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(false)
  const [loadingAccounts, setLoadingAccounts] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id?: string; name?: string }>({ isOpen: false })

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = 4032
      
      if (!orgId) {
        console.warn('[BankAccountsPage] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[BankAccountsPage] Error loading resources:', err)
    }
  }

  useEffect(() => {
    loadResources()
  }, [organization, language])

  useEffect(() => {
    let mounted = true
  
    const loadSettings = async () => {
      try {
        const localizationSettings = await getLocalization()
  
        if (
          mounted &&
          localizationSettings?.decimalPlaces !== undefined
        ) {
          setDecimalPlaces(localizationSettings.decimalPlaces)
        }
      } catch (err) {
        console.error('[BankAccountsPage] Failed to load settings:', err)
  
        if (mounted) {
          setDecimalPlaces(2)
        }
      }
    }
  
    loadSettings()
  
    return () => {
      mounted = false
    }
  }, [organization?.id])

  useEffect(() => {
    const fetchBusinessUnits = async () => {
      setLoadingBusinessUnits(true)
      try {
        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)

        if (scopeType === 'organization' || scopeType === 'branch') {
          setDefaultBusinessUnitId(buData[0]?.id ? String(buData[0].id) : '')
        } else {
          setDefaultBusinessUnitId((prev) =>
            buData.some((bu) => String(bu.id) === prev)
              ? prev
              : buData[0]?.id
                ? String(buData[0].id)
                : ''
          )
        }

        console.log('[BankAccountsPage] Business units loaded (scoped):', buData.length)
      } catch (err) {
        console.error('[BankAccountsPage] Failed to load business units:', err)
        setBusinessUnits([])
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    fetchBusinessUnits()
  }, [scopeType, organization?.id])

  useEffect(() => {
    const fetchBankAccounts = async () => {
      if (!defaultBusinessUnitId) {
        console.log('[BankAccountsPage] No business unit selected yet')
        setAccounts([])
        return
      }
      
      if (!organization?.id) {
        console.log('[BankAccountsPage] No organization ID available')
        setAccounts([])
        return
      }
      
      setLoadingAccounts(true)
      try {
        console.log('[BankAccountsPage] Starting fetch for business unit:', defaultBusinessUnitId)
        const data = await getBankAccounts(organization.id.toString())
        const businessUnitName = businessUnits.find((unit) => unit.id === defaultBusinessUnitId)?.name ?? 'N/A'
        setAccounts(data.map((account) => toBankAccountView(account, defaultBusinessUnitId, businessUnitName)))
      } catch (err) {
        console.error('[BankAccountsPage] Failed to load bank accounts:', err)
        console.error('[BankAccountsPage] Error stack:', (err as any)?.stack)
        toast.error(getResource('notificationLoadError', 'Failed to load bank accounts'))
        setAccounts([])
      } finally {
        setLoadingAccounts(false)
      }
    }
    fetchBankAccounts()
  }, [defaultBusinessUnitId, organization?.id, businessUnits])

  useEffect(() => {
    if (!globalSearchTarget || loadingBusinessUnits) return

    const targetBusinessUnit = globalSearchTarget.businessUnitId
      ? businessUnits.find((unit) => String(unit.id) === globalSearchTarget.businessUnitId)
      : undefined

    if (globalSearchTarget.businessUnitId && !targetBusinessUnit) {
      clearGlobalSearchTarget()
      return
    }

    if (targetBusinessUnit && defaultBusinessUnitId !== String(targetBusinessUnit.id)) {
      setDefaultBusinessUnitId(String(targetBusinessUnit.id))
      setCurrentPage(1)
      return
    }

    if (loadingAccounts) return

    setSearchTerm(globalSearchTarget.sequenceCode || globalSearchTarget.recordName || '')
    setCurrentPage(1)
    clearGlobalSearchTarget()
  }, [globalSearchTarget, loadingBusinessUnits, businessUnits, defaultBusinessUnitId, loadingAccounts, clearGlobalSearchTarget])

  // const totalLiquidity = accounts.reduce((acc, curr) => acc + (curr.balance || 0), 0)
  const totalLiquidity = accounts.reduce((acc, curr) => acc + Number(curr.balance || 0), 0)

  const filteredAccounts = useMemo(() => {
    if (!searchTerm.trim()) return accounts
    const term = searchTerm.toLowerCase()
    return accounts.filter(acc =>
      acc.name.toLowerCase().includes(term) ||
      (acc.accountNumber && acc.accountNumber.toLowerCase().includes(term)) ||
      acc.type.toLowerCase().includes(term) ||
      (acc.businessUnitName && acc.businessUnitName.toLowerCase().includes(term)) ||
      ((acc as any).chartName && (acc as any).chartName.toLowerCase().includes(term))
    )
  }, [accounts, searchTerm])

  //
  const totalPages = Math.max(1, Math.ceil(filteredAccounts.length / itemsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginatedAccounts = filteredAccounts.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  )

  useEffect(() => {
  if (currentPage > totalPages) {
    setCurrentPage(totalPages)
  }
  }, [currentPage, totalPages])

  const handleDelete = (id: string, name: string) => {
    setDeleteConfirm({ isOpen: true, id, name })
  }

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.id) return
    
    try {
      await deleteBankAccount(deleteConfirm.id)
      setAccounts(accounts.filter(acc => acc.id !== deleteConfirm.id))
      setCurrentPage(1)
      toast.success(getResource('notificationDeleteSuccess', 'Account deleted successfully'))
    } catch (err) {
      console.error('[BankAccountsPage] Failed to delete account:', err)
      toast.error(getResource('notificationDeleteError', 'Failed to delete account'))
    } finally {
      setDeleteConfirm({ isOpen: false })
    }
  }

  const handleAccountSaved = () => {
    const fetchBankAccounts = async () => {
      try {
        if (!organization?.id) {
          console.log('[BankAccountsPage] No organization ID available')
          return
        }
        
        const data = await getBankAccounts(organization.id.toString())
        const businessUnitName = businessUnits.find((unit) => unit.id === defaultBusinessUnitId)?.name ?? 'N/A'
        setAccounts(data.map((account) => toBankAccountView(account, defaultBusinessUnitId, businessUnitName)))
        setCurrentPage(1)
      } catch (err) {
        console.error('[BankAccountsPage] Failed to refresh accounts:', err)
      }
    }
    fetchBankAccounts()
    setIsModalOpen(false)
    setSelectedAcc(null)
  }

  const getIcon = (type: string) => {
    switch(type) {
      case 'Cash': return <Wallet className="text-amber-500" size={18} />
      case 'Credit Card': return <CreditCard className="text-rose-500" size={18} />
      default: return <Landmark className="text-sky-600" size={18} />
    }
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div>
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
          <span>Workspace</span>
          <ChevronRight size={12} className={language === 'ar' ? 'rotate-180' : ''} aria-hidden="true" />
          <span>Finance</span>
          <ChevronRight size={12} className={language === 'ar' ? 'rotate-180' : ''} aria-hidden="true" />
          <span>Masters</span>
          <ChevronRight size={12} className={language === 'ar' ? 'rotate-180' : ''} aria-hidden="true" />
          <strong aria-current="page" className="font-normal">{getResource('pageTitle', 'Bank & Cash Accounts')}</strong>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="aq-heading !text-2xl">{getResource('pageTitle', 'Bank & Cash Accounts')}</h1>
            <p className="aq-muted mt-[5px] !text-xs !leading-[18px]">
              {getResource('pageDescription', 'Manage bank balances, credit cards, and cash drawers.')}
            </p>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => { setSelectedAcc(null); setIsModalOpen(true) }}
              className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={15} aria-hidden="true" />
              {getResource('addAccount', 'Add Account')}
            </button>
          )}
        </div>
      </div>

      <section className="aq-surface flex min-h-[320px] min-w-0 flex-col gap-4 overflow-hidden p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aq-color-border)] pb-3">
          <div>
            <p className="aq-muted text-xs">{getResource('statsTotalLiquidity', 'Total Liquidity')}</p>
            <p className="mt-0.5 text-lg font-semibold leading-6">
              {baseCurrency}{' '}{Number(totalLiquidity).toLocaleString(undefined, {
                minimumFractionDigits: decimalPlaces,
                maximumFractionDigits: decimalPlaces,
              })}
            </p>
          </div>
          <span className="rounded-[var(--aq-radius-control)] bg-[var(--aq-color-success-soft)] px-2 py-1 text-xs text-[var(--aq-color-success)]">
            {getResource('statsReconciled', 'Reconciled')}
          </span>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-[9px]">
          <select
            value={defaultBusinessUnitId}
            onChange={(e) => {
              setDefaultBusinessUnitId(e.target.value)
              setCurrentPage(1)
            }}
            disabled={loadingBusinessUnits}
            className="aq-input h-[38px] !min-h-[38px] min-w-[180px] !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)] hover:!border-[var(--aq-color-primary)]"
          >
            <option value="">{loadingBusinessUnits ? getResource('loadingBusinessUnits', 'Loading...') : getResource('defaultBusinessUnit', 'Business Unit')}</option>
            {businessUnits.map((bu) => <option key={bu.id} value={bu.id}>{bu.name}</option>)}
          </select>

          <div className="flex h-[38px] min-w-[220px] flex-1 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
            <Search size={15} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
            <input
              type="text"
              placeholder={getResource('searchPlaceholder', 'Search accounts...')}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setCurrentPage(1)
              }}
              className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] !font-[var(--aq-font-sans)] focus:!outline-none focus-visible:!outline-none"
              aria-label={getResource('searchPlaceholder', 'Search accounts...')}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => { setSearchTerm(''); setCurrentPage(1) }}
                className="aq-button--quiet grid h-7 w-7 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
                title={getResource('clearSearch', 'Clear search')}
                aria-label={getResource('clearSearch', 'Clear search')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-[var(--aq-radius-card)] border border-[var(--aq-color-border)]">
          <table className="aq-table w-full min-w-[820px] border-collapse whitespace-nowrap text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('gridAccountName', 'Account Name')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('gridBusinessUnit', 'Business Unit')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('gridType', 'Type')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('gridAccountReference', 'Account / Reference')}</th>
                <th className="h-9 px-[17px] py-[9px] text-end text-[11px] font-normal leading-[16.5px]">{getResource('gridCurrentBalance', 'Current Balance')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('gridStatus', 'Status')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('gridActions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loadingAccounts ? (
                <tr><td colSpan={7} className="px-[17px] py-6 text-center aq-muted">{getResource('gridLoading', 'Loading accounts...')}</td></tr>
              ) : filteredAccounts.length === 0 ? (
                <tr><td colSpan={7} className="px-[17px] py-6 text-center aq-muted">{getResource('gridNoResults', 'No bank accounts found. Click "Add Account" to create one.')}</td></tr>
              ) : paginatedAccounts.map((acc) => (
                <tr key={acc.id} data-global-search-record={String(acc.id)}>
                  <td className="px-[17px] py-2">
                    <div className="flex items-center gap-2">
                      {getIcon(acc.type)}
                      <div>
                        <div className="font-medium">{acc.name}</div>
                        <div className="aq-muted text-xs">{(acc as any)?.chartName || (acc as any)?.bankName || 'N/A'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-[17px] py-2">{acc.businessUnitName || 'N/A'}</td>
                  <td className="px-[17px] py-2">{acc.type}</td>
                  <td className="aq-code px-[17px] py-2 text-xs">{acc.accountNumber}</td>
                  <td className={`px-[17px] py-2 text-end font-semibold ${(acc.balance || 0) < 0 ? 'text-[var(--aq-color-danger)]' : 'text-[var(--aq-color-success)]'}`}>
                    {acc.currency}{' '}{Number(acc.balance || 0).toLocaleString(undefined, {
                      minimumFractionDigits: decimalPlaces,
                      maximumFractionDigits: decimalPlaces,
                    })}
                  </td>
                  <td className="px-[17px] py-2">{acc.status === 'Active' ? getResource('statusActive', 'Active') : getResource('statusInactive', 'Inactive')}</td>
                  <td className="px-[17px] py-2">
                    <div className="flex items-center gap-1">
                      {canEdit && (
                        <button type="button" onClick={() => { setSelectedAcc(acc); setIsModalOpen(true) }} className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" title={getResource('gridActionEdit', 'Edit')} aria-label={getResource('gridActionEdit', 'Edit')}>
                          <Pencil size={18} strokeWidth={1.65} aria-hidden="true" />
                        </button>
                      )}
                      {canDelete && (
                        <button type="button" onClick={() => handleDelete(acc.id, acc.name)} className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)] disabled:opacity-50" title={getResource('gridActionDelete', 'Delete')} aria-label={getResource('gridActionDelete', 'Delete')}>
                          <Trash2 size={18} strokeWidth={1.65} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredAccounts.length > 0 && (
          <AqPagination
            currentPage={safeCurrentPage}
            pageSize={itemsPerPage}
            totalItems={filteredAccounts.length}
            onPageChange={setCurrentPage}
            onInvalidPage={(message) => toast.error(message)}
            labels={{
              showing: getResource('pagination.showing', 'Showing'),
              of: getResource('pagination.of', 'of'),
              itemLabel: getResource('pagination.bankAccounts', 'Bank Accounts'),
              previous: getResource('pagination.previous', 'Previous'),
              next: getResource('pagination.next', 'Next'),
              page: getResource('pagination.page', 'Page'),
              goToPage: getResource('pagination.goToPage', 'Go to page'),
              goToPagePlaceholder: getResource('pagination.goToPagePlaceholder', 'Go to page.'),
              go: getResource('pagination.go', 'Go'),
              invalidPage: (pageCount) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${pageCount}`),
            }}
          />
        )}
      </section>

      <AlertDialog open={deleteConfirm.isOpen} onOpenChange={(isOpen) => setDeleteConfirm({ ...deleteConfirm, isOpen })}>
        <AlertDialogContent className="aq-surface">
          <AlertDialogHeader>
            <AlertDialogDescription className="text-[var(--aq-color-muted)]">
              {getResource('gridConfirmDelete', 'Are you sure you want to delete this account? This action cannot be undone.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="aq-button aq-button--secondary">{getResource('buttonCancel', 'Cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="aq-button aq-button--danger">{getResource('buttonOK', 'OK')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BankAccountModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        account={selectedAcc}
        defaultBusinessUnitId={defaultBusinessUnitId}
        onSaved={handleAccountSaved}
      />
    </div>
  )
}
