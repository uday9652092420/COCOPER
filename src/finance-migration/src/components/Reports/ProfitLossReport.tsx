
/**
 * File: src/components/Reports/ProfitLossReport.tsx
 * Purpose: Dynamic P&L Report with Organization Structure Filtering.
 * Uses journal_entries data filtered by account type (Revenue vs Expense).
 */

import DateInput from '@/components/common/DateInput'
import React, { useState, useEffect, useMemo } from 'react'
import { Download, TrendingUp, TrendingDown, Minus, ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../../context/AuthContext'
import type { AuthUser } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import { useLocalizationStore } from '../../stores/localizationStore'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getProfitLoss, type ProfitLossResponse, type ProfitLossLineItem } from '../../services/profitLossApi'
import { onFinanceTransactionsChanged, onScopeChange } from '@/utils/scopeEvents'
import { AqPagination } from '../ui/AqPagination'
import { createCrmPortal } from '../CRM/createCrmPortal'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'
import {
  resolveActiveFiscalYearBoundsForBusinessUnit,
  resolveDefaultFiscalDateRangeForBusinessUnit,
  type FiscalYearBounds,
} from '../../utils/fiscalYearDateFilter'
import html2pdf from 'html2pdf.js'
import {
  SI_PAGE,
  SI_BTN_EXPORT,
  SI_PRINT_OVERLAY,
  SI_PRINT_PANEL_LG,
  SI_PRINT_HEADER,
  SI_PRINT_TITLE,
  SI_PRINT_FOOTER,
  SI_BTN_CANCEL,
  SI_BTN_PRINT,
  SI_SPINNER_SM,
} from '../../styles/salesInvoiceUiStyles'
import { REPORT_FIELD_CLASS } from './ReportPageHeader'
import { buildReportAccountHierarchy } from '../../utils/reportAccountHierarchy'

const PROFIT_LOSS_PAGE_SIZE = 50

type ProfitLossAccountDisplayRow =
  | { kind: 'group'; key: string; section: 'revenue' | 'expenses'; item: ProfitLossLineItem; depth: number }
  | { kind: 'subgroup'; key: string; section: 'revenue' | 'expenses'; item: ProfitLossLineItem; depth: number }
  | { kind: 'account'; key: string; section: 'revenue' | 'expenses'; item: ProfitLossLineItem; depth: number }

type ProfitLossDisplayRow =
  | { kind: 'section'; key: string; label: string; section: 'revenue' | 'expenses' }
  | ProfitLossAccountDisplayRow
  | { kind: 'subtotal'; key: string; section: 'revenue' | 'expenses'; label: string; amount: number }
  | { kind: 'net'; key: string; amount: number }

function normalizeScopeType(raw?: string | null): 'organization' | 'businessUnit' | 'branch' {
  const key = String(raw ?? 'organization').trim().toLowerCase().replace(/\s+/g, '').replace(/_/g, '')
  if (key === 'businessunit') return 'businessUnit'
  if (key === 'branch') return 'branch'
  return 'organization'
}

function isScopeLocked(scopeType: 'organization' | 'businessUnit' | 'branch'): boolean {
  return scopeType === 'businessUnit' || scopeType === 'branch'
}

function defaultBusinessUnitIdForScope(
  buData: BusinessUnitData[],
  user: AuthUser | null | undefined,
): string {
  if (buData[0]?.id) return String(buData[0].id)
  const scope = normalizeScopeType(user?.scope_type)
  if (scope === 'businessUnit' && user?.scope_value != null && user.scope_value !== '') {
    return String(user.scope_value)
  }
  if (user?.business_unit_id != null && user.business_unit_id !== '') {
    return String(user.business_unit_id)
  }
  return ''
}

function branchIdFromUserScope(user: AuthUser | null | undefined): string | undefined {
  if (normalizeScopeType(user?.scope_type) !== 'branch') return undefined
  if (user?.scope_value != null && user.scope_value !== '') {
    return String(user.scope_value)
  }
  return undefined
}

function getHierarchicalProfitLossRows(
  items: ProfitLossLineItem[],
  section: 'revenue' | 'expenses',
): ProfitLossAccountDisplayRow[] {
  return buildReportAccountHierarchy(
    items.map((item) => ({
      ...item,
      accountId: item.account_id,
      accountCode: item.account_code,
      accountName: item.account_name,
      subType: item.sub_type,
      parentId: item.parent_id,
    })),
    (item) => item.amount,
    0,
    (left, right) => left + right,
  ).map(({ account, depth, kind, value }) => ({
    kind,
    key: `${section}-${account.account_id}`,
    section,
    item: { ...account, amount: value },
    depth,
  }))
}

export default function ProfitLossReport() {
  const { organization, language, user } = useAuth()
  const scopeType = normalizeScopeType(user?.scope_type)
  const buScopeLocked = isScopeLocked(scopeType)
  const scopedBranchId = useMemo(() => branchIdFromUserScope(user), [user])
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)

  // Get org_id from logged-in user's organization
  const orgId = organization?.id?.toString() || ''

  // Database resources state
  const [resources, setResources] = useState<Record<string, string>>({})

  // Helper function to get resource value
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  /**
   * Load resources from database
   */
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgIdStr = organization.id?.toString()
      const menuId = 12401 // Profit & Loss Report menu ID
      const langCode = language || 'en'

      if (!orgIdStr) {
        console.warn('[ProfitLossReport] No organization ID available')
        return
      }

      // Fetch all resources for this menu in selected language
      const resourcesArray = await getResourcesAsArray(orgIdStr, langCode, menuId)
      
      // Convert array to map for efficient lookup
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
      console.log('[ProfitLossReport] ✅ Resources loaded for language:', langCode)
    } catch (err) {
      console.error('[ProfitLossReport] Error loading resources:', err)
    }
  }

  /**
   * Load resources when language or organization changes
   */
  useEffect(() => {
    loadResources()
  }, [language, organization])

  // Get today's date in YYYY-MM-DD format for input field
  const getTodayInInputFormat = (): string => {
    const today = new Date()
    const year = today.getFullYear()
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const day = String(today.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  // State management
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>(getTodayInInputFormat())
  const [plData, setPlData] = useState<ProfitLossResponse['data']>({
    revenue: { title: 'Revenue', items: [], subtotal: 0 },
    expenses: { title: 'Expenses', items: [], subtotal: 0 },
    netProfit: 0
  })
  const [unpostedTransactions, setUnpostedTransactions] = useState<ProfitLossResponse['unpostedTransactions']>({
    sales: 0,
    purchases: 0,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [baseCurrency, setBaseCurrency] = useState<string>('INR')
  const [currentPage, setCurrentPage] = useState(1)

  const { fiscalYears, selectedFiscalYear } = useFiscalYear()

  const selectedBuFiscalBounds = useMemo((): FiscalYearBounds | null => {
    if (!selectedBusinessUnitId) return null
    return resolveActiveFiscalYearBoundsForBusinessUnit(
      fiscalYears,
      selectedBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
  }, [fiscalYears, selectedBusinessUnitId, selectedFiscalYear])

  // Format amount with proper decimals
  const formatAmount = (amount: number): string => {
    const absoluteAmount = Math.abs(amount)
    return absoluteAmount.toLocaleString(undefined, {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces
    })
  }

  /**
   * Handle PDF export - Show print preview modal
   */
  const handlePdfExport = () => {
    if (plData.revenue.items.length === 0 && plData.expenses.items.length === 0) {
      setError(getResource('messageNoDataExport', 'No data to export. Please select filters and load data first.'))
      return
    }
    setShowPrintPreview(true)
  }

  /**
   * Load organization settings on component mount
   */
  useEffect(() => {
    const loadOrgSettings = async () => {
      try {
        if (!orgId) {
          console.warn('[ProfitLossReport] No org_id found')
          return
        }
        const settings = await getOrgSettings(orgId)
        if (settings?.baseCurrency) {
          setBaseCurrency('INR')
          console.log('[ProfitLossReport] ✅ Base currency loaded:', settings.baseCurrency)
        }
      } catch (err) {
        console.error('[ProfitLossReport] Error loading org settings:', err)
        setBaseCurrency('INR')
      }
    }

    if (orgId) {
      loadOrgSettings()
    }
  }, [orgId])

  /**
   * Load business units (user-scoped, same pattern as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        const buData = (await loadBusinessUnitsForUser()) || []
        setBusinessUnits(buData)
        if (buScopeLocked) {
          const buId = defaultBusinessUnitIdForScope(buData, user)
          setSelectedBusinessUnitId(buId)
        } else {
          setSelectedBusinessUnitId((prev) => {
            const match = buData.find((bu) => String(bu.id) === String(prev))
            const pick = match ?? buData[0]
            return pick?.id ? String(pick.id) : ''
          })
        }
        console.log('[ProfitLossReport] Business units loaded:', {
          count: buData.length,
          scopeType,
          buScopeLocked,
        })
      } catch (err) {
        console.error('[ProfitLossReport] Error fetching business units:', err)
        toast.error('Failed to load business units')
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
      }
    }

    fetchBusinessUnits()
  }, [scopeType, user?.id, user?.scope_type, user?.scope_value, user?.business_unit_id, buScopeLocked])

  /**
   * Load fiscal year start date when business unit changes
   * Auto-populate "Date From" with the latest open fiscal year's start date
   */
  useEffect(() => {
    if (!selectedBusinessUnitId) {
      setDateFrom('')
      setDateTo(getTodayInInputFormat())
      return
    }
    const defaults = resolveDefaultFiscalDateRangeForBusinessUnit(
      fiscalYears,
      selectedBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
    if (!defaults) return
    setDateFrom(defaults.dateFrom)
    setDateTo(defaults.dateTo)
  }, [selectedBusinessUnitId, fiscalYears, selectedFiscalYear])



  /**
   * Load P&L data when filters change
   */
  useEffect(() => {
    const refresh = () => setRefreshKey((current) => current + 1)
    const unsubscribeScope = onScopeChange(refresh)
    const unsubscribeTransactions = onFinanceTransactionsChanged(refresh)
    return () => {
      unsubscribeScope()
      unsubscribeTransactions()
    }
  }, [])

  useEffect(() => {
    let isCurrentRequest = true
    const fetchPLData = async () => {
      try {
        if (!orgId || !selectedBusinessUnitId || !dateFrom || !dateTo) {
          console.log('[ProfitLossReport] Missing required filters for P&L fetch')
          return
        }

        setLoading(true)
        setError(null)
        setUnpostedTransactions({ sales: 0, purchases: 0 })

        console.log('[ProfitLossReport] Fetching P&L data:', {
          orgId,
          businessUnitId: selectedBusinessUnitId,
          dateFrom,
          dateTo
        })

        const response = await getProfitLoss(orgId, {
          businessUnitId: selectedBusinessUnitId,
          branchId: scopedBranchId,
          dateFrom,
          dateTo,
        })

        if (isCurrentRequest && response.success) {
          setPlData(response.data)
          setUnpostedTransactions(response.unpostedTransactions)
          console.log('[ProfitLossReport] ✅ P&L data loaded:', response.data)
        } else if (isCurrentRequest) {
          setError(getResource('messageError', 'Failed to load P&L data'))
          console.error('[ProfitLossReport] Failed to fetch P&L data')
        }
      } catch (err) {
        if (isCurrentRequest) {
          console.error('[ProfitLossReport] Error fetching P&L data:', err)
          setError(getResource('messageError', 'Error loading P&L data'))
        }
      } finally {
        if (isCurrentRequest) setLoading(false)
      }
    }

    fetchPLData()
    return () => {
      isCurrentRequest = false
    }
  }, [orgId, selectedBusinessUnitId, scopedBranchId, dateFrom, dateTo, refreshKey])

  const totalRevenue = plData.revenue.subtotal
  const totalExpense = plData.expenses.subtotal
  const netProfit = plData.netProfit
  const statementRows: ProfitLossDisplayRow[] = [
    { kind: 'section', key: 'revenue-section', label: getResource('sectionIncome', 'INCOME'), section: 'revenue' },
    ...getHierarchicalProfitLossRows(plData.revenue.items, 'revenue'),
    { kind: 'subtotal', key: 'revenue-total', section: 'revenue', label: getResource('totalIncomeLabel', 'Total Income'), amount: Math.abs(totalRevenue) },
    { kind: 'section', key: 'expense-section', label: getResource('sectionExpenses', 'EXPENSES'), section: 'expenses' },
    ...getHierarchicalProfitLossRows(plData.expenses.items, 'expenses'),
    { kind: 'subtotal', key: 'expense-total', section: 'expenses', label: getResource('totalExpensesLabel', 'Total Expenses'), amount: Math.abs(totalExpense) },
    { kind: 'net', key: 'net-profit', amount: netProfit },
  ]
  const paginatedStatementRows = statementRows.slice(
    (currentPage - 1) * PROFIT_LOSS_PAGE_SIZE,
    currentPage * PROFIT_LOSS_PAGE_SIZE,
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [selectedBusinessUnitId, dateFrom, dateTo])

  return (
    <div className={`${SI_PAGE} font-[var(--aq-font-sans)] text-[var(--aq-color-text)]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <nav className="flex items-center gap-[7px] text-[11px] leading-[16.5px] aq-muted" aria-label="Breadcrumb">
        <span>{getResource('breadcrumbWorkspace', 'Workspace')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span>{getResource('breadcrumbFinance', 'Finance')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span className="text-[var(--aq-color-text)]" aria-current="page">{getResource('pageTitle', 'Profit & Loss Statement')}</span>
      </nav>

      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div className="min-w-0">
          <h1 className="aq-heading text-2xl">{getResource('pageTitle', 'Profit & Loss Statement')}</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">{getResource('pageSubtitle', 'Financial performance analysis across the organization.')}</p>
        </div>
        <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]" onClick={handlePdfExport}>
          <Download size={15} strokeWidth={1.65} aria-hidden="true" /> {getResource('buttonExport', 'Export PDF')}
        </button>
      </div>

      <div className="aq-surface flex flex-col gap-4 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">
              {getResource('businessUnitLabel', 'Business Unit')}
            </label>
            <select
              value={selectedBusinessUnitId}
              onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
              disabled={buScopeLocked}
              title={
                buScopeLocked
                  ? `Access limited to your ${scopeType === 'branch' ? 'branch' : 'business unit'}`
                  : ''
              }
              className={REPORT_FIELD_CLASS + ' disabled:!cursor-not-allowed disabled:!opacity-60'}
            >
              {!buScopeLocked && (
                <option value="">{getResource('selectBusinessUnit', '-- Select Business Unit --')}</option>
              )}
              {businessUnits.map((bu) => (
                <option key={bu.id} value={bu.id}>
                  {bu.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Filters */}
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 md:col-span-2">
            <div className="min-w-0">
              <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('fromLabel', 'From')}</label>
              <DateInput
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                min={selectedBuFiscalBounds?.startDate || undefined}
                max={dateTo || selectedBuFiscalBounds?.endDate || undefined}
                className={REPORT_FIELD_CLASS}
              />
            </div>
            <div className="min-w-0">
              <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('toLabel', 'To')}</label>
              <DateInput
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                min={dateFrom || selectedBuFiscalBounds?.startDate || undefined}
                max={selectedBuFiscalBounds?.endDate || undefined}
                className={REPORT_FIELD_CLASS}
              />
            </div>
          </div>
        </div>

      {error && <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] p-3 text-sm text-[var(--aq-color-danger)]">{error}</div>}

      {!loading && (unpostedTransactions.sales > 0 || unpostedTransactions.purchases > 0) && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[var(--aq-radius-control)] border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          <p className="font-semibold">
            {getResource('unpostedTransactionsTitle', 'Approved transactions are excluded from this report until their finance vouchers are posted.')}
          </p>
          <p className="mt-1">
            {[
              unpostedTransactions.sales > 0
                ? `${unpostedTransactions.sales} ${getResource('unpostedSalesLabel', 'approved sales')}`
                : '',
              unpostedTransactions.purchases > 0
                ? `${unpostedTransactions.purchases} ${getResource('unpostedPurchaseInvoicesLabel', 'approved purchase invoices')}`
                : '',
            ].filter(Boolean).join(` ${getResource('andLabel', 'and')} `)}{' '}
            {getResource('unpostedTransactionsInstruction', 'are not included in the totals. Use Post on each record in the Sales and Purchase Invoice screens to include them.')}
          </p>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-3 py-12 text-[13px] aq-muted">
          <div className={SI_SPINNER_SM} />
          <span>{getResource('messageLoading', 'Loading P&L data...')}</span>
        </div>
      )}

      {!loading && (
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto border-y border-[var(--aq-color-border)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-4 py-2">
            <span className="text-xs font-medium">
              {getResource('performanceScope', 'PERFORMANCE SCOPE')}: {selectedBusinessUnitId ? getResource('businessUnitLevelScope', 'Business Unit Level') : getResource('consolidatedOrganizationScope', 'Consolidated Organization')}
            </span>
            <span className="aq-muted text-xs">{getResource('basisLabel', 'Basis:')} {getResource('accrualBasis', 'Accrual')}</span>
          </div>

          <table className="aq-table w-full min-w-[640px] text-[13px] leading-[19.5px]">
            <thead>
              <tr>
                <th className="px-4 py-2 text-left">{getResource('columnAccountName', 'Account Name')}</th>
                <th className="px-4 py-2 text-right">{getResource('columnDebit', 'Debit')}</th>
                <th className="px-4 py-2 text-right">{getResource('columnCredit', 'Credit')}</th>
              </tr>
            </thead>
            <tbody>
              {paginatedStatementRows.map((row) => {
                if (row.kind === 'section') {
                  return (
                    <tr key={row.key} className="bg-[var(--aq-color-surface-subtle)] font-medium">
                      <td colSpan={3} className={row.section === 'revenue' ? 'px-4 py-2 aq-text-success' : 'px-4 py-2 aq-text-danger'}>{row.label}</td>
                    </tr>
                  )
                }
                if (row.kind === 'account' || row.kind === 'group' || row.kind === 'subgroup') {
                  return (
                    <tr
                      key={row.key}
                      className={row.kind === 'account'
                        ? 'transition-colors hover:bg-[var(--aq-color-primary-soft)]'
                        : 'bg-[var(--aq-color-surface-subtle)] font-semibold'}
                    >
                      <td className="px-4 py-2" style={{ paddingLeft: `${32 + row.depth * 20}px` }}>
                        {row.item.account_name}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {row.item.amount > 0 ? `${baseCurrency} ${formatAmount(row.item.amount)}` : ''}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {row.item.amount < 0 ? `${baseCurrency} ${formatAmount(Math.abs(row.item.amount))}` : ''}
                      </td>
                    </tr>
                  )
                }
                if (row.kind === 'subtotal') {
                  return (
                    <tr key={row.key} className="bg-[var(--aq-color-surface-subtle)] font-medium">
                      <td className="px-4 py-2">{row.label}</td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {row.section === 'expenses' ? `${baseCurrency} ${formatAmount(row.amount)}` : '-'}
                      </td>
                      <td className="px-4 py-2 text-right font-mono tabular-nums">
                        {row.section === 'revenue' ? `${baseCurrency} ${formatAmount(row.amount)}` : '-'}
                      </td>
                    </tr>
                  )
                }
                const netTone = row.amount > 0 ? 'aq-text-success' : row.amount < 0 ? 'aq-text-danger' : 'text-[var(--aq-color-text)]'
                return (
                  <tr key={row.key} className="bg-[var(--aq-color-primary-soft)] font-semibold">
                    <td className={`px-4 py-2 ${netTone}`}>
                      {row.amount > 0 ? getResource('netProfitLabel', 'NET PROFIT') : row.amount < 0 ? getResource('netLossLabel', 'NET LOSS') : getResource('netProfitLossLabel', 'NET PROFIT / (LOSS)')}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono tabular-nums ${netTone}`}>
                      {baseCurrency} {formatAmount(row.amount > 0 ? row.amount : 0)}
                    </td>
                    <td className={`px-4 py-2 text-right font-mono tabular-nums ${netTone}`}>
                      {row.amount < 0 ? formatAmount(Math.abs(row.amount)) : '-'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
          <AqPagination
            currentPage={currentPage}
            pageSize={PROFIT_LOSS_PAGE_SIZE}
            totalItems={statementRows.length}
            onPageChange={setCurrentPage}
            onInvalidPage={(message) => setError(message)}
            labels={{
              showing: getResource('pagination.showing', 'Showing'),
              of: getResource('pagination.of', 'of'),
              itemLabel: getResource('pagination.rows', 'rows'),
              previous: getResource('pagination.previous', 'Previous'),
              next: getResource('pagination.next', 'Next'),
              page: getResource('pagination.page', 'Page'),
              goToPage: getResource('pagination.goToPage', 'Go to page'),
              goToPagePlaceholder: getResource('pagination.goToPagePlaceholder', 'Go to page'),
              go: getResource('pagination.go', 'Go'),
              invalidPage: (totalPages) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${totalPages}`),
            }}
          />
        </div>
      )}
      </div>

      {/* Print Preview Modal */}
      {showPrintPreview && createCrmPortal(
        <div className={`${SI_PRINT_OVERLAY} !bg-[var(--aq-color-overlay)] backdrop-blur-[2px]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
          <div className={`${SI_PRINT_PANEL_LG} !rounded-[var(--aq-radius-card)] !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-raised)] !shadow-[var(--aq-shadow-popover)] font-[var(--aq-font-sans)]`}>
            <div className={`${SI_PRINT_HEADER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <h3 className="aq-heading text-lg">{getResource('printPreviewTitle', 'Profit & Loss Preview')}</h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                  {getResource('buttonClose', 'Close')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const element = document.querySelector('.print-pl-container') as HTMLElement
                    if (element) {
                      const opt = {
                        margin: 10,
                        filename: `ProfitLoss_${new Date().toISOString().split('T')[0]}.pdf`,
                        image: { type: 'jpeg' as const, quality: 0.98 },
                        html2canvas: { scale: 2 },
                        jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const }
                      }
                      html2pdf().set(opt).from(element).save()
                    }
                  }}
                  className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]"
                >
                  <Download size={14} className="mr-2" />
                  {getResource('buttonDownloadPdf', 'Download PDF')}
                </button>
              </div>
            </div>

            {/* Print Preview Content */}
            <div className="w-full bg-white p-8 overflow-hidden print-pl-container">
              {/* Professional Header Section */}
              <div className="mb-8 pb-6 border-b-2 border-slate-300">
                {/* Title */}
                <h1 className="text-3xl font-bold text-slate-900 mb-2">{getResource('pageTitle', 'Profit & Loss Statement')}</h1>
                <p className="text-slate-500 text-sm mb-6">{getResource('reportFinancialAnalysis', 'Financial performance analysis')}</p>

                {/* Header Information Grid */}
                <div className="grid grid-cols-2 gap-6 text-sm">
                  {/* Left Column */}
                  <div className="space-y-2">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportBusinessUnitLabel', 'Business Unit:')}</span>
                      <span className="text-slate-600">{selectedBusinessUnitId ? businessUnits.find(bu => bu.id === selectedBusinessUnitId)?.name || 'All' : 'All'}</span>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-2">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportGeneratedLabel', 'Generated:')}</span>
                      <span className="text-slate-600">{new Date().toLocaleString()}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportDateRangeLabel', 'Date Range:')}</span>
                      <span className="text-slate-600">{dateFrom} to {dateTo}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Table */}
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-700 text-white">
                    <th className="border border-slate-300 px-4 py-2 text-left font-semibold">{getResource('columnAccountName', 'Account Name')}</th>
                    <th className="border border-slate-300 px-4 py-2 text-right font-semibold">{getResource('columnDebit', 'Debit')}</th>
                    <th className="border border-slate-300 px-4 py-2 text-right font-semibold">{getResource('columnCredit', 'Credit')}</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Revenue Section */}
                  <tr className="bg-emerald-50 font-bold">
                    <td colSpan={3} className="border border-slate-300 px-4 py-2 text-emerald-700">{getResource('sectionIncome', 'INCOME')}</td>
                  </tr>
                  {getHierarchicalProfitLossRows(plData.revenue.items, 'revenue').map((row) => (
                    <tr key={row.key} className={row.kind === 'account' ? 'bg-white' : 'bg-slate-100 font-semibold'}>
                      <td
                        className="border border-slate-300 px-4 py-2 text-slate-600"
                        style={{ paddingLeft: `${32 + row.depth * 20}px` }}
                      >
                        {row.item.account_name}
                      </td>
                      <td className="border border-slate-300 px-4 py-2 text-right font-mono text-blue-600">
                        {row.item.amount > 0 ? `${baseCurrency} ${formatAmount(row.item.amount)}` : ''}
                      </td>
                      <td className="border border-slate-300 px-4 py-2 text-right font-mono text-indigo-600">
                        {row.item.amount < 0 ? `${baseCurrency} ${formatAmount(Math.abs(row.item.amount))}` : ''}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-100 font-bold">
                    <td className="border border-slate-300 px-4 py-2 text-emerald-700">{getResource('totalIncomeLabel', 'Total Income')}</td>
                    <td className="border border-slate-300 px-4 py-2 text-right font-mono text-slate-400">-</td>
                    <td className="border border-slate-300 px-4 py-2 text-right font-mono text-green-700">{baseCurrency} {formatAmount(Math.abs(plData.revenue.subtotal))}</td>
                  </tr>

                  {/* Expense Section */}
                  <tr className="bg-rose-50 font-bold">
                    <td colSpan={3} className="border border-slate-300 px-4 py-2 text-rose-700">{getResource('sectionExpenses', 'EXPENSES')}</td>
                  </tr>
                  {getHierarchicalProfitLossRows(plData.expenses.items, 'expenses').map((row) => (
                    <tr key={row.key} className={row.kind === 'account' ? 'bg-white' : 'bg-slate-100 font-semibold'}>
                      <td
                        className="border border-slate-300 px-4 py-2 text-slate-600"
                        style={{ paddingLeft: `${32 + row.depth * 20}px` }}
                      >
                        {row.item.account_name}
                      </td>
                      <td className="border border-slate-300 px-4 py-2 text-right font-mono text-blue-600">
                        {row.item.amount > 0 ? `${baseCurrency} ${formatAmount(row.item.amount)}` : ''}
                      </td>
                      <td className="border border-slate-300 px-4 py-2 text-right font-mono text-indigo-600">
                        {row.item.amount < 0 ? `${baseCurrency} ${formatAmount(Math.abs(row.item.amount))}` : ''}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-rose-100 font-bold">
                    <td className="border border-slate-300 px-4 py-2 text-rose-700">{getResource('totalExpensesLabel', 'Total Expenses')}</td>
                    <td className="border border-slate-300 px-4 py-2 text-right font-mono text-red-700">{baseCurrency} {formatAmount(Math.abs(plData.expenses.subtotal))}</td>
                    <td className="border border-slate-300 px-4 py-2 text-right font-mono text-slate-400">-</td>
                  </tr>

                  {/* Net Profit / Loss */}
                  <tr className={`font-bold text-lg ${
                    plData.netProfit > 0 
                      ? 'bg-green-50' 
                      : plData.netProfit < 0 
                      ? 'bg-red-50' 
                      : 'bg-slate-100'
                  }`}>
                    <td className={`border border-slate-300 px-4 py-2 ${
                      plData.netProfit > 0 
                        ? 'text-green-700' 
                        : plData.netProfit < 0 
                        ? 'text-red-700' 
                        : 'text-slate-700'
                    }`}>
                      {plData.netProfit > 0 ? getResource('netProfitLabel', 'NET PROFIT') : plData.netProfit < 0 ? getResource('netLossLabel', 'NET LOSS') : getResource('netProfitLossLabel', 'NET PROFIT / (LOSS)')}
                    </td>
                    <td className={`border border-slate-300 px-4 py-2 text-right font-mono font-bold ${
                      plData.netProfit > 0 
                        ? 'text-green-700' 
                        : plData.netProfit < 0 
                        ? 'text-red-700' 
                        : 'text-slate-700'
                    }`}>
                      {baseCurrency} {formatAmount(plData.netProfit > 0 ? plData.netProfit : 0)}
                    </td>
                    <td className={`border border-slate-300 px-4 py-2 text-right font-mono font-bold ${
                      plData.netProfit > 0 
                        ? 'text-slate-400' 
                        : plData.netProfit < 0 
                        ? 'text-red-700' 
                        : 'text-slate-700'
                    }`}>
                      {plData.netProfit < 0 ? formatAmount(Math.abs(plData.netProfit)) : '-'}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Footer */}
              <div className="mt-6 pt-4 border-t text-center text-xs text-slate-500">
                <p>{getResource('reportGeneratedBy', 'Generated by MAIPRO ERP CORE - ACCOUNTING STANDARDS COMPLIANT')} {new Date().toLocaleString()}</p>
              </div>
            </div>

            <div className={`${SI_PRINT_FOOTER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                {getResource('buttonClose', 'Close Preview')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const element = document.querySelector('.print-pl-container') as HTMLElement
                  if (element) {
                    const opt = {
                      margin: 10,
                      filename: `ProfitLoss_${new Date().toISOString().split('T')[0]}.pdf`,
                      image: { type: 'jpeg' as const, quality: 0.98 },
                      html2canvas: { scale: 2 },
                      jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const }
                    }
                    html2pdf().set(opt).from(element).save()
                  }
                }}
                className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]"
              >
                <Download size={14} className="mr-2" />
                {getResource('buttonDownloadPdf', 'Download PDF')}
              </button>
            </div>
          </div>
        </div>,
      )}
    </div>
  )
}
