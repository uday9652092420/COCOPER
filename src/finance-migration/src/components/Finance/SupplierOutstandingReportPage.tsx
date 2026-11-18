/**
 * File: src/components/Finance/SupplierOutstandingReportPage.tsx
 * Purpose: Display outstanding/unpaid invoices for selected suppliers with smart search
 * 
 * Features:
 * - Smart supplier search (by name, code, ID)
 * - Date range filtering
 * - Invoice details with outstanding balance
 * - Export to Excel and PDF
 * - Print preview with professional formatting
 */

import DateInput from '@/components/common/DateInput'
import React, { useState, useEffect, useMemo } from 'react'
import { Search, Download, Calendar, Printer, X, ChevronDown, ChevronRight, Lock } from 'lucide-react'
import { SI_PAGE } from '../../styles/salesInvoiceUiStyles'
import { AqPagination } from '../ui/AqPagination'
import { SalesStyleModal } from '../Common/SalesStyleModal'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import html2pdf from 'html2pdf.js'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogAction }
 from '../ui/alert-dialog'
import { useLocalizationStore } from '../../stores/localizationStore'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { getSupplierJournalEntries, type SupplierJournalEntry } from '../../services/financeApi'
import { procurementApi, type Supplier } from '../../services/procurementApi'
import { type BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import dayjs from 'dayjs'
import { formatDateDDMMYYYY, parseDateToIso } from '@/utils/dateFormat'

/**
 * normalizeDate - Format API dates with a four-digit year.
 */
const normalizeDate = (value?: string | null) => {
  if (!value) return ''
  return formatDateDDMMYYYY(value) || value.slice(0, 10)
}

/**
 * formatDateForDisplay - Convert YYYY-MM-DD to DD-MM-YY format for display
 */
const formatDateForDisplay = (dateStr?: string): string => {
  return dateStr ? formatDateDDMMYYYY(dateStr) || dateStr : 'N/A'
}

/**
 * SupplierOutstandingReportPage - Displays unpaid invoices for selected supplier
 */
export default function SupplierOutstandingReportPage() {
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  const { accounts, fetchAccounts } = useChartOfAccountsStore()
  const { organization, language, user } = useAuth()
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } = useGlobalSearchTarget('ap-outstanding')

  // Get org_id from logged-in user's organization
  const orgId = organization?.id?.toString() || ''
  const scopeType = user?.scope_type || 'organization'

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
        const resourcesArray = await getResourcesAsArray(orgId, language || 'en', 705) // Menu ID 705: Supplier Outstanding Report
        if (resourcesArray && Array.isArray(resourcesArray)) {
          const resourceMap: Record<string, string> = {}
          resourcesArray.forEach((item: any) => {
            resourceMap[item.resource_key] = item.resource_value
          })
          setResources(resourceMap)
        }
      } catch (err) {
        console.error('[SupplierOutstandingReportPage] Error loading resources:', err)
      }
    }
    loadResources()
  }, [organization, language, orgId])

  // State management
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [businessUnitsLoaded, setBusinessUnitsLoaded] = useState(false)
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [suppliersLoadedForBusinessUnitId, setSuppliersLoadedForBusinessUnitId] = useState('')
  const [isLoadingSuppliers, setIsLoadingSuppliers] = useState(false)
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('')
  const [selectedSupplierName, setSelectedSupplierName] = useState<string>('Select Supplier')
  const [selectedSupplierCode, setSelectedSupplierCode] = useState<string>('')
  const [searchSupplierInput, setSearchSupplierInput] = useState<string>('')
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false)
  const [supplier_HighlightedIndex, setSupplierHighlightedIndex] = useState<number>(0)
  const [invoices, setInvoices] = useState<SupplierJournalEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [baseCurrency, setBaseCurrency] = useState<string>('INR')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
  const [refreshKey, setRefreshKey] = useState(0)

  const { fiscalDateRange } = useFiscalYear()

  const formatDate = (dateValue: any) => {
    if (!dateValue) return ''
    const normalized = parseDateToIso(dateValue)
    const d = dayjs(normalized)
    if (!d.isValid()) return String(dateValue).slice(0, 10)
    return d.format(dateFormat)
  }

  const handleToggleDatePicker = () => {
    // When opening the date picker, prefill from/to using the selected fiscal year
    if (!showDatePicker && fiscalDateRange) {
      setDateFrom(fiscalDateRange.dateFrom || '')
      setDateTo(fiscalDateRange.dateTo || '')
    }
    setShowDatePicker((s) => !s)
  }

  // Alert dialog state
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
   * Filter suppliers based on search input
   * Search across supplier code, name, and ID
   */
  const filteredSuppliers = useMemo(() => {
    if (!searchSupplierInput.trim()) return suppliers
    
    const searchTerm = searchSupplierInput.toLowerCase().trim()
    return suppliers.filter((sup) => {
      const code = (sup.code || '').toLowerCase()
      const name = (sup.name || '').toLowerCase()
      const id = (sup.id || '').toString()
      return code.includes(searchTerm) || name.includes(searchTerm) || id.includes(searchTerm)
    })
  }, [suppliers, searchSupplierInput])

  /**
   * Filter accounts based on selected business unit
   * Same logic as GeneralLedgerPage
   */
  const filteredAccounts = useMemo(() => {
    if (!selectedBusinessUnitId || !accounts) return []
    return accounts.filter((a: any) => a.businessUnitId === selectedBusinessUnitId)
  }, [accounts, selectedBusinessUnitId])

  /**
   * Accounts filtered by business unit are displayed automatically
   * No additional filtering needed - all accounts load when supplier is selected
   */
  const filteredAccountsWithSearch = filteredAccounts

  /**
   * Close dropdowns when clicking outside
   */
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (showSupplierDropdown && !target.closest('[data-supplier-dropdown]')) {
        setShowSupplierDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showSupplierDropdown])

  /**
   * Handle keyboard navigation for supplier dropdown
   */
  useEffect(() => {
    if (!showSupplierDropdown) return

    const handleKeyDown = (event: KeyboardEvent) => {
      const options = filteredSuppliers.map((sup) => ({ 
        id: sup.id, 
        name: sup.name,
        code: sup.code
      }))
      const maxIndex = options.length - 1

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          setSupplierHighlightedIndex((prev) => (prev < maxIndex ? prev + 1 : prev))
          break

        case 'ArrowUp':
          event.preventDefault()
          setSupplierHighlightedIndex((prev) => (prev > 0 ? prev - 1 : prev))
          break

        case 'Enter':
          event.preventDefault()
          if (options[supplier_HighlightedIndex]) {
            const selectedOption = options[supplier_HighlightedIndex]
            setSelectedSupplierId(String(selectedOption.id || ''))
            setSelectedSupplierName(selectedOption.name || '')
            setSelectedSupplierCode(selectedOption.code || '')
            setShowSupplierDropdown(false)
            setSearchSupplierInput('')
          }
          break

        case 'Escape':
          event.preventDefault()
          setShowSupplierDropdown(false)
          break

        default:
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [showSupplierDropdown, supplier_HighlightedIndex, filteredSuppliers])

  /**
   * Reset highlighted index when search input changes
   */
  useEffect(() => {
    setSupplierHighlightedIndex(0)
  }, [searchSupplierInput])

  /**
   * Scroll highlighted item into view when keyboard navigating
   */
  useEffect(() => {
    if (!showSupplierDropdown) return

    const highlightedElement = document.querySelector('[data-supplier-dropdown] [data-highlighted="true"]')
    if (highlightedElement) {
      highlightedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [supplier_HighlightedIndex, showSupplierDropdown])

  /**
   * Load business units (user-scoped, same pattern as EInvoiceDetails)
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        if (!orgId) {
          console.warn('[SupplierOutstandingReportPage] No org_id — skip loading business units')
          return
        }

        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)
        console.log('[SupplierOutstandingReportPage] Business units loaded:', buData.length)

        if (scopeType === 'businessUnit' || scopeType === 'branch') {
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
        console.error('[SupplierOutstandingReportPage] Error fetching business units:', err)
        setBusinessUnits([])
      } finally {
        setBusinessUnitsLoaded(true)
      }
    }

    void fetchBusinessUnits()
  }, [orgId, scopeType])

  /**
   * Load suppliers when Business Unit is selected
   * Uses the same API pattern as PaymentModal.tsx
   */
  useEffect(() => {
    const fetchSuppliers = async () => {
      if (!selectedBusinessUnitId) {
        setSuppliers([])
        setSuppliersLoadedForBusinessUnitId('')
        return
      }

      try {
        setIsLoadingSuppliers(true)
        setSuppliersLoadedForBusinessUnitId('')
        console.log('[SupplierOutstandingReportPage] 📤 Loading suppliers for orgId:', orgId, 'businessUnitId:', selectedBusinessUnitId)
        const supplierData = await procurementApi.getSuppliers(orgId, selectedBusinessUnitId)
        console.log('[SupplierOutstandingReportPage] ✅ Loaded', supplierData?.length || 0, 'suppliers')
        setSuppliers(supplierData || [])
        setSuppliersLoadedForBusinessUnitId(selectedBusinessUnitId)
      } catch (err) {
        console.error('[SupplierOutstandingReportPage] ❌ Failed to load suppliers:', err)
        setSuppliers([])
        setSuppliersLoadedForBusinessUnitId(selectedBusinessUnitId)
      } finally {
        setIsLoadingSuppliers(false)
      }
    }

    fetchSuppliers()
  }, [selectedBusinessUnitId, orgId])

  useEffect(() => {
    if (!globalSearchTarget || !businessUnitsLoaded) return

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
    if (isLoadingSuppliers || suppliersLoadedForBusinessUnitId !== targetBusinessUnitId) return

    const supplier = suppliers.find((item) => String(item.id) === String(globalSearchTarget.recordId))
    if (supplier) {
      setSelectedSupplierId(String(supplier.id || ''))
      setSelectedSupplierName(supplier.name || '')
      setSelectedSupplierCode(supplier.code || '')
      setSearchSupplierInput('')
      setShowSupplierDropdown(false)
    }
    clearGlobalSearchTarget()
  }, [globalSearchTarget, businessUnitsLoaded, businessUnits, selectedBusinessUnitId, isLoadingSuppliers, suppliersLoadedForBusinessUnitId, suppliers, clearGlobalSearchTarget])

  /**
   * Load accounts when Business Unit is selected
   * Uses the same logic as GeneralLedgerPage
   */
  useEffect(() => {
    if (selectedBusinessUnitId) {
      console.log('[SupplierOutstandingReportPage] 📤 Loading accounts for BU:', selectedBusinessUnitId)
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
          if (mounted) setBaseCurrency('INR')
          return
        }
        const settings = await getOrgSettings(orgId)
        if (mounted && settings) {
          setBaseCurrency('INR')
        } else if (mounted) {
          setBaseCurrency('INR')
        }
        if (mounted && settings?.dateFormat) {
          setDateFormat('DD-MM-YYYY')
        }
        
        const settingsWithLogo = settings as any
        if (mounted && settingsWithLogo?.logoUrl) {
          console.log('[SupplierOutstandingReportPage] ✓ Logo found in org settings:', settingsWithLogo.logoUrl)
          const timestamp = Date.now()
          const random = Math.random()
          const logoUrlWithCacheBust = `${settingsWithLogo.logoUrl}?v=${timestamp}&r=${random}`
          setLogoUrl(logoUrlWithCacheBust)
        } else {
          console.log('[SupplierOutstandingReportPage] ✗ No logo found in org settings')
          setLogoUrl(null)
        }
      } catch (err) {
        if (mounted) {
          console.error('[SupplierOutstandingReportPage] Error loading org settings:', err)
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
   * Load supplier journal entries when supplier selection changes
   * Fetches data from journal_entries and journal_entry_lines tables
   */
  useEffect(() => {
    const fetchInvoices = async () => {
      try {
        if (!orgId || !selectedSupplierId) {
          setInvoices([])
          return
        }

        setLoading(true)
        setError(null)

        console.log('[SupplierOutstandingReportPage] 📤 Fetching journal entries for supplier:', selectedSupplierId)
        const data = await getSupplierJournalEntries(
          orgId,
          selectedSupplierId,
          selectedBusinessUnitId,
          dateFrom,
          dateTo
        )

        setInvoices(data)
        setCurrentPage(1)
        console.log('[SupplierOutstandingReportPage] ✅ Journal entries loaded:', data.length)
      } catch (err) {
        console.error('[SupplierOutstandingReportPage] ❌ Error fetching journal entries:', err)
        setError('Failed to load supplier journal entries')
        setInvoices([])
      } finally {
        setLoading(false)
      }
    }

    if (selectedSupplierId && orgId) {
      fetchInvoices()
    }
  }, [orgId, selectedSupplierId, selectedBusinessUnitId, dateFrom, dateTo])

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

  const totalPages = Math.max(1, Math.ceil(invoices.length / itemsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginatedInvoices = invoices.slice((safeCurrentPage - 1) * itemsPerPage, safeCurrentPage * itemsPerPage)

  /**
   * Handle export to Excel
   */
  const handleExport = () => {
    if (invoices.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('warningExportNoData', 'No data to export. Please select a supplier and load data.')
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
        [dateHeader]: normalizeDate(entry.date),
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
      XLSX.utils.book_append_sheet(workbook, worksheet, getResource('exportSheetName', 'Supplier Ledger'))

      // Add report info sheet
      const filterData = [
        [getResource('exportInfoSheetName', 'Report Info')],
        [getResource('exportLabelExportDate', 'Export Date'), new Date().toLocaleString()],
        [getResource('exportLabelSupplier', 'Supplier'), selectedSupplierName],
        [getResource('exportLabelDateFrom', 'Date From'), dateFrom || getResource('exportDefaultValue', 'Any')],
        [getResource('exportLabelDateTo', 'Date To'), dateTo || getResource('exportDefaultValue', 'Any')],
        [getResource('exportLabelTotalRecords', 'Total Records'), invoices.length],
        [getResource('exportLabelGeneratedOn', 'Generated on'), new Date().toLocaleString()]
      ]
      const filterSheet = XLSX.utils.aoa_to_sheet(filterData)
      filterSheet['!cols'] = [{ wch: 25 }, { wch: 40 }]
      XLSX.utils.book_append_sheet(workbook, filterSheet, 'Report Info')

      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `SupplierOutstanding_${selectedSupplierCode}_${timestamp}.xlsx`

      XLSX.writeFile(workbook, filename)
      console.log('[SupplierOutstandingReportPage] Export successful:', filename)
    } catch (error) {
      console.error('[SupplierOutstandingReportPage] Error exporting data:', error)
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
    if (invoices.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('warningPrintNoData', 'No data to print. Please select a supplier with outstanding invoices.')
      })
      return
    }
    setShowPrintPreview(true)
  }

  /**
   * Handle PDF export
   */
  const handlePdfExport = () => {
    const reportDateStr = new Date().toLocaleString()

    if (invoices.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alertTitleWarning', 'Warning'),
        message: getResource('warningPdfExportNoData', 'No data to export. Please select a supplier with data to export.')
      })
      return
    }

    try {
      const doc = new jsPDF('p', 'mm', 'a4') // portrait
      const pageWidth = doc.internal.pageSize.getWidth()
      const pageHeight = doc.internal.pageSize.getHeight()
      const margin = 10
      let yPosition = 20

      // Add logo if available (20mm from top, centered)
      if (logoUrl) {
        try {
          doc.addImage(logoUrl, 'PNG', margin, yPosition, 30, 15)
          yPosition += 20
        } catch (e) {
          console.warn('[SupplierOutstandingReportPage] Could not add logo:', e)
        }
      }

      // Organization name and report title
      doc.setFontSize(14)
      doc.setTextColor(30, 58, 138) // Blue color to match theme
      doc.setFont('helvetica', 'bold')
      doc.text('SUPPLIER LEDGER REPORT', margin, yPosition)
      yPosition += 7

      // Report metadata
      doc.setFontSize(9)
      doc.setTextColor(100, 100, 100)
      doc.setFont('helvetica', 'normal')
      doc.text(`Generated: ${reportDateStr}`, margin, yPosition)
      yPosition += 4
      doc.text(`Organization: ${selectedSupplierName}`, margin, yPosition)
      yPosition += 4
      if (selectedBusinessUnitId) {
        const buName = businessUnits.find(bu => bu.id === selectedBusinessUnitId)?.name || selectedBusinessUnitId
        doc.text(`Business Unit: ${buName}`, margin, yPosition)
        yPosition += 4
      }
      doc.text(`Date Range: ${dateFrom || 'Any'} to ${dateTo || 'Any'}`, margin, yPosition)
      yPosition += 4
      doc.text(`Total Records: ${invoices.length}`, margin, yPosition)
      yPosition += 7

      // Prepare table data
      const tableData = invoices.map((entry) => [
        entry.voucher_no || entry.reference || '-',
        normalizeDate(entry.date),
        entry.description || '-',
        (entry.debit && Number(entry.debit) !== 0) ? formatBalance(entry.debit) : '-',
        (entry.credit && Number(entry.credit) !== 0) ? formatBalance(entry.credit) : '-',
        formatBalance(entry.balance),
        baseCurrency
      ])

      // Add totals row
      tableData.push([
        '',
        '',
        'TOTAL',
        formatBalance(totals.invoiceAmount),
        formatBalance(totals.paidAmount),
        formatBalance(totals.outstandingAmount),
        ''
      ])

      // Add table using autoTable with blue header
      autoTable(doc, {
        head: [['Voucher No', 'Date', 'Description', 'Debit', 'Credit', 'Balance', 'Currency']],
        body: tableData,
        startY: yPosition,
        theme: 'grid',
        margin: { left: margin, right: margin },
        styles: {
          fontSize: 9,
          cellPadding: 3,
          textColor: [0, 0, 0],
          lineColor: [200, 200, 200]
        },
        headStyles: {
          fillColor: [30, 58, 138], // Blue header to match General Ledger
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          valign: 'middle'
        },
        bodyStyles: {
          textColor: [50, 50, 50]
        },
        alternateRowStyles: {
          fillColor: [245, 248, 252] // Light blue tint
        },
        columnStyles: {
          0: { halign: 'left', cellWidth: 18 },   // Voucher No
          1: { halign: 'center', cellWidth: 15 }, // Date
          2: { halign: 'left', cellWidth: 28 },   // Description
          3: { halign: 'right', cellWidth: 16 },  // Debit
          4: { halign: 'right', cellWidth: 16 },  // Credit
          5: { halign: 'right', cellWidth: 16 },  // Balance
          6: { halign: 'center', cellWidth: 12 }  // Currency
        },
        didParseCell: (data) => {
          // Highlight opening balance row (first data row if it exists)
          const firstInvoice = invoices[0]
          if (firstInvoice && firstInvoice.voucher_no === getResource('tableOpeningBalance', '--- OPENING BALANCE ---') && data.row.index === 0) {
            data.cell.styles.fontStyle = 'bold'
            data.cell.styles.fillColor = [255, 245, 220] // Amber background
            data.cell.styles.textColor = [180, 100, 0]    // Amber text
          }
          
          // Highlight totals row (last row)
          if (data.row.index === tableData.length - 1) {
            data.cell.styles.fontStyle = 'bold'
            data.cell.styles.fillColor = [230, 230, 230]
          }
        },
        didDrawPage: (data) => {
          // Footer with page number
          doc.setFontSize(8)
          doc.setTextColor(150)
          const totalPages = doc.getNumberOfPages()
          doc.text(
            `Page ${data.pageNumber} of ${totalPages}`,
            pageWidth / 2,
            pageHeight - 8,
            { align: 'center' }
          )
          
          // Footer text
          doc.setFontSize(7)
          doc.setTextColor(180)
          doc.text(getResource('reportFooterText', 'This is a computer-generated report from Supplier Ledger'), margin, pageHeight - 5)
        }
      })

      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `SupplierLedger_${selectedSupplierCode || 'Report'}_${timestamp}.pdf`
      doc.save(filename)
      console.log('[SupplierOutstandingReportPage] PDF export successful:', filename)
    } catch (error) {
      console.error('[SupplierOutstandingReportPage] Error generating PDF:', error)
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
        <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-4 py-3 text-sm text-[var(--aq-color-danger)]">
          {getResource('errorOrgNotAvailable', 'Error: Organization information not available.')}
        </div>
      </div>
    )
  }

  return (
    <div className={SI_PAGE}>
      <div className="mb-[7px]">
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-[7px] !text-[11px] !font-normal !leading-[16.5px] !text-[#64748B]" style={{ fontFamily: '"Segoe UI", Tahoma, Arial, sans-serif' }}>
          <span>Workspace</span><ChevronRight size={12} strokeWidth={1.65} aria-hidden="true" />
          <span>Finance</span><ChevronRight size={12} strokeWidth={1.65} aria-hidden="true" />
          <strong aria-current="page" className="!font-normal">{getResource('pageTitle', 'Supplier Ledger')}</strong>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="aq-heading !text-2xl">{getResource('pageTitle', 'Supplier Ledger')}</h2>
            <p className="aq-muted mt-[5px] !text-xs !leading-[18px]">
              {getResource('pageDescription', 'Transaction history and outstanding balances by supplier.')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium" onClick={handleToggleDatePicker}>
                <Calendar size={15} strokeWidth={1.65} />
                {dateFrom || dateTo ? `${dateFrom} to ${dateTo}` : getResource('dateRangeButtonText', 'Select Date Range')}
              </button>
              {showDatePicker && (
                <div className="aq-surface absolute left-auto right-0 top-full z-[60] mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-[var(--aq-radius-dialog)] border border-[var(--aq-color-border)] p-4 shadow-[var(--aq-shadow-popover)]">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h4 className="aq-heading !text-sm">{getResource('dateRangeLabelText', 'Select Date Range')}</h4>
                    <button type="button" onClick={() => setShowDatePicker(false)} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label={getResource('dateRangeCloseButton', 'Close')}>
                      <X size={16} />
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="aq-muted mb-1 block !text-xs">{getResource('dateRangeFromLabel', 'From Date')}</label>
                      <DateInput value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="aq-input w-full !h-[38px] !min-h-[38px] !px-[10px] !py-[8px] !text-[13px]" min={fiscalDateRange?.dateFrom || undefined} max={dateTo || fiscalDateRange?.dateTo || undefined} />
                    </div>
                    <div>
                      <label className="aq-muted mb-1 block !text-xs">{getResource('dateRangeToLabel', 'To Date')}</label>
                      <DateInput value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="aq-input w-full !h-[38px] !min-h-[38px] !px-[10px] !py-[8px] !text-[13px]" min={dateFrom || fiscalDateRange?.dateFrom || undefined} max={fiscalDateRange?.dateTo || undefined} />
                    </div>
                    <div className="flex flex-wrap gap-2 border-t border-[var(--aq-color-border)] pt-3">
                      <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] flex-1 items-center justify-center !px-[13px] !text-xs !font-medium" onClick={() => setShowDatePicker(false)}>{getResource('dateRangeApplyButton', 'Apply')}</button>
                      <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] flex-1 items-center justify-center !px-[13px] !text-xs !font-medium" onClick={() => { setDateFrom(''); setDateTo(''); setShowDatePicker(false) }}>{getResource('dateRangeClearButton', 'Clear')}</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium" onClick={handleExport}>
              <Download size={15} strokeWidth={1.65} /> {getResource('exportButtonLabel', 'Export')}
            </button>
            <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium" onClick={handlePrint}>
              <Printer size={15} strokeWidth={1.65} /> {getResource('printButtonLabel', 'Print')}
            </button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-[var(--aq-radius-control)] border border-[var(--aq-color-danger-soft)] bg-[var(--aq-color-danger-soft)] px-4 py-3 text-sm text-[var(--aq-color-danger)]">{error}</div>}

      <section className="aq-surface flex min-h-[320px] min-w-0 flex-col gap-4 rounded-[var(--aq-radius-card)] border border-[var(--aq-color-border)] p-4">
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="min-w-0 space-y-4 lg:col-span-1">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label className="aq-muted !text-xs">{getResource('filterBusinessUnit', 'Business Unit')}</label>
            <div className="flex h-[38px] min-w-0 items-center rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
              <select
                className="aq-input h-full !min-h-0 min-w-0 w-full flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] !font-[var(--aq-font-sans)] !text-[var(--aq-color-text)] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)] focus:!outline-none focus-visible:!outline-none disabled:cursor-not-allowed disabled:opacity-60"
                value={selectedBusinessUnitId}
                disabled={scopeType === 'businessUnit' || scopeType === 'branch'}
                onChange={(e) => {
                  setSelectedBusinessUnitId(e.target.value)
                  setSelectedSupplierId('')
                  setSelectedSupplierName(getResource('supplierDefaultLabel', 'Select Supplier'))
                  setSelectedSupplierCode('')
                  setSearchSupplierInput('')
                }}
              >
                <option value="">{getResource('businessUnitPlaceholder', '-- Select Business Unit --')}</option>
                {businessUnits.map((bu) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.name}
                  </option>
                ))}
              </select>
              {(scopeType === 'businessUnit' || scopeType === 'branch') && <Lock className="ml-2 h-4 w-4 shrink-0 text-[var(--aq-color-warning)]" />}
            </div>
          </div>

          <div className="relative flex min-w-0 flex-col gap-1.5" data-supplier-dropdown>
            <label className="aq-muted !text-xs">{getResource('filterSupplierSelection', 'Supplier Selection')}</label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSupplierDropdown(!showSupplierDropdown)}
                disabled={!selectedBusinessUnitId}
                className="aq-input flex h-[38px] w-full min-w-0 items-center justify-between gap-2 !rounded-[var(--aq-radius-control)] !border-[var(--aq-color-control-border)] !bg-[var(--aq-color-surface)] !px-[10px] !py-0 text-left !text-[13px] !text-[var(--aq-color-text)] hover:!border-[var(--aq-color-primary)] focus:!outline-none focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-[var(--aq-color-focus)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="truncate">{selectedSupplierName}</span>
                <ChevronDown size={14} className={`text-slate-400 flex-shrink-0 ${showSupplierDropdown ? 'rotate-180' : ''}`} />
              </button>

              {showSupplierDropdown && selectedBusinessUnitId && (
                <div className="absolute left-0 right-0 top-full z-[60] mt-1 flex max-h-72 min-w-0 flex-col overflow-hidden rounded-[var(--aq-radius-dialog)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] shadow-[var(--aq-shadow-popover)]">
                  <div className="shrink-0 border-b border-[var(--aq-color-border)] p-2">
                    <div className="relative">
                      <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--aq-color-muted)]" />
                      <input
                        type="text"
                        placeholder={getResource('supplierSearchPlaceholder', 'Search by code, name, or ID...')}
                        className="aq-input w-full !h-[38px] !min-h-[38px] !pl-8 !pr-2 !py-2 !text-[13px]"
                        value={searchSupplierInput}
                        onChange={(e) => setSearchSupplierInput(e.target.value)}
                        autoFocus
                      />
                    </div>
                  </div>
                  <div className="overflow-y-auto flex-1">
                    {isLoadingSuppliers ? (
                      <div className="aq-muted px-3 py-4 text-center !text-xs">
                        {getResource('supplierLoadingText', 'Loading suppliers...')}
                      </div>
                    ) : filteredSuppliers.length > 0 ? (
                      filteredSuppliers.map((sup, idx) => (
                        <button
                          key={sup.id}
                          type="button"
                          onClick={() => {
                            setSelectedSupplierId(String(sup.id || ''))
                            setSelectedSupplierName(sup.name || '')
                            setSelectedSupplierCode(sup.code || '')
                            setShowSupplierDropdown(false)
                            setSearchSupplierInput('')
                          }}
                          className={`w-full text-left px-3 py-2 border-b border-slate-100 last:border-b-0 text-sm transition-colors ${
                            supplier_HighlightedIndex === idx
                              ? 'bg-[var(--aq-color-primary-soft)] text-[var(--aq-color-primary)]'
                              : selectedSupplierId === String(sup.id)
                                ? 'bg-[var(--aq-color-primary-soft)] font-semibold text-[var(--aq-color-primary)]'
                                : 'text-[var(--aq-color-text)] hover:bg-[var(--aq-color-surface-subtle)]'
                          }`}
                        >
                          <div className="font-medium">{sup.code}</div>
                          <div className="aq-muted !text-xs">{sup.name}</div>
                        </button>
                      ))
                    ) : (
                      <div className="aq-muted px-3 py-4 text-center !text-xs">
                        {getResource('supplierNotFoundText', 'No suppliers found')}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-[var(--aq-radius-card)] border border-[var(--aq-color-primary-soft)] bg-[var(--aq-color-primary-soft)] p-4">
            <p className="aq-muted !text-[11px] font-medium uppercase tracking-wide">{getResource('summaryCardTitle', 'Outstanding Balance')}</p>
            <p className="mt-1 text-2xl font-semibold text-[var(--aq-color-primary)]">
              {formatBalance(totals.outstandingAmount)} {baseCurrency}
            </p>
            <p className="aq-muted mt-2 !text-xs">
              {invoices.length} {invoices.length !== 1 ? getResource('invoiceCountPlural', 'invoices outstanding') : getResource('invoiceCountSingular', 'invoice outstanding')}
            </p>
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-[var(--aq-radius-card)] border border-[var(--aq-color-border)] lg:col-span-3">
          {loading ? (
            <div className="aq-muted px-4 py-6 text-center">
              {getResource('loadingSupplierInvoices', 'Loading supplier invoices...')}
            </div>
          ) : (
            <div className="max-h-[600px] overflow-auto">
              <table className="aq-table w-full min-w-[850px] border-collapse whitespace-nowrap !text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="h-9 px-[17px] py-[9px] text-left !text-[11px] !font-normal !leading-[16.5px]">{getResource('tableHeaderVoucherNo', 'Voucher No')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-center !text-[11px] !font-normal !leading-[16.5px]">{getResource('tableHeaderDate', 'Date')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-left !text-[11px] !font-normal !leading-[16.5px]">{getResource('tableHeaderDescription', 'Description')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-right !text-[11px] !font-normal !leading-[16.5px]">{getResource('tableHeaderDebit', 'Debit')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-right !text-[11px] !font-normal !leading-[16.5px]">{getResource('tableHeaderCredit', 'Credit')}</th>
                    <th className="h-9 px-[17px] py-[9px] text-right !text-[11px] !font-normal !leading-[16.5px]">{getResource('tableHeaderBalance', 'Balance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length > 0 ? (
                    paginatedInvoices.map((entry) => {
                      const isOpeningBalance =
                        entry.voucher_no === getResource('tableOpeningBalance', '--- OPENING BALANCE ---')

                      return (
                        <tr
                          key={entry.id}
                          className={
                            isOpeningBalance
                              ? 'border-t bg-amber-50 font-semibold hover:bg-amber-100'
                              : 'border-t border-[var(--aq-color-border)] transition-colors hover:bg-[var(--aq-color-surface-subtle)]'
                          }
                        >
                          <td className={`px-[17px] py-2 ${isOpeningBalance ? 'text-[var(--aq-color-warning)]' : 'font-medium'}`}>
                            {entry.voucher_no || entry.reference || '-'}
                          </td>
                          <td className={`px-[17px] py-2 text-center ${isOpeningBalance ? 'text-[var(--aq-color-warning)]' : ''}`}>
                            {isOpeningBalance ? '-' : formatDate(entry.date)}
                          </td>
                          <td className={`px-[17px] py-2 ${isOpeningBalance ? 'text-[var(--aq-color-warning)]' : ''}`}>
                            {entry.description || '-'}
                          </td>
                          <td className="px-[17px] py-2 text-right font-mono">
                            {entry.debit && Number(entry.debit) !== 0 ? formatBalance(entry.debit) : '-'}
                          </td>
                          <td className="px-[17px] py-2 text-right font-mono">
                            {entry.credit && Number(entry.credit) !== 0 ? formatBalance(entry.credit) : '-'}
                          </td>
                          <td
                            className={`px-[17px] py-2 text-right font-mono font-medium ${
                              isOpeningBalance ? 'text-[var(--aq-color-warning)]' : 'text-[var(--aq-color-primary)]'
                            }`}
                          >
                            {formatBalance(entry.balance)}
                          </td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="aq-muted px-[17px] py-6 text-center">
                        {!selectedSupplierId
                          ? getResource('tableEmptyMessageSelectSupplier', 'Please select a supplier to view journal entries')
                          : getResource('tableEmptyMessageNoEntries', 'No journal entries found for this supplier')}
                      </td>
                    </tr>
                  )}
                  {invoices.length > 0 && (
                    <tr className="border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] font-semibold">
                      <td className="px-[17px] py-2" />
                      <td className="px-[17px] py-2" />
                      <td className="px-[17px] py-2 text-right">{getResource('tableRowLabelTotal', 'TOTAL')}</td>
                      <td className="px-[17px] py-2 text-right font-mono">{formatBalance(totals.invoiceAmount)}</td>
                      <td className="px-[17px] py-2 text-right font-mono">{formatBalance(totals.paidAmount)}</td>
                      <td className="px-[17px] py-2 text-right font-mono text-[var(--aq-color-primary)]">
                        {formatBalance(totals.outstandingAmount)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {invoices.length > 0 && (
            <AqPagination
              currentPage={safeCurrentPage}
              pageSize={itemsPerPage}
              totalItems={invoices.length}
              onPageChange={setCurrentPage}
              onInvalidPage={(message) => setAlert({ isOpen: true, title: getResource('alertTitleWarning', 'Warning'), message })}
              labels={{
                showing: getResource('pagination.showing', 'Showing'),
                of: getResource('pagination.of', 'of'),
                itemLabel: getResource('pagination.entries', 'entries'),
                previous: getResource('pagination.previous', 'Previous'),
                next: getResource('pagination.next', 'Next'),
                page: getResource('pagination.page', 'Page'),
                goToPage: getResource('pagination.goToPage', 'Go to page'),
                goToPagePlaceholder: getResource('pagination.goToPage', 'Go to page.'),
                go: getResource('pagination.go', 'Go'),
                invalidPage: (pageCount) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${pageCount}`),
              }}
            />
          )}
        </div>
      </div>
      </section>

      <SalesStyleModal
        isOpen={showPrintPreview}
        onClose={() => setShowPrintPreview(false)}
        maxWidthClass="max-w-4xl"
        panelClassName="aq-surface !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)] p-0"
        bodyClassName="overflow-hidden"
        ariaLabel={getResource('printPreviewTitle', 'Print Supplier Ledger Report Preview')}
        renderInPortal
        zIndexClass="z-[99999]"
        backdropClassName="backdrop-blur-[2px]"
        backdropStyle={{ backgroundColor: 'var(--aq-color-overlay)' }}
        header={
          <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] px-4 py-4 sm:px-6">
            <h2 className="aq-heading !m-0 !text-[18px] !leading-[27px]">{getResource('printPreviewTitle', 'Print Supplier Ledger Report Preview')}</h2>
            <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label={getResource('printPreviewCloseButton', 'Close')}>
              <X size={18} strokeWidth={1.65} />
            </button>
          </div>
        }
      >
            <div className="min-h-0 flex-1 overflow-auto bg-[var(--aq-color-surface)] p-3 sm:p-6 print-supplier-container">
              {/* Professional Header Section */}
              <div className="mb-8 pb-6">
                <div className="mb-6 flex flex-col items-center justify-between gap-4 border-b-2 border-slate-300 pb-6 sm:flex-row sm:items-start">
                  {/* Left: Logo */}
                  <div className="flex w-full flex-1 justify-center sm:justify-start">
                    <div className="logo-section">
                      {logoUrl ? (
                        <img 
                          src={logoUrl} 
                          alt="Company Logo" 
                          className="supplier-logo-img"
                          style={{ maxHeight: '80px', width: 'auto' }}
                          onError={(e) => {
                            console.error('[SupplierOutstandingReportPage] Logo failed to load')
                            e.currentTarget.style.display = 'none'
                          }}
                          onLoad={() => {
                            console.log('[SupplierOutstandingReportPage] ✓ Logo successfully loaded')
                          }}
                        />
                      ) : (
                        <div style={{ width: 150, height: 80 }}></div>
                      )}
                    </div>
                  </div>
                  
                  {/* Center: Title */}
                  <div className="w-full flex-1 text-center">
                    <h1 className="text-2xl font-bold text-slate-900 mb-1">{getResource('reportMainTitle', 'SUPPLIER LEDGER')}</h1>
                    <p className="text-slate-500 text-xs uppercase tracking-widest">{getResource('reportSubtitle', 'TRANSACTION REPORT')}</p>
                  </div>
                  
                  {/* Right: Logo */}
                  <div className="flex w-full flex-1 justify-center sm:justify-end">
                    <div className="logo-section">
                      {logoUrl ? (
                        <img 
                          src={logoUrl} 
                          alt="Company Logo" 
                          className="supplier-logo-img"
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

                {/* Header Information Grid */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
                  {/* Left Column */}
                  <div className="space-y-2 text-sm">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelSupplier', 'Supplier:')}</span>
                      <span className="text-slate-600">{selectedSupplierName} ({selectedSupplierCode})</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelCurrency', 'Currency:')}</span>
                      <span className="text-slate-600 font-mono">{baseCurrency}</span>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-2 text-sm">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelGenerated', 'Generated:')}</span>
                      <span className="text-slate-600">{new Date().toLocaleString()}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-32">{getResource('reportLabelDateRange', 'Date Range:')}</span>
                      <span className="text-slate-600">{formatDate(dateFrom) || 'Any'} to {formatDate(dateTo) || 'Any'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-xs">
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
                  {/* Totals Row */}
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
              </div>

              {/* Footer */}
              <div className="mt-6 pt-4 border-t text-center text-xs text-slate-500">
                <p>{getResource('reportFooterText', 'This is a computer-generated report. Page printed from Supplier Ledger Report on')} {new Date().toLocaleString()}</p>
              </div>
            </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-4 py-3 sm:px-6">
              <button type="button" onClick={() => setShowPrintPreview(false)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center !px-[13px] !text-xs !font-medium">
                {getResource('printPreviewClosePreviewButton', 'Close Preview')}
              </button>
          <button
            type="button"
            onClick={() => {
              const element = document.querySelector('.print-supplier-container') as HTMLElement
              if (element) {
                const opt = {
                  margin: 10,
                  filename: `SupplierOutstanding_${selectedSupplierCode}_${new Date().toISOString().split('T')[0]}.pdf`,
                  image: { type: 'jpeg' as const, quality: 0.98 },
                  html2canvas: { scale: 2 },
                  jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const }
                }
                html2pdf().set(opt).from(element).save()
              }
            }}
            className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center !px-[13px] !text-xs !font-medium"
          >
            {getResource('printPreviewDownloadPdfButton', 'Download PDF')}
          </button>
        </div>
      </SalesStyleModal>

      {/* Alert Dialog */}
      <AlertDialog open={alert.isOpen}>
        <AlertDialogContent className="aq-surface !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)]">
          <AlertDialogDescription className="aq-muted">
            <div className="mb-2 font-semibold text-[var(--aq-color-text)]">{alert.title}</div>
            {alert.message}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => setAlert({ isOpen: false, title: '', message: '' })}
              className="aq-button aq-button--primary h-[38px] !min-h-[38px] !px-[13px] !text-xs !font-medium"
            >
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
