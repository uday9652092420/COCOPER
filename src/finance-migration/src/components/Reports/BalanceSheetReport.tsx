
/**
 * File: src/components/Reports/BalanceSheetReport.tsx
 * Purpose: Financial report showing the company's assets, liabilities, and equity at a specific point in time.
 */

import DateInput from '@/components/common/DateInput'
import React, { useState, useEffect } from 'react'
import { Download, Printer, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { AqPagination } from '../ui/AqPagination'
import { createCrmPortal } from '../CRM/createCrmPortal'
import { useAuth } from '../../context/AuthContext'
import type { AuthUser } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import { useLocalizationStore } from '../../stores/localizationStore'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getBalanceSheet, type BalanceSheetResponse } from '../../services/balanceSheetApi'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'
import {
  resolveActiveFiscalYearBoundsForBusinessUnit,
  resolveDefaultFiscalDateRangeForBusinessUnit,
  type FiscalYearBounds,
} from '../../utils/fiscalYearDateFilter'
import html2pdf from 'html2pdf.js'
import * as XLSX from 'xlsx'
import {
  SI_PAGE,
  SI_BTN_CANCEL,
  SI_BTN_PRINT,
  SI_BTN_EXPORT,
  SI_PRINT_OVERLAY,
  SI_PRINT_PANEL_LG,
  SI_PRINT_HEADER,
  SI_PRINT_TITLE,
  SI_PRINT_FOOTER,
} from '../../styles/salesInvoiceUiStyles'
import { REPORT_FIELD_CLASS } from './ReportPageHeader'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
import { buildReportAccountHierarchy } from '../../utils/reportAccountHierarchy'

const BALANCE_SHEET_PAGE_SIZE = 50

type BalanceSheetDisplayRow =
  | { kind: 'section'; key: string; label: string }
  | { kind: 'category'; key: string; label: string }
  | { kind: 'group'; key: string; label: string; amount: number; depth: number }
  | { kind: 'subgroup'; key: string; label: string; amount: number; depth: number }
  | { kind: 'item'; key: string; label: string; amount: number; depth: number }
  | { kind: 'total'; key: string; label: string; amount: number; grand?: boolean }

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

function getHierarchicalBalanceSheetItems(
  items: BalanceSheetResponse['data']['assets'][number]['items'],
): Array<{ kind: 'group' | 'subgroup' | 'item'; key: string; label: string; amount: number; depth: number }> {
  return buildReportAccountHierarchy(
    items.map((item) => ({
      ...item,
      accountName: item.name,
      subType: item.subType,
      parentId: item.parentId,
    })),
    (item) => item.amount,
    0,
    (left, right) => left + right,
  ).map(({ account, depth, kind, value }) => ({
    kind: kind === 'account' ? 'item' : kind,
    key: account.accountId,
    label: account.name,
    amount: value,
    depth,
  }))
}

/**
 * BalanceSheetReport - Displays the accounting equation status and detailed account balances.
 */
export default function BalanceSheetReport() {
  const { organization, language, user } = useAuth()
  const scopeType = normalizeScopeType(user?.scope_type)
  const buScopeLocked = isScopeLocked(scopeType)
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
      const menuId = 12402 // Balance Sheet Report menu ID
      const langCode = language || 'en'

      if (!orgIdStr) {
        console.warn('[BalanceSheetReport] No organization ID available')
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
      console.log('[BalanceSheetReport] ✅ Resources loaded for language:', langCode)
    } catch (err) {
      console.error('[BalanceSheetReport] Error loading resources:', err)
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
  const [dateTo, setDateTo] = useState<string>(getTodayInInputFormat())
  const [reportData, setReportData] = useState<BalanceSheetResponse['data']>({
    assets: [],
    liabilities: [],
    equity: []
  })
  const [totals, setTotals] = useState({
    totalAssets: 0,
    totalLiabilities: 0,
    totalEquity: 0
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [baseCurrency, setBaseCurrency] = useState<string>('INR')
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)

  const { fiscalYears, selectedFiscalYear } = useFiscalYear()

  const selectedBuFiscalBounds = React.useMemo((): FiscalYearBounds | null => {
    if (!selectedBusinessUnitId) return null
    return resolveActiveFiscalYearBoundsForBusinessUnit(
      fiscalYears,
      selectedBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
  }, [fiscalYears, selectedBusinessUnitId, selectedFiscalYear])
  const selectedBuFiscalStartDate = selectedBuFiscalBounds?.startDate

  //const isBalanced = Math.abs(totals.totalAssets - (totals.totalLiabilities + totals.totalEquity)) < 0.01
const assetsValue = Number(totals.totalAssets || 0)
const liabilitiesValue = Number(totals.totalLiabilities || 0)
const equityValue = Number(totals.totalEquity || 0)

const liabilitiesAndEquity = liabilitiesValue + equityValue
const isBalanced = Math.abs(assetsValue - liabilitiesAndEquity) < 0.01

const statementRows: BalanceSheetDisplayRow[] = [
  { kind: 'section', key: 'assets-section', label: getResource('sectionAssets', 'ASSETS') },
  ...reportData.assets.flatMap((category, categoryIndex) => [
    { kind: 'category' as const, key: `assets-category-${categoryIndex}`, label: category.category },
    ...getHierarchicalBalanceSheetItems(category.items),
  ]),
  { kind: 'total', key: 'assets-total', label: getResource('totalAssets', 'TOTAL ASSETS'), amount: totals.totalAssets },
  { kind: 'section', key: 'liabilities-section', label: getResource('sectionLiabilities', 'LIABILITIES') },
  ...reportData.liabilities.flatMap((category, categoryIndex) => [
    { kind: 'category' as const, key: `liabilities-category-${categoryIndex}`, label: category.category },
    ...getHierarchicalBalanceSheetItems(category.items),
  ]),
  { kind: 'total', key: 'liabilities-total', label: getResource('totalLiabilities', 'TOTAL LIABILITIES'), amount: totals.totalLiabilities },
  { kind: 'section', key: 'equity-section', label: getResource('sectionEquity', 'EQUITY') },
  ...reportData.equity.flatMap((category, categoryIndex) => [
    { kind: 'category' as const, key: `equity-category-${categoryIndex}`, label: category.category },
    ...getHierarchicalBalanceSheetItems(category.items),
  ]),
  { kind: 'total', key: 'equity-total', label: getResource('totalEquity', 'TOTAL EQUITY'), amount: totals.totalEquity },
  { kind: 'total', key: 'liabilities-equity-total', label: getResource('totalLiabilitiesEquity', 'Total Liabilities & Equity'), amount: liabilitiesAndEquity, grand: true },
]
const paginatedStatementRows = statementRows.slice(
  (currentPage - 1) * BALANCE_SHEET_PAGE_SIZE,
  currentPage * BALANCE_SHEET_PAGE_SIZE,
)

useEffect(() => {
  setCurrentPage(1)
}, [selectedBusinessUnitId, dateTo])
  /**
   * Format amount with proper decimals
   * Display negative values in parentheses (accounting convention)
   */
  const formatAmount = (amount: number): string => {
    const isNegative = amount < 0
    const absoluteAmount = Math.abs(amount)
    const formatted = absoluteAmount.toLocaleString(undefined, {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces
    })
    return isNegative ? `(${formatted})` : formatted
  }

  /**
   * Handle Print - Show print preview modal
   */
  const handlePrint = () => {
    if (reportData.assets.length === 0 && reportData.liabilities.length === 0 && reportData.equity.length === 0) {
      setError('No data to print. Please select filters and load data first.')
      return
    }
    setShowPrintPreview(true)
  }

  /**
   * Handle Export - Generate Excel file
   */
  const handleExport = () => {
    if (reportData.assets.length === 0 && reportData.liabilities.length === 0 && reportData.equity.length === 0) {
      setError('No data to export. Please select filters and load data first.')
      return
    }

    try {
      const exportData: any[] = []

      // Add title and metadata
      exportData.push({ 'Balance Sheet Report': '' })
      exportData.push({ 'As of Date': dateTo })
      exportData.push({ 'Business Unit': selectedBusinessUnitId ? businessUnits.find(bu => bu.id === selectedBusinessUnitId)?.name || 'All' : 'All' })
      exportData.push({ 'Currency': baseCurrency })
      exportData.push({}) // Blank row

      // ASSETS Section
      exportData.push({ 'Category': 'ASSETS' })
      reportData.assets.forEach((cat) => {
        exportData.push({ 'Category': cat.category })
        cat.items.forEach((item) => {
          exportData.push({
            'Account': item.name,
            'Amount': item.subType === 'Account' ? item.amount : ''
          })
        })
      })
      exportData.push({
        'Account': 'TOTAL ASSETS',
        'Amount': totals.totalAssets
      })
      exportData.push({}) // Blank row

      // LIABILITIES Section
      if (reportData.liabilities.length > 0) {
        exportData.push({ 'Category': 'LIABILITIES' })
        reportData.liabilities.forEach((cat) => {
          exportData.push({ 'Category': cat.category })
          cat.items.forEach((item) => {
            exportData.push({
              'Account': item.name,
              'Amount': item.subType === 'Account' ? item.amount : ''
            })
          })
        })
        exportData.push({
          'Account': 'TOTAL LIABILITIES',
          'Amount': totals.totalLiabilities
        })
        exportData.push({}) // Blank row
      }

      // EQUITY Section
      if (reportData.equity.length > 0) {
        exportData.push({ 'Category': 'EQUITY' })
        reportData.equity.forEach((cat) => {
          exportData.push({ 'Category': cat.category })
          cat.items.forEach((item) => {
            exportData.push({
              'Account': item.name,
              'Amount': item.subType === 'Account' ? item.amount : ''
            })
          })
        })
        exportData.push({
          'Account': 'TOTAL EQUITY',
          'Amount': totals.totalEquity
        })
        exportData.push({}) // Blank row
      }

      // TOTALS
      exportData.push({
        'Account': 'TOTAL LIABILITIES & EQUITY',
        'Amount': totals.totalLiabilities + totals.totalEquity
      })
      exportData.push({
        'Account': 'BALANCED',
        'Amount': isBalanced ? 'YES' : 'NO'
      })

      const worksheet = XLSX.utils.json_to_sheet(exportData)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Balance Sheet')

      const fileName = `BalanceSheet_${new Date().toISOString().split('T')[0]}.xlsx`
      XLSX.writeFile(workbook, fileName)
      console.log('[BalanceSheetReport] ✅ Exported to Excel:', fileName)
    } catch (err) {
      console.error('[BalanceSheetReport] Error exporting:', err)
      setError('Error exporting file')
    }
  }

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
        console.log('[BalanceSheetReport] Business units loaded:', {
          count: buData.length,
          scopeType,
          buScopeLocked,
        })
      } catch (err) {
        console.error('[BalanceSheetReport] Error fetching business units:', err)
        toast.error('Failed to load business units')
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
      }
    }

    fetchBusinessUnits()
  }, [scopeType, user?.id, user?.scope_type, user?.scope_value, user?.business_unit_id, buScopeLocked])

  // When selected business unit or fiscal years change, set default As-Of date based on fiscal year
  useEffect(() => {
    if (!selectedBusinessUnitId) {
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
    // For Balance Sheet we use the fiscal range's end date as the default 'As of Date'
    setDateTo(defaults.dateTo)
  }, [selectedBusinessUnitId, fiscalYears, selectedFiscalYear])

  /**
   * Load organization settings on component mount
   */
  useEffect(() => {
    const loadOrgSettings = async () => {
      try {
        if (!orgId) {
          console.warn('[BalanceSheetReport] No org_id found')
          return
        }
        const settings = await getOrgSettings(orgId)
        if (settings?.baseCurrency) {
          setBaseCurrency('INR')
          console.log('[BalanceSheetReport] ✅ Base currency loaded:', settings.baseCurrency)
        }
      } catch (err) {
        console.error('[BalanceSheetReport] Error loading org settings:', err)
        setBaseCurrency('INR')
      }
    }

    if (orgId) {
      loadOrgSettings()
    }
  }, [orgId])

  /**
   * Load balance sheet data when business unit or date changes
   */
  useEffect(() => {
    const loadBalanceSheet = async () => {
      try {
        if (!orgId || !selectedBusinessUnitId) {
          console.log('[BalanceSheetReport] Missing orgId or selectedBusinessUnitId')
          return
        }

        setLoading(true)
        setError(null)
        console.log('[BalanceSheetReport] Loading balance sheet for org:', orgId, 'BU:', selectedBusinessUnitId)

        const response = await getBalanceSheet(orgId, {
          businessUnitId: selectedBusinessUnitId,
          dateFrom: selectedBuFiscalStartDate,
          dateTo: dateTo
        })

        if (response.success) {
          setReportData(response.data)
          setTotals(response.totals)
          console.log('[BalanceSheetReport] ✅ Balance sheet loaded')
        } else {
          setError('Failed to load balance sheet data')
          console.warn('[BalanceSheetReport] API returned success=false')
        }
      } catch (err: any) {
        console.error('[BalanceSheetReport] Error loading balance sheet:', err)
        setError(err.message || 'Failed to load balance sheet data')
      } finally {
        setLoading(false)
      }
    }

    if (orgId && selectedBusinessUnitId) {
      loadBalanceSheet()
    }
  }, [orgId, selectedBusinessUnitId, selectedBuFiscalStartDate, dateTo])

  return (
    <div className={`${SI_PAGE} font-[var(--aq-font-sans)] text-[var(--aq-color-text)]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <nav className="flex items-center gap-[7px] text-[11px] leading-[16.5px] aq-muted" aria-label="Breadcrumb">
        <span>{getResource('breadcrumbWorkspace', 'Workspace')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span>{getResource('breadcrumbFinance', 'Finance')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span className="text-[var(--aq-color-text)]" aria-current="page">{getResource('pageTitle', 'Balance Sheet')}</span>
      </nav>

      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div className="min-w-0">
          <h1 className="aq-heading text-2xl">{getResource('pageTitle', 'Balance Sheet')}</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">
            {getResource('pageSubtitle', 'Statement of Financial Position')} •{' '}
            {dateTo ? formatDateDDMMYYYY(dateTo) : 'Today'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]" onClick={handlePrint}>
            <Printer size={15} strokeWidth={1.65} aria-hidden="true" /> {getResource('buttonPrint', 'Print')}
          </button>
          <button type="button" className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]" onClick={handleExport}>
            <Download size={15} strokeWidth={1.65} aria-hidden="true" /> {getResource('buttonExport', 'Export')}
          </button>
        </div>
      </div>

      <div className="aq-surface flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('businessUnitLabel', 'Business Unit')}</label>
            <select
              value={selectedBusinessUnitId}
              onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
              disabled={loading || buScopeLocked}
              title={
                buScopeLocked
                  ? `Access limited to your ${scopeType === 'branch' ? 'branch' : 'business unit'}`
                  : ''
              }
              className={REPORT_FIELD_CLASS + ' disabled:!cursor-not-allowed disabled:!opacity-60'}
            >
              {!buScopeLocked && (
                <option value="">{getResource('selectBusinessUnit', 'Select Business Unit')}</option>
              )}
              {businessUnits.map((bu) => (
                <option key={bu.id} value={bu.id}>
                  {bu.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Filter */}
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('asOfDateLabel', 'As of Date')}</label>
            <DateInput
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className={REPORT_FIELD_CLASS}
              min={selectedBuFiscalBounds?.startDate || undefined}
              max={selectedBuFiscalBounds?.endDate || undefined}
              disabled={loading}
            />
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-start text-[13px] aq-muted">
              <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-[var(--aq-color-border)] border-t-[var(--aq-color-primary)]" aria-hidden="true" />
              <span>{getResource('messageLoading', 'Loading...')}</span>
            </div>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <div className="flex items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] p-3 text-sm text-[var(--aq-color-danger)]">
            <AlertCircle size={16} />
            {error}
          </div>
        )}
      </div>

      <div className={`flex items-center gap-3 rounded-[var(--aq-radius-control)] border p-3 ${
        isBalanced
          ? 'border-[var(--aq-color-success-soft)] bg-[var(--aq-color-success-soft)] text-[var(--aq-color-success)]'
          : 'border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] text-[var(--aq-color-danger)]'
      }`}>
        {isBalanced ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertCircle size={18} aria-hidden="true" />}
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {isBalanced ? getResource('equationBalanced', 'Equation Balanced') : getResource('accountingImbalance', 'Accounting Imbalance')}
          </p>
          <p className="text-xs">
            {getResource('equationLeftAssets', 'Assets')} ({baseCurrency} {formatAmount(assetsValue)}) {getResource('equationSymbol', '=')} {getResource('equationRightLiabilitiesEquity', 'Liabilities + Equity')} ({baseCurrency} {formatAmount(liabilitiesAndEquity)})
          </p>
        </div>
      </div>

      <div className="overflow-x-auto border-y border-[var(--aq-color-border)]">
        <table className="aq-table w-full min-w-[560px] text-[13px] leading-[19.5px]">
          <thead>
            <tr>
              <th className="px-4 py-2 text-left">{getResource('accountColumnHeader', 'Account')}</th>
              <th className="px-4 py-2 text-right">{getResource('valueColumnHeader', 'Value')} {getResource('currencyFormatInParentheses', '({0})').replace('{0}', baseCurrency)}</th>
            </tr>
          </thead>
          <tbody>
            {paginatedStatementRows.map((row) => {
              if (row.kind === 'section') {
                return (
                  <tr key={row.key} className="bg-[var(--aq-color-surface-subtle)] font-semibold">
                    <td colSpan={2} className="px-4 py-2">{row.label}</td>
                  </tr>
                )
              }
              if (row.kind === 'category') {
                return (
                  <tr key={row.key} className="bg-[var(--aq-color-surface-subtle)]/60">
                    <td colSpan={2} className="px-4 py-2 pl-6 aq-muted">{row.label}</td>
                  </tr>
                )
              }
              if (row.kind === 'group' || row.kind === 'subgroup') {
                return (
                  <tr key={row.key} className="bg-[var(--aq-color-surface-subtle)] font-semibold">
                    <td className="px-4 py-2" style={{ paddingLeft: `${24 + row.depth * 20}px` }}>{row.label}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums" />
                  </tr>
                )
              }
              if (row.kind === 'item') {
                return (
                  <tr key={row.key} className="transition-colors hover:bg-[var(--aq-color-primary-soft)]">
                    <td className="px-4 py-2" style={{ paddingLeft: `${24 + row.depth * 20}px` }}>{row.label}</td>
                    <td className="px-4 py-2 text-right font-mono tabular-nums">{formatAmount(row.amount)}</td>
                  </tr>
                )
              }
              return (
                <tr key={row.key} className={row.grand ? 'bg-[var(--aq-color-primary-soft)] font-semibold' : 'bg-[var(--aq-color-surface-subtle)] font-medium'}>
                  <td className="px-4 py-2">{row.label}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">{formatAmount(row.amount)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <AqPagination
        currentPage={currentPage}
        pageSize={BALANCE_SHEET_PAGE_SIZE}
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

      {/* Print Preview Modal */}
      {showPrintPreview && createCrmPortal(
        <div className={`${SI_PRINT_OVERLAY} !bg-[var(--aq-color-overlay)] backdrop-blur-[2px]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
          <div className={`${SI_PRINT_PANEL_LG} !rounded-[var(--aq-radius-card)] !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-raised)] !shadow-[var(--aq-shadow-popover)] font-[var(--aq-font-sans)]`}>
            <div className={`${SI_PRINT_HEADER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <h3 className="aq-heading text-lg">{getResource('printPreviewTitle', 'Balance Sheet - Print Preview')}</h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                  {getResource('buttonClose', 'Close')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const element = document.querySelector('.print-balance-sheet-container') as HTMLElement
                    if (element) {
                      const opt = {
                        margin: 10,
                        filename: `BalanceSheet_${new Date().toISOString().split('T')[0]}.pdf`,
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
            <div className="w-full bg-white p-8 overflow-hidden print-balance-sheet-container">
              {/* Professional Header Section */}
              <div className="mb-8 pb-6 border-b-2 border-slate-300">
                {/* Title */}
                <h1 className="text-3xl font-bold text-slate-900 mb-2">Balance Sheet Report</h1>
                <p className="text-slate-500 text-sm mb-6">Statement of Financial Position</p>

                {/* Header Information Grid */}
                <div className="grid grid-cols-2 gap-6 text-sm">
                  {/* Left Column */}
                  <div className="space-y-2">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">Business Unit:</span>
                      <span className="text-slate-600">{selectedBusinessUnitId ? businessUnits.find(bu => bu.id === selectedBusinessUnitId)?.name || 'All' : 'All'}</span>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-2">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">Generated:</span>
                      <span className="text-slate-600">{new Date().toLocaleString()}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">As of Date:</span>
                      <span className="text-slate-600">{dateTo}</span>
                    </div>
                  </div>
                </div>

                {/* Accounting Equation Status */}
                <div className="mt-6">
                  <p className="text-sm font-semibold">
                    {isBalanced ? (
                      <span className="text-green-600">✓ Accounting Equation BALANCED</span>
                    ) : (
                      <span className="text-red-600">✗ IMBALANCE DETECTED</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {/* Assets = Liabilities + Equity | {baseCurrency} {formatAmount(totals.totalAssets)} = {baseCurrency} {formatAmount(totals.totalLiabilities + totals.totalEquity)} */}
                      Assets + (Liabilities + Equity) = {baseCurrency} {formatAmount(equationTotal)}
                  </p>
                </div>
              </div>

              {/* Assets Section */}
              <div className="mb-8">
                <h2 className="text-lg font-bold text-slate-900 mb-4 pb-2 border-b-2 border-slate-200">ASSETS</h2>
                <table className="w-full border-collapse text-sm mb-4">
                  <thead>
                    <tr className="bg-slate-200">
                      <th className="border border-slate-300 px-4 py-2 text-left font-semibold">Account</th>
                      <th className="border border-slate-300 px-4 py-2 text-right font-semibold">Amount ({baseCurrency})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.assets.map((cat) => (
                      <React.Fragment key={cat.category}>
                        <tr className="bg-slate-100">
                          <td colSpan={2} className="border border-slate-300 px-4 py-2 font-bold text-slate-700">{cat.category}</td>
                        </tr>
                        {getHierarchicalBalanceSheetItems(cat.items).map((item) => (
                          <tr key={item.key} className={item.kind === 'item' ? 'bg-white' : 'bg-slate-100 font-semibold'}>
                            <td
                              className="border border-slate-300 px-4 py-2 text-slate-600"
                              style={{ paddingLeft: `${32 + item.depth * 20}px` }}
                            >
                              {item.label}
                            </td>
                            <td className="border border-slate-300 px-4 py-2 text-right font-mono text-slate-700">{item.kind === 'item' ? formatAmount(item.amount) : ''}</td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
                <div className="flex justify-end mb-8">
                  <div className="w-96">
                    <div className="flex justify-between bg-slate-900 text-white px-4 py-3 font-bold rounded">
                      <span>TOTAL ASSETS</span>
                      <span className="font-mono">{baseCurrency} {formatAmount(totals.totalAssets)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Liabilities & Equity Section */}
              <div>
                <h2 className="text-lg font-bold text-slate-900 mb-4 pb-2 border-b-2 border-slate-200">LIABILITIES & EQUITY</h2>
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-200">
                      <th className="border border-slate-300 px-4 py-2 text-left font-semibold">Account</th>
                      <th className="border border-slate-300 px-4 py-2 text-right font-semibold">Amount ({baseCurrency})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Liabilities */}
                    {reportData.liabilities.length > 0 && (
                      <>
                        <tr className="bg-red-50">
                          <td colSpan={2} className="border border-slate-300 px-4 py-2 font-bold text-red-700">LIABILITIES</td>
                        </tr>
                        {reportData.liabilities.map((cat) => (
                          <React.Fragment key={cat.category}>
                            <tr className="bg-slate-100">
                              <td colSpan={2} className="border border-slate-300 px-4 py-2 font-semibold text-slate-700">{cat.category}</td>
                            </tr>
                            {getHierarchicalBalanceSheetItems(cat.items).map((item) => (
                              <tr key={item.key} className={item.kind === 'item' ? 'bg-white' : 'bg-slate-100 font-semibold'}>
                                <td
                                  className="border border-slate-300 px-4 py-2 text-slate-600"
                                  style={{ paddingLeft: `${32 + item.depth * 20}px` }}
                                >
                                  {item.label}
                                </td>
                                <td className="border border-slate-300 px-4 py-2 text-right font-mono text-slate-700">{item.kind === 'item' ? formatAmount(item.amount) : ''}</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        ))}
                        <tr className="bg-red-100 font-bold">
                          <td className="border border-slate-300 px-4 py-2">Total Liabilities</td>
                          <td className="border border-slate-300 px-4 py-2 text-right font-mono">{baseCurrency} {formatAmount(totals.totalLiabilities)}</td>
                        </tr>
                      </>
                    )}

                    {/* Equity */}
                    {reportData.equity.length > 0 && (
                      <>
                        <tr className="bg-emerald-50">
                          <td colSpan={2} className="border border-slate-300 px-4 py-2 font-bold text-emerald-700">EQUITY</td>
                        </tr>
                        {reportData.equity.map((cat) => (
                          <React.Fragment key={cat.category}>
                            <tr className="bg-slate-100">
                              <td colSpan={2} className="border border-slate-300 px-4 py-2 font-semibold text-slate-700">{cat.category}</td>
                            </tr>
                            {getHierarchicalBalanceSheetItems(cat.items).map((item) => (
                              <tr key={item.key} className={item.kind === 'item' ? 'bg-white' : 'bg-slate-100 font-semibold'}>
                                <td
                                  className="border border-slate-300 px-4 py-2 text-slate-600"
                                  style={{ paddingLeft: `${32 + item.depth * 20}px` }}
                                >
                                  {item.label}
                                </td>
                                <td className="border border-slate-300 px-4 py-2 text-right font-mono text-slate-700">{item.kind === 'item' ? formatAmount(item.amount) : ''}</td>
                              </tr>
                            ))}
                          </React.Fragment>
                        ))}
                        <tr className="bg-emerald-100 font-bold">
                          <td className="border border-slate-300 px-4 py-2">Total Equity</td>
                          <td className="border border-slate-300 px-4 py-2 text-right font-mono">{baseCurrency} {formatAmount(totals.totalEquity)}</td>
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
                <div className="flex justify-end mt-4">
                  <div className="w-96">
                    <div className="flex justify-between bg-slate-900 text-white px-4 py-3 font-bold rounded">
                      <span>TOTAL LIABILITIES & EQUITY</span>
                      <span className="font-mono">{baseCurrency} {formatAmount(totals.totalLiabilities + totals.totalEquity)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-8 pt-4 border-t text-center text-xs text-slate-500">
                <p>This is a computer-generated report. Printed from Balance Sheet on {new Date().toLocaleString()}</p>
              </div>
            </div>

            <div className={`${SI_PRINT_FOOTER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                {getResource('buttonClosePreview', 'Close Preview')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const element = document.querySelector('.print-balance-sheet-container') as HTMLElement
                  if (element) {
                    const opt = {
                      margin: 10,
                      filename: `BalanceSheet_${new Date().toISOString().split('T')[0]}.pdf`,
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
