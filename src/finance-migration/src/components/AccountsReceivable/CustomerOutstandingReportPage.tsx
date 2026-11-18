/**
 * File: src/components/AccountsReceivable/CustomerOutstandingReportPage.tsx
 * Purpose: Display outstanding/unpaid invoices for selected customers with smart search
 * 
 * Features:
 * - Smart customer search (by name, code, ID)
 * - Date range filtering
 * - Invoice details with outstanding balance
 * - Export to Excel and PDF
 * - Print preview with professional formatting
 */

import DateInput from '@/components/common/DateInput'
import React, { useState, useEffect, useMemo } from 'react'
import { Search, Download, Calendar, Printer, X, ChevronDown, Lock, Wallet } from 'lucide-react'
import {
  SI_PAGE,
  SI_PAGE_TITLE,
  SI_PAGE_DESC,
  SI_ICON,
  SI_FILTER_WRAP,
  SI_LABEL_BLOCK,
  SI_FIELD,
  SI_TOOLBAR_SELECT,
  SI_COMBO_TRIGGER,
  SI_COMBO_PANEL,
  SI_BTN_EXPORT,
  SI_BTN_CANCEL,
  SI_BTN_SEARCH,
  SI_TABLE_WRAP,
  SI_TABLE,
  SI_TABLE_HEAD,
  SI_TH,
  SI_TH_RIGHT,
  SI_TR,
  SI_TD,
  SI_TOTAL_ROW,
  SI_ERROR_BANNER,
} from '../../styles/salesInvoiceUiStyles'
import * as XLSX from 'xlsx'
import html2pdf from 'html2pdf.js'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogAction }
 from '../ui/alert-dialog'
import { useLocalizationStore } from '../../stores/localizationStore'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { getCustomerJournalEntries, type CustomerJournalEntry } from '../../services/financeApi'
import { getCustomers, type Customer } from '../../services/customerApi'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { toast } from 'sonner'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'

import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'
import { formatDateDDMMYYYY, parseDateToIso } from '@/utils/dateFormat'
dayjs.extend(customParseFormat)

/** Customer Ledger — menu_id must match menus (registry: ar-customer-ledger). Verify: SELECT menu_id FROM menus WHERE menu_id = 905; */
const CUSTOMER_LEDGER_MENU_ID = 905

/**
 * normalizeDate - Format API dates with a four-digit year.
 */
const normalizeDate = (value?: string | null) => {
  if (!value) return ''
  return formatDateDDMMYYYY(value) || value.slice(0, 10)
}

/**
 * formatDateForDisplay - Convert API dates to dd-mm-yyyy.
 */
const formatDateForDisplay = (dateStr?: string): string => {
  return dateStr ? formatDateDDMMYYYY(dateStr) || dateStr : 'N/A'
}

/**
 * CustomerOutstandingReportPage - Displays unpaid invoices for selected customer
 */
export default function CustomerOutstandingReportPage() {
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  const { accounts, fetchAccounts } = useChartOfAccountsStore()
  const { organization, language, user } = useAuth()
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } = useGlobalSearchTarget('ar-customer-ledger')
  const scopeType = user?.scope_type || 'organization'

  // Get org_id from logged-in user's organization
  const orgId = organization?.id?.toString() || ''

  // Database resources state
  const [resources, setResources] = useState<Record<string, string>>({})

  // Helper function to get resource value with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Load resources from database
  useEffect(() => {
    const loadResources = async () => {
      if (!organization) return
      try {
        const resourcesArray = await getResourcesAsArray(orgId, language || 'en', CUSTOMER_LEDGER_MENU_ID)
        if (resourcesArray && Array.isArray(resourcesArray)) {
          const resourceMap: Record<string, string> = {}
          resourcesArray.forEach((item: any) => {
            resourceMap[item.resource_key] = item.resource_value
          })
          setResources(resourceMap)
        }
      } catch (err) {
        console.error('[CustomerOutstandingReportPage] Error loading resources:', err)
      }
    }
    loadResources()
  }, [organization, language, orgId])

  // State management
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [customersLoadedForBusinessUnitId, setCustomersLoadedForBusinessUnitId] = useState('')
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('')
  const [selectedCustomerName, setSelectedCustomerName] = useState<string>('Select Customer')
  const [selectedCustomerCode, setSelectedCustomerCode] = useState<string>('')
  const [searchCustomerInput, setSearchCustomerInput] = useState<string>('')
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false)
  const [customer_HighlightedIndex, setCustomerHighlightedIndex] = useState<number>(0)
  const [invoices, setInvoices] = useState<CustomerJournalEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [baseCurrency, setBaseCurrency] = useState<string>('AED')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
  const { fiscalDateRange } = useFiscalYear()

  // Default date range to selected fiscal year (matches credit-limit checks on sales orders).
  useEffect(() => {
    if (!fiscalDateRange?.dateFrom || !fiscalDateRange?.dateTo) return
    setDateFrom((prev) => prev || fiscalDateRange.dateFrom)
    setDateTo((prev) => prev || fiscalDateRange.dateTo)
  }, [fiscalDateRange?.dateFrom, fiscalDateRange?.dateTo])
  const [alert, setAlert] = useState<{ isOpen: boolean; title: string; message: string }>({
    isOpen: false,
    title: '',
    message: ''
  })

  /**
   * formatBalance - Format balance amount with parentheses for negative values
   */
  const formatBalance = (balance: number | undefined | null): string => {
    // Handle undefined or null values
    if (balance === undefined || balance === null) {
      return '0.00'
    }
    
    const numBalance = Number(balance)
    if (isNaN(numBalance)) {
      return '0.00'
    }
    
    if (numBalance < 0) {
      const absBalance = Math.abs(numBalance).toLocaleString(undefined, { 
        minimumFractionDigits: decimalPlaces, 
        maximumFractionDigits: decimalPlaces 
      })
      return `(${absBalance})`
    }
    return numBalance.toLocaleString(undefined, { 
      minimumFractionDigits: decimalPlaces, 
      maximumFractionDigits: decimalPlaces 
    })
  }

  /**
   * Filter customers based on search input
   * Search across customer code, name, and ID
   */
  const filteredCustomers = useMemo(() => {
    if (!searchCustomerInput.trim()) return customers
    
    const searchTerm = searchCustomerInput.toLowerCase().trim()
    return customers.filter((cust) => {
      const code = (cust.code || '').toLowerCase()
      const name = (cust.name || '').toLowerCase()
      const id = (cust.id || '').toString()
      return code.includes(searchTerm) || name.includes(searchTerm) || id.includes(searchTerm)
    })
  }, [customers, searchCustomerInput])

  /**
   * Filter accounts based on selected business unit
   */
  const filteredAccounts = useMemo(() => {
    if (!selectedBusinessUnitId || !accounts) return []
    return accounts.filter((a: any) => a.businessUnitId === selectedBusinessUnitId)
  }, [accounts, selectedBusinessUnitId])

  /**
   * Close dropdowns when clicking outside
   */
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (showCustomerDropdown && !target.closest('[data-customer-dropdown]')) {
        setShowCustomerDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showCustomerDropdown])

  /**
   * Handle keyboard navigation for customer dropdown
   */
  useEffect(() => {
    if (!showCustomerDropdown) return

    const handleKeyDown = (event: KeyboardEvent) => {
      const options = filteredCustomers.map((cust) => ({ 
        id: cust.id, 
        name: cust.name,
        code: cust.code
      }))
      const maxIndex = options.length - 1

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          setCustomerHighlightedIndex((prev) => (prev < maxIndex ? prev + 1 : prev))
          break

        case 'ArrowUp':
          event.preventDefault()
          setCustomerHighlightedIndex((prev) => (prev > 0 ? prev - 1 : prev))
          break

        case 'Enter':
          event.preventDefault()
          if (options[customer_HighlightedIndex]) {
            const selectedOption = options[customer_HighlightedIndex]
            setSelectedCustomerId(String(selectedOption.id || ''))
            setSelectedCustomerName(selectedOption.name || '')
            setSelectedCustomerCode(selectedOption.code || '')
            setShowCustomerDropdown(false)
            setSearchCustomerInput('')
          }
          break

        case 'Escape':
          event.preventDefault()
          setShowCustomerDropdown(false)
          break

        default:
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [showCustomerDropdown, customer_HighlightedIndex, filteredCustomers])

  /**
   * Reset highlighted index when search input changes
   */
  useEffect(() => {
    setCustomerHighlightedIndex(0)
  }, [searchCustomerInput])

  /**
   * Scroll highlighted item into view when keyboard navigating
   */
  useEffect(() => {
    if (!showCustomerDropdown) return

    const highlightedElement = document.querySelector('[data-customer-dropdown] [data-highlighted="true"]')
    if (highlightedElement) {
      highlightedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [customer_HighlightedIndex, showCustomerDropdown])

  /**
   * Load business units using the shared user-scoped loader (same pattern as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        setLoadingBusinessUnits(true)
        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)
        if (scopeType === 'businessUnit' || scopeType === 'branch') {
          setSelectedBusinessUnitId(buData[0]?.id ? String(buData[0].id) : '')
        } else {
          setSelectedBusinessUnitId((prev) =>
            buData.some((bu) => String(bu.id) === prev)
              ? prev
              : (buData[0]?.id ? String(buData[0].id) : '')
          )
        }
        console.log('[CustomerOutstandingReportPage] Business units loaded:', buData.length)
      } catch (err) {
        console.error('[CustomerOutstandingReportPage] Error fetching business units:', err)
        setBusinessUnits([])
        toast.error('Failed to load business units')
      } finally {
        setLoadingBusinessUnits(false)
      }
    }

    fetchBusinessUnits()
  }, [scopeType])

  /**
   * Load customers when Business Unit is selected
   */
  useEffect(() => {
    const fetchCustomers = async () => {
      if (!selectedBusinessUnitId) {
        setCustomers([])
        setCustomersLoadedForBusinessUnitId('')
        return
      }

      try {
        setIsLoadingCustomers(true)
        setCustomersLoadedForBusinessUnitId('')
        console.log('[CustomerOutstandingReportPage] 📤 Loading customers for businessUnitId:', selectedBusinessUnitId)
        const customerData = await getCustomers(selectedBusinessUnitId, false)
        console.log('[CustomerOutstandingReportPage] ✅ Loaded', customerData?.length || 0, 'customers')
        setCustomers(customerData || [])
        setCustomersLoadedForBusinessUnitId(selectedBusinessUnitId)
      } catch (err) {
        console.error('[CustomerOutstandingReportPage] ❌ Failed to load customers:', err)
        setCustomers([])
        setCustomersLoadedForBusinessUnitId(selectedBusinessUnitId)
      } finally {
        setIsLoadingCustomers(false)
      }
    }

    fetchCustomers()
  }, [selectedBusinessUnitId, orgId])

  useEffect(() => {
    if (!globalSearchTarget || loadingBusinessUnits) return

    const targetBusinessUnit = businessUnits.find(
      (businessUnit) => String(businessUnit.id) === globalSearchTarget.businessUnitId,
    )
    if (!targetBusinessUnit) {
      clearGlobalSearchTarget()
      return
    }

    const targetBusinessUnitId = String(targetBusinessUnit.id)
    if (selectedBusinessUnitId !== targetBusinessUnitId) {
      setSelectedBusinessUnitId(targetBusinessUnitId)
      return
    }
    if (isLoadingCustomers || customersLoadedForBusinessUnitId !== targetBusinessUnitId) return

    const customer = customers.find((item) => String(item.id) === String(globalSearchTarget.recordId))
    if (customer) {
      setSelectedCustomerId(String(customer.id || ''))
      setSelectedCustomerName(customer.name || '')
      setSelectedCustomerCode(customer.code || '')
      setSearchCustomerInput('')
      setShowCustomerDropdown(false)
    }
    clearGlobalSearchTarget()
  }, [globalSearchTarget, loadingBusinessUnits, businessUnits, selectedBusinessUnitId, isLoadingCustomers, customersLoadedForBusinessUnitId, customers, clearGlobalSearchTarget])

  /**
   * Load accounts when Business Unit is selected
   */
  useEffect(() => {
    if (selectedBusinessUnitId) {
      console.log('[CustomerOutstandingReportPage] 📤 Loading accounts for BU:', selectedBusinessUnitId)
      fetchAccounts(selectedBusinessUnitId)
    }
  }, [selectedBusinessUnitId, fetchAccounts])

  /**
   * Load base currency and logo from organization settings
   */
  useEffect(() => {
    let mounted = true
    async function loadOrgSettings() {
      try {
        if (!orgId) {
          if (mounted) setBaseCurrency('AED')
          return
        }
        const settings = await getOrgSettings(orgId)
        if (mounted && settings?.baseCurrency) {
          setBaseCurrency(settings.baseCurrency)
        } else if (mounted) {
          setBaseCurrency('AED')
        }
        
        const settingsWithLogo = settings as any
        if (mounted && settingsWithLogo?.logoUrl) {
          console.log('[CustomerOutstandingReportPage] ✓ Logo found in org settings:', settingsWithLogo.logoUrl)
          const timestamp = Date.now()
          const random = Math.random()
          const logoUrlWithCacheBust = `${settingsWithLogo.logoUrl}?v=${timestamp}&r=${random}`
          setLogoUrl(logoUrlWithCacheBust)
        } else {
          console.log('[CustomerOutstandingReportPage] ✗ No logo found in org settings')
          setLogoUrl(null)
        }
      } catch (err) {
        if (mounted) {
          console.error('[CustomerOutstandingReportPage] Error loading org settings:', err)
          setBaseCurrency('AED')
          setLogoUrl(null)
        }
      }
    }
    loadOrgSettings()
    return () => {
      mounted = false
    }
  }, [orgId])

  useEffect(() => {
  const loadOrganizationSettings = async () => {
    try {
      if (!organization?.id) return

      const settings = await getOrgSettings(organization.id.toString())

      if (settings?.dateFormat) {
        setDateFormat('DD-MM-YYYY')
      }
    } catch (err) {
      console.error('Failed loading org settings', err)
    }
  }

  loadOrganizationSettings()
}, [organization])

  // const formatDate = (dateValue: any) => {
  //       if (!dateValue) return ''
  //       return dayjs(dateValue).format(dateFormat)
  //     }
  const formatDate = (dateValue: any) => {
  if (!dateValue) return ''
  const isoDate = parseDateToIso(dateValue)
  return isoDate ? dayjs(isoDate).format(dateFormat) : formatDateDDMMYYYY(dateValue)
}

  const handleToggleDatePicker = () => {
    if (!showDatePicker && fiscalDateRange) {
      setDateFrom(fiscalDateRange.dateFrom || '')
      setDateTo(fiscalDateRange.dateTo || '')
    }
    setShowDatePicker((s) => !s)
  }

  /**
   * Load customer journal entries when customer selection changes
   */
  useEffect(() => {
    const fetchInvoices = async () => {
      try {
        if (!orgId || !selectedCustomerId) {
          setInvoices([])
          return
        }

        setLoading(true)
        setError(null)

        console.log('[CustomerOutstandingReportPage] 📤 Fetching journal entries for customer:', selectedCustomerId)
        const data = await getCustomerJournalEntries(
          orgId,
          selectedCustomerId,
          selectedBusinessUnitId,
          dateFrom,
          dateTo
        )

        setInvoices(data)
        console.log('[CustomerOutstandingReportPage] ✅ Journal entries loaded:', data.length)
      } catch (err) {
        console.error('[CustomerOutstandingReportPage] ❌ Error fetching journal entries:', err)
        setError(getResource('errorFailedLoadJournalEntries', 'Failed to load customer journal entries'))
        setInvoices([])
      } finally {
        setLoading(false)
      }
    }

    if (selectedCustomerId && orgId) {
      fetchInvoices()
    }
  }, [orgId, selectedCustomerId, selectedBusinessUnitId, dateFrom, dateTo])

  /**
   * Calculate totals from journal entries
   */
  const totals = useMemo(() => {
    const invoiceAmount = invoices.reduce((sum, entry) => sum + (Number(entry.debit) || 0), 0)
    const paidAmount = invoices.reduce((sum, entry) => sum + (Number(entry.credit) || 0), 0)
    return {
      invoiceAmount,
      paidAmount,
      outstandingAmount: invoiceAmount - paidAmount
    }
  }, [invoices])

  /**
   * Handle export to Excel
   */
  const handleExport = () => {
    if (!selectedCustomerId) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('validation.customerRequired', 'Please select a customer.')
      })
      return
    }
    if (invoices.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('warningExportNoData', 'No data to export. Please select a customer and load data.')
      })
      return
    }

    try {
      const voucherNoHeader = getResource('tableHeaderVoucherNo', 'Voucher No')
      const dateHeader = getResource('tableHeaderDate', 'Date')
      const descriptionHeader = getResource('tableHeaderDescription', 'Description')
      const debitHeader = getResource('tableHeaderDebit', 'Debit')
      const creditHeader = getResource('tableHeaderCredit', 'Credit')
      const balanceHeader = getResource('tableHeaderBalance', 'Balance')
      const currencyHeader = getResource('exportLabelCurrency', 'Currency')
      const totalLabel = getResource('tableRowLabelTotal', 'TOTAL')

      const exportData = invoices.map((entry) => ({
        [voucherNoHeader]: entry.voucher_no || entry.reference || '',
        [dateHeader]: formatDate(entry.date),
        [descriptionHeader]: entry.description || '',
        [debitHeader]: (entry.debit && Number(entry.debit) !== 0) ? formatBalance(entry.debit) : '',
        [creditHeader]: (entry.credit && Number(entry.credit) !== 0) ? formatBalance(entry.credit) : '',
        [balanceHeader]: formatBalance(entry.balance),
        [currencyHeader]: baseCurrency
      }))

      const worksheet = XLSX.utils.json_to_sheet(exportData)
      
      worksheet['!cols'] = [
        { wch: 15 }, // Voucher No
        { wch: 12 }, // Date
        { wch: 25 }, // Description
        { wch: 14 }, // Debit
        { wch: 14 }, // Credit
        { wch: 14 }, // Balance
        { wch: 10 }  // Currency
      ]

      // Add summary row
      const summaryRow = {
        [voucherNoHeader]: '',
        [dateHeader]: totalLabel,
        [descriptionHeader]: '',
        [debitHeader]: formatBalance(totals.invoiceAmount),
        [creditHeader]: formatBalance(totals.paidAmount),
        [balanceHeader]: formatBalance(totals.outstandingAmount),
        [currencyHeader]: baseCurrency
      }

      XLSX.utils.sheet_add_aoa(worksheet, [[]], { origin: -1 })
      XLSX.utils.sheet_add_json(worksheet, [summaryRow], { origin: -1, skipHeader: true })

      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, getResource('exportSheetName', 'Customer Ledger'))

      // Add report info sheet
      const filterData = [
        [getResource('exportInfoSheetName', 'Report Info')],
        [getResource('exportLabelExportDate', 'Export Date'), new Date().toLocaleString()],
        [getResource('exportLabelCustomer', 'Customer'), selectedCustomerName],
        [getResource('exportLabelDateFrom', 'Date From'), dateFrom || getResource('exportDefaultValue', 'Any')],
        [getResource('exportLabelDateTo', 'Date To'), dateTo || getResource('exportDefaultValue', 'Any')],
        [getResource('exportLabelTotalRecords', 'Total Records'), invoices.length],
        [getResource('exportLabelGeneratedOn', 'Generated on'), new Date().toLocaleString()]
      ]
      const filterSheet = XLSX.utils.aoa_to_sheet(filterData)
      filterSheet['!cols'] = [{ wch: 25 }, { wch: 40 }]
      XLSX.utils.book_append_sheet(workbook, filterSheet, getResource('exportInfoSheetName', 'Report Info'))

      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `CustomerOutstanding_${selectedCustomerCode}_${timestamp}.xlsx`

      XLSX.writeFile(workbook, filename)
      console.log('[CustomerOutstandingReportPage] Export successful:', filename)
    } catch (error) {
      console.error('[CustomerOutstandingReportPage] Error exporting data:', error)
      setAlert({
        isOpen: true,
        title: getResource('alertTitleError', 'Error'),
        message: getResource('errorExportFailed', 'Error exporting data. Please try again.')
      })
    }
  }

  /**
   * Handle print functionality
   */
  const handlePrint = () => {
    if (!selectedCustomerId) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('validation.customerRequired', 'Please select a customer.')
      })
      return
    }
    if (invoices.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('warningPrintNoData', 'No data to print. Please select a customer with outstanding invoices.')
      })
      return
    }
    setShowPrintPreview(true)
  }

  /** PDF from print preview HTML — supports Arabic labels (jsPDF Helvetica cannot). */
  const handlePdfExport = () => {
    if (!selectedCustomerId) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('validation.customerRequired', 'Please select a customer.')
      })
      return
    }
    if (invoices.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('warningPdfExportNoData', 'No data to export. Please select a customer with data to export.')
      })
      return
    }

    const element = document.querySelector('.print-customer-container') as HTMLElement
    if (!element) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('warningPrintNoData', 'No data to print. Please select a customer with outstanding invoices.')
      })
      return
    }

    try {
      const timestamp = new Date().toISOString().split('T')[0]
      const opt = {
        margin: 10,
        filename: `CustomerLedger_${selectedCustomerCode || 'Report'}_${timestamp}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const }
      }
      html2pdf().set(opt).from(element).save()
    } catch (error) {
      console.error('[CustomerOutstandingReportPage] Error generating PDF:', error)
      setAlert({
        isOpen: true,
        title: getResource('alertTitleError', 'Error'),
        message: getResource('errorPdfGenerationFailed', 'Error generating PDF. Please try again.')
      })
    }
  }

  if (!orgId) {
    return (
      <div className={SI_PAGE}>
        <div className={SI_ERROR_BANNER}>
          {getResource('errorOrgNotAvailable', 'Error: Organization information not available.')}
        </div>
      </div>
    )
  }

  return (
    <div className={SI_PAGE}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Wallet className={`${SI_ICON} flex-shrink-0`} />
          <div className="min-w-0">
            <div className={SI_PAGE_TITLE}>{getResource('pageTitle', 'Customer Ledger')}</div>
            <div className={SI_PAGE_DESC}>
              {getResource('pageDescription', 'Transaction history and outstanding balances by customer.')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="relative">
          <button
            type="button"
            className={`${SI_BTN_CANCEL} flex items-center whitespace-nowrap`}
            onClick={handleToggleDatePicker}
          >
            <Calendar size={14} className="mr-2" />
            {dateFrom || dateTo ? `${dateFrom} to ${dateTo}` : getResource('dateRangeButtonText', 'Select Date Range')}
          </button>

          {showDatePicker && (
            <div className="absolute top-full right-0 mt-2 bg-white border border-slate-200 rounded-lg shadow-lg p-4 z-50 w-80">
              <div className="flex justify-between items-center mb-4">
                <h4 className="font-semibold text-slate-800 text-sm">{getResource('dateRangeLabelText', 'Select Date Range')}</h4>
                <button type="button" onClick={() => setShowDatePicker(false)} className="p-2 rounded hover:bg-slate-100">
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className={SI_LABEL_BLOCK}>{getResource('dateRangeFromLabel', 'From Date')}</label>
                  <DateInput
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className={SI_FIELD}
                    min={fiscalDateRange?.dateFrom || undefined}
                    max={dateTo || fiscalDateRange?.dateTo || undefined}
                  />
                </div>
                <div>
                  <label className={SI_LABEL_BLOCK}>{getResource('dateRangeToLabel', 'To Date')}</label>
                  <DateInput
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className={SI_FIELD}
                    min={dateFrom || fiscalDateRange?.dateFrom || undefined}
                    max={fiscalDateRange?.dateTo || undefined}
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    className={`${SI_BTN_SEARCH} flex-1 justify-center`}
                    onClick={() => setShowDatePicker(false)}
                  >
                    {getResource('dateRangeApplyButton', 'Apply')}
                  </button>
                  <button
                    type="button"
                    className={`${SI_BTN_CANCEL} flex-1 justify-center`}
                    onClick={() => {
                      setDateFrom('')
                      setDateTo('')
                      setShowDatePicker(false)
                    }}
                  >
                    {getResource('dateRangeClearButton', 'Clear')}
                  </button>
                </div>
              </div>
            </div>
          )}
          </div>

          <button type="button" className={`${SI_BTN_CANCEL} flex items-center gap-2 whitespace-nowrap`} onClick={handleExport}>
            <Download size={14} /> {getResource('exportButtonLabel', 'Export')}
          </button>
          <button type="button" className={`${SI_BTN_CANCEL} flex items-center whitespace-nowrap`} onClick={handlePrint}>
            <Printer size={14} className="mr-2" /> {getResource('printButtonLabel', 'Print')}
          </button>
        </div>
      </div>

      {error && <div className={SI_ERROR_BANNER}>{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-1 space-y-4">
          <div className={SI_FILTER_WRAP}>
            <label className={SI_LABEL_BLOCK}>{getResource('filterBusinessUnit', 'Business Unit')}</label>
            <div className="relative">
              <select
                className={SI_TOOLBAR_SELECT + ' w-full'}
                value={selectedBusinessUnitId}
                disabled={scopeType === 'businessUnit' || scopeType === 'branch'}
                onChange={(e) => {
                  setSelectedBusinessUnitId(e.target.value)
                  setSelectedCustomerId('')
                  setSelectedCustomerName(getResource('customerDefaultLabel', 'Select Customer'))
                  setSelectedCustomerCode('')
                  setSearchCustomerInput('')
                }}
              >
                <option value="">{getResource('businessUnitPlaceholder', '-- Select Business Unit --')}</option>
                {businessUnits.map((bu) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.name}
                  </option>
                ))}
              </select>
              {(scopeType === 'businessUnit' || scopeType === 'branch') && (
                <Lock className="absolute right-2 top-2 w-4 h-4 text-yellow-500 pointer-events-none" />
              )}
            </div>
          </div>

          <div className={SI_FILTER_WRAP} data-customer-dropdown>
            <label className={SI_LABEL_BLOCK}>{getResource('filterCustomerSelection', 'Customer Selection')}</label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowCustomerDropdown(!showCustomerDropdown)}
                disabled={!selectedBusinessUnitId}
                className={SI_COMBO_TRIGGER + ' disabled:opacity-50 disabled:cursor-not-allowed'}
              >
                <span className="truncate">{selectedCustomerName}</span>
                <ChevronDown size={14} className={`text-slate-400 flex-shrink-0 ${showCustomerDropdown ? 'rotate-180' : ''}`} />
              </button>

              {showCustomerDropdown && selectedBusinessUnitId && (
                <div className={`${SI_COMBO_PANEL} max-h-72`}>
                  <div className="p-2 border-b border-slate-200 flex-shrink-0">
                    <div className="relative">
                      <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        placeholder={getResource('customerSearchPlaceholder', 'Search by code, name, or ID...')}
                        className="w-full border rounded pl-8 pr-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        value={searchCustomerInput}
                        onChange={(e) => setSearchCustomerInput(e.target.value)}
                        autoFocus
                      />
                    </div>
                  </div>
                  <div className="overflow-y-auto flex-1">
                    {isLoadingCustomers ? (
                      <div className="px-3 py-4 text-center text-sm text-slate-500">
                        {getResource('customerLoadingText', 'Loading customers...')}
                      </div>
                    ) : filteredCustomers.length > 0 ? (
                      filteredCustomers.map((cust, idx) => (
                        <button
                          key={cust.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomerId(String(cust.id || ''))
                            setSelectedCustomerName(cust.name || '')
                            setSelectedCustomerCode(cust.code || '')
                            setShowCustomerDropdown(false)
                            setSearchCustomerInput('')
                          }}
                          className={`w-full text-left px-3 py-2 border-b border-slate-100 last:border-b-0 text-sm transition-colors ${
                            customer_HighlightedIndex === idx
                              ? 'bg-sky-100 text-sky-800'
                              : selectedCustomerId === String(cust.id)
                                ? 'bg-sky-50 font-semibold text-sky-700'
                                : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="font-medium">{cust.code}</div>
                          <div className="text-xs text-slate-500">{cust.name}</div>
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-4 text-center text-sm text-slate-500">
                        {getResource('customerNotFoundText', 'No customers found')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-blue-900 text-white p-4 rounded-xl shadow-lg">
            <p className="text-xs font-medium text-slate-300 uppercase tracking-wider">{getResource('summaryCardTitle', 'Outstanding Balance')}</p>
            <p className="text-2xl font-bold mt-1">
              {formatBalance(totals.outstandingAmount)} {baseCurrency}
            </p>
            <p className="text-[10px] text-slate-400 mt-2">
              {invoices.length} {invoices.length !== 1 ? getResource('invoiceCountPlural', 'invoices outstanding') : getResource('invoiceCountSingular', 'invoice outstanding')}
            </p>
          </div>
        </div>

        <div className={`lg:col-span-3 ${SI_TABLE_WRAP} flex flex-col`}>
          {loading ? (
            <div className="px-4 py-6 text-center text-slate-500">
              {getResource('loadingCustomerInvoices', 'Loading customer invoices...')}
            </div>
          ) : (
            <div className="overflow-auto max-h-[600px]">
              <table className={SI_TABLE}>
                <thead className={SI_TABLE_HEAD}>
                  <tr>
                    <th className={SI_TH}>{getResource('tableHeaderVoucherNo', 'Voucher No')}</th>
                    <th className={`${SI_TH} text-center`}>{getResource('tableHeaderDate', 'Date')}</th>
                    <th className={SI_TH}>{getResource('tableHeaderDescription', 'Description')}</th>
                    <th className={SI_TH_RIGHT}>{getResource('tableHeaderDebit', 'Debit')}</th>
                    <th className={SI_TH_RIGHT}>{getResource('tableHeaderCredit', 'Credit')}</th>
                    <th className={SI_TH_RIGHT}>{getResource('tableHeaderBalance', 'Balance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length > 0 ? (
                    invoices.map((entry) => {
                      const isOpeningBalance =
                        entry.voucher_no === getResource('tableOpeningBalance', '--- OPENING BALANCE ---')

                      return (
                        <tr
                          key={entry.id}
                          className={
                            isOpeningBalance
                              ? 'border-t bg-amber-50 font-semibold hover:bg-amber-100'
                              : SI_TR
                          }
                        >
                          <td className={`${SI_TD} ${isOpeningBalance ? 'text-amber-900' : 'font-medium'}`}>
                            {entry.voucher_no || entry.reference || '-'}
                          </td>
                          <td className={`${SI_TD} text-center text-sm ${isOpeningBalance ? 'text-amber-900' : ''}`}>
                            {isOpeningBalance ? '-' : formatDate(entry.date)}
                          </td>
                          <td className={`${SI_TD} text-sm ${isOpeningBalance ? 'text-amber-900' : ''}`}>
                            {entry.description || '-'}
                          </td>
                          <td className={`${SI_TD} text-right font-mono`}>
                            {entry.debit && Number(entry.debit) !== 0 ? formatBalance(entry.debit) : '-'}
                          </td>
                          <td className={`${SI_TD} text-right font-mono`}>
                            {entry.credit && Number(entry.credit) !== 0 ? formatBalance(entry.credit) : '-'}
                          </td>
                          <td
                            className={`${SI_TD} text-right font-mono font-medium ${
                              isOpeningBalance ? 'text-amber-900' : 'text-sky-600'
                            }`}
                          >
                            {formatBalance(entry.balance)}
                          </td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                        {!selectedCustomerId
                          ? getResource('tableEmptyMessageSelectCustomer', 'Please select a customer to view journal entries')
                          : getResource('tableEmptyMessageNoEntries', 'No journal entries found for this customer')}
                      </td>
                    </tr>
                  )}
                  {invoices.length > 0 && (
                    <tr className={SI_TOTAL_ROW}>
                      <td className={SI_TD} />
                      <td className={SI_TD} />
                      <td className={`${SI_TD} text-right`}>{getResource('tableRowLabelTotal', 'TOTAL')}</td>
                      <td className={`${SI_TD} text-right font-mono`}>{formatBalance(totals.invoiceAmount)}</td>
                      <td className={`${SI_TD} text-right font-mono`}>{formatBalance(totals.paidAmount)}</td>
                      <td className={`${SI_TD} text-right font-mono text-sky-600`}>
                        {formatBalance(totals.outstandingAmount)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Print Preview Modal */}
      {showPrintPreview && (
        <div className="fixed inset-0 z-[99999] bg-black/75 flex items-start justify-center overflow-y-auto p-4">
          <div className="relative bg-white w-full max-w-4xl rounded-lg shadow-lg border my-8 flex flex-col max-h-[95vh]">
            <div className="bg-slate-50 border-b p-4 flex items-center justify-between flex-shrink-0 sticky top-0 z-10">
              <h3 className="text-lg font-semibold text-slate-800">
                {getResource('printPreviewTitle', 'Print Customer Ledger Report Preview')}
              </h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPrintPreview(false)} className={SI_BTN_CANCEL}>
                  {getResource('printPreviewCloseButton', 'Close')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const element = document.querySelector('.print-customer-container') as HTMLElement
                    if (element) {
                      const opt = {
                        margin: 10,
                        filename: `CustomerOutstanding_${selectedCustomerCode}_${new Date().toISOString().split('T')[0]}.pdf`,
                        image: { type: 'jpeg' as const, quality: 0.98 },
                        html2canvas: { scale: 2 },
                        jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const }
                      }
                      html2pdf().set(opt).from(element).save()
                    }
                  }}
                  className={SI_BTN_EXPORT}
                >
                  {getResource('printPreviewDownloadPdfButton', 'Download PDF')}
                </button>
              </div>
            </div>

            <div className="w-full bg-white p-8 overflow-y-auto flex-1 print-customer-container">
              <div className="mb-8 pb-6">
                <div className="flex justify-between items-start mb-6 pb-6 border-b-2 border-slate-300">
                  <div className="flex-1 flex justify-start">
                    <div className="logo-section">
                      {logoUrl ? (
                        <img 
                          src={logoUrl} 
                          alt="Company Logo" 
                          className="customer-logo-img"
                          style={{ maxHeight: '80px', width: 'auto' }}
                          onError={(e) => {
                            console.error('[CustomerOutstandingReportPage] Logo failed to load')
                            e.currentTarget.style.display = 'none'
                          }}
                          onLoad={() => {
                            console.log('[CustomerOutstandingReportPage] ✓ Logo successfully loaded')
                          }}
                        />
                      ) : (
                        <div style={{ width: 150, height: 80 }}></div>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex-1 text-center">
                    <h1 className="text-2xl font-bold text-slate-900 mb-1">{getResource('reportMainTitle', 'CUSTOMER LEDGER')}</h1>
                    <p className="text-slate-500 text-xs uppercase tracking-widest">{getResource('reportSubtitle', 'TRANSACTION REPORT')}</p>
                  </div>
                  
                  <div className="flex-1 flex justify-end">
                    <div className="logo-section">
                      {logoUrl ? (
                        <img 
                          src={logoUrl} 
                          alt="Company Logo" 
                          className="customer-logo-img"
                          style={{ maxHeight: '80px', width: 'auto' }}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none'
                          }}
                        />
                      ) : (
                        <div style={{ width: 150, height: 80 }}></div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2 text-sm">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelCustomer', 'Customer:')}</span>
                      <span className="text-slate-600">{selectedCustomerName} ({selectedCustomerCode})</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelCurrency', 'Currency:')}</span>
                      <span className="text-slate-600 font-mono">{baseCurrency}</span>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelGenerated', 'Generated:')}</span>
                      <span className="text-slate-600">{new Date().toLocaleString()}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelDateRange', 'Date Range:')}</span>
                      <span className="text-slate-600">{formatDateForDisplay(dateFrom)} to {formatDateForDisplay(dateTo)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-blue-600 text-white">
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('tableHeaderVoucherNo', 'Voucher No')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-center font-semibold">{getResource('tableHeaderDate', 'Date')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('tableHeaderDescription', 'Description')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('tableHeaderDebit', 'Debit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('tableHeaderCredit', 'Credit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('tableHeaderBalance', 'Balance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((entry, idx) => {
                    const isOpeningBalance = entry.voucher_no === getResource('tableOpeningBalance', '--- OPENING BALANCE ---')
                    
                    return (
                      <tr 
                        key={entry.id} 
                        className={isOpeningBalance 
                          ? 'bg-amber-100 font-bold border-b-2 border-amber-400'
                          : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}
                      >
                        <td className={`border border-slate-300 px-3 py-2 font-mono ${isOpeningBalance ? 'text-amber-900 font-bold' : 'text-slate-700'}`}>
                          {entry.voucher_no || entry.reference || '-'}
                        </td>
                        <td className={`border border-slate-300 px-3 py-2 text-center ${isOpeningBalance ? 'text-amber-900 font-bold' : 'text-slate-700'}`}>
                          {isOpeningBalance ? '-' : formatDate(entry.date)}
                        </td>
                        <td className={`border border-slate-300 px-3 py-2 ${isOpeningBalance ? 'text-amber-900 font-bold' : 'text-slate-700'}`}>
                          {entry.description || '-'}
                        </td>
                        <td className={`border border-slate-300 px-3 py-2 text-right font-mono ${isOpeningBalance ? 'text-amber-900 font-bold' : 'text-slate-700'}`}>
                          {(entry.debit && Number(entry.debit) !== 0) ? formatBalance(entry.debit) : '-'}
                        </td>
                        <td className={`border border-slate-300 px-3 py-2 text-right font-mono ${isOpeningBalance ? 'text-amber-900 font-bold' : 'text-slate-700'}`}>
                          {(entry.credit && Number(entry.credit) !== 0) ? formatBalance(entry.credit) : '-'}
                        </td>
                        <td className={`border border-slate-300 px-3 py-2 text-right font-mono font-bold ${isOpeningBalance ? 'text-amber-900 text-base' : 'text-slate-900'}`}>
                          {formatBalance(entry.balance)}
                        </td>
                      </tr>
                    )
                  })}
                  <tr className="bg-slate-200 font-bold">
                    <td colSpan={3} className="border border-slate-300 px-3 py-2 text-right">{getResource('tableRowLabelTotal', 'TOTAL')}</td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      {formatBalance(totals.invoiceAmount)}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono">
                      {formatBalance(totals.paidAmount)}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-right font-mono text-slate-900">
                      {formatBalance(totals.outstandingAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-6 pt-4 border-t text-center text-xs text-slate-500">
                <p>{getResource('reportFooterText', 'This is a computer-generated report. Page printed from Customer Ledger Report on')} {new Date().toLocaleString()}</p>
              </div>
            </div>

            <div className="bg-slate-50 border-t p-4 flex items-center justify-end gap-2 flex-shrink-0">
              <button type="button" onClick={() => setShowPrintPreview(false)} className={SI_BTN_CANCEL}>
                {getResource('printPreviewClosePreviewButton', 'Close Preview')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert Dialog */}
      <AlertDialog open={alert.isOpen}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogDescription className="text-slate-600">
            <div className="font-semibold text-slate-900 mb-2">{alert.title}</div>
            {alert.message}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => setAlert({ isOpen: false, title: '', message: '' })}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
