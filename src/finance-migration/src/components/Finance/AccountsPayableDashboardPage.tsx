import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Download, Printer } from 'lucide-react'
import * as XLSX from 'xlsx'
import { useAuth } from '@/context/AuthContext'
import { apiFetch } from '@/services/api'
import { getResourcesAsArray, getOrgSettings } from '@/services/orgSettingsApi'
import { loadBusinessUnitsForUser } from '@/services/userScopedUnitsLoader'
import type { BusinessUnitData } from '@/services/businessUnitsApi'
import { useLocalizationStore } from '@/stores/localizationStore'

interface ApiSupplierAgingRow {
  id?: unknown
  supplier_id?: unknown
  supplier_name?: unknown
  name?: unknown
  current?: unknown
  one_to_thirty?: unknown
  days_1_30?: unknown
  thirty_one_to_sixty?: unknown
  days_31_60?: unknown
  sixty_one_to_ninety?: unknown
  days_61_90?: unknown
  ninety_plus?: unknown
  total_amount?: unknown
}

interface SupplierAgingRow {
  id: string
  name: string
  current: number
  days1To30: number
  days31To60: number
  days61To90: number
  days90Plus: number
  total: number
}

interface AgingReportResponse {
  success?: boolean
  message?: string
  data?: {
    suppliers?: ApiSupplierAgingRow[]
  }
}

const PAGE_SIZE = 10
const AP_AGING_MENU_ID = 12105

function num(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export default function AccountsPayableDashboardPage() {
  const { organization, user, language } = useAuth()
  const scopeType = user?.scope_type || 'organization'
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  const [resources, setResources] = useState<Record<string, string>>({})
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState('')
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [businessUnitsError, setBusinessUnitsError] = useState<string | null>(null)
  const [rows, setRows] = useState<SupplierAgingRow[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [baseCurrency, setBaseCurrency] = useState('INR')
  const [currentPage, setCurrentPage] = useState(1)
  const [goToPageInput, setGoToPageInput] = useState('')

  const getResource = useCallback(
    (key: string, fallback: string) => resources[key] ?? fallback,
    [resources],
  )

  useEffect(() => {
    let cancelled = false
    const loadResources = async () => {
      if (!organization?.id) return
      try {
        const resourceRows = await getResourcesAsArray(
          String(organization.id),
          language || 'en',
          AP_AGING_MENU_ID,
        )
        if (cancelled) return
        setResources(Object.fromEntries(resourceRows.map((row: any) => [row.resource_key, row.resource_value])))
      } catch (error) {
        console.error('[AccountsPayableDashboardPage] Failed to load labels:', error)
      }
    }
    void loadResources()
    return () => {
      cancelled = true
    }
  }, [language, organization?.id])

  useEffect(() => {
    let cancelled = false
    const loadSettings = async () => {
      if (!organization?.id) return
      try {
        const settings = await getOrgSettings(String(organization.id))
        if (!cancelled && settings?.baseCurrency) setBaseCurrency(settings.baseCurrency)
      } catch (error) {
        console.error('[AccountsPayableDashboardPage] Failed to load currency settings:', error)
      }
    }
    void loadSettings()
    return () => {
      cancelled = true
    }
  }, [organization?.id])

  useEffect(() => {
    let cancelled = false
    const loadBusinessUnits = async () => {
      setLoadingBusinessUnits(true)
      setBusinessUnitsError(null)
      try {
        const units = await loadBusinessUnitsForUser()
        if (cancelled) return
        setBusinessUnits(units)
        if (units.length === 0) {
          setSelectedBusinessUnitId('')
          setBusinessUnitsError('No business unit is available for the current organization.')
          return
        }
        setSelectedBusinessUnitId((current) => {
          if (scopeType === 'organization' || scopeType === 'branch') return String(units[0].id)
          return units.some((unit) => String(unit.id) === current)
            ? current
            : String(units[0].id)
        })
      } catch (error) {
        if (cancelled) return
        console.error('[AccountsPayableDashboardPage] Failed to load business units:', error)
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
        setBusinessUnitsError(error instanceof Error ? error.message : 'Failed to load business units.')
      } finally {
        if (!cancelled) setLoadingBusinessUnits(false)
      }
    }
    void loadBusinessUnits()
    return () => {
      cancelled = true
    }
  }, [scopeType])

  useEffect(() => {
    setCurrentPage(1)
    setGoToPageInput('')
  }, [selectedBusinessUnitId])

  useEffect(() => {
    if (!selectedBusinessUnitId) {
      setRows([])
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    setLoadError(null)
    setActionError(null)
    void (async () => {
      try {
        const response = await apiFetch<AgingReportResponse>(
          `/ap/aging-report?businessUnitId=${encodeURIComponent(selectedBusinessUnitId)}`,
        )
        if (!response.success || !Array.isArray(response.data?.suppliers)) {
          throw new Error(response.message || 'The accounts payable aging response is invalid.')
        }

        const supplierRows = response.data.suppliers.map((row, index) => {
          const current = num(row.current)
          const days1To30 = num(row.one_to_thirty ?? row.days_1_30)
          const days31To60 = num(row.thirty_one_to_sixty ?? row.days_31_60)
          const days61To90 = num(row.sixty_one_to_ninety ?? row.days_61_90)
          const days90Plus = num(row.ninety_plus)
          const calculatedTotal = current + days1To30 + days31To60 + days61To90 + days90Plus
          return {
            id: String(row.supplier_id ?? row.id ?? index),
            name: String(row.supplier_name ?? row.name ?? '—'),
            current,
            days1To30,
            days31To60,
            days61To90,
            days90Plus,
            total: row.total_amount == null ? calculatedTotal : num(row.total_amount),
          }
        }).sort((first, second) => first.name.localeCompare(second.name))

        if (!cancelled) setRows(supplierRows)
      } catch (error) {
        if (cancelled) return
        console.error('[AccountsPayableDashboardPage] Failed to load aging report:', error)
        setRows([])
        setLoadError(error instanceof Error ? error.message : 'Failed to load the accounts payable aging report.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedBusinessUnitId])

  const totals = useMemo(() => rows.reduce(
    (accumulator, row) => ({
      current: accumulator.current + row.current,
      days1To30: accumulator.days1To30 + row.days1To30,
      days31To60: accumulator.days31To60 + row.days31To60,
      days61To90: accumulator.days61To90 + row.days61To90,
      days90Plus: accumulator.days90Plus + row.days90Plus,
      total: accumulator.total + row.total,
    }),
    { current: 0, days1To30: 0, days31To60: 0, days61To90: 0, days90Plus: 0, total: 0 },
  ), [rows])

  const totalOverdue = totals.days1To30 + totals.days31To60 + totals.days61To90 + totals.days90Plus
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const pageRows = rows.slice((safeCurrentPage - 1) * PAGE_SIZE, safeCurrentPage * PAGE_SIZE)
  const formatMoney = useMemo(() => {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: baseCurrency,
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
      }).format
    } catch (error) {
      console.error('[AccountsPayableDashboardPage] Unsupported currency code:', baseCurrency, error)
      return (amount: number) => `${amount.toLocaleString(undefined, {
        minimumFractionDigits: decimalPlaces,
        maximumFractionDigits: decimalPlaces,
      })} ${baseCurrency}`
    }
  }, [baseCurrency, decimalPlaces])

  const handleGoToPage = () => {
    const page = Number.parseInt(goToPageInput, 10)
    if (!Number.isInteger(page) || page < 1 || page > totalPages) {
      setActionError(`Enter a page number from 1 to ${totalPages}.`)
      return
    }
    setCurrentPage(page)
    setGoToPageInput('')
    setActionError(null)
  }

  const handleExport = () => {
    if (rows.length === 0) return
    setActionError(null)
    try {
      const selectedUnit = businessUnits.find((unit) => String(unit.id) === selectedBusinessUnitId)
      const columns = [
        getResource('table.columns.supplierName', 'Supplier Name'),
        getResource('table.columns.current', 'Current'),
        getResource('table.columns.days1to30', '1 - 30 Days'),
        getResource('table.columns.days31to60', '31 - 60 Days'),
        getResource('table.columns.days61to90', '61 - 90 Days'),
        getResource('table.columns.days90plus', '90+ Days'),
        getResource('table.columns.total', 'Total'),
      ]
      const exportRows = rows.map((row) => ({
        [columns[0]]: row.name,
        [columns[1]]: row.current,
        [columns[2]]: row.days1To30,
        [columns[3]]: row.days31To60,
        [columns[4]]: row.days61To90,
        [columns[5]]: row.days90Plus,
        [columns[6]]: row.total,
      }))
      exportRows.push({
        [columns[0]]: getResource('table.totalsRow', 'TOTALS'),
        [columns[1]]: totals.current,
        [columns[2]]: totals.days1To30,
        [columns[3]]: totals.days31To60,
        [columns[4]]: totals.days61To90,
        [columns[5]]: totals.days90Plus,
        [columns[6]]: totals.total,
      })

      const worksheet = XLSX.utils.json_to_sheet(exportRows, { header: columns })
      worksheet['!cols'] = [{ wch: 32 }, ...Array.from({ length: 6 }, () => ({ wch: 18 }))]
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'AP Aging Summary')
      const unitName = (selectedUnit?.name || 'business-unit').replace(/[^\w-]+/g, '_')
      XLSX.writeFile(workbook, `AP_Aging_Summary_${unitName}_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } catch (error) {
      console.error('[AccountsPayableDashboardPage] Failed to export report:', error)
      setActionError(error instanceof Error ? error.message : 'Failed to export the accounts payable aging report.')
    }
  }

  const handlePrint = () => {
    if (rows.length === 0) return
    setActionError(null)
    const printWindow = window.open('', '_blank', 'width=1100,height=750')
    if (!printWindow) {
      setActionError('The print window was blocked. Allow pop-ups and try again.')
      return
    }

    const tableRows = rows.map((row) => `
      <tr>
        <td>${escapeHtml(row.name)}</td>
        <td>${escapeHtml(formatMoney(row.current))}</td>
        <td>${escapeHtml(formatMoney(row.days1To30))}</td>
        <td>${escapeHtml(formatMoney(row.days31To60))}</td>
        <td>${escapeHtml(formatMoney(row.days61To90))}</td>
        <td>${escapeHtml(formatMoney(row.days90Plus))}</td>
        <td><strong>${escapeHtml(formatMoney(row.total))}</strong></td>
      </tr>
    `).join('')
    const selectedUnit = businessUnits.find((unit) => String(unit.id) === selectedBusinessUnitId)
    const title = getResource('page.title', 'AP Aging Summary')

    printWindow.document.write(`<!doctype html>
      <html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
      <style>
        body{font-family:Arial,sans-serif;color:#172033;margin:28px}
        h1{font-size:22px;margin:0 0 6px}p{color:#64748b;font-size:12px}
        table{border-collapse:collapse;width:100%;font-size:11px;margin-top:18px}
        th,td{border:1px solid #cbd5e1;padding:8px;text-align:right}
        th:first-child,td:first-child{text-align:left}
        th{background:#f1f5f9}tfoot{font-weight:bold;background:#e2e8f0}
      </style></head><body>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(selectedUnit?.name || '')} · ${escapeHtml(new Date().toLocaleDateString())}</p>
      <p>Total overdue: ${escapeHtml(formatMoney(totalOverdue))} · Critical (90+ days): ${escapeHtml(formatMoney(totals.days90Plus))}</p>
      <table><thead><tr>${[
        'Supplier Name', 'Current', '1 - 30 Days', '31 - 60 Days', '61 - 90 Days', '90+ Days', 'Total',
      ].map((column) => `<th>${escapeHtml(column)}</th>`).join('')}</tr></thead>
      <tbody>${tableRows}</tbody>
      <tfoot><tr><td>TOTALS</td><td>${escapeHtml(formatMoney(totals.current))}</td>
      <td>${escapeHtml(formatMoney(totals.days1To30))}</td><td>${escapeHtml(formatMoney(totals.days31To60))}</td>
      <td>${escapeHtml(formatMoney(totals.days61To90))}</td><td>${escapeHtml(formatMoney(totals.days90Plus))}</td>
      <td>${escapeHtml(formatMoney(totals.total))}</td></tr></tfoot></table></body></html>`)
    printWindow.document.close()
    printWindow.focus()
    window.setTimeout(() => printWindow.print(), 250)
  }

  const pageError = loadError || businessUnitsError
  const firstItem = rows.length === 0 ? 0 : (safeCurrentPage - 1) * PAGE_SIZE + 1
  const lastItem = Math.min(safeCurrentPage * PAGE_SIZE, rows.length)

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-xs text-slate-500">
            <span>{getResource('breadcrumb.operations', 'Operations')}</span>
            <span aria-hidden="true">›</span>
            <span>{getResource('breadcrumb.reports', 'Reports')}</span>
            <span aria-hidden="true">›</span>
            <span className="font-medium text-slate-700">{getResource('page.title', 'AP Aging Summary')}</span>
          </nav>
          <h1 className="text-xl font-semibold text-slate-900">
            {getResource('page.title', 'AP Aging Summary')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {getResource('page.description', 'Aging schedule of unpaid supplier bills as of today.')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            disabled={loading || rows.length === 0}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-sky-700 px-3 text-sm font-medium text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            {getResource('buttons.print', 'Print')}
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={loading || rows.length === 0}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {getResource('buttons.export', 'Export')}
          </button>
        </div>
      </header>

      {pageError && (
        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {pageError}
        </div>
      )}
      {actionError && (
        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </div>
      )}

      <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-600">
            {getResource('summary.totalOverdue', 'Total Overdue')}
          </p>
          <p className="mt-1 text-2xl font-semibold text-rose-700">{formatMoney(totalOverdue)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">
            {getResource('summary.critical90days', 'Critical (90+ Days)')}
          </p>
          <p className="mt-1 text-2xl font-semibold text-amber-700">{formatMoney(totals.days90Plus)}</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-3">
          <label htmlFor="ap-aging-business-unit" className="mb-1 block text-xs font-medium text-slate-500">
            {getResource('form.businessUnit.label', 'Select Business Unit')}
          </label>
          <select
            id="ap-aging-business-unit"
            value={selectedBusinessUnitId}
            onChange={(event) => setSelectedBusinessUnitId(event.target.value)}
            disabled={loadingBusinessUnits || scopeType === 'organization' || scopeType === 'branch'}
            className="h-9 w-full max-w-[290px] rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 disabled:bg-slate-50"
          >
            {businessUnits.length === 0 ? (
              <option value="">{getResource('form.businessUnit.empty', 'No business unit available')}</option>
            ) : businessUnits.map((unit) => (
              <option key={unit.id} value={unit.id}>{unit.name}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[900px] w-full border-collapse text-xs">
            <thead className="bg-slate-50 text-[11px] text-slate-500">
              <tr>
                <th scope="col" className="px-3 py-3 text-left font-medium">{getResource('table.columns.supplierName', 'Supplier Name')}</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">{getResource('table.columns.current', 'Current')}</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">{getResource('table.columns.days1to30', '1 - 30 Days')}</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">{getResource('table.columns.days31to60', '31 - 60 Days')}</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">{getResource('table.columns.days61to90', '61 - 90 Days')}</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">{getResource('table.columns.days90plus', '90+ Days')}</th>
                <th scope="col" className="bg-slate-100/70 px-3 py-3 text-right font-semibold text-slate-600">{getResource('table.columns.total', 'Total')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="h-40 px-4 text-center text-slate-500">
                    {getResource('table.loading', 'Loading aging data...')}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="h-40 px-4 text-center text-slate-500">
                    {getResource('table.noData', 'No outstanding supplier bills found for the selected business unit.')}
                  </td>
                </tr>
              ) : pageRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-3 font-semibold text-slate-800">{row.name}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatMoney(row.current)}</td>
                  <td className="px-3 py-3 text-right font-mono text-amber-700">{formatMoney(row.days1To30)}</td>
                  <td className="px-3 py-3 text-right font-mono text-orange-700">{formatMoney(row.days31To60)}</td>
                  <td className="px-3 py-3 text-right font-mono text-rose-600">{formatMoney(row.days61To90)}</td>
                  <td className="px-3 py-3 text-right font-mono font-semibold text-red-700">{formatMoney(row.days90Plus)}</td>
                  <td className="bg-slate-50/50 px-3 py-3 text-right font-mono font-semibold text-slate-900">{formatMoney(row.total)}</td>
                </tr>
              ))}
            </tbody>
            {!loading && rows.length > 0 && (
              <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                <tr>
                  <td className="px-3 py-3">{getResource('table.totalsRow', 'TOTALS')}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatMoney(totals.current)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatMoney(totals.days1To30)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatMoney(totals.days31To60)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatMoney(totals.days61To90)}</td>
                  <td className="px-3 py-3 text-right font-mono">{formatMoney(totals.days90Plus)}</td>
                  <td className="px-3 py-3 text-right font-mono font-bold">{formatMoney(totals.total)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <div className="flex items-start gap-2 border-t border-slate-100 px-3 py-2 text-[11px] leading-5 text-slate-500">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            {getResource(
              'table.footerNote',
              'Aging is calculated based on Due Date. Balances use purchase-invoice outstanding amounts after supplier payments. On-account journal amounts cannot be included because COCOPER journal lines are not linked to suppliers.',
            )}
          </p>
        </div>

        <footer className="flex flex-col gap-3 border-t border-slate-100 px-3 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <span className="text-slate-500">
            {getResource('pagination.showing', 'Showing')} {firstItem}–{lastItem} {getResource('pagination.of', 'of')} {rows.length} {getResource('pagination.suppliers', 'suppliers')}
          </span>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                aria-label={getResource('pagination.previous', 'Previous page')}
                disabled={safeCurrentPage === 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                className="h-8 min-w-8 rounded border border-slate-300 px-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ‹
              </button>
              <span aria-current="page" className="inline-flex h-8 min-w-8 items-center justify-center rounded border border-slate-300 bg-slate-50 px-2 text-slate-700">
                {safeCurrentPage}
              </span>
              <button
                type="button"
                aria-label={getResource('pagination.next', 'Next page')}
                disabled={safeCurrentPage >= totalPages}
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                className="h-8 min-w-8 rounded border border-slate-300 px-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ›
              </button>
              <input
                aria-label={getResource('pagination.goToPage', 'Go to page')}
                type="number"
                min={1}
                max={totalPages}
                value={goToPageInput}
                onChange={(event) => setGoToPageInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleGoToPage()
                }}
                placeholder={getResource('pagination.goToPage', 'Go to page...')}
                className="h-8 w-28 rounded border border-slate-300 px-2 text-slate-700"
              />
              <button
                type="button"
                onClick={handleGoToPage}
                className="h-8 rounded bg-sky-700 px-3 font-medium text-white hover:bg-sky-800"
              >
                {getResource('pagination.go', 'Go')}
              </button>
            </div>
          )}
        </footer>
      </section>
    </div>
  )
}
