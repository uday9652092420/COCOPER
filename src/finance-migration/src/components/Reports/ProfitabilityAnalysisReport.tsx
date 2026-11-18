/**
 * File: src/components/Reports/ProfitabilityAnalysisReport.tsx
 * Purpose: Profitability Analysis report (Trial Balance-style layout)
 * Resources: Database-driven i18n via menu_id 12411 (getResourcesAsArray)
 */

import DateInput from '@/components/common/DateInput'
import React from 'react'
import { BarChart3, Filter, Printer, Download } from 'lucide-react'
import html2pdf from 'html2pdf.js'
import * as XLSX from 'xlsx'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '../../context/FiscalYearContext'
import { apiFetch, ERP_API } from '../../services/api'
import { type BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBranchesForUser, loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { listItemCategories } from '../../services/itemCategoriesApi'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'
import { getCustomers, type Customer } from '../../services/customerApi'
import {
  SI_PAGE,
  SI_PAGE_TITLE,
  SI_PAGE_DESC,
  SI_ICON,
  SI_PAGE_HEADER_BAR,
  SI_PAGE_HEADER_INNER,
  SI_FILTER_CARD,
  SI_FILTER_SECTION_TITLE,
  SI_LABEL_BLOCK,
  SI_TOOLBAR_SELECT,
  SI_FIELD,
  SI_BTN_CANCEL,
  SI_BTN_PRINT,
  SI_BTN_EXPORT,
  SI_BTN_ZATCA,
  SI_ERROR_BANNER,
  SI_PRINT_OVERLAY,
  SI_PRINT_PANEL_XL,
  SI_PRINT_HEADER,
  SI_PRINT_TITLE,
  SI_PRINT_FOOTER,
  SI_TABLE_WRAP,
} from '../../styles/salesInvoiceUiStyles'
import {
  resolveActiveFiscalYearBoundsForBusinessUnit,
  resolveDefaultFiscalDateRangeForBusinessUnit,
  type FiscalYearBounds,
} from '../../utils/fiscalYearDateFilter'

type Option = { id: string; name: string; code?: string; businessUnitId?: string }

/** Finance Reports → Profitability Analysis (menu_code MN012411, registry_key report-profitability-analysis) */
const PROFITABILITY_ANALYSIS_MENU_ID = 12411

type ProfitabilityRow = {
  /** sales_invoice_details.id — unique per grid row */
  detailId?: string
  itemCode: string
  itemName: string
  sales: number
  cogs: number
  grossProfit: number
  transport: number
  marketing: number
  netProfit: number
  profitMarginPct: number
}

export default function ProfitabilityAnalysisReport() {
  const { organization, user, language } = useAuth() as any
  const { fiscalYears, selectedFiscalYear } = useFiscalYear()
  const orgId = String(organization?.id || '')
  const scopeType = user?.scope_type || 'organization'
  const [resources, setResources] = React.useState<Record<string, string>>({})

  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  const [businessUnits, setBusinessUnits] = React.useState<BusinessUnitData[]>([])
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = React.useState<string>('')
  const [loadingBusinessUnits, setLoadingBusinessUnits] = React.useState(true)
  const [loadingBranches, setLoadingBranches] = React.useState(false)

  const [baseCurrency, setBaseCurrency] = React.useState('INR')

  // Filters
  const [branches, setBranches] = React.useState<Option[]>([])
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>('')

  const selectedBranch = React.useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId],
  )

  const effectiveBusinessUnitId = selectedBranch?.businessUnitId || selectedBusinessUnitId
  const firstBuId = effectiveBusinessUnitId || businessUnits[0]?.id || ''

  // Default to ALL dates (no filter) unless user chooses
  const [dateFrom, setDateFrom] = React.useState<string>('')
  const [dateTo, setDateTo] = React.useState<string>('')

  const selectedBuFiscalBounds = React.useMemo((): FiscalYearBounds | null => {
    if (!effectiveBusinessUnitId) return null
    return resolveActiveFiscalYearBoundsForBusinessUnit(
      fiscalYears,
      effectiveBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
  }, [effectiveBusinessUnitId, fiscalYears, selectedFiscalYear])

  React.useEffect(() => {
    if (!effectiveBusinessUnitId) {
      setDateFrom('')
      setDateTo('')
      return
    }
    const defaults = resolveDefaultFiscalDateRangeForBusinessUnit(
      fiscalYears,
      effectiveBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
    if (!defaults) return
    setDateFrom(defaults.dateFrom)
    setDateTo(defaults.dateTo)
  }, [effectiveBusinessUnitId, fiscalYears, selectedFiscalYear])

  const [categories, setCategories] = React.useState<Option[]>([])
  const [selectedCategoryId, setSelectedCategoryId] = React.useState<string>('')

  const [selectedProductId, setSelectedProductId] = React.useState<string>('')
  const [selectedProductLabel, setSelectedProductLabel] = React.useState<string>('')
  const [productSearch, setProductSearch] = React.useState<string>('')
  const [productResults, setProductResults] = React.useState<Array<{ id: string; name: string; sku?: string }>>([])
  const [productDropdownOpen, setProductDropdownOpen] = React.useState(false)
  const searchDebounceRef = React.useRef<any>(null)

  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string>('')
  const [customerSearchInput, setCustomerSearchInput] = React.useState('')
  const [customers, setCustomers] = React.useState<Customer[]>([])
  const [filteredCustomers, setFilteredCustomers] = React.useState<Customer[]>([])
  const [customerDropdownOpen, setCustomerDropdownOpen] = React.useState(false)

  // Data
  const [rows, setRows] = React.useState<ProfitabilityRow[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [showPrintPreview, setShowPrintPreview] = React.useState(false)

  const formatMoney = (amount: number) => {
    const n = Number(amount || 0)
    const abs = Math.abs(n)
    const formatted = abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return n < 0 ? `(${formatted}) ${baseCurrency}` : `${formatted} ${baseCurrency}`
  }

  const formatPct = (pct: number) => {
    const n = Number(pct || 0)
    const abs = Math.abs(n)
    const formatted = abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    return n < 0 ? `(${formatted}%)` : `${formatted}%`
  }

  const branchLabel = selectedBranchId
    ? branches.find((b) => b.id === selectedBranchId)?.name || getResource('labelEmDash', '—')
    : getResource('optionAllBranches', 'All Branches')
  const categoryLabel = selectedCategoryId
    ? categories.find((c) => c.id === selectedCategoryId)?.name || getResource('labelEmDash', '—')
    : getResource('optionAllCategories', 'All Categories')
  const productLabel =
    selectedProductLabel ||
    (selectedProductId ? getResource('labelSelectedProduct', 'Selected product') : getResource('optionAllProducts', 'All products'))
  const customerLabel = selectedCustomerId
    ? customers.find((c) => c.id === selectedCustomerId)?.name || customerSearchInput || getResource('labelEmDash', '—')
    : customerSearchInput.trim() || getResource('optionAllCustomers', 'All customers')

  const printTotals = React.useMemo(() => {
    let sales = 0
    let cogs = 0
    let gross = 0
    let transport = 0
    let marketing = 0
    let net = 0
    for (const r of rows) {
      sales += Number(r.sales) || 0
      cogs += Number(r.cogs) || 0
      gross += Number(r.grossProfit) || 0
      transport += Number(r.transport) || 0
      marketing += Number(r.marketing) || 0
      net += Number(r.netProfit) || 0
    }
    const marginPct = sales !== 0 ? (net / sales) * 100 : 0
    return { sales, cogs, gross, transport, marketing, net, marginPct }
  }, [rows])

  const handlePrint = () => {
    if (!rows.length) {
      setError(getResource('errorNoDataToPrint', 'No data to print. Apply filters and load the report first.'))
      return
    }
    setError(null)
    setShowPrintPreview(true)
  }

  const downloadProfitabilityPdf = () => {
    const element = document.querySelector('.print-profitability-analysis-container') as HTMLElement | null
    if (!element) return
    const opt = {
      margin: 10,
      filename: `ProfitabilityAnalysis_${new Date().toISOString().split('T')[0]}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { orientation: 'landscape' as const, unit: 'mm' as const, format: 'a4' as const },
    }
    html2pdf().set(opt).from(element).save()
  }

  /**
   * Export current grid to Excel (same pattern as Balance Sheet report).
   */
  const handleExport = () => {
    if (!rows.length) {
      setError(getResource('errorNoDataToExport', 'No data to export. Apply filters and load the report first.'))
      return
    }
    setError(null)
    try {
      const exportData: any[] = []
      const emDash = getResource('labelEmDash', '—')
      const colItemCode = getResource('colItemCode', 'Item Code')
      const colItemName = getResource('colItemName', 'Item Name')
      const colSales = getResource('colSales', 'Sales')
      const colCogs = getResource('colCogs', 'COGS')
      const colGrossProfit = getResource('colGrossProfit', 'Gross Profit')
      const colTransport = getResource('colTransport', 'Transport')
      const colMarketing = getResource('colMarketing', 'Marketing')
      const colNetProfit = getResource('colNetProfit', 'Net Profit')
      const colProfitMarginPctPrint = getResource('colProfitMarginPctPrint', 'Profit Margin %')

      // Single header row so Excel does not place each filter on a diagonal (json_to_sheet needs one object per row).
      exportData.push({
        [getResource('csvReport', 'Report')]: getResource('pageTitle', 'Profitability Analysis'),
        [getResource('csvBranch', 'Branch')]: branchLabel,
        [getResource('csvDateFrom', 'Date from')]: dateFrom || emDash,
        [getResource('csvDateTo', 'Date to')]: dateTo || emDash,
        [getResource('csvProductCategory', 'Product category')]: categoryLabel,
        [getResource('csvProduct', 'Product')]: productLabel,
        [getResource('csvCustomer', 'Customer')]: customerLabel,
        [getResource('csvCurrency', 'Currency')]: baseCurrency,
      })
      exportData.push({})

      rows.forEach((r) => {
        exportData.push({
          [colItemCode]: r.itemCode,
          [colItemName]: r.itemName,
          [colSales]: Number(r.sales) || 0,
          [colCogs]: Number(r.cogs) || 0,
          [colGrossProfit]: Number(r.grossProfit) || 0,
          [colTransport]: Number(r.transport) || 0,
          [colMarketing]: Number(r.marketing) || 0,
          [colNetProfit]: Number(r.netProfit) || 0,
          [colProfitMarginPctPrint]: Number(r.profitMarginPct) || 0,
        })
      })

      exportData.push({})
      exportData.push({
        [colItemCode]: getResource('csvTotal', 'TOTAL'),
        [colItemName]: `${rows.length} ${getResource('labelLinesCount', 'line(s)')}`,
        [colSales]: printTotals.sales,
        [colCogs]: printTotals.cogs,
        [colGrossProfit]: printTotals.gross,
        [colTransport]: printTotals.transport,
        [colMarketing]: printTotals.marketing,
        [colNetProfit]: printTotals.net,
        [colProfitMarginPctPrint]: printTotals.marginPct,
      })

      const worksheet = XLSX.utils.json_to_sheet(exportData)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, getResource('sheetName', 'Profitability Analysis'))

      const fileName = `ProfitabilityAnalysis_${new Date().toISOString().split('T')[0]}.xlsx`
      XLSX.writeFile(workbook, fileName)
    } catch (err) {
      console.error('[ProfitabilityAnalysisReport] Error exporting:', err)
      setError(getResource('errorExportFailed', 'Error exporting file'))
    }
  }

  React.useEffect(() => {
    const loadResources = async () => {
      if (!organization) return
      try {
        const orgIdRes = organization.id?.toString()
        if (!orgIdRes) return
        const resourcesArray = await getResourcesAsArray(orgIdRes, language || 'en', PROFITABILITY_ANALYSIS_MENU_ID)
        const resourcesMap: Record<string, string> = {}
        resourcesArray.forEach((r: { resource_key?: string; resourceKey?: string; resource_value?: string; resourceValue?: string }) => {
          const key = r.resource_key ?? r.resourceKey
          const value = r.resource_value ?? r.resourceValue
          if (key) resourcesMap[String(key)] = value != null ? String(value) : ''
        })
        setResources(resourcesMap)
      } catch (err) {
        console.error('[ProfitabilityAnalysisReport] Error loading resources:', err)
      }
    }
    void loadResources()
  }, [organization, language])

  // Load base currency (same procedure used across app, e.g. PurchaseInvoiceModal)
  React.useEffect(() => {
    let mounted = true
    const run = async () => {
      try {
        if (!organization?.id) {
          if (mounted) setBaseCurrency('INR')
          return
        }
        const settings = await getOrgSettings(organization.id.toString())
        if (mounted) setBaseCurrency('INR')
      } catch {
        if (mounted) setBaseCurrency('INR')
      }
    }
    run()
    return () => {
      mounted = false
    }
  }, [organization])

  /**
   * Load business units using the shared user-scoped loader (same pattern as EInvoiceDetails.tsx).
   */
  React.useEffect(() => {
    const loadBusinessUnits = async () => {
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
              : buData[0]?.id
                ? String(buData[0].id)
                : ''
          )
        }
        console.log('[ProfitabilityAnalysisReport] Business units loaded:', buData.length)
      } catch (err) {
        console.error('[ProfitabilityAnalysisReport] Failed loading business units:', err)
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    void loadBusinessUnits()
  }, [scopeType])

  /**
   * Load branches for the logged-in user's scope (same pattern as EInvoiceDetails.tsx).
   */
  React.useEffect(() => {
    const loadBranches = async () => {
      if (!orgId || loadingBusinessUnits) return
      try {
        setLoadingBranches(true)
        const branchData =
          scopeType === 'organization'
            ? await loadBranchesForUser()
            : selectedBusinessUnitId
              ? await loadBranchesForUser(selectedBusinessUnitId)
              : await loadBranchesForUser()

        setBranches(
          (branchData || []).map((b) => ({
            id: String(b.id ?? ''),
            name: String(b.name ?? b.code ?? ''),
            code: b.code ? String(b.code) : undefined,
            businessUnitId: String(b.businessUnitId ?? ''),
          }))
        )

        if (scopeType === 'branch') {
          setSelectedBranchId(branchData[0]?.id ? String(branchData[0].id) : '')
        } else {
          setSelectedBranchId((prev) =>
            branchData.some((br) => String(br.id) === prev) ? prev : ''
          )
        }

        console.log('[ProfitabilityAnalysisReport] Branches loaded:', branchData.length)
      } catch (err) {
        console.error('[ProfitabilityAnalysisReport] Failed loading branches:', err)
        setBranches([])
        if (scopeType === 'branch') {
          setSelectedBranchId('')
        }
      } finally {
        setLoadingBranches(false)
      }
    }
    void loadBranches()
  }, [orgId, scopeType, selectedBusinessUnitId, loadingBusinessUnits])

  // Load product categories for the scoped business unit
  React.useEffect(() => {
    let mounted = true
    const run = async () => {
      if (!orgId || !firstBuId) {
        if (mounted) setCategories([])
        return
      }
      try {
        const catList = await listItemCategories(orgId, firstBuId).then((r: any[]) => r || [])
        if (!mounted) return
        setCategories(
          (catList || []).map((c: any) => ({
            id: String(c.id ?? c.category_id ?? ''),
            name: String(c.nameEn ?? c.name ?? c.category_name ?? ''),
          }))
        )
      } catch (e: any) {
        if (!mounted) return
        console.warn('[ProfitabilityAnalysisReport] Failed loading categories', e)
        setCategories([])
      }
    }
    run()
    return () => {
      mounted = false
    }
  }, [orgId, firstBuId])

  // Load customers using the same API as Receipt Voucher (getCustomers by BU, then filter locally)
  React.useEffect(() => {
    let mounted = true
    const run = async () => {
      if (!firstBuId) {
        setCustomers([])
        setFilteredCustomers([])
        setSelectedCustomerId('')
        setCustomerSearchInput('')
        return
      }
      try {
        const list = await getCustomers(firstBuId, false)
        if (!mounted) return
        setCustomers(list || [])
        setFilteredCustomers(list || [])
      } catch {
        if (!mounted) return
        setCustomers([])
        setFilteredCustomers([])
      }
    }
    run()
    return () => {
      mounted = false
    }
  }, [firstBuId])

  // Filter customers as user types (same as Receipt Voucher)
  React.useEffect(() => {
    if (!customerSearchInput.trim()) {
      setFilteredCustomers(customers)
      return
    }
    const term = customerSearchInput.toLowerCase()
    const filtered = customers.filter((c) => {
      const name = (c.name || '').toLowerCase()
      const code = (c.code || '').toLowerCase()
      const contact = (c.contact || '').toLowerCase()
      return name.includes(term) || code.includes(term) || contact.includes(term)
    })
    setFilteredCustomers(filtered)
  }, [customerSearchInput, customers])

  // Clear selected product label when selection cleared externally
  React.useEffect(() => {
    if (!selectedProductId) setSelectedProductLabel('')
  }, [selectedProductId])

  async function searchProducts(searchText: string) {
    if (!searchText.trim() || !orgId || !firstBuId) {
      setProductResults([])
      return
    }
    const results = await ERP_API.inventory.searchProductsForPurchaseRequisition(searchText, orgId, firstBuId)
    let products: any[] = []
    if (Array.isArray(results)) products = results
    else if (results?.data && Array.isArray(results.data)) products = results.data
    else if (results?.rows && Array.isArray(results.rows)) products = results.rows

    const normalized = products.slice(0, 10).map((p: any) => ({
      id: String(p.id ?? ''),
      name: String(p.name_en ?? p.nameEn ?? p.name ?? ''),
      sku: String(p.sku ?? p.code ?? ''),
    }))
    setProductResults(normalized)
  }

  const loadReport = async () => {
    if (dateFrom && dateTo && dateTo < dateFrom) {
      setError(getResource('errorDateRangeInvalid', 'To Date must be on or after From Date.'))
      return
    }
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      if (orgId) qs.set('orgId', orgId)
      if (selectedBranchId) qs.set('branchId', selectedBranchId)
      if (dateFrom) qs.set('dateFrom', dateFrom)
      if (dateTo) qs.set('dateTo', dateTo)
      if (selectedCategoryId) qs.set('categoryId', selectedCategoryId)
      if (selectedProductId) qs.set('productId', selectedProductId)
      if (selectedCustomerId) qs.set('customerId', selectedCustomerId)

      // Backend endpoint may not exist yet; UI is ready. If endpoint is missing, show empty grid.
      const res: any = await apiFetch(`/api/reports/profitability-analysis?${qs.toString()}`)
      const data = Array.isArray(res) ? res : res?.data || []

      const normalized: ProfitabilityRow[] = (Array.isArray(data) ? data : []).map((r: any, i: number) => ({
        detailId: String(r.detailId ?? r.detail_id ?? '') || `row-${i}`,
        itemCode: String(r.itemCode ?? r.item_code ?? r.code ?? ''),
        itemName: String(r.itemName ?? r.item_name ?? r.name ?? ''),
        sales: Number(r.sales ?? 0),
        cogs: Number(r.cogs ?? 0),
        grossProfit: Number(r.grossProfit ?? r.gross_profit ?? 0),
        transport: Number(r.transport ?? 0),
        marketing: Number(r.marketing ?? 0),
        netProfit: Number(r.netProfit ?? r.net_profit ?? 0),
        profitMarginPct: Number(r.profitMarginPct ?? r.profit_margin_pct ?? 0),
      }))

      setRows(normalized)
    } catch (e: any) {
      setRows([])
      setError(e?.message || getResource('errorFetchFailed', 'Failed to load report'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={SI_PAGE}>
      <div className={SI_PAGE_HEADER_BAR}>
        <div className={SI_PAGE_HEADER_INNER}>
          <BarChart3 className={`${SI_ICON} flex-shrink-0`} size={22} />
          <div className="min-w-0">
            <div className={SI_PAGE_TITLE}>{getResource('pageTitle', 'Profitability Analysis')}</div>
            <div className={SI_PAGE_DESC}>
              {getResource('pageDescription', 'Analyze sales and profitability by item for the selected filters.')}
            </div>
          </div>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button type="button" className={`${SI_BTN_CANCEL} flex items-center text-sm`} onClick={handlePrint}>
            <Printer size={14} className="mr-2" /> {getResource('buttonPrint', 'Print')}
          </button>
          <button type="button" className={SI_BTN_EXPORT} onClick={handleExport}>
            <Download size={14} className="mr-2" /> {getResource('buttonExport', 'Export')}
          </button>
        </div>
      </div>

      <div className={SI_FILTER_CARD}>
        <h3 className={SI_FILTER_SECTION_TITLE}>
          <Filter size={16} /> {getResource('sectionFilters', 'Filters')}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {/* Branch */}
          <div className="space-y-2">
            <label className={SI_LABEL_BLOCK}>{getResource('labelBranch', 'Branch')}</label>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              disabled={loadingBranches || loadingBusinessUnits || scopeType === 'branch'}
              className={
                SI_TOOLBAR_SELECT +
                ' w-full disabled:!opacity-100 disabled:!text-slate-900 disabled:bg-slate-50 disabled:cursor-not-allowed'
              }
            >
              <option value="">{getResource('optionAllBranches', 'All Branches')}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date From */}
          <div className="space-y-2">
            <label className={SI_LABEL_BLOCK}>{getResource('labelDateFrom', 'Date From')}</label>
            <DateInput
              value={dateFrom}
              min={selectedBuFiscalBounds?.startDate || undefined}
              max={dateTo || selectedBuFiscalBounds?.endDate || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
              className={SI_FIELD}
            />
          </div>

          {/* Date To */}
          <div className="space-y-2">
            <label className={SI_LABEL_BLOCK}>{getResource('labelDateTo', 'Date To')}</label>
            <DateInput
              value={dateTo}
              min={dateFrom || selectedBuFiscalBounds?.startDate || undefined}
              max={selectedBuFiscalBounds?.endDate || undefined}
              onChange={(e) => setDateTo(e.target.value)}
              className={SI_FIELD}
            />
          </div>

          {/* Product Category */}
          <div className="space-y-2">
            <label className={SI_LABEL_BLOCK}>{getResource('labelProductCategory', 'Product Category')}</label>
            <select
              value={selectedCategoryId}
              onChange={(e) => {
                setSelectedCategoryId(e.target.value)
                setSelectedProductId('')
              }}
              className={SI_TOOLBAR_SELECT + ' w-full'}
            >
              <option value="">{getResource('optionAllCategories', 'All Categories')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Product */}
          <div className="space-y-2">
            <label className={SI_LABEL_BLOCK}>{getResource('labelProduct', 'Product')}</label>
            <div className="relative">
              <input
                value={selectedProductLabel || productSearch}
                placeholder={getResource('placeholderSearchProduct', 'Search product...')}
                onChange={(e) => {
                  const v = e.target.value
                  setSelectedProductId('')
                  setSelectedProductLabel('')
                  setProductSearch(v)
                  if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
                  if (!v.trim()) {
                    setProductDropdownOpen(false)
                    setProductResults([])
                    return
                  }
                  setProductDropdownOpen(true)
                  searchDebounceRef.current = setTimeout(() => {
                    searchProducts(v).catch(() => setProductResults([]))
                  }, 300)
                }}
                onFocus={() => {
                  if ((productSearch || '').trim().length > 0) setProductDropdownOpen(true)
                }}
                onBlur={() => {
                  // allow click selection first
                  setTimeout(() => setProductDropdownOpen(false), 150)
                }}
                className={SI_TOOLBAR_SELECT + ' w-full'}
              />

              {productDropdownOpen && productResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded shadow-2xl z-50 max-h-60 overflow-y-auto">
                  {productResults.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSelectedProductId(p.id)
                        setSelectedProductLabel(p.name)
                        setProductSearch('')
                        setProductDropdownOpen(false)
                        setProductResults([])
                      }}
                      className="w-full text-left px-3 py-3 hover:bg-slate-50 border-b last:border-b-0 text-sm transition-colors"
                    >
                      <div className="font-medium text-slate-700">{p.name}</div>
                      <div className="text-xs text-slate-500 mt-1">{p.sku || ''}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {/* Customer (search like Receipt Voucher) */}
          <div className="space-y-2 md:col-span-2">
            <label className={SI_LABEL_BLOCK}>{getResource('labelCustomer', 'Customer')}</label>
            <div className="relative">
              <input
                value={customerSearchInput}
                placeholder={getResource('placeholderSearchCustomer', 'Search customer by name or code...')}
                onChange={(e) => {
                  setCustomerSearchInput(e.target.value)
                  setSelectedCustomerId('')
                  setCustomerDropdownOpen(true)
                }}
                onFocus={() => setCustomerDropdownOpen(true)}
                onBlur={() => setTimeout(() => setCustomerDropdownOpen(false), 150)}
                className={SI_TOOLBAR_SELECT + ' w-full'}
              />

              {customerDropdownOpen && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded shadow-2xl z-50 max-h-60 overflow-y-auto">
                  {filteredCustomers.length === 0 ? (
                    <div className="px-3 py-3 text-sm text-slate-500">
                      {getResource('messageNoCustomersFound', 'No customers found')}
                    </div>
                  ) : (
                    filteredCustomers.slice(0, 10).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSelectedCustomerId(c.id)
                          setCustomerSearchInput(c.name ? (c.code ? `${c.name}` : c.name) : '')
                          setCustomerDropdownOpen(false)
                        }}
                        className="w-full text-left px-3 py-3 hover:bg-slate-50 border-b last:border-b-0 text-sm transition-colors"
                      >
                        <div className="font-medium text-slate-700">{c.name || '-'}</div>
                        <div className="text-xs text-slate-500 mt-1">
                          {c.code ? `${getResource('labelCustomerCode', 'Code:')} ${c.code}` : ''}
                          {c.contact ? ` | ${getResource('labelCustomerContact', 'Contact:')} ${c.contact}` : ''}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-3 flex items-end justify-end gap-2">
            <button
              type="button"
              className={SI_BTN_CANCEL}
              onClick={() => {
                if (scopeType !== 'branch') setSelectedBranchId('')
                setSelectedCategoryId('')
                setSelectedProductId('')
                setSelectedCustomerId('')
                if (selectedBuFiscalBounds) {
                  setDateFrom(selectedBuFiscalBounds.startDate)
                  setDateTo(selectedBuFiscalBounds.endDate)
                } else {
                  setDateFrom('')
                  setDateTo('')
                }
              }}
            >
              {getResource('buttonReset', 'Reset')}
            </button>
            <button type="button" className={SI_BTN_ZATCA} onClick={loadReport} disabled={loading}>
              {loading ? getResource('buttonLoading', 'Loading…') : getResource('buttonApply', 'Apply')}
            </button>
          </div>
        </div>

        {error && <div className={SI_ERROR_BANNER}>{error}</div>}
      </div>

      {/* Grid */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-slate-50 border-b">
          <CardTitle className="text-sm font-bold text-slate-700 uppercase tracking-wider">
            {getResource('sectionResults', 'Results')}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-200 px-3 py-2 text-left font-bold">{getResource('colItemCode', 'Item Code')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-left font-bold">{getResource('colItemName', 'Item Name')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-right font-bold">{getResource('colSales', 'Sales')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-right font-bold">{getResource('colCogs', 'COGS')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-right font-bold">{getResource('colGrossProfit', 'Gross Profit')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-right font-bold">{getResource('colTransport', 'Transport')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-right font-bold">{getResource('colMarketing', 'Marketing')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-right font-bold">{getResource('colNetProfit', 'Net Profit')}</th>
                  <th className="border border-slate-200 px-3 py-2 text-right font-bold">{getResource('colProfitMarginPct', 'Profit Margin%')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.detailId} className="odd:bg-white even:bg-slate-50">
                    <td className="border border-slate-200 px-3 py-2 font-mono text-slate-800">{r.itemCode}</td>
                    <td className="border border-slate-200 px-3 py-2 text-slate-700">{r.itemName}</td>
                    <td className="border border-slate-200 px-3 py-2 text-right font-mono">{formatMoney(r.sales)}</td>
                    <td className="border border-slate-200 px-3 py-2 text-right font-mono">{formatMoney(r.cogs)}</td>
                    <td className="border border-slate-200 px-3 py-2 text-right font-mono">{formatMoney(r.grossProfit)}</td>
                    <td className="border border-slate-200 px-3 py-2 text-right font-mono">{formatMoney(r.transport)}</td>
                    <td className="border border-slate-200 px-3 py-2 text-right font-mono">{formatMoney(r.marketing)}</td>
                    <td className="border border-slate-200 px-3 py-2 text-right font-mono">{formatMoney(r.netProfit)}</td>
                    <td className="border border-slate-200 px-3 py-2 text-right font-mono">{formatPct(r.profitMarginPct)}</td>
                  </tr>
                ))}

                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="border border-slate-200 px-3 py-10 text-center text-slate-500">
                      {getResource('messageNoData', 'No data found. Apply filters to load results.')}
                    </td>
                  </tr>
                )}

                {loading && (
                  <tr>
                    <td colSpan={9} className="border border-slate-200 px-3 py-10 text-center text-slate-500">
                      {getResource('messageLoading', 'Loading…')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Print preview (same pattern as Balance Sheet report) */}
      {showPrintPreview && (
        <div className={SI_PRINT_OVERLAY}>
          <div className={SI_PRINT_PANEL_XL}>
            <div className={SI_PRINT_HEADER}>
              <h3 className={SI_PRINT_TITLE}>{getResource('printPreviewTitle', 'Profitability Analysis — Print Preview')}</h3>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setShowPrintPreview(false)} className={SI_BTN_CANCEL}>
                  {getResource('buttonClose', 'Close')}
                </button>
                <button type="button" onClick={downloadProfitabilityPdf} className={SI_BTN_EXPORT}>
                  <Download size={14} className="mr-2" />
                  {getResource('buttonDownloadPdf', 'Download PDF')}
                </button>
              </div>
            </div>

            <div className="w-full bg-white p-8 overflow-hidden print-profitability-analysis-container">
              <div className="mb-8 pb-6 border-b-2 border-slate-300">
                <h1 className="text-3xl font-bold text-slate-900 mb-2">{getResource('pageTitle', 'Profitability Analysis')}</h1>
                <p className="text-slate-500 text-sm mb-6">
                  {getResource('printPageDescription', 'Sales and profitability by invoice line for the selected filters.')}
                </p>

                <div className="grid grid-cols-2 gap-6 text-sm">
                  <div className="space-y-2">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelBranch', 'Branch:')}</span>
                      <span className="text-slate-600">{branchLabel}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelDateFrom', 'Date from:')}</span>
                      <span className="text-slate-600">{dateFrom || getResource('labelEmDash', '—')}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelDateTo', 'Date to:')}</span>
                      <span className="text-slate-600">{dateTo || getResource('labelEmDash', '—')}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelCategory', 'Category:')}</span>
                      <span className="text-slate-600">{categoryLabel}</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelProduct', 'Product:')}</span>
                      <span className="text-slate-600">{productLabel}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelCustomer', 'Customer:')}</span>
                      <span className="text-slate-600">{customerLabel}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelGenerated', 'Generated:')}</span>
                      <span className="text-slate-600">{new Date().toLocaleString()}</span>
                    </div>
                    <div className="flex">
                      <span className="font-semibold text-slate-700 w-36">{getResource('printLabelCurrency', 'Currency:')}</span>
                      <span className="text-slate-600">{baseCurrency}</span>
                    </div>
                  </div>
                </div>
              </div>

              <h2 className="text-lg font-bold text-slate-900 mb-4 pb-2 border-b-2 border-slate-200">
                {getResource('sectionResultsUpper', 'RESULTS')}
              </h2>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-200">
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('colItemCode', 'Item Code')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-left font-semibold">{getResource('colItemName', 'Item Name')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('colSales', 'Sales')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('colCogs', 'COGS')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('colGrossProfit', 'Gross Profit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('colTransport', 'Transport')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('colMarketing', 'Marketing')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('colNetProfit', 'Net Profit')}</th>
                    <th className="border border-slate-300 px-3 py-2 text-right font-semibold">{getResource('colProfitMarginPctPrint', 'Profit Margin %')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`print-${r.detailId}`} className="bg-white">
                      <td className="border border-slate-300 px-3 py-2 font-mono text-slate-800">{r.itemCode}</td>
                      <td className="border border-slate-300 px-3 py-2 text-slate-700">{r.itemName}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono">{formatMoney(r.sales)}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono">{formatMoney(r.cogs)}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono">{formatMoney(r.grossProfit)}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono">{formatMoney(r.transport)}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono">{formatMoney(r.marketing)}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono">{formatMoney(r.netProfit)}</td>
                      <td className="border border-slate-300 px-3 py-2 text-right font-mono">{formatPct(r.profitMarginPct)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-900 text-white font-bold">
                    <td className="border border-slate-300 px-3 py-3" colSpan={2}>
                      {getResource('labelTotal', 'Total')} ({rows.length} {getResource('labelLines', 'lines')})
                    </td>
                    <td className="border border-slate-300 px-3 py-3 text-right font-mono">{formatMoney(printTotals.sales)}</td>
                    <td className="border border-slate-300 px-3 py-3 text-right font-mono">{formatMoney(printTotals.cogs)}</td>
                    <td className="border border-slate-300 px-3 py-3 text-right font-mono">{formatMoney(printTotals.gross)}</td>
                    <td className="border border-slate-300 px-3 py-3 text-right font-mono">{formatMoney(printTotals.transport)}</td>
                    <td className="border border-slate-300 px-3 py-3 text-right font-mono">{formatMoney(printTotals.marketing)}</td>
                    <td className="border border-slate-300 px-3 py-3 text-right font-mono">{formatMoney(printTotals.net)}</td>
                    <td className="border border-slate-300 px-3 py-3 text-right font-mono">{formatPct(printTotals.marginPct)}</td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-8 pt-4 border-t text-center text-xs text-slate-500">
                <p>
                  {getResource('messagePrintFooterPart1', 'This is a computer-generated report. Printed from ')}
                  {getResource('pageTitle', 'Profitability Analysis')}
                  {getResource('messagePrintFooterPart2', ' on ')}
                  {new Date().toLocaleString()}.
                </p>
              </div>
            </div>

            <div className={SI_PRINT_FOOTER}>
              <button type="button" onClick={() => setShowPrintPreview(false)} className={SI_BTN_CANCEL}>
                {getResource('buttonClosePreview', 'Close Preview')}
              </button>
              <button type="button" onClick={downloadProfitabilityPdf} className={SI_BTN_PRINT}>
                <Download size={14} className="mr-2" />
                {getResource('buttonDownloadPdf', 'Download PDF')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
