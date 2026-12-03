/**
 * File: src/components/AccountsReceivable/ARAgingReportPage.tsx
 * Purpose: AR Aging Report page - Customer-level summary view matching AP Aging Summary style
 *
 * Features:
 * - Summary-level view with customer names and aging buckets
 * - Total Overdue and Critical 90+ Days summary boxes
 * - Export to JSON, Excel, and PDF
 * - Print preview functionality
 * - Matches AP Aging Summary design and layout
 */

import React, { useEffect, useRef, useState } from 'react'
import { History, Download, Printer, AlertCircle, X, Lock } from 'lucide-react'
import * as XLSX from 'xlsx'
import html2pdf from 'html2pdf.js'
import { Button } from '../ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '../ui/alert-dialog'
import { useAuth } from '../../context/AuthContext'
import { apiFetch } from '../../services/api'
import { getResourcesAsArray, getOrgSettings } from '../../services/orgSettingsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import { toast } from 'sonner'
import {
  SI_PAGE,
  SI_PAGE_TITLE,
  SI_PAGE_DESC,
  SI_ICON,
  SI_FILTER_WRAP,
  SI_LABEL_BLOCK,
  SI_TOOLBAR_SELECT,
  SI_BTN_EXPORT,
  SI_BTN_CANCEL,
  SI_ERROR_BANNER,
} from '../../styles/salesInvoiceUiStyles'
import { useLocalizationStore } from '../../stores/localizationStore'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'


/** AR Aging Report — menu_id must match menus (MN00904 / registry ar-aging). Verify: SELECT menu_id FROM menus WHERE menu_code = 'MN00904'; */
const AR_AGING_MENU_ID = 904

interface CustomerAgingRow {
  id: string
  name: string
  code: string
  current: number
  one_to_thirty: number
  thirty_one_to_sixty: number
  sixty_one_to_ninety: number
  ninety_plus: number
  total_amount: number
}

/**
 * ARAgingReportPage - Customer-level AR aging summary
 * Fetches aging data and groups by customer showing aging buckets
 */
const ARAgingReportPage: React.FC = () => {
  const { organization, language, user } = useAuth()
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } = useGlobalSearchTarget('ar-aging')
  const scopeType = user?.scope_type || 'organization'
  
  // State
  const [resources, setResources] = useState<Record<string, string>>({})
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [agingData, setAgingData] = useState<CustomerAgingRow[]>([])
  const agingRequestId = useRef(0)
  const [loadedAgingBusinessUnitId, setLoadedAgingBusinessUnitId] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState({ total_overdue: 0, critical_90_plus: 0, total_outstanding: 0 })
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [baseCurrency, setBaseCurrency] = useState('AED')

  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [goToPageInput, setGoToPageInput] = useState('')
  const itemsPerPage = 10

  const [alert, setAlert] = useState<{ isOpen: boolean; title: string; message: string }>({
    isOpen: false,
    title: '',
    message: ''
  })
  
  // Helper to get resource text with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Load resources from database
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      if (!orgId) return

      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', AR_AGING_MENU_ID)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[ARAgingReportPage] Error loading resources:', err)
    }
  }

  // Load resources on mount and when language changes
  useEffect(() => {
    loadResources()
  }, [language, organization])

  // Load base currency from organization settings
  useEffect(() => {
    let mounted = true
    async function loadBaseCurrency() {
      try {
        if (!organization?.id) {
          if (mounted) setBaseCurrency('AED')
          return
        }
        const settings = await getOrgSettings(organization.id.toString())
        if (mounted && settings?.baseCurrency) {
          setBaseCurrency(settings.baseCurrency)
        } else if (mounted) {
          setBaseCurrency('AED')
        }
      } catch (err) {
        if (mounted) setBaseCurrency('AED')
      }
    }
    loadBaseCurrency()
    return () => {
      mounted = false
    }
  }, [organization])
  
  /**
   * Load business units using the shared user-scoped loader (same pattern as EInvoiceDetails.tsx).
   */
  useEffect(() => {
    const loadBusinessUnits = async () => {
      try {
        setLoadingBusinessUnits(true)
        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)
        if (scopeType === 'organization' || scopeType === 'branch') {
          setSelectedBusinessUnitId(buData[0]?.id ? String(buData[0].id) : '')
        } else {
          setSelectedBusinessUnitId((prev) =>
            buData.some((bu) => String(bu.id) === prev)
              ? prev
              : (buData[0]?.id ? String(buData[0].id) : '')
          )
        }
        console.log('[ARAgingReportPage] Business units loaded:', buData.length)
      } catch (err) {
        console.error('[ARAgingReportPage] Failed loading business units:', err)
        toast.error('Failed to load business units')
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    loadBusinessUnits()
  }, [scopeType])

  // Load aging data when business unit changes
  useEffect(() => {
    if (selectedBusinessUnitId) {
      loadAgingData()
    }
  }, [selectedBusinessUnitId])
  
  // Fetch and transform aging data from backend
  const loadAgingData = async () => {
    const requestedBusinessUnitId = selectedBusinessUnitId
    const requestId = ++agingRequestId.current
    try {
      setLoadedAgingBusinessUnitId('')
      setLoading(true)
      setError(null)
      
      console.log('[ARAgingReportPage] Fetching aging report for business unit:', selectedBusinessUnitId)
      
      const branchId =
        scopeType === 'branch' && user?.scope_value != null ? String(user.scope_value) : ''
      const query = new URLSearchParams({ businessUnitId: selectedBusinessUnitId })
      if (branchId) query.set('branchId', branchId)
      const result = await apiFetch(`/ar/aging-report?${query.toString()}`)
      if (requestId !== agingRequestId.current) return
      console.log('[ARAgingReportPage] Data received:', result)
      
      if (result.success && result.data) {
        // Group invoices by customer to create customer-level summary
        const customerMap: Record<string, CustomerAgingRow> = {}
        
        const invoices = result.data.invoices || []
        for (const inv of invoices) {
          const customerId = inv.customerId || 'unknown'
          
          if (!customerMap[customerId]) {
            customerMap[customerId] = {
              id: customerId,
              name: inv.customerName || 'Unknown',
              code: inv.customerCode || '',
              current: 0,
              one_to_thirty: 0,
              thirty_one_to_sixty: 0,
              sixty_one_to_ninety: 0,
              ninety_plus: 0,
              total_amount: 0
            }
          }
          
          const outstanding = parseFloat(inv.outstanding) || 0
          
          // Categorize by bucket
          if (inv.bucket === 'Current') {
            customerMap[customerId].current += outstanding
          } else if (inv.bucket === '1-30') {
            customerMap[customerId].one_to_thirty += outstanding
          } else if (inv.bucket === '31-60') {
            customerMap[customerId].thirty_one_to_sixty += outstanding
          } else if (inv.bucket === '61-90') {
            customerMap[customerId].sixty_one_to_ninety += outstanding
          } else if (inv.bucket === '>90') {
            customerMap[customerId].ninety_plus += outstanding
          }
          
          customerMap[customerId].total_amount += outstanding
        }
        
        const agingRows = Object.values(customerMap)
        const agingSummary = agingRows.reduce((totals, row) => ({
          total_outstanding: totals.total_outstanding + row.total_amount,
          total_overdue: totals.total_overdue +
            row.one_to_thirty +
            row.thirty_one_to_sixty +
            row.sixty_one_to_ninety +
            row.ninety_plus,
          critical_90_plus: totals.critical_90_plus + row.ninety_plus,
        }), { total_outstanding: 0, total_overdue: 0, critical_90_plus: 0 })
        setAgingData(agingRows)
        setCurrentPage(1)
        setSummary(agingSummary)
      } else {
        throw new Error(result.message || 'Invalid response format')
      }
    } catch (err: any) {
      if (requestId !== agingRequestId.current) return
      console.error('[ARAgingReportPage] Error loading aging data:', err)
      setError(err?.message || getResource('notifications.loadDataFailed', 'Failed to load aging data'))
      setAgingData([])
      setSummary({ total_overdue: 0, critical_90_plus: 0, total_outstanding: 0 })
    } finally {
      if (requestId === agingRequestId.current) {
        setLoading(false)
        setLoadedAgingBusinessUnitId(requestedBusinessUnitId)
      }
    }
  }

  useEffect(() => {
    const refreshWhenFocused = () => {
      if (document.visibilityState === 'visible' && selectedBusinessUnitId) {
        void loadAgingData()
      }
    }
    window.addEventListener('focus', refreshWhenFocused)
    return () => window.removeEventListener('focus', refreshWhenFocused)
  }, [selectedBusinessUnitId])

  // Pagination computed values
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
    if (loading || loadedAgingBusinessUnitId !== targetBusinessUnitId) return

    const targetIndex = agingData.findIndex((row) => String(row.id) === String(globalSearchTarget.recordId))
    if (targetIndex >= 0) setCurrentPage(Math.floor(targetIndex / itemsPerPage) + 1)
    clearGlobalSearchTarget()
  }, [globalSearchTarget, loadingBusinessUnits, businessUnits, selectedBusinessUnitId, loading, loadedAgingBusinessUnitId, agingData, clearGlobalSearchTarget])

  const totalPages = Math.max(1, Math.ceil(agingData.length / itemsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginatedData = agingData.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  )

  const totals = agingData.reduce((acc, curr) => {
    return {
      current: acc.current + curr.current,
      one_to_thirty: acc.one_to_thirty + curr.one_to_thirty,
      thirty_one_to_sixty: acc.thirty_one_to_sixty + curr.thirty_one_to_sixty,
      sixty_one_to_ninety: acc.sixty_one_to_ninety + curr.sixty_one_to_ninety,
      ninety_plus: acc.ninety_plus + curr.ninety_plus,
      total: acc.total + curr.total_amount,
    }
  }, { current: 0, one_to_thirty: 0, thirty_one_to_sixty: 0, sixty_one_to_ninety: 0, ninety_plus: 0, total: 0 })

  const handleExport = () => {
    if (agingData.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alerts.warning', 'Warning'),
        message: getResource('form.noDataToExport', 'No data to export. Please select a business unit with data to export.')
      })
      return
    }

    try {
      const selectedBU = businessUnits.find(bu => bu.id === selectedBusinessUnitId)
      const buName = selectedBU?.name || selectedBusinessUnitId

      // Transform data for export
      const exportData = agingData.map((row) => ({
        [getResource('table.columns.customerName', 'Customer Name')]: row.name,
        [getResource('table.columns.code', 'Code')]: row.code,
        [getResource('table.columns.current', 'Current')]: row.current,
        [getResource('table.columns.days1to30', '1-30 Days')]: row.one_to_thirty,
        [getResource('table.columns.days31to60', '31-60 Days')]: row.thirty_one_to_sixty,
        [getResource('table.columns.days61to90', '61-90 Days')]: row.sixty_one_to_ninety,
        [getResource('table.columns.days90plus', '90+ Days')]: row.ninety_plus,
        [getResource('table.columns.total', 'Total')]: row.total_amount
      }))

      // Create worksheet
      const worksheet = XLSX.utils.json_to_sheet(exportData)
      worksheet['!cols'] = [
        { wch: 20 }, // Customer Name
        { wch: 15 }, // Code
        { wch: 14 }, // Current
        { wch: 14 }, // 1-30 Days
        { wch: 14 }, // 31-60 Days
        { wch: 14 }, // 61-90 Days
        { wch: 14 }, // 90+ Days
        { wch: 14 }  // Total
      ]

      // Add totals row
      const totalRow = {
        [getResource('table.columns.customerName', 'Customer Name')]: getResource('table.totalsRow', 'TOTALS'),
        [getResource('table.columns.code', 'Code')]: '',
        [getResource('table.columns.current', 'Current')]: totals.current,
        [getResource('table.columns.days1to30', '1-30 Days')]: totals.one_to_thirty,
        [getResource('table.columns.days31to60', '31-60 Days')]: totals.thirty_one_to_sixty,
        [getResource('table.columns.days61to90', '61-90 Days')]: totals.sixty_one_to_ninety,
        [getResource('table.columns.days90plus', '90+ Days')]: totals.ninety_plus,
        [getResource('table.columns.total', 'Total')]: totals.total
      }

      XLSX.utils.sheet_add_aoa(worksheet, [[]], { origin: -1 })
      XLSX.utils.sheet_add_json(worksheet, [totalRow], { origin: -1, skipHeader: true })

      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, getResource('export.sheetName', 'AR Aging Report'))

      // Add report info sheet
      const filterData = [
        [getResource('export.reportInfo', 'Report Info')],
        [getResource('export.exportDate', 'Export Date'), new Date().toLocaleString()],
        [getResource('export.businessUnit', 'Business Unit'), buName],
        [getResource('export.totalOverdue', 'Total Overdue'), `${(typeof summary.total_overdue === 'string' ? parseFloat(summary.total_overdue) : summary.total_overdue || 0).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} ${baseCurrency}`],
        [getResource('export.critical90Plus', 'Critical 90+ Days'), `${(typeof summary.critical_90_plus === 'string' ? parseFloat(summary.critical_90_plus) : summary.critical_90_plus || 0).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} ${baseCurrency}`],
        [getResource('export.totalOutstanding', 'Total Outstanding'), `${(typeof summary.total_outstanding === 'string' ? parseFloat(summary.total_outstanding) : summary.total_outstanding || 0).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} ${baseCurrency}`],
        [getResource('export.totalRecords', 'Total Records'), agingData.length],
        [getResource('export.generatedOn', 'Generated on'), new Date().toLocaleString()]
      ]
      const filterSheet = XLSX.utils.aoa_to_sheet(filterData)
      filterSheet['!cols'] = [{ wch: 25 }, { wch: 40 }]
      XLSX.utils.book_append_sheet(workbook, filterSheet, getResource('export.reportInfo', 'Report Info'))

      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `ARAgingReport_${buName.replace(/\s+/g, '_')}_${timestamp}.xlsx`

      XLSX.writeFile(workbook, filename)
      console.log('[ARAgingReportPage] Export successful:', filename)
    } catch (error) {
      console.error('[ARAgingReportPage] Error exporting data:', error)
      setAlert({
        isOpen: true,
        title: getResource('alerts.error', 'Error'),
        message: getResource('alerts.exportError', 'Error exporting data. Please try again.')
      })
    }
  }

  const handlePrint = () => {
    if (agingData.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alerts.warning', 'Warning'),
        message: getResource('form.noDataToOperate', 'No data to print. Please select a business unit with data.')
      })
      return
    }
    setShowPrintPreview(true)
  }

  const formatMoney = (amount: number) =>
    `${amount.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} ${baseCurrency}`

  /**
   * PDF from print-preview HTML (html2pdf) so Arabic/RTL labels render correctly.
   * jsPDF Helvetica cannot render Arabic resource strings (shows garbled symbols).
   */
  const handlePdfExport = () => {
    const selectedBU = businessUnits.find(bu => bu.id === selectedBusinessUnitId)
    const buName = selectedBU?.name || selectedBusinessUnitId

    if (agingData.length === 0) {
      setAlert({
        isOpen: true,
        title: getResource('alerts.warning', 'Warning'),
        message: getResource('form.noDataToExport', 'No data to export. Please select a business unit with data to export.')
      })
      return
    }

    const element = document.getElementById('print-content')
    if (!element) {
      setAlert({
        isOpen: true,
        title: getResource('alerts.warning', 'Warning'),
        message: getResource('form.noDataToOperate', 'No data to print. Please select a business unit with data.')
      })
      return
    }

    try {
      const timestamp = new Date().toISOString().split('T')[0]
      const opt = {
        margin: 10,
        filename: `ARAgingReport_${buName.replace(/\s+/g, '_')}_${timestamp}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const }
      }
      html2pdf().set(opt).from(element).save()
      console.log('[ARAgingReportPage] PDF export started:', opt.filename)
    } catch (error) {
      console.error('[ARAgingReportPage] Error generating PDF:', error)
      setAlert({
        isOpen: true,
        title: getResource('alerts.error', 'Error'),
        message: getResource('alerts.pdfError', 'Error generating PDF. Please try again.')
      })
    }
  }

  /**
   * Go to page handler
   */
  const handleGoToPage = () => {
    const pageNum = parseInt(goToPageInput, 10)
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
      setCurrentPage(pageNum)
      setGoToPageInput('')
    } else {
      setGoToPageInput('')
      toast.error(getResource('pagination.invalidPage', `Please enter a page between 1 and ${totalPages}`))
    }
  }

  return (
    <div className={SI_PAGE}>
      <div className="flex items-center justify-between gap-4 bg-white border rounded-lg p-4">
        <div className="flex items-center gap-3 min-w-0">
          <History className={`${SI_ICON} flex-shrink-0`} />
          <div className="min-w-0">
            <div className={SI_PAGE_TITLE}>{getResource('pageTitle', 'AR Aging Summary')}</div>
            <div className={SI_PAGE_DESC}>
              {getResource('pageDescription', 'Aging schedule of unpaid customer invoices as of today.')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            className={`${SI_BTN_CANCEL} flex items-center whitespace-nowrap`}
            onClick={handlePrint}
            disabled={agingData.length === 0}
          >
            <Printer size={16} className="mr-2" /> {getResource('buttons.print', 'Print')}
          </button>
          <button
            type="button"
            className={SI_BTN_EXPORT}
            onClick={handleExport}
            disabled={agingData.length === 0}
          >
            <Download size={16} className="mr-2" /> {getResource('buttons.export', 'Export')}
          </button>
        </div>
      </div>

      <div className={SI_FILTER_WRAP}>
        <label className={SI_LABEL_BLOCK}>{getResource('form.businessUnit.label', 'Select Business Unit')}</label>
        <div className="relative">
          <select
            value={selectedBusinessUnitId}
            onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
            className={SI_TOOLBAR_SELECT + ' w-full'}
            disabled={loadingBusinessUnits || scopeType === 'organization' || scopeType === 'branch'}
          >
            <option value="">{getResource('form.businessUnit.placeholder', '-- Select Business Unit --')}</option>
            {businessUnits.map((bu) => (
              <option key={bu.id} value={bu.id}>
                {bu.name}
              </option>
            ))}
          </select>
          {(scopeType === 'organization' || scopeType === 'branch') && (
            <Lock className="absolute right-2 top-2 w-4 h-4 text-yellow-500 pointer-events-none" />
          )}
        </div>
      </div>

      {error && <div className={SI_ERROR_BANNER}>{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-rose-50 border border-rose-200 p-4 rounded-lg">
          <p className="text-xs font-semibold text-rose-600 uppercase tracking-wide mb-1">
            {getResource('summary.totalOverdue', 'Total Overdue')}
          </p>
          <p className="text-2xl font-semibold text-rose-900">{(typeof summary.total_overdue === 'string' ? parseFloat(summary.total_overdue) : summary.total_overdue || 0).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</p>
        </div>
        <div className="bg-amber-50 border border-amber-200 p-4 rounded-lg">
          <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide mb-1">
            {getResource('summary.critical90days', 'Critical (90+ Days)')}
          </p>
          <p className="text-2xl font-semibold text-amber-900">{(typeof summary.critical_90_plus === 'string' ? parseFloat(summary.critical_90_plus) : summary.critical_90_plus || 0).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="font-black py-4 text-slate-700">{getResource('table.columns.customerName', 'Customer Name')}</TableHead>
              <TableHead className="text-right font-black text-slate-700">{getResource('table.columns.current', 'Current')}</TableHead>
              <TableHead className="text-right font-black text-slate-700">{getResource('table.columns.days1to30', '1 - 30 Days')}</TableHead>
              <TableHead className="text-right font-black text-slate-700">{getResource('table.columns.days31to60', '31 - 60 Days')}</TableHead>
              <TableHead className="text-right font-black text-slate-700">{getResource('table.columns.days61to90', '61 - 90 Days')}</TableHead>
              <TableHead className="text-right font-black text-slate-700">{getResource('table.columns.days90plus', '90+ Days')}</TableHead>
              <TableHead className="text-right font-black text-slate-700 bg-slate-100/50">{getResource('table.columns.total', 'Total')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="px-4 py-16 text-center text-slate-500">
                  <div className="flex items-center justify-center gap-2">
                    <div className="animate-spin w-5 h-5 border-2 border-slate-300 border-t-slate-600 rounded-full"></div>
                    {getResource('table.loading', 'Loading aging data...')}
                  </div>
                </TableCell>
              </TableRow>
            ) : agingData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="px-4 py-16 text-center text-slate-500">
                  {getResource('table.noData', 'No outstanding customer invoices found for the selected business unit.')}
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((row, idx) => {
                const total = row.current + row.one_to_thirty + row.thirty_one_to_sixty + row.sixty_one_to_ninety + row.ninety_plus
                
                return (
                  <TableRow key={(safeCurrentPage - 1) * itemsPerPage + idx} data-global-search-record={row.id} className="hover:bg-slate-50/50 border-b border-slate-100">
                    <TableCell className="font-semibold text-slate-800 py-3">{row.name}</TableCell>
                    <TableCell className="text-right font-mono text-slate-700 py-3">{row.current.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                    <TableCell className="text-right font-mono text-amber-600 font-semibold py-3">{row.one_to_thirty.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                    <TableCell className="text-right font-mono text-orange-600 font-semibold py-3">{row.thirty_one_to_sixty.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                    <TableCell className="text-right font-mono text-rose-500 font-semibold py-3">{row.sixty_one_to_ninety.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                    <TableCell className="text-right font-mono text-red-600 font-bold py-3">{row.ninety_plus.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                    <TableCell className="text-right font-black text-slate-900 bg-slate-50/30 py-3">{total.toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
          {!loading && agingData.length > 0 && (
            <tfoot className="bg-slate-900 text-white font-bold">
              <TableRow>
                <TableCell className="py-4 font-black">{getResource('table.totalsRow', 'TOTALS')}</TableCell>
                <TableCell className="text-right font-mono py-4">{((totals.current || 0)).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                <TableCell className="text-right font-mono py-4">{((totals.one_to_thirty || 0)).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                <TableCell className="text-right font-mono py-4">{((totals.thirty_one_to_sixty || 0)).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                <TableCell className="text-right font-mono py-4">{((totals.sixty_one_to_ninety || 0)).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                <TableCell className="text-right font-mono py-4">{((totals.ninety_plus || 0)).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
                <TableCell className="text-right font-mono text-xl py-4">{((totals.total || 0)).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })} {baseCurrency}</TableCell>
              </TableRow>
            </tfoot>
          )}
        </Table>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-slate-500 italic">
        <AlertCircle size={14} />
        {getResource('table.footerNote', 'Aging is calculated based on Due Date. Balance = Invoice Amount - Paid Amount from customer receipts.')}
      </div>

      {/* Pagination Controls */}
      {agingData.length > 0 && (
        <div className="flex items-center justify-between px-2 pt-4 pb-2">
          <span className="text-sm text-slate-500">
            {getResource('pagination.showing', 'Showing')} {(safeCurrentPage - 1) * itemsPerPage + 1}–{Math.min(safeCurrentPage * itemsPerPage, agingData.length)} {getResource('pagination.of', 'of')} {agingData.length} {getResource('pagination.customers', 'customers')}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 text-sm border rounded hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ← {getResource('pagination.previous', 'Previous')}
            </button>
            <span className="text-sm text-slate-600 font-medium">
              {getResource('pagination.page', 'Page')} {safeCurrentPage} {getResource('pagination.of', 'of')} {totalPages}
            </span>
            <button
              type="button"
              disabled={safeCurrentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 text-sm border rounded hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {getResource('pagination.next', 'Next')} →
            </button>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={goToPageInput}
              onChange={(e) => setGoToPageInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleGoToPage() }}
              className="w-24 px-2 py-1 text-sm border rounded"
              placeholder={getResource('pagination.goToPage', 'Go to page.')}
            />
            <button
              type="button"
              onClick={handleGoToPage}
              className="px-3 py-1 text-sm border border-blue-600 rounded bg-blue-600 text-white hover:bg-blue-700 hover:border-blue-700 transition-colors"
            >
              {getResource('pagination.go', 'Go')}
            </button>
          </div>
        </div>
      )}

      {/* Print Preview Modal */}
      {showPrintPreview && (
        <div className="fixed top-0 left-0 right-0 bottom-0 z-[99999] bg-black bg-opacity-75 flex items-start justify-center overflow-y-auto p-4">
          <div className="relative bg-white w-full max-w-4xl rounded-lg shadow-2xl my-8">
            {/* Print Preview Header */}
            <div className="bg-slate-50 border-b p-4 flex items-center justify-between sticky top-0 z-10">
              <h3 className="text-lg font-bold">{getResource('printModal.title', 'Print AR Aging Report Preview')}</h3>
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => setShowPrintPreview(false)}
                  variant="outline"
                  size="sm"
                >
                  <X size={16} />
                </Button>
              </div>
            </div>

            {/* Print Preview Content */}
            <div className="p-8 space-y-4 print-ar-aging-container" id="print-content">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">{getResource('printModal.reportTitle', 'AR AGING REPORT')}</h2>
                <p className="text-sm text-slate-600">{new Date().toLocaleString()}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-100 p-3 rounded">
                  <p className="text-xs font-semibold text-gray-600 uppercase">{getResource('summary.totalOverdue', 'Total Overdue')}</p>
                  <p className="text-xl font-bold text-gray-900">{formatMoney(typeof summary.total_overdue === 'string' ? parseFloat(summary.total_overdue) : summary.total_overdue || 0)}</p>
                </div>
                <div className="bg-gray-100 p-3 rounded">
                  <p className="text-xs font-semibold text-gray-600 uppercase">{getResource('summary.critical90days', 'Critical (90+ Days)')}</p>
                  <p className="text-xl font-bold text-gray-900">{formatMoney(typeof summary.critical_90_plus === 'string' ? parseFloat(summary.critical_90_plus) : summary.critical_90_plus || 0)}</p>
                </div>
              </div>

              <table className="w-full border-collapse border border-gray-300 text-sm">
                <thead className="bg-gray-200">
                  <tr>
                    <th className="border border-gray-300 px-3 py-2 text-left font-bold">{getResource('printTable.columns.customerName', 'Customer Name')}</th>
                    <th className="border border-gray-300 px-3 py-2 text-center font-bold">{getResource('printTable.columns.code', 'Code')}</th>
                    <th className="border border-gray-300 px-3 py-2 text-right font-bold">{getResource('printTable.columns.current', 'Current')}</th>
                    <th className="border border-gray-300 px-3 py-2 text-right font-bold">{getResource('printTable.columns.days1to30', '1-30 Days')}</th>
                    <th className="border border-gray-300 px-3 py-2 text-right font-bold">{getResource('printTable.columns.days31to60', '31-60 Days')}</th>
                    <th className="border border-gray-300 px-3 py-2 text-right font-bold">{getResource('printTable.columns.days61to90', '61-90 Days')}</th>
                    <th className="border border-gray-300 px-3 py-2 text-right font-bold">{getResource('printTable.columns.days90plus', '90+ Days')}</th>
                    <th className="border border-gray-300 px-3 py-2 text-right font-bold">{getResource('printTable.columns.total', 'Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {agingData.map((row, idx) => {
                    const total = row.current + row.one_to_thirty + row.thirty_one_to_sixty + row.sixty_one_to_ninety + row.ninety_plus
                    return (
                      <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="border border-gray-300 px-3 py-2">{row.name}</td>
                        <td className="border border-gray-300 px-3 py-2 text-center">{row.code || '-'}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(row.current)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(row.one_to_thirty)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(row.thirty_one_to_sixty)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(row.sixty_one_to_ninety)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(row.ninety_plus)}</td>
                        <td className="border border-gray-300 px-3 py-2 text-right font-mono font-bold">{formatMoney(total)}</td>
                      </tr>
                    )
                  })}
                  <tr className="bg-gray-900 text-white font-bold">
                    <td className="border border-gray-300 px-3 py-2">{getResource('table.totalsRow', 'TOTALS')}</td>
                    <td className="border border-gray-300 px-3 py-2" />
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(totals.current)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(totals.one_to_thirty)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(totals.thirty_one_to_sixty)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(totals.sixty_one_to_ninety)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(totals.ninety_plus)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatMoney(totals.total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Print Actions */}
            <div className="border-t bg-slate-50 p-4 flex justify-between">
              <Button
                onClick={() => setShowPrintPreview(false)}
                variant="outline"
              >
                {getResource('buttons.close', 'Close')}
              </Button>
              <div className="flex gap-2">
                <Button
                  onClick={handlePdfExport}
                  className="bg-slate-900 text-white"
                >
                  {getResource('buttons.downloadPDF', 'Download PDF')}
                </Button>
                <Button
                  onClick={() => window.print()}
                  className="bg-blue-600 text-white"
                >
                  {getResource('buttons.print', 'Print')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Alert Dialog */}
      <AlertDialog open={alert.isOpen} onOpenChange={(open) => !open && setAlert({ ...alert, isOpen: false })}>
        <AlertDialogContent>
          <AlertDialogDescription>
            <h2 className="text-lg font-bold text-slate-900 mb-2">{alert.title}</h2>
            <p className="text-slate-700">{alert.message}</p>
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setAlert({ ...alert, isOpen: false })}>
              {getResource('buttons.ok', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default ARAgingReportPage
