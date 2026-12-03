
/**
 * File: src/components/Reports/TrialBalanceReport.tsx
 * Purpose: Financial report to verify that total debits equal total credits.
 * Uses posted finance journal entries (same as General Ledger).
 */

import DateInput from '@/components/common/DateInput'
import React, { useState, useEffect, useMemo } from 'react'
import { Download, Printer, CheckCircle2, AlertCircle, X, ChevronRight } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { AqPagination } from '../ui/AqPagination'
import { createCrmPortal } from '../CRM/createCrmPortal'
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
import * as XLSX from 'xlsx'
import html2pdf from 'html2pdf.js'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { useLocalizationStore } from '../../stores/localizationStore'
import { getTrialBalance, type TrialBalanceResponse, type TrialBalanceEntry } from '../../services/trialBalanceApi'
import { type BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getOrgSettings } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import {
  resolveActiveFiscalYearBoundsForBusinessUnit,
  resolveDefaultFiscalDateRangeForBusinessUnit,
  getTodayYmd,
  type FiscalYearBounds,
} from '../../utils/fiscalYearDateFilter'
import {
  SI_PAGE,
  SI_BTN_CANCEL,
  SI_BTN_PRINT,
  SI_BTN_EXPORT,
  SI_PRINT_OVERLAY,
  SI_PRINT_PANEL,
  SI_PRINT_HEADER,
  SI_PRINT_TITLE,
  SI_PRINT_FOOTER,
  SI_SPINNER_MD,
} from '../../styles/salesInvoiceUiStyles'
import { REPORT_FIELD_CLASS } from './ReportPageHeader'

const TRIAL_BALANCE_PAGE_SIZE = 50
const TRIAL_BALANCE_ACCOUNT_TYPE_ORDER = [
  'Assets',
  'Liabilities',
  'Equity',
  'Income',
  'Expenses',
  'Other Accounts',
]

function orderTrialBalanceRows(rows: TrialBalanceEntry[]): TrialBalanceEntry[] {
  const knownTypes = new Set(TRIAL_BALANCE_ACCOUNT_TYPE_ORDER)
  return [
    ...TRIAL_BALANCE_ACCOUNT_TYPE_ORDER.flatMap((accountType) =>
      rows.filter((row) => row.account_type === accountType),
    ),
    ...rows.filter((row) => !knownTypes.has(row.account_type)),
  ]
}

const getNetActivity = (row: TrialBalanceEntry) => {
  const netActivity = row.debit - row.credit
  return {
    debit: Math.max(netActivity, 0),
    credit: Math.max(-netActivity, 0),
  }
}

/**
 * TrialBalanceReport - Summarizes all account balances for a specific period.
 * Fetches posted finance journal activity grouped by account.
 */
export default function TrialBalanceReport() {
  const { accounts, fetchAccounts } = useChartOfAccountsStore()
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  const { organization, language, user } = useAuth()
  const { fiscalYears, selectedFiscalYear } = useFiscalYear()

  // Get org_id from logged-in user's organization
  const orgId = organization?.id?.toString() || ''
  const scopeType = user?.scope_type || 'organization'

  // Resource management
  const [resources, setResources] = useState<Record<string, string>>({})
  
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  /**
   * Load resources from database on component mount or language change
   */
  useEffect(() => {
    const loadResources = async () => {
      try {
        if (!orgId) return

        const resourcesArray = await getResourcesAsArray(
          orgId,
          language || 'en',
          12405 // Menu ID for Trial Balance
        )

        const resourcesMap: Record<string, string> = {}
        resourcesArray.forEach((r: any) => {
          resourcesMap[r.resource_key] = r.resource_value
        })

        setResources(resourcesMap)
        console.log('[TrialBalanceReport] ✓ Resources loaded:', Object.keys(resourcesMap).length, 'keys')
      } catch (error) {
        console.error('[TrialBalanceReport] Failed to load resources:', error)
      }
    }

    if (orgId && language) {
      loadResources()
    }
  }, [orgId, language])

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
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [selectedLevel, setSelectedLevel] = useState<'account' | 'subgroup' | 'group'>('account')
  const [trialBalanceData, setTrialBalanceData] = useState<TrialBalanceEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [baseCurrency, setBaseCurrency] = useState<string>('INR')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>(getTodayInInputFormat())
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [totalDebit, setTotalDebit] = useState(0)
  const [totalCredit, setTotalCredit] = useState(0)
  const [totalOpeningDebit, setTotalOpeningDebit] = useState(0)
  const [totalOpeningCredit, setTotalOpeningCredit] = useState(0)
  const [isBalanced, setIsBalanced] = useState(false)
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [alertDialog, setAlertDialog] = useState<{ isOpen: boolean; message: string; onConfirm?: () => void }>({ isOpen: false, message: '' })
  const [currentPage, setCurrentPage] = useState(1)
  const paginatedTrialBalanceData = useMemo(() => {
    const start = (currentPage - 1) * TRIAL_BALANCE_PAGE_SIZE
    return trialBalanceData.slice(start, start + TRIAL_BALANCE_PAGE_SIZE)
  }, [currentPage, trialBalanceData])

  useEffect(() => {
    setCurrentPage(1)
  }, [selectedBusinessUnitId, selectedLevel, dateFrom, dateTo])

  const selectedBuFiscalBounds = useMemo((): FiscalYearBounds | null => {
    if (!selectedBusinessUnitId) return null
    return resolveActiveFiscalYearBoundsForBusinessUnit(
      fiscalYears,
      selectedBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
  }, [fiscalYears, selectedBusinessUnitId, selectedFiscalYear])

  /**
   * formatBalance - Format balance amount with proper decimals
   * Negative values displayed in parentheses instead of minus sign
   */
  const formatBalance = (balance: number): string => {
    const absoluteBalance = Math.abs(balance)
    const formattedValue = absoluteBalance.toLocaleString(undefined, {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces
    })
    return balance < 0 ? `(${formattedValue})` : formattedValue
  }

  /**
   * Get report date - uses Date To if set, otherwise today
   */
  const getReportDate = (): string => {
    if (dateTo) {
      // Convert YYYY-MM-DD to DD-MM-YYYY format
      const [year, month, day] = dateTo.split('-')
      return `${day}-${month}-${year}`
    }
    // Use today's date in DD-MM-YYYY format
    const today = new Date()
    const day = String(today.getDate()).padStart(2, '0')
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const year = today.getFullYear()
    return `${day}-${month}-${year}`
  }

  /**
   * Load business units using the shared user-scoped loader (same pattern as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        setLoadingBusinessUnits(true)

        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)
        console.log('[TrialBalanceReport] Business units loaded:', buData.length)

        if (scopeType === 'organization' || scopeType === 'branch') {
          setSelectedBusinessUnitId(buData[0]?.id ? String(buData[0].id) : '')
        } else {
          setSelectedBusinessUnitId((prev) =>
            buData.some((bu) => String(bu.id) === prev)
              ? prev
              : buData[0]?.id
                ? String(buData[0].id)
                : ''
          )
        }
      } catch (err) {
        console.error('[TrialBalanceReport] Error fetching business units:', err)
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
      } finally {
        setLoadingBusinessUnits(false)
      }
    }

    void fetchBusinessUnits()
  }, [scopeType])

  /**
   * Load base currency and logo from organization settings
   */
  useEffect(() => {
    let mounted = true
    async function loadOrgSettings() {
      try {
        if (!orgId) {
          if (mounted) setBaseCurrency('INR')
          return
        }
        const settings = await getOrgSettings(orgId)
        if (mounted) setBaseCurrency(settings?.baseCurrency?.trim() || 'INR')

        // Fetch logo from org settings
        const settingsWithLogo = settings as any
        if (mounted && settingsWithLogo?.logoUrl) {
          console.log('[TrialBalanceReport] ✓ Logo found in org settings:', settingsWithLogo.logoUrl)
          const timestamp = Date.now()
          const random = Math.random()
          const logoUrlWithCacheBust = `${settingsWithLogo.logoUrl}?v=${timestamp}&r=${random}`
          setLogoUrl(logoUrlWithCacheBust)
        } else {
          console.log('[TrialBalanceReport] ✗ No logo found in org settings')
          setLogoUrl(null)
        }
      } catch (err) {
        if (mounted) {
          console.error('[TrialBalanceReport] Error loading org settings:', err)
          setBaseCurrency('INR')
          setLogoUrl(null)
        }
      }
    }
    loadOrgSettings()
    return () => {
      mounted = false
    }
  }, [orgId])

  /**
   * Load accounts when business unit changes
   */
  useEffect(() => {
    if (selectedBusinessUnitId) {
      console.log('[TrialBalanceReport] Fetching accounts for BU:', selectedBusinessUnitId)
      fetchAccounts(selectedBusinessUnitId)
    }
  }, [selectedBusinessUnitId, fetchAccounts])

  /**
   * Load fiscal year start date when business unit changes
   * Auto-populate "Date From" with the latest open fiscal year's start date
   * Also verify that "Date To" is within the fiscal year range
   * 
   * Note: Uses same /api/settings/finance endpoint as Finance Settings page
   */
  useEffect(() => {
    if (!selectedBusinessUnitId) {
      setDateFrom('')
      setDateTo(getTodayYmd())
      return
    }

    const defaults = resolveDefaultFiscalDateRangeForBusinessUnit(
      fiscalYears,
      selectedBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )

    if (!defaults) {
      setDateFrom('')
      setDateTo(getTodayYmd())
      return
    }

    if (!dateFrom) {
      setDateFrom(defaults.dateFrom)
    }

    if (!dateTo) {
      setDateTo(defaults.dateTo)
    }
  }, [selectedBusinessUnitId, fiscalYears, selectedFiscalYear, dateFrom, dateTo])

  /**
   * Load Trial Balance data when business unit or date filters change
   */
  useEffect(() => {
    const fetchTBData = async () => {
      try {
        if (!orgId) {
          setError('Organization not found')
          return
        }

        setLoading(true)
        setError(null)

        const filters: {
          businessUnitId?: string
          dateFrom?: string
          dateTo?: string
          level?: 'account' | 'subgroup' | 'group'
        } = {}

        if (selectedBusinessUnitId) {
          filters.businessUnitId = selectedBusinessUnitId
        }
        if (dateFrom) {
          filters.dateFrom = dateFrom
        }
        if (dateTo) {
          filters.dateTo = dateTo
        }
        if (selectedLevel) {
          filters.level = selectedLevel
        }

        const data = await getTrialBalance(orgId, filters)
        
        if (data.success) {
          const orderedData = orderTrialBalanceRows(data.data)
          setTrialBalanceData(orderedData)
          
          // Calculate totals from actual row data to ensure accuracy
          // Period totals (from date_from to date_to)
          const accountRows = orderedData.filter((row) => row.sub_type === 'Account')
          const calculatedTotalDebit = accountRows.reduce((sum, row) => sum + getNetActivity(row).debit, 0)
          const calculatedTotalCredit = accountRows.reduce((sum, row) => sum + getNetActivity(row).credit, 0)
          
          // Opening totals (from fiscal year start to date_from - 1 day)
          const calculatedTotalOpeningDebit = accountRows.reduce((sum, row) => sum + (row.opening_balance > 0 ? row.opening_balance : 0), 0)
          const calculatedTotalOpeningCredit = accountRows.reduce((sum, row) => sum + (row.opening_balance < 0 ? Math.abs(row.opening_balance) : 0), 0)
          
          setTotalDebit(calculatedTotalDebit)
          setTotalCredit(calculatedTotalCredit)
          setTotalOpeningDebit(calculatedTotalOpeningDebit)
          setTotalOpeningCredit(calculatedTotalOpeningCredit)
          setIsBalanced(Math.abs(calculatedTotalDebit - calculatedTotalCredit) < 0.01) // Use calculated totals for balance check
          
          // Detailed logging for debugging different level filters
          console.group(`[TrialBalanceReport] TB Data Analysis - ${selectedLevel.toUpperCase()} Level`)
          console.log('Filters:', filters)
          console.log('Number of entries returned:', orderedData.length)
          console.log('Row data sample (first 3 rows):', orderedData.slice(0, 3))
          console.log('Calculated net trial-balance totals:', {
            totalDebit: calculatedTotalDebit,
            totalCredit: calculatedTotalCredit,
            difference: Math.abs(calculatedTotalDebit - calculatedTotalCredit),
            isBalanced: Math.abs(calculatedTotalDebit - calculatedTotalCredit) < 0.01
          })
          console.log('API gross activity totals (before account-level netting):', {
            apiTotalDebit: data.total_debit,
            apiTotalCredit: data.total_credit,
            apiIsBalanced: data.is_balanced
          })
          console.groupEnd()
        } else {
          setError('The Trial Balance service returned an unsuccessful response.')
          setTrialBalanceData([])
        }
      } catch (err) {
        console.error('[TrialBalanceReport] Error fetching TB data:', err)
        setError(err instanceof Error ? err.message : 'Failed to load trial balance data')
        setTrialBalanceData([])
      } finally {
        setLoading(false)
      }
    }

    if (selectedBusinessUnitId) {
      fetchTBData()
    }
  }, [orgId, selectedBusinessUnitId, dateFrom, dateTo, selectedLevel])

  /**
   * Handle export to Excel
   */
  const handleExport = () => {
    if (trialBalanceData.length === 0) {
      setAlertDialog({
        isOpen: true,
        message: getResource('messageNoDataExport', 'No data to export')
      })
      return
    }

    try {
      // Get localized column headers from database
      const columnAccountCode = getResource('columnAccountCode', 'Account Code')
      const columnAccountName = getResource('columnAccountName', 'Account Name')
      const columnDebit = getResource('columnDebit', 'Debit')
      const columnCredit = getResource('columnCredit', 'Credit')
      const rowTotalsLabel = getResource('rowTotals', 'Grand Totals')

      const columnOpeningDebit = getResource('columnOpeningDebit', 'Opening Debit')
      const columnOpeningCredit = getResource('columnOpeningCredit', 'Opening Credit')

      const reportData = trialBalanceData.map((row) => {
        const netActivity = getNetActivity(row)
        return {
          [columnAccountCode]: row.account_code,
          [columnAccountName]: row.account_name,
          [columnOpeningDebit]: row.sub_type === 'Account' && row.opening_balance > 0 ? row.opening_balance : '',
          [columnOpeningCredit]: row.sub_type === 'Account' && row.opening_balance < 0 ? Math.abs(row.opening_balance) : '',
          [columnDebit]: row.sub_type === 'Account' && netActivity.debit > 0 ? netActivity.debit : '',
          [columnCredit]: row.sub_type === 'Account' && netActivity.credit > 0 ? netActivity.credit : ''
        }
      })

      // Add totals row with localized label
      reportData.push({
        [columnAccountCode]: rowTotalsLabel,
        [columnAccountName]: '',
        [columnOpeningDebit]: totalOpeningDebit > 0 ? totalOpeningDebit : '',
        [columnOpeningCredit]: totalOpeningCredit > 0 ? totalOpeningCredit : '',
        [columnDebit]: totalDebit > 0 ? totalDebit : '',
        [columnCredit]: totalCredit > 0 ? totalCredit : ''
      })

      const worksheet = XLSX.utils.json_to_sheet(reportData)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Trial Balance')

      const fileName = `Trial_Balance_${new Date().toISOString().split('T')[0]}.xlsx`
      XLSX.writeFile(workbook, fileName)
      console.log('[TrialBalanceReport] ✅ Exported to Excel:', fileName)
    } catch (err) {
      console.error('[TrialBalanceReport] Error exporting:', err)
      setAlertDialog({
        isOpen: true,
        message: getResource('messageExportError', 'Error exporting file')
      })
    }
  }

  /**
   * Handle print - Show print preview modal
   */
  const handlePrint = () => {
    if (trialBalanceData.length === 0) {
      setAlertDialog({
        isOpen: true,
        message: getResource('messageNoDataPrint', 'No data to print')
      })
      return
    }
    setShowPrintPreview(true)
  }

  return (
    <div className={`${SI_PAGE} font-[var(--aq-font-sans)] text-[var(--aq-color-text)]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <nav className="flex items-center gap-[7px] text-[11px] leading-[16.5px] aq-muted" aria-label="Breadcrumb">
        <span>{getResource('breadcrumbWorkspace', 'Workspace')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span>{getResource('breadcrumbFinance', 'Finance')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span className="text-[var(--aq-color-text)]" aria-current="page">{getResource('pageTitle', 'Trial Balance')}</span>
      </nav>

      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div className="min-w-0">
          <h1 className="aq-heading text-2xl">{getResource('pageTitle', 'Trial Balance')}</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">
            {getResource('pageSubtitle', 'As of')} {getReportDate()}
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
        <h2 className="aq-heading text-sm">{getResource('filtersLabel', 'Filters')}</h2>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Business Unit Selector */}
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">
              {getResource('businessUnitLabel', 'Business Unit')}
            </label>
            <select
              value={selectedBusinessUnitId}
              onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
              disabled={loadingBusinessUnits || scopeType === 'organization' || scopeType === 'branch'}
              className={
                REPORT_FIELD_CLASS +
                ' disabled:!opacity-100 disabled:!text-[var(--aq-color-text)] disabled:!bg-[var(--aq-color-surface-subtle)] disabled:cursor-not-allowed'
              }
            >
              <option value="">{getResource('selectBusinessUnit', '-- Select Business Unit --')}</option>
              {businessUnits.map((bu) => (
                <option key={bu.id} value={bu.id}>
                  {bu.name}
                </option>
              ))}
            </select>
          </div>

          {/* Level Selector */}
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">
              {getResource('reportLevelLabel', 'Report Level')}
            </label>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value as 'account' | 'subgroup' | 'group')}
              className={REPORT_FIELD_CLASS}
            >
              <option value="account">{getResource('reportLevelAccount', 'Account Level')}</option>
              <option value="subgroup">{getResource('reportLevelSubGroup', 'Sub-Group Level')}</option>
              <option value="group">{getResource('reportLevelGroup', 'Group Level')}</option>
            </select>
          </div>

          {/* Date From */}
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">
              {getResource('dateFromLabel', 'Date From')}
            </label>
            <DateInput
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              min={selectedBuFiscalBounds?.startDate || undefined}
              max={dateTo || selectedBuFiscalBounds?.endDate || undefined}
              className={REPORT_FIELD_CLASS}
            />
          </div>

          {/* Date To */}
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">
              {getResource('dateToLabel', 'Date To')}
            </label>
            <DateInput
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              min={dateFrom || selectedBuFiscalBounds?.startDate || undefined}
              max={selectedBuFiscalBounds?.endDate || undefined}
              className={REPORT_FIELD_CLASS}
            />
          </div>

        {/* Clear Filters Button */}
        <div className="flex justify-end">
          <button
            type="button"
            className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] w-full items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px] md:w-auto"
            onClick={() => {
              if (selectedBuFiscalBounds) {
                setDateFrom(selectedBuFiscalBounds.startDate)
                setDateTo(selectedBuFiscalBounds.endDate)
              } else {
                setDateFrom('')
                setDateTo(getTodayYmd())
              }
              setSelectedLevel('account')
            }}
          >
            <X size={14} className="mr-2" /> {getResource('buttonResetFilters', 'Reset Filters')}
          </button>
        </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex items-center justify-center p-6 text-[13px] aq-muted">
          <div className="text-center">
            <div className={`${SI_SPINNER_MD} mb-3`}></div>
            <p>{getResource('messageLoading', 'Loading trial balance data...')}</p>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] p-3 text-sm text-[var(--aq-color-danger)]">
          <p className="font-medium">{getResource('messageError', 'Error')}</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {/* Status Banner */}
      {!loading && trialBalanceData.length > 0 && (
        <div className={`flex items-center gap-3 rounded-[var(--aq-radius-control)] border p-3 ${
          isBalanced
            ? 'border-[var(--aq-color-success-soft)] bg-[var(--aq-color-success-soft)] text-[var(--aq-color-success)]'
            : 'border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] text-[var(--aq-color-danger)]'
        }`}>
          {isBalanced ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
          <div>
            <p className="font-bold">{isBalanced ? getResource('statusBalanced', 'Books are Balanced ✓') : getResource('statusImbalance', 'Imbalance Detected ⚠')}</p>
            <p className="text-xs opacity-90">
              {isBalanced 
                ? getResource('descriptionBalanced', 'Total debits exactly match total credits at {level} level. Ready for financial statement preparation.').replace('{level}', selectedLevel)
                : getResource('descriptionImbalance', 'Discrepancy detected at {level} level: difference of {amount}').replace('{level}', selectedLevel).replace('{amount}', formatBalance(Math.abs(totalDebit - totalCredit)))}
            </p>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      {!loading && trialBalanceData.length > 0 && (
        <div className="grid grid-cols-1 divide-y border-y border-[var(--aq-color-border)] md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="aq-muted text-xs">{getResource('totalDebitsLabel', 'Total Debits')}</p>
              <p className="aq-text-primary mt-1 text-base font-semibold tabular-nums">{baseCurrency} {formatBalance(totalDebit)}</p>
            </div>
            <div className="h-8 w-1 rounded-full bg-[var(--aq-color-primary)]"></div>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="aq-muted text-xs">{getResource('totalCreditsLabel', 'Total Credits')}</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-[var(--aq-color-text)]">{baseCurrency} {formatBalance(totalCredit)}</p>
            </div>
            <div className="h-8 w-1 rounded-full bg-[var(--aq-color-border)]"></div>
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="aq-muted text-xs">{getResource('differenceLabel', 'Difference')}</p>
              <p className={`mt-1 text-base font-semibold tabular-nums ${isBalanced ? 'aq-text-success' : 'aq-text-danger'}`}>
                {baseCurrency} {formatBalance(Math.abs(totalDebit - totalCredit))}
              </p>
            </div>
            <div className={`h-8 w-1 rounded-full ${isBalanced ? 'bg-[var(--aq-color-success)]' : 'bg-[var(--aq-color-danger)]'}`}></div>
          </div>
        </div>
      )}

      {/* Report Table */}
      {!loading && (
        <div className="overflow-x-auto border-y border-[var(--aq-color-border)]">
          {trialBalanceData.length === 0 ? (
            <div className="p-8 text-center text-[13px] aq-muted">
              <p>{getResource('messageNoData', 'No trial balance data available at {level} level. Please select a business unit and configure filters.').replace('{level}', selectedLevel)}</p>
            </div>
          ) : (
            <Table className="aq-table min-w-[760px] text-[13px] leading-[19.5px]">
              <TableHeader className="bg-[var(--aq-color-surface-subtle)]">
                <TableRow>
                  <TableHead className="w-[120px]">{getResource('columnAccountCode', 'Account Code')}</TableHead>
                  <TableHead>{getResource('columnAccountName', 'Account Name')}</TableHead>
                  <TableHead className="text-right">{getResource('columnOpeningDebit', 'Opening Debit')}</TableHead>
                  <TableHead className="text-right">{getResource('columnOpeningCredit', 'Opening Credit')}</TableHead>
                  <TableHead className="text-right">{getResource('columnDebit', 'Debit')}</TableHead>
                  <TableHead className="text-right">{getResource('columnCredit', 'Credit')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedTrialBalanceData.map((row) => (
                  <TableRow
                    key={row.account_id}
                    className={row.sub_type === 'Account'
                      ? 'hover:bg-[var(--aq-color-primary-soft)]'
                      : 'bg-[var(--aq-color-surface-subtle)] font-semibold'}
                  >
                    <TableCell className="font-medium">{row.account_code}</TableCell>
                    <TableCell style={{ paddingLeft: `${16 + row.hierarchy_depth * 20}px` }}>
                      {row.account_name}
                    </TableCell>
                    {/* Opening balance - positive goes to Opening Debit */}
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.sub_type === 'Account' && row.opening_balance > 0 ? formatBalance(row.opening_balance) : ''}
                    </TableCell>
                    {/* Opening balance - negative goes to Opening Credit (as absolute) */}
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.sub_type === 'Account' && row.opening_balance < 0 ? formatBalance(Math.abs(row.opening_balance)) : ''}
                    </TableCell>
                    {/* Period debit activity */}
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.sub_type === 'Account' && getNetActivity(row).debit > 0 ? formatBalance(getNetActivity(row).debit) : ''}
                    </TableCell>
                    {/* Period credit activity */}
                    <TableCell className="text-right font-mono tabular-nums">
                      {row.sub_type === 'Account' && getNetActivity(row).credit > 0 ? formatBalance(getNetActivity(row).credit) : ''}
                    </TableCell>
                  </TableRow>
                ))}
                {/* Totals Row */}
                <TableRow className="bg-[var(--aq-color-surface-subtle)] font-semibold">
                  <TableCell colSpan={2} className="text-right">{getResource('rowTotals', 'Grand Totals')}</TableCell>
                  <TableCell className="text-right font-mono">{totalOpeningDebit > 0 ? formatBalance(totalOpeningDebit) : '-'}</TableCell>
                  <TableCell className="text-right font-mono">{totalOpeningCredit > 0 ? formatBalance(totalOpeningCredit) : '-'}</TableCell>
                  <TableCell className="text-right font-mono">
                    <span className="block text-xs font-sans">{getResource('totalDebitsLabel', 'Total Debit')}</span>
                    {totalDebit > 0 ? formatBalance(totalDebit) : '-'}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    <span className="block text-xs font-sans">{getResource('totalCreditsLabel', 'Total Credit')}</span>
                    {totalCredit > 0 ? formatBalance(totalCredit) : '-'}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {!loading && trialBalanceData.length > 0 && (
        <AqPagination
          currentPage={currentPage}
          pageSize={TRIAL_BALANCE_PAGE_SIZE}
          totalItems={trialBalanceData.length}
          onPageChange={setCurrentPage}
          onInvalidPage={(message) => setAlertDialog({ isOpen: true, message })}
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
      )}

      {/* Footer Info */}
      <div className="text-center text-[10px] text-slate-400 uppercase tracking-widest pt-4">
        {getResource('reportGeneratedBy', 'Generated by MAIPRO ERP CORE - ACCOUNTING STANDARDS COMPLIANT')} • {new Date().toLocaleString()}
      </div>
      </div>

      {/* Alert Dialog for confirmations */}
      <AlertDialog open={alertDialog.isOpen}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle className="sr-only">Confirmation</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600">
              {alertDialog.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="aq-button aq-button--secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" onClick={() => setAlertDialog({ isOpen: false, message: '' })}>
              {getResource('buttonCancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => {
                alertDialog.onConfirm?.()
                setAlertDialog({ isOpen: false, message: '' })
              }} 
              className="aq-button aq-button--primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
            >
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Print Preview Modal - Following General Ledger Pattern with html2pdf */}
      {showPrintPreview && createCrmPortal(
        <div className={`${SI_PRINT_OVERLAY} !bg-[var(--aq-color-overlay)] backdrop-blur-[2px]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
          <div className={`${SI_PRINT_PANEL} !rounded-[var(--aq-radius-card)] !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-raised)] !shadow-[var(--aq-shadow-popover)] font-[var(--aq-font-sans)]`}>
            <div className={`${SI_PRINT_HEADER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <h3 className="aq-heading text-lg">
                {getResource('pageTitle', 'Trial Balance Report')} - {getResource('printPreview', 'Print Preview')}
              </h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                  {getResource('buttonClose', 'Close')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const element = document.querySelector('.print-trial-balance-container') as HTMLElement
                    if (element) {
                      const opt = {
                        margin: 10,
                        filename: `Trial_Balance_${new Date().toISOString().split('T')[0]}_${language === 'ar' ? 'AR' : 'EN'}.pdf`,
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
            <div className="w-full bg-white p-8 overflow-hidden print-trial-balance-container">
              {/* Header Section */}
              <div className="mb-8 pb-6 border-b-2 border-slate-300">
                <h1 className="text-2xl font-bold text-slate-900 mb-1 text-center">{getResource('pdfReportTitle', 'Trial Balance Report')}</h1>
                <p className="text-slate-500 text-sm text-center uppercase tracking-widest mb-3">{getResource('pdfAsOf', 'As of')}: {getReportDate()}</p>
                <p className="text-center text-sm">
                  <strong>{getResource('pdfStatus', 'Status')}:</strong> {' '}
                  {isBalanced ? (
                    <span className="text-green-600 font-semibold">{getResource('statusBalanced', 'BALANCED')}</span>
                  ) : (
                    <span className="text-red-600 font-semibold">{getResource('statusImbalance', 'IMBALANCE DETECTED')}</span>
                  )}
                </p>
              </div>

              {/* Table */}
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-blue-600 text-white">
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('columnAccountCode', 'Account Code')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('columnAccountName', 'Account Name')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('columnOpeningDebit', 'Opening Debit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('columnOpeningCredit', 'Opening Credit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('columnDebit', 'Debit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('columnCredit', 'Credit')}</th>
                  </tr>
                </thead>
                <tbody>
                  {trialBalanceData.map((row, idx) => (
                    <tr
                      key={row.account_id}
                      className={row.sub_type === 'Account'
                        ? (idx % 2 === 0 ? 'bg-white' : 'bg-slate-50')
                        : 'bg-slate-100 font-semibold'}
                    >
                      <td className="border border-slate-300 px-3 py-2 text-slate-700 font-mono">{row.account_code}</td>
                      <td
                        className="border border-slate-300 px-3 py-2 text-slate-700"
                        style={{ paddingLeft: `${12 + row.hierarchy_depth * 20}px` }}
                      >
                        {row.account_name}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono text-slate-700">
                        {row.sub_type === 'Account' && row.opening_balance > 0 ? formatBalance(row.opening_balance) : ''}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono text-slate-700">
                        {row.sub_type === 'Account' && row.opening_balance < 0 ? formatBalance(Math.abs(row.opening_balance)) : ''}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono text-slate-700">
                        {row.sub_type === 'Account' && getNetActivity(row).debit > 0 ? formatBalance(getNetActivity(row).debit) : ''}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono text-slate-700">
                        {row.sub_type === 'Account' && getNetActivity(row).credit > 0 ? formatBalance(getNetActivity(row).credit) : ''}
                      </td>
                    </tr>
                  ))}
                  {/* Totals Row */}
                  <tr className="bg-slate-200 font-bold">
                    <td colSpan={2} className="border border-slate-300 px-3 py-2 text-right">{getResource('rowTotals', 'TOTALS')}</td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      {totalOpeningDebit > 0 ? formatBalance(totalOpeningDebit) : '-'}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      {totalOpeningCredit > 0 ? formatBalance(totalOpeningCredit) : '-'}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      <span className="block text-xs font-sans">{getResource('totalDebitsLabel', 'Total Debit')}</span>
                      {totalDebit > 0 ? formatBalance(totalDebit) : '-'}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      <span className="block text-xs font-sans">{getResource('totalCreditsLabel', 'Total Credit')}</span>
                      {totalCredit > 0 ? formatBalance(totalCredit) : '-'}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Footer */}
              <div className="mt-6 pt-4 border-t text-center text-xs text-slate-500">
                <p>{getResource('reportGeneratedBy', 'Generated by COCOPER')} • {new Date().toLocaleString(language === 'ar' ? 'ar-SA' : 'en-US')}</p>
              </div>
            </div>

            <div className={`${SI_PRINT_FOOTER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                {getResource('buttonClose', 'Close')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const element = document.querySelector('.print-trial-balance-container') as HTMLElement
                  if (element) {
                    const opt = {
                      margin: 10,
                      filename: `Trial_Balance_${new Date().toISOString().split('T')[0]}_${language === 'ar' ? 'AR' : 'EN'}.pdf`,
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
