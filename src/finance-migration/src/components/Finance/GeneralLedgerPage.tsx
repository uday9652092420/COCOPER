/**
 * File: src/components/Finance/GeneralLedgerPage.tsx
 * Purpose: Detailed transaction history and running balances for all accounts.
 */

import DateInput from '@/components/common/DateInput'
import React, { useState, useEffect, useMemo, useRef } from 'react'
import { Search, Download, Printer, X, ChevronDown, ChevronRight } from 'lucide-react'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import html2pdf from 'html2pdf.js'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '../ui/table'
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
} from '../ui/alert-dialog'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { useLocalizationStore } from '../../stores/localizationStore'
import {
  getAllGeneralLedger,
  getGeneralLedger,
  type GeneralLedgerEntry,
  type GeneralLedgerResponse,
} from '../../services/generalLedgerApi'
import { type BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import {
  resolveActiveFiscalYearBoundsForBusinessUnit,
  resolveDefaultFiscalDateRangeForBusinessUnit,
  type FiscalYearBounds,
} from '../../utils/fiscalYearDateFilter'
import {
  SI_PAGE,
  SI_BTN_CANCEL,
  SI_BTN_EXPORT,
  SI_ERROR_BANNER,
  SI_PRINT_OVERLAY,
  SI_PRINT_PANEL_LG,
  SI_PRINT_HEADER,
  SI_PRINT_TITLE,
  SI_PRINT_FOOTER,
} from '../../styles/salesInvoiceUiStyles'
import { REPORT_FIELD_CLASS } from '../Reports/ReportPageHeader'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'

/** Rows per request — must match backend default when paginating */
const GENERAL_LEDGER_PAGE_SIZE = 100

/**
 * normalizeDate - Format API dates with a four-digit year.
 */
const normalizeDate = (value?: string | null) => {
  if (!value) return ''
  return formatDateDDMMYYYY(value) || value.slice(0, 10)
}

/**
 * GeneralLedgerPage - Displays chronologically ordered transactions for selected accounts.
 */
export default function GeneralLedgerPage() {
  const { accounts, fetchAccounts } = useChartOfAccountsStore()
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  const { organization, language, user } = useAuth()
  const { fiscalYears, selectedFiscalYear, fiscalDateRange } = useFiscalYear()

  // Get org_id from logged-in user's organization
  const orgId = organization?.id?.toString() || ''
  const scopeType = user?.scope_type || 'organization'

  // Helper function to get resource value with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Database Resources State
  const [resources, setResources] = useState<Record<string, string>>({})

  // State management
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [selectedAccountId, setSelectedAccountId] = useState<string>('all')
  const [postingStatus, setPostingStatus] = useState<'all' | 'posted' | 'not-posted'>('posted')
  const [selectedAccountName, setSelectedAccountName] = useState<string>('All Accounts')
  const [searchAccountInput, setSearchAccountInput] = useState<string>('')
  const [showAccountDropdown, setShowAccountDropdown] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0)
  const [ledgerEntries, setLedgerEntries] = useState<GeneralLedgerEntry[]>([])
  const [glPeriodTotalDebit, setGlPeriodTotalDebit] = useState(0)
  const [glPeriodTotalCredit, setGlPeriodTotalCredit] = useState(0)
  /** Σ(debit − credit) for all lines matching filters (from API; not limited to first page). */
  const [glPeriodNetChange, setGlPeriodNetChange] = useState<number | undefined>(undefined)
  const [glTotalCount, setGlTotalCount] = useState(0)
  /** Pagination offset for the GL table (API `offset`). Resets when filters change. */
  const [glPageOffset, setGlPageOffset] = useState(0)
  const [loading, setLoading] = useState(false)
  const [preparingReport, setPreparingReport] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [baseCurrency, setBaseCurrency] = useState<string>('INR')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [preparedReport, setPreparedReport] = useState<GeneralLedgerResponse | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null) // Logo from org settings
  const [refreshKey, setRefreshKey] = useState(0) // Force re-render key for logo

  const glFilterKey = useMemo(
    () => [orgId, selectedBusinessUnitId, selectedAccountId, postingStatus, dateFrom || '', dateTo || ''].join('|'),
    [orgId, selectedBusinessUnitId, selectedAccountId, postingStatus, dateFrom, dateTo]
  )
  const prevGlFilterKeyRef = useRef(glFilterKey)
  const glTableScrollRef = useRef<HTMLDivElement | null>(null)

  // Alert Dialog State
  const [alertDialog, setAlertDialog] = useState<{
    isOpen: boolean
    title: string
    message: string
    onConfirm?: () => void
    onCancel?: () => void
    confirmText?: string
    cancelText?: string
  }>({
    isOpen: false,
    title: '',
    message: '',
  })

  /**
   * formatBalance - Format balance amount with parentheses for negative values
   * Uses decimal places from localization settings
   * Negative balances display as (amount), positive balances display as amount
   */
  const formatBalance = (balance: number): string => {
    if (balance < 0) {
      const absBalance = Math.abs(balance).toLocaleString(undefined, { 
        minimumFractionDigits: decimalPlaces, 
        maximumFractionDigits: decimalPlaces 
      })
      return `(${absBalance})`
    }
    return balance.toLocaleString(undefined, { 
      minimumFractionDigits: decimalPlaces, 
      maximumFractionDigits: decimalPlaces 
    })
  }

  /**
   * formatDateForDisplay - Convert YYYY-MM-DD to DD-MM-YY format for display
   * Used for displaying dateFrom and dateTo in reports
   */
  const formatDateForDisplay = (dateStr?: string): string => {
    return dateStr ? formatDateDDMMYYYY(dateStr) || dateStr : 'N/A'
  }

  /**
   * Filter accounts based on selected business unit
   */
  const filteredAccounts = useMemo(() => {
    if (!selectedBusinessUnitId || !accounts) return []
    return accounts.filter((a: any) => a.businessUnitId === selectedBusinessUnitId)
  }, [accounts, selectedBusinessUnitId])

  /**
   * Further filter accounts based on search input
   * Search across account code and account name
   */
  const filteredAccountsWithSearch = useMemo(() => {
    if (!searchAccountInput.trim()) return filteredAccounts
    
    const searchTerm = searchAccountInput.toLowerCase().trim()
    return filteredAccounts.filter((acc: any) => {
      const code = (acc.code || '').toLowerCase()
      const name = (acc.name || '').toLowerCase()
      return code.includes(searchTerm) || name.includes(searchTerm)
    })
  }, [filteredAccounts, searchAccountInput])

  /**
   * Close dropdown when clicking outside
   */
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (showAccountDropdown && !target.closest('[data-account-dropdown]')) {
        setShowAccountDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showAccountDropdown])

  /**
   * Handle keyboard navigation for account dropdown
   * Arrow Up/Down: Navigate through options
   * Enter: Select highlighted option
   * Escape: Close dropdown
   */
  useEffect(() => {
    if (!showAccountDropdown) return

    const handleKeyDown = (event: KeyboardEvent) => {
      const options = [
        { id: 'all', name: `${getResource('optionAllAccounts', 'All Accounts')} (${filteredAccountsWithSearch.length})` },
        ...filteredAccountsWithSearch.map((acc: any) => ({ id: acc.id, name: `${acc.code} - ${acc.name}` }))
      ]
      const maxIndex = options.length - 1

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          setHighlightedIndex((prev) => (prev < maxIndex ? prev + 1 : prev))
          break

        case 'ArrowUp':
          event.preventDefault()
          setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : prev))
          break

        case 'Enter':
          event.preventDefault()
          if (options[highlightedIndex]) {
            const selectedOption = options[highlightedIndex]
            setSelectedAccountId(selectedOption.id)
            if (selectedOption.id === 'all') {
              setSelectedAccountName(`${getResource('optionAllAccounts', 'All Accounts')} (${filteredAccountsWithSearch.length})`)
            } else {
              const account = filteredAccountsWithSearch.find((acc: any) => acc.id === selectedOption.id)
              if (account) {
                setSelectedAccountName(`${account.code} - ${account.name}`)
              }
            }
            setShowAccountDropdown(false)
            setSearchAccountInput('')
          }
          break

        case 'Escape':
          event.preventDefault()
          setShowAccountDropdown(false)
          break

        default:
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [showAccountDropdown, highlightedIndex, filteredAccountsWithSearch])

  /**
   * Reset highlighted index when search input changes
   */
  useEffect(() => {
    setHighlightedIndex(0)
  }, [searchAccountInput])

  /**
   * Scroll highlighted item into view when keyboard navigating
   */
  useEffect(() => {
    if (!showAccountDropdown) return

    // Find the highlighted option element and scroll it into view
    const highlightedElement = document.querySelector('[data-account-dropdown] [data-highlighted="true"]')
    if (highlightedElement) {
      highlightedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [highlightedIndex, showAccountDropdown])

  /**
   * Load translations from database
   */
  const loadResources = async () => {
    if (!organization) return
    try {
      const resourceOrgId = organization.id?.toString()
      const menuId = 12408 // General Ledger menu ID
      
      if (!resourceOrgId) {
        console.warn('[GeneralLedgerPage] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(resourceOrgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
      console.log('[GeneralLedgerPage] Resources loaded:', Object.keys(resourcesMap).length, 'keys')
    } catch (err) {
      console.error('[GeneralLedgerPage] Error loading resources:', err)
    }
  }

  // Load resources when organization or language changes
  useEffect(() => {
    loadResources()
  }, [language, organization])

  /**
   * Load business units using the shared user-scoped loader (same pattern as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        setLoadingBusinessUnits(true)

        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)
        console.log('[GeneralLedgerPage] Business units loaded:', buData.length)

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
        console.error('[GeneralLedgerPage] Error fetching business units:', err)
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
      } finally {
        setLoadingBusinessUnits(false)
      }
    }

    void fetchBusinessUnits()
  }, [scopeType])

  const selectedBuFiscalBounds = useMemo((): FiscalYearBounds | null => {
    if (!selectedBusinessUnitId) return null
    return resolveActiveFiscalYearBoundsForBusinessUnit(
      fiscalYears,
      selectedBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
  }, [fiscalYears, selectedBusinessUnitId, selectedFiscalYear])

  useEffect(() => {
    if (!selectedBusinessUnitId) {
      setDateFrom('')
      setDateTo('')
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
   * Load base currency and logo from organization settings
   * Logo follows Invoice.jsx pattern - fetched from org settings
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
        if (mounted && settings) {
          setBaseCurrency('INR')
        } else if (mounted) {
          setBaseCurrency('INR')
        }
        
        // Fetch logo from org settings (similar to Invoice.jsx reports_logo)
        // Logo URL is returned from organization master, accessed via settings
        const settingsWithLogo = settings as any
        if (mounted && settingsWithLogo?.logoUrl) {
          console.log('[GeneralLedgerPage] ✓ Logo found in org settings:', settingsWithLogo.logoUrl)
          // Add cache-busting parameters to ensure latest logo is always fetched
          const timestamp = Date.now()
          const random = Math.random()
          const logoUrlWithCacheBust = `${settingsWithLogo.logoUrl}?v=${timestamp}&r=${random}`
          setLogoUrl(logoUrlWithCacheBust)
        } else {
          console.log('[GeneralLedgerPage] ✗ No logo found in org settings')
          setLogoUrl(null) // No logo available
        }
      } catch (err) {
        if (mounted) {
          console.error('[GeneralLedgerPage] Error loading org settings:', err)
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
      console.log('[GeneralLedgerPage] Fetching accounts for BU:', selectedBusinessUnitId)
      fetchAccounts(selectedBusinessUnitId)
    }
  }, [selectedBusinessUnitId, fetchAccounts])

  /**
   * Load GL data when filters or page offset changes.
   * When filters change while on a later page, offset is reset first (next run fetches page 1).
   */
  useEffect(() => {
    const fetchGLData = async () => {
      try {
        if (!orgId) {
          setError(getResource('errorOrganizationNotFound', 'Organization not found'))
          return
        }

        if (prevGlFilterKeyRef.current !== glFilterKey) {
          prevGlFilterKeyRef.current = glFilterKey
          if (glPageOffset !== 0) {
            setGlPageOffset(0)
            return
          }
        }

        setLoading(true)
        setError(null)
        setGlPeriodTotalDebit(0)
        setGlPeriodTotalCredit(0)
        setGlPeriodNetChange(undefined)

        const filters: {
          businessUnitId?: string
          accountId?: string
          dateFrom?: string
          dateTo?: string
          postingStatus: 'all' | 'posted' | 'not-posted'
          limit: number
          offset: number
        } = {
          postingStatus,
          limit: GENERAL_LEDGER_PAGE_SIZE,
          offset: glPageOffset,
        }

        if (selectedBusinessUnitId) {
          filters.businessUnitId = selectedBusinessUnitId
        }
        if (selectedAccountId !== 'all') {
          filters.accountId = selectedAccountId
        }
        if (dateFrom) {
          filters.dateFrom = dateFrom
        }
        if (dateTo) {
          filters.dateTo = dateTo
        }

        const response = await getGeneralLedger(orgId, filters)
        if (!response.success) {
          setError(getResource('errorFailedLoadData', 'Failed to load general ledger data'))
          setLedgerEntries([])
          setGlTotalCount(0)
          setGlPeriodTotalDebit(0)
          setGlPeriodTotalCredit(0)
          setGlPeriodNetChange(undefined)
          return
        }
        setLedgerEntries(response.data ?? [])
        setGlTotalCount(response.total ?? 0)
        setGlPeriodTotalDebit(response.period_total_debit ?? 0)
        setGlPeriodTotalCredit(response.period_total_credit ?? 0)
        if (typeof response.period_net_change === 'number') {
          setGlPeriodNetChange(response.period_net_change)
        } else {
          setGlPeriodNetChange(undefined)
        }
        console.log(
          '[GeneralLedgerPage] GL data loaded:',
          response.data?.length ?? 0,
          'entries, total lines:',
          response.total,
          'period_net_change:',
          response.period_net_change
        )
      } catch (err) {
        console.error('[GeneralLedgerPage] Error fetching GL data:', err)
        setError(getResource('errorFailedLoadData', 'Failed to load general ledger data'))
        setLedgerEntries([])
        setGlTotalCount(0)
        setGlPeriodTotalDebit(0)
        setGlPeriodTotalCredit(0)
        setGlPeriodNetChange(undefined)
      } finally {
        setLoading(false)
      }
    }

    if (selectedBusinessUnitId) {
      fetchGLData()
    }
  }, [orgId, selectedBusinessUnitId, selectedAccountId, postingStatus, dateFrom, dateTo, glFilterKey, glPageOffset])

  useEffect(() => {
    glTableScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [glPageOffset])

  /**
   * Calculate net change
   */
  const netChange = useMemo(() => {
    if (typeof glPeriodNetChange === 'number' && !Number.isNaN(glPeriodNetChange)) {
      return glPeriodNetChange
    }
    return ledgerEntries.reduce((sum, entry) => sum + (entry.debit - entry.credit), 0)
  }, [glPeriodNetChange, ledgerEntries])

  /**
   * Handle export to Excel with applied filters
   */
  const handleExport = async () => {
    if (!selectedBusinessUnitId) {
      setAlertDialog({
        isOpen: true,
        title: getResource('validationNoDataExport', 'No data to export'),
        message: getResource('validationNoDataExport', 'No data to export. Please select filters and load data first.'),
        confirmText: getResource('buttonOK', 'OK'),
        onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
      })
      return
    }
    setPreparingReport(true)
    try {
      const report = await getAllGeneralLedger(orgId, {
        businessUnitId: selectedBusinessUnitId || undefined,
        accountId: selectedAccountId !== 'all' ? selectedAccountId : undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        postingStatus,
      })
      if (report.data.length === 0) {
        setAlertDialog({
          isOpen: true,
          title: getResource('validationNoDataExport', 'No data to export'),
          message: getResource('validationNoDataExport', 'No data to export. Please select filters and load data first.'),
          confirmText: getResource('buttonOK', 'OK'),
          onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
        })
        return
      }

      // Prepare data for export with formatted values
      const exportData = report.data.map((entry) => ({
        [getResource('exportColumnDate', 'Date')]: normalizeDate(entry.date),
        [getResource('headerTransactionNo', 'Transaction No.')]: entry.transaction_no || entry.voucher_no || '',
        [getResource('exportColumnCode', 'Account Code')]: entry.account_code,
        [getResource('exportColumnName', 'Account Name')]: entry.account_name,
        [getResource('exportColumnDescription', 'Description')]: entry.description || '',
        [getResource('exportColumnDebit', 'Debit')]: entry.debit !== 0 ? formatBalance(entry.debit) : '',
        [getResource('exportColumnCredit', 'Credit')]: entry.credit !== 0 ? formatBalance(entry.credit) : '',
        [getResource('exportColumnBalance', 'Balance')]: formatBalance(entry.balance),
        [getResource('exportColumnCurrency', 'Currency')]: baseCurrency
      }))

      // Create worksheet from JSON data
      const worksheet = XLSX.utils.json_to_sheet(exportData)
      
      // Set column widths for better readability
      worksheet['!cols'] = [
        { wch: 12 }, // Date
        { wch: 16 }, // Transaction No.
        { wch: 15 }, // Account Code
        { wch: 30 }, // Account Name
        { wch: 25 }, // Description
        { wch: 14 }, // Debit
        { wch: 14 }, // Credit
        { wch: 14 }, // Balance
        { wch: 10 }  // Currency
      ]

      // Add summary row
      const summaryRow: any = {};
      summaryRow[getResource('exportColumnDate', 'Date')] = '';
      summaryRow[getResource('headerTransactionNo', 'Transaction No.')] = '';
      summaryRow[getResource('exportColumnCode', 'Account Code')] = '';
      summaryRow[getResource('exportColumnName', 'Account Name')] = getResource('printTotal', 'TOTAL');
      summaryRow[getResource('exportColumnDescription', 'Description')] = '';
      summaryRow[getResource('exportColumnDebit', 'Debit')] = formatBalance(report.period_total_debit ?? 0);
      summaryRow[getResource('exportColumnCredit', 'Credit')] = formatBalance(report.period_total_credit ?? 0);
      summaryRow[getResource('exportColumnBalance', 'Balance')] = formatBalance(report.period_net_change ?? 0);
      summaryRow[getResource('exportColumnCurrency', 'Currency')] = baseCurrency;

      //empty row before TOTAL
      XLSX.utils.sheet_add_aoa(worksheet, [[]], { origin: -1 })

      // Append summary
      XLSX.utils.sheet_add_json(worksheet, [summaryRow], { origin: -1, skipHeader: true })

      // Create workbook and add worksheet
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, getResource('exportSheetName', 'General Ledger'))

      // Add metadata sheet with filters applied
      const filterData = [
        [getResource('exportReportTitle', 'General Ledger Export Report')],
        [getResource('exportDate', 'Export Date'), new Date().toLocaleString()],
        [getResource('filterBusinessUnit', 'Business Unit'), selectedBusinessUnitId ? businessUnits.find(bu => bu.id === selectedBusinessUnitId)?.name || 'All' : 'All'],
        [getResource('filterAccountFilter', 'Account Filter'), selectedAccountName],
        [getResource('exportDateFrom', 'Date From'), dateFrom || 'Any'],
        [getResource('exportDateTo', 'Date To'), dateTo || 'Any'],
        [getResource('exportTotalRecords', 'Total Records'), report.total],
        [getResource('exportGeneratedOn', 'Generated on'), new Date().toLocaleString()]
      ]
      const filterSheet = XLSX.utils.aoa_to_sheet(filterData)
      filterSheet['!cols'] = [{ wch: 25 }, { wch: 40 }]
      XLSX.utils.book_append_sheet(workbook, filterSheet, getResource('exportInfoSheetName', 'Report Info'))

      // Generate filename with timestamp
      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `GeneralLedger_${timestamp}.xlsx`

      // Download the file
      XLSX.writeFile(workbook, filename)
      console.log('[GeneralLedgerPage] Export successful:', filename)
    } catch (error) {
      console.error('[GeneralLedgerPage] Error exporting data:', error)
      setAlertDialog({
        isOpen: true,
        title: getResource('errorExport', 'Export Error'),
        message: getResource('errorExport', 'Error exporting data. Please try again.'),
        confirmText: getResource('buttonOK', 'OK'),
        onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
      })
    } finally {
      setPreparingReport(false)
    }
  }

  /**
   * Handle print functionality - Show print preview modal
   */
  const handlePrint = async () => {
    if (!selectedBusinessUnitId) {
      setAlertDialog({
        isOpen: true,
        title: getResource('validationNoDataPrint', 'No data to print'),
        message: getResource('validationNoDataPrint', 'No data to print. Please select filters and load data first.'),
        confirmText: getResource('buttonOK', 'OK'),
        onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
      })
      return
    }
    setPreparingReport(true)
    try {
      const report = await getAllGeneralLedger(orgId, {
        businessUnitId: selectedBusinessUnitId || undefined,
        accountId: selectedAccountId !== 'all' ? selectedAccountId : undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        postingStatus,
      })
      if (report.data.length === 0) {
        setAlertDialog({
          isOpen: true,
          title: getResource('validationNoDataPrint', 'No data to print'),
          message: getResource('validationNoDataPrint', 'No data to print. Please select filters and load data first.'),
          confirmText: getResource('buttonOK', 'OK'),
          onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
        })
        return
      }
      setPreparedReport(report)
      setShowPrintPreview(true)
    } catch (error) {
      console.error('[GeneralLedgerPage] Error preparing print report:', error)
      setAlertDialog({
        isOpen: true,
        title: getResource('errorPdf', 'PDF Generation Error'),
        message: getResource('errorPdf', 'Error generating PDF. Please try again.'),
        confirmText: getResource('buttonOK', 'OK'),
        onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
      })
    } finally {
      setPreparingReport(false)
    }
  }

  /**
   * Handle PDF export with professional formatting, logo, and header
   * Follows Invoice.jsx pattern for logo handling
   */
  const handlePdfExport = () => {
          const reportDateStr = new Date().toLocaleString()

    // Logo URL from org settings (fetched like Invoice.jsx reports_logo)
    const pdfLogoUrl = logoUrl
    if (ledgerEntries.length === 0) {
      setAlertDialog({
        isOpen: true,
        title: getResource('validationNoDataExport', 'No data to export'),
        message: getResource('validationNoDataExport', 'No data to export. Please select filters and load data first.'),
        confirmText: getResource('buttonOK', 'OK'),
        onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
      })
      return
    }

    try {
      const doc = new jsPDF('l', 'mm', 'a4') // 'l' = landscape, 'mm' = unit, 'a4' = page size
      const pageWidth = doc.internal.pageSize.getWidth()
      const pageHeight = doc.internal.pageSize.getHeight()
      const margin = 10
      //let yPosition = margin
      let yPosition = 30

      // 1. Add Company Header/Logo Placeholder
      const buName = selectedBusinessUnitId 
        ? businessUnits.find(bu => bu.id === selectedBusinessUnitId)?.name || 'Business Unit'
        : 'Business Unit'

        

// Title
doc.text('GENERAL LEDGER REPORT', margin, yPosition)
yPosition += 6

// Metadata
doc.text(`Generated: ${reportDateStr}`, margin, yPosition)
yPosition += 4

doc.text(`Date Range: ${dateFrom || 'Any'} to ${dateTo || 'Any'}`, margin, yPosition)
yPosition += 4

doc.text(`Total Records: ${ledgerEntries.length}`, margin, yPosition)
yPosition += 6
      // Company Logo Placeholder (replace with actual logo URL if available)
      // doc.setFontSize(14)
      // doc.setTextColor(25, 118, 210) // Professional blue color
      // //doc.addImage(logoBase64, 'PNG', pageWidth - 50, 8, 40, 15)
      // doc.text('MaiPro ERP', margin, yPosition)
      // yPosition += 6

      // // Company details
      // doc.setFontSize(9)
      // doc.setTextColor(100, 100, 100)
      // doc.text(`Business Unit: ${buName}`, margin, yPosition)
      // yPosition += 4
      // doc.text(`Account Filter: ${selectedAccountName}`, margin, yPosition)
      // yPosition += 4

      // // Add horizontal line
      // doc.setDrawColor(200, 200, 200)
      // doc.line(margin, yPosition, pageWidth - margin, yPosition)
      // yPosition += 4

      // 2. Report Title
      doc.setFontSize(12)
      doc.setTextColor(0, 0, 0)
      doc.text('GENERAL LEDGER REPORT', margin, yPosition)
      yPosition += 5

      // 3. Report Metadata
      doc.setFontSize(8)
      doc.setTextColor(100, 100, 100)
      // const reportDateStr = new Date().toLocaleString()
      doc.text(`Report Generated: ${reportDateStr}`, margin, yPosition)
      yPosition += 3
      doc.text(`Date Range: ${formatDateForDisplay(dateFrom)} to ${formatDateForDisplay(dateTo)}`, margin, yPosition)
      yPosition += 3
      doc.text(`Total Records: ${ledgerEntries.length}`, margin, yPosition)
      yPosition += 5

      // 4. Prepare table data
      const tableData = ledgerEntries.map((entry) => [
        normalizeDate(entry.date),
        entry.transaction_no || entry.voucher_no || '',
        entry.account_code,
        entry.account_name,
        entry.description || '-',
        entry.debit > 0 ? entry.debit.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }) : (entry.debit < 0 ? formatBalance(entry.debit) : '-'),
        entry.credit > 0 ? entry.credit.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }) : (entry.credit < 0 ? formatBalance(entry.credit) : '-'),
        formatBalance(entry.balance)
      ])

      // Add totals row
      const totalDebit = ledgerEntries.reduce((sum, e) => sum + e.debit, 0)
      const totalCredit = ledgerEntries.reduce((sum, e) => sum + e.credit, 0)
      tableData.push([
        '',
        '',
        '',
        'TOTAL',
        '',
        formatBalance(totalDebit),
        formatBalance(totalCredit),
        formatBalance(netChange)
      ])

      // 5. Add table using autoTable
      autoTable(doc, {
        head: [['Date', 'Transaction No.', 'Account Code', 'Account Name', 'Description', 'Debit', 'Credit', 'Balance']],
        body: tableData,
        startY: yPosition,
        //startY: 30,
        theme: 'grid',
        margin: { left: margin, right: margin },
        styles: {
          fontSize: 8,
          cellPadding: 2,
          textColor: [0, 0, 0],
          lineColor: [200, 200, 200]
        },
        headStyles: {
          fillColor: [25, 118, 210],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center'
        },
        bodyStyles: {
          textColor: [50, 50, 50]
        },
        alternateRowStyles: {
          fillColor: [245, 245, 245]
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 15 },
          1: { halign: 'center', cellWidth: 18 },
          2: { halign: 'left', cellWidth: 40 },
          3: { halign: 'left', cellWidth: 40 },
          4: { halign: 'right', cellWidth: 20 },
          5: { halign: 'right', cellWidth: 20 },
          6: { halign: 'right', cellWidth: 20 }
        },

        didParseCell: (data) => {
  if (data.row.index === tableData.length - 1) {
    data.cell.styles.fontStyle = 'bold'
  }
},
  //       didDrawPage: (data: any) => {

  // const pageWidth = doc.internal.pageSize.getWidth()

  // // Header (repeat on every page)
  // doc.setFontSize(14)
  // doc.setTextColor(25, 118, 210)
  // doc.text('MaiPro ERP', 10, 10)

  // doc.setFontSize(9)
  // doc.setTextColor(100)
  // doc.text(`Business Unit: ${buName}`, 10, 16)
  // doc.text(`Account: ${selectedAccountName}`, 10, 20)

  // // Line
  // doc.setDrawColor(200)
  // doc.line(10, 24, pageWidth - 10, 24)
  
  //         // Footer
  //         const pageCount = doc.internal.pages.length
  //         const currentPage = data.pageNumber
  //         const footerY = pageHeight - 7
  //         const footerText = `Page ${currentPage} of ${pageCount}`
  //         doc.setFontSize(8)
  //         doc.setTextColor(150, 150, 150)
  //         doc.text(footerText, margin, footerY)
  //       }
  didDrawPage: (data) => {
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()

  // HEADER (repeat on every page) with logo reference from org settings
  doc.setFontSize(14)
  doc.setTextColor(25, 118, 210)
  
  // Display fallback text if logo is not available (jsPDF doesn't support external URLs easily)
  // The logo is properly displayed in HTML-to-PDF print preview via html2pdf
  doc.text(pdfLogoUrl ? 'Company Logo' : 'MaiPro ERP', 10, 10)
  
  // TODO: If logoUrl is available, could convert to base64 for PDF embedding
  // For now, the professional logo display is available in print preview (HTML2PDF)

  doc.setFontSize(9)
  doc.setTextColor(100)
  doc.text(`Business Unit: ${buName}`, 10, 16)
  doc.text(`Account: ${selectedAccountName}`, 10, 20)

  // Line
  //doc.setDrawColor(200)
  doc.line(10, 24, pageWidth - 10, 24)

  // ✅ FOOTER
  const totalPages = doc.getNumberOfPages()
  doc.setFontSize(8)
  doc.setTextColor(150)

  const pageNumber = doc.getNumberOfPages()
  doc.text(
    `Page ${data.pageNumber} of ${totalPages}`,
    pageWidth - 40,
    pageHeight - 5
  )
}
      })

      // 6. Save the PDF
      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `GeneralLedger_${timestamp}.pdf`
      doc.save(filename)
      console.log('[GeneralLedgerPage] PDF export successful:', filename)
    } catch (error) {
      console.error('[GeneralLedgerPage] Error generating PDF:', error)
      setAlertDialog({
        isOpen: true,
        title: getResource('errorPdf', 'PDF Generation Error'),
        message: getResource('errorPdf', 'Error generating PDF. Please try again.'),
        confirmText: getResource('buttonOK', 'OK'),
        onConfirm: () => setAlertDialog({ isOpen: false, title: '', message: '' })
      })
    }
  }

  if (!orgId) {
    return (
      <div className={SI_PAGE}>
        <div className={SI_ERROR_BANNER}>
          <p>{getResource('errorOrganizationNotFound', 'Error: Organization information not available.')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className={`${SI_PAGE} font-[var(--aq-font-sans)] text-[var(--aq-color-text)]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <nav className="flex items-center gap-[7px] text-[11px] leading-[16.5px] aq-muted" aria-label="Breadcrumb">
        <span>{getResource('breadcrumbWorkspace', 'Workspace')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span>{getResource('breadcrumbFinance', 'Finance')}</span>
        <ChevronRight size={12} aria-hidden="true" />
        <span className="text-[var(--aq-color-text)]" aria-current="page">{getResource('pageTitle', 'General Ledger')}</span>
      </nav>

      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div className="min-w-0">
          <h1 className="aq-heading text-2xl">{getResource('pageTitle', 'General Ledger')}</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">{getResource('pageDescription', 'Complete transaction history and audit trail.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={preparingReport} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]" onClick={handlePrint}>
            <Printer size={15} strokeWidth={1.65} aria-hidden="true" /> {getResource('buttonPrint', 'Print')}
          </button>
          <button type="button" disabled={preparingReport} className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]" onClick={handleExport}>
            <Download size={15} strokeWidth={1.65} aria-hidden="true" /> {getResource('buttonExport', 'Export')}
          </button>
        </div>
      </div>

      <div className="aq-surface overflow-hidden">
        <div className="grid grid-cols-1 gap-3 border-b border-[var(--aq-color-border)] p-4 sm:grid-cols-2 xl:grid-cols-5">
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('filterBusinessUnit', 'Business Unit')}</label>
            <select
              className={REPORT_FIELD_CLASS + ' disabled:!cursor-not-allowed disabled:!opacity-60'}
              value={selectedBusinessUnitId}
              disabled={loadingBusinessUnits || scopeType === 'organization' || scopeType === 'branch'}
              onChange={(e) => {
                setSelectedBusinessUnitId(e.target.value)
                setSelectedAccountId('all')
                setSearchAccountInput('')
              }}
            >
              <option value="">{getResource('placeholderBusinessUnit', '-- Select Business Unit --')}</option>
              {businessUnits.map((bu) => <option key={bu.id} value={bu.id}>{bu.name}</option>)}
            </select>
          </div>

          <div className="relative min-w-0" data-account-dropdown>
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('filterAccountFilter', 'Account')}</label>
            <button
              type="button"
              onClick={() => setShowAccountDropdown(!showAccountDropdown)}
              disabled={!selectedBusinessUnitId}
              aria-expanded={showAccountDropdown}
              aria-haspopup="listbox"
              className={`${REPORT_FIELD_CLASS} flex items-center justify-between text-start disabled:!cursor-not-allowed disabled:!opacity-60`}
            >
              <span className="min-w-0 truncate">{selectedAccountName}</span>
              <ChevronDown size={14} className={`shrink-0 text-[var(--aq-color-muted)] transition-transform ${showAccountDropdown ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {showAccountDropdown && selectedBusinessUnitId && (
              <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] shadow-[var(--aq-shadow-popover)]">
                <div className="border-b border-[var(--aq-color-border)] p-2">
                  <div className="relative">
                    <Search size={14} className={`pointer-events-none absolute ${language === 'ar' ? 'right-[10px]' : 'left-[10px]'} top-1/2 -translate-y-1/2 text-[var(--aq-color-muted)]`} aria-hidden="true" />
                    <input
                      type="text"
                      placeholder={getResource('placeholderAccountSearch', 'Search by code or name...')}
                      className={REPORT_FIELD_CLASS}
                      style={{ paddingInlineStart: '2.25rem', paddingInlineEnd: '10px' }}
                      value={searchAccountInput}
                      onChange={(e) => setSearchAccountInput(e.target.value)}
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-[300px] overflow-y-auto" role="listbox">
                  <div
                    role="option"
                    aria-selected={selectedAccountId === 'all'}
                    onClick={() => {
                      setSelectedAccountId('all')
                      setSelectedAccountName(`${getResource('optionAllAccounts', 'All Accounts')} (${filteredAccountsWithSearch.length})`)
                      setShowAccountDropdown(false)
                    }}
                    data-highlighted={highlightedIndex === 0 ? 'true' : 'false'}
                    className={`cursor-pointer border-b border-[var(--aq-color-border)] px-3 py-2 text-[13px] leading-[19.5px] ${highlightedIndex === 0 ? 'bg-[var(--aq-color-primary-soft)] text-[var(--aq-color-primary)]' : 'text-[var(--aq-color-text)] hover:bg-[var(--aq-color-surface-subtle)]'} ${selectedAccountId === 'all' ? 'font-medium' : ''}`}
                  >
                    {getResource('optionAllAccounts', 'All Accounts')} ({filteredAccountsWithSearch.length})
                  </div>
                  {filteredAccountsWithSearch.length > 0 ? (
                    filteredAccountsWithSearch.map((acc: any, idx: number) => (
                      <div
                        key={acc.id}
                        role="option"
                        aria-selected={selectedAccountId === acc.id}
                        onClick={() => {
                          setSelectedAccountId(acc.id)
                          setSelectedAccountName(`${acc.code} - ${acc.name}`)
                          setShowAccountDropdown(false)
                          setSearchAccountInput('')
                        }}
                        data-highlighted={highlightedIndex === idx + 1 ? 'true' : 'false'}
                        className={`cursor-pointer border-b border-[var(--aq-color-border)] px-3 py-2 text-[13px] leading-[19.5px] ${highlightedIndex === idx + 1 ? 'bg-[var(--aq-color-primary-soft)] text-[var(--aq-color-primary)]' : 'text-[var(--aq-color-text)] hover:bg-[var(--aq-color-surface-subtle)]'} ${selectedAccountId === acc.id ? 'font-medium' : ''}`}
                      >
                        <div className="font-medium">{acc.code}</div>
                        <div className="text-xs aq-muted">{acc.name}</div>
                      </div>
                    ))
                  ) : (
                    <div className="px-3 py-4 text-center text-[13px] aq-muted">{getResource('messageNoAccountsFound', 'No accounts found')}</div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('filterPostingStatus', 'Posting Status')}</label>
            <select
              className={REPORT_FIELD_CLASS}
              value={postingStatus}
              onChange={(event) => setPostingStatus(event.target.value as 'all' | 'posted' | 'not-posted')}
            >
              <option value="all">{getResource('optionAllPostingStatuses', 'All')}</option>
              <option value="posted">{getResource('optionPosted', 'Posted')}</option>
              <option value="not-posted">{getResource('optionNotPosted', 'Not Posted')}</option>
            </select>
          </div>

          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('labelFromDate', 'From Date')}</label>
            <DateInput value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} min={selectedBuFiscalBounds?.startDate || undefined} max={dateTo || selectedBuFiscalBounds?.endDate || undefined} className={REPORT_FIELD_CLASS} />
          </div>
          <div className="min-w-0">
            <label className="aq-muted mb-1 block text-xs leading-[18px]">{getResource('labelToDate', 'To Date')}</label>
            <DateInput value={dateTo} onChange={(e) => setDateTo(e.target.value)} min={dateFrom || selectedBuFiscalBounds?.startDate || undefined} max={selectedBuFiscalBounds?.endDate || undefined} className={REPORT_FIELD_CLASS} />
          </div>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-4 py-3">
          <span className="aq-muted text-xs">{getResource('kpiNetChange', 'Net Change')}</span>
          <span className="aq-text-primary text-sm font-semibold tabular-nums">{formatBalance(netChange)} {baseCurrency}</span>
          <span className="aq-muted text-xs">
            {getResource('kpiBasedOnFilters', 'Based on selected filters')}
            {glTotalCount > ledgerEntries.length
              ? ` · ${postingStatus === 'posted'
                ? getResource('kpiNetChangeAllLines', 'Net change includes all posted lines in range; the table is paginated. Balance continues across pages.')
                : getResource('kpiNetChangeAllFilteredLines', 'Net change includes all lines matching the posting-status filter; the table is paginated. Balance continues across pages.')}`
              : ''}
          </span>
        </div>

        {error && <div className="m-4 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] p-3 text-sm text-[var(--aq-color-danger)]">{error}</div>}
        {loading ? (
          <div className="flex items-center justify-center py-12 text-[13px] aq-muted">
            <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-[var(--aq-color-border)] border-t-[var(--aq-color-primary)]" aria-hidden="true" />
            {getResource('messageLoading', 'Loading general ledger data...')}
          </div>
        ) : (
          <>
            <div ref={glTableScrollRef} className="max-h-[600px] overflow-auto">
              <Table className="aq-table min-w-[980px] text-[13px] leading-[19.5px]">
                <TableHeader className="bg-[var(--aq-color-surface-subtle)]">
                  <TableRow>
                    <TableHead className="w-[100px]">{getResource('headerDate', 'Date')}</TableHead>
                    <TableHead>{getResource('headerTransactionNo', 'Transaction No.')}</TableHead>
                    <TableHead>{getResource('headerAccount', 'Account')}</TableHead>
                    <TableHead>{getResource('headerDescription', 'Description')}</TableHead>
                    <TableHead className="text-right">{getResource('headerDebit', 'Debit')}</TableHead>
                    <TableHead className="text-right">{getResource('headerCredit', 'Credit')}</TableHead>
                    <TableHead className="text-right">{getResource('headerBalance', 'Balance')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ledgerEntries.length > 0 ? ledgerEntries.map((entry) => (
                    <TableRow key={entry.id} className="transition-colors hover:bg-[var(--aq-color-primary-soft)]">
                      <TableCell className="font-mono tabular-nums">{normalizeDate(entry.date)}</TableCell>
                      <TableCell className="font-mono">{entry.transaction_no || entry.voucher_no || '-'}</TableCell>
                      <TableCell>{entry.account_code} - {entry.account_name}</TableCell>
                      <TableCell>{entry.description}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {entry.debit > 0 ? entry.debit.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }) : '-'}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {entry.credit > 0 ? entry.credit.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }) : '-'}
                      </TableCell>
                      <TableCell className="text-right font-mono font-medium tabular-nums aq-text-primary">{baseCurrency} {formatBalance(entry.balance)}</TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center aq-muted">
                        {!selectedBusinessUnitId ? getResource('messageSelectBusinessUnit', 'Please select a business unit to view data') : getResource('messageNoTransactions', 'No transactions found for this selection')}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                {glTotalCount > 0 && (
                  <TableFooter>
                    <TableRow className="bg-[var(--aq-color-surface-subtle)]">
                      <TableCell colSpan={4} className="text-right font-semibold">
                        {getResource('footerTotals', 'Totals')}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold tabular-nums">
                        <span className="mb-1 block font-sans text-xs aq-muted">
                          {getResource('footerTotalDebit', 'Total Debit')}
                        </span>
                        {formatBalance(glPeriodTotalDebit)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold tabular-nums">
                        <span className="mb-1 block font-sans text-xs aq-muted">
                          {getResource('footerTotalCredit', 'Total Credit')}
                        </span>
                        {formatBalance(glPeriodTotalCredit)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold tabular-nums aq-text-primary">
                        <span className="mb-1 block font-sans text-xs aq-muted">
                          {getResource('footerTotalBalance', 'Total Balance')}
                        </span>
                        {baseCurrency} {formatBalance(netChange)}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </div>
            {glTotalCount > 0 && (
              <AqPagination
                currentPage={Math.floor(glPageOffset / GENERAL_LEDGER_PAGE_SIZE) + 1}
                pageSize={GENERAL_LEDGER_PAGE_SIZE}
                totalItems={glTotalCount}
                onPageChange={(page) => setGlPageOffset((page - 1) * GENERAL_LEDGER_PAGE_SIZE)}
                onInvalidPage={(message) => setError(message)}
                labels={{
                  showing: getResource('pagination.showing', 'Showing'),
                  of: getResource('pagination.of', 'of'),
                  itemLabel: getResource('footerTransactions', 'transactions'),
                  previous: getResource('buttonPrevious', 'Previous'),
                  next: getResource('buttonNext', 'Next'),
                  page: getResource('pagination.page', 'Page'),
                  goToPage: getResource('pagination.goToPage', 'Go to page'),
                  goToPagePlaceholder: getResource('pagination.goToPagePlaceholder', 'Go to page'),
                  go: getResource('pagination.go', 'Go'),
                  invalidPage: (totalPages) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${totalPages}`),
                }}
              />
            )}
          </>
        )}
      </div>

      {/* Print Preview Modal - Render outside main content */}
      {showPrintPreview && createCrmPortal(
        <div className={`${SI_PRINT_OVERLAY} !bg-[var(--aq-color-overlay)] backdrop-blur-[2px]`} dir={language === 'ar' ? 'rtl' : 'ltr'}>
          <div className={`${SI_PRINT_PANEL_LG} !rounded-[var(--aq-radius-card)] !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-raised)] !shadow-[var(--aq-shadow-popover)] font-[var(--aq-font-sans)]`}>
            <div className={`${SI_PRINT_HEADER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <h3 className="aq-heading text-lg">{getResource('printModalTitle', 'Print General Ledger Preview')}</h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                  {getResource('buttonClose', 'Close')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const element = document.querySelector('.print-ledger-container') as HTMLElement
                    if (element) {
                      const opt = {
                        margin: 10,
                        filename: `GeneralLedger_${new Date().toISOString().split('T')[0]}.pdf`,
                        image: { type: 'jpeg' as const, quality: 0.98 },
                        html2canvas: { scale: 2 },
                        jsPDF: { orientation: 'landscape' as const, unit: 'mm' as const, format: 'a4' as const }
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
            <div className="w-full bg-white p-8 overflow-hidden print-ledger-container">
              {/* Professional Header Section - Matching Invoice Modal Style with Logos on Both Sides */}
              <div className="mb-8 pb-6">
                {/* Top Header with Logos and Title - Invoice Modal Style */}
                <div className="flex justify-between items-start mb-6 pb-6 border-b-2 border-slate-300">
                  {/* Left: Logo (Following Invoice.jsx pattern) */}
                  <div className="flex-1 flex justify-start">
                    <div className="logo-section">
                      {logoUrl ? (
                        <img 
                          src={logoUrl} 
                          alt="Company Logo" 
                          className="gl-logo-img"
                          style={{ maxHeight: '80px', width: 'auto' }}
                          onError={(e) => {
                            console.error('[GeneralLedgerPage] Logo failed to load from:', logoUrl)
                            e.currentTarget.style.display = 'none'
                          }}
                          onLoad={() => {
                            console.log('[GeneralLedgerPage] ✓ Logo successfully loaded from:', logoUrl)
                          }}
                        />
                      ) : (
                        // Empty space placeholder (matching Invoice.jsx pattern)
                        <div style={{ width: 150, height: 80 }}></div>
                      )}
                    </div>
                  </div>
                  
                  {/* Center: Title */}
                  <div className="flex-1 text-center">
                    <h1 className="text-2xl font-bold text-slate-900 mb-1">{getResource('printTitle', 'GENERAL LEDGER')}</h1>
                    <p className="text-slate-500 text-xs uppercase tracking-widest">{getResource('printSubtitle', 'FINANCIAL REPORT')}</p>
                  </div>
                  
                  {/* Right: Logo (Following Invoice.jsx pattern) */}
                  <div className="flex-1 flex justify-end">
                    <div className="logo-section">
                      {logoUrl ? (
                        <img 
                          src={logoUrl} 
                          alt="Company Logo" 
                          className="gl-logo-img"
                          style={{ maxHeight: '80px', width: 'auto' }}
                          onError={(e) => {
                            console.error('[GeneralLedgerPage] Logo failed to load from:', logoUrl)
                            e.currentTarget.style.display = 'none'
                          }}
                          onLoad={() => {
                            console.log('[GeneralLedgerPage] ✓ Logo successfully loaded from:', logoUrl)
                          }}
                        />
                      ) : (
                        // Empty space placeholder (matching Invoice.jsx pattern)
                        <div style={{ width: 150, height: 80 }}></div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Header Information Grid */}
                <div className="grid grid-cols-2 gap-6">
                  {/* Left Column */}
                  <div className="space-y-2 text-sm">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('printBusinessUnit', 'Business Unit:')}:</span>
                      <span className="text-slate-600">{selectedBusinessUnitId ? businessUnits.find(bu => bu.id === selectedBusinessUnitId)?.name || 'All' : 'All'}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('printAccountFilter', 'Account Filter:')}:</span>
                      <span className="text-slate-600">{selectedAccountName}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('printCurrency', 'Currency:')}:</span>
                      <span className="text-slate-600 font-mono">{baseCurrency}</span>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-2 text-sm">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('printGenerated', 'Generated:')}:</span>
                      <span className="text-slate-600">{new Date().toLocaleString()}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('printDateRange', 'Date Range:')}:</span>
                      <span className="text-slate-600">{formatDateForDisplay(dateFrom)} to {formatDateForDisplay(dateTo)}</span>
                    </div>
                    
                  </div>
                </div>
              </div>

              {/* Table */}
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-blue-600 text-white">
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('headerDate', 'Date')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('headerTransactionNo', 'Transaction No.')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('headerAccountCode', 'Account Code')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('headerAccountName', 'Account Name')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('headerDescription', 'Description')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('headerDebit', 'Debit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('headerCredit', 'Credit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('headerBalance', 'Balance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {(preparedReport?.data ?? []).map((entry, idx) => (
                    <tr key={entry.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      <td className="border border-slate-300 px-3 py-2 text-slate-700 font-mono">{normalizeDate(entry.date)}</td>
                      <td className="border border-slate-300 px-3 py-2 text-slate-700 font-mono">{entry.transaction_no || entry.voucher_no || '-'}</td>
                      <td className="border border-slate-300 px-3 py-2 text-slate-700 font-mono">{entry.account_code}</td>
                      <td className="border border-slate-300 px-3 py-2 text-slate-700">{entry.account_name}</td>
                      <td className="border border-slate-300 px-3 py-2 text-slate-600">{entry.description || '-'}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono text-slate-700">
                        {entry.debit !== 0 ? formatBalance(entry.debit) : '-'}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono text-slate-700">
                        {entry.credit !== 0 ? formatBalance(entry.credit) : '-'}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono font-bold text-blue-600">
                        {formatBalance(entry.balance)}
                      </td>
                    </tr>
                  ))}
                  {/* Totals Row */}
                  <tr className="bg-slate-200 font-bold">
                    <td colSpan={5} className="border border-slate-300 px-3 py-2 text-right">{getResource('printTotal', 'TOTAL')}</td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      {formatBalance(preparedReport?.period_total_debit ?? 0)}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      {formatBalance(preparedReport?.period_total_credit ?? 0)}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono text-blue-600">
                      {formatBalance(preparedReport?.period_net_change ?? 0)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Footer */}
              <div className="mt-6 pt-4 border-t text-center text-xs text-slate-500">
                <p>{getResource('printFooter', 'This is a computer-generated report. Page printed from General Ledger on')} {new Date().toLocaleString()}</p>
              </div>
            </div>

            <div className={`${SI_PRINT_FOOTER} !border-[var(--aq-color-border)] !bg-[var(--aq-color-surface-subtle)]`}>
              <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium !leading-[18px]">
                {getResource('buttonClosePreview', 'Close Preview')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const element = document.querySelector('.print-ledger-container') as HTMLElement
                  if (element) {
                    const opt = {
                      margin: 10,
                      filename: `GeneralLedger_${new Date().toISOString().split('T')[0]}.pdf`,
                      image: { type: 'jpeg' as const, quality: 0.98 },
                      html2canvas: { scale: 2 },
                      jsPDF: { orientation: 'landscape' as const, unit: 'mm' as const, format: 'a4' as const }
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

      {/* Alert Dialog - Display errors and validations */}
      <AlertDialog open={alertDialog.isOpen}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{alertDialog.title}</h2>
            <AlertDialogDescription className="text-slate-600">
              {alertDialog.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {alertDialog.onCancel && (
              <AlertDialogCancel onClick={() => {
                alertDialog.onCancel?.()
                setAlertDialog({ isOpen: false, title: '', message: '' })
              }}>
                {alertDialog.cancelText || getResource('buttonCancel', 'Cancel')}
              </AlertDialogCancel>
            )}
            <AlertDialogAction onClick={() => {
              alertDialog.onConfirm?.()
              setAlertDialog({ isOpen: false, title: '', message: '' })
            }} className="aq-button aq-button--primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]">
              {alertDialog.confirmText || getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
