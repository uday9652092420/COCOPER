/**
 * File: src/components/Reports/TaxSummaryReport.tsx
 * Purpose: Provides a dynamic summary of tax liabilities and collections.
 * Resources: Database-driven i18n via menu_id 12404 (getResourcesAsArray)
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useState } from 'react'
import { FileText, Download, Printer, Filter, Calculator, ArrowUpRight } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { Badge } from '../ui/badge'
import { useTaxStore } from '../../stores/taxStore'
import { useAuth } from '@/context/AuthContext'
import { type BusinessUnitData } from '@/services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import { useLocalizationStore } from '../../stores/localizationStore'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'
import { useFiscalYear } from '../../context/FiscalYearContext'
import {
  resolveActiveFiscalYearBoundsForBusinessUnit,
  resolveDefaultFiscalDateRangeForBusinessUnit,
  type FiscalYearBounds,
} from '../../utils/fiscalYearDateFilter'
import {
  SI_PAGE,
  SI_PAGE_TITLE,
  SI_PAGE_DESC,
  SI_ICON,
  SI_PAGE_HEADER_BAR,
  SI_PAGE_HEADER_INNER,
  SI_FILTER_WRAP,
  SI_LABEL_BLOCK,
  SI_TOOLBAR_SELECT,
  SI_FIELD,
  SI_BTN_CANCEL,
  SI_BTN_PRINT,
  SI_BTN_EXPORT,
  SI_BTN_ZATCA,
  SI_ERROR_BANNER,
  SI_DATE_POPOVER,
  SI_TABLE_WRAP,
} from '../../styles/salesInvoiceUiStyles'

/** Finance Reports → Tax Summary Report (menu_code MN012404, registry_key report-tax-summary) */
const TAX_SUMMARY_MENU_ID = 12404

export default function TaxSummaryReport() {
  const { organization, language, user } = useAuth()
  const scopeType = user?.scope_type || 'organization'
  const [showDateFilter, setShowDateFilter] = useState(false)
  const [dateRange, setDateRange] = useState({ from: '', to: '' })
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [transactionType, setTransactionType] = useState<'B2B' | 'B2C'>('B2B')
  const [baseCurrency, setBaseCurrency] = useState('INR')
  const [resources, setResources] = useState<Record<string, string>>({})
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)

  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  const {
    salesTaxSummary,
    totalTaxableSales,
    totalSalesTax,
    loading,
    error,
    dateFrom,
    dateTo,
    selectedBusinessUnitId,
    fetchTaxSummary,
    setDateRange: setStoreDateRange,
    setBusinessUnitFilter,
  } = useTaxStore()

  const orgId = organization?.id?.toString() || ''
  const totalTaxLiability = totalSalesTax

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

  const formatAmount = (value: number) => {
    const safeValue = Number(value) || 0
    return `${safeValue.toLocaleString(undefined, {
      minimumFractionDigits: decimalPlaces,
      maximumFractionDigits: decimalPlaces,
    })} ${baseCurrency}`
  }

  useEffect(() => {
    const loadResources = async () => {
      if (!organization) return
      try {
        const orgIdRes = organization.id?.toString()
        if (!orgIdRes) return
        const resourcesArray = await getResourcesAsArray(orgIdRes, language || 'en', TAX_SUMMARY_MENU_ID)
        const resourcesMap: Record<string, string> = {}
        resourcesArray.forEach((r: { resource_key?: string; resourceKey?: string; resource_value?: string; resourceValue?: string }) => {
          const key = r.resource_key ?? r.resourceKey
          const value = r.resource_value ?? r.resourceValue
          if (key) resourcesMap[String(key)] = value != null ? String(value) : ''
        })
        setResources(resourcesMap)
      } catch (err) {
        console.error('[TaxSummaryReport] Error loading resources:', err)
      }
    }
    void loadResources()
  }, [organization, language])

  useEffect(() => {
    const loadBusinessUnits = async () => {
      try {
        setLoadingBusinessUnits(true)
        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)
        if (scopeType === 'organization' || scopeType === 'branch') {
          setBusinessUnitFilter(buData[0]?.id ? String(buData[0].id) : null)
        } else if (selectedBusinessUnitId && !buData.some((bu) => String(bu.id) === selectedBusinessUnitId)) {
          setBusinessUnitFilter(null)
        }
      } catch (err) {
        console.error('[TaxSummaryReport] Error loading business units:', err)
        setBusinessUnits([])
        if (scopeType === 'organization' || scopeType === 'branch') {
          setBusinessUnitFilter(null)
        }
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    void loadBusinessUnits()
  }, [scopeType])

  // When selected business unit or fiscal years change, set default date range
  useEffect(() => {
    if (!selectedBusinessUnitId) {
      setDateRange({ from: '', to: '' })
      return
    }
    const defaults = resolveDefaultFiscalDateRangeForBusinessUnit(
      fiscalYears,
      selectedBusinessUnitId,
      undefined,
      selectedFiscalYear,
    )
    if (!defaults) return
    setDateRange({ from: defaults.dateFrom, to: defaults.dateTo })
  }, [selectedBusinessUnitId, fiscalYears, selectedFiscalYear])

  useEffect(() => {
    if (!orgId || loadingBusinessUnits) return
    if ((scopeType === 'organization' || scopeType === 'branch') && !selectedBusinessUnitId) return
    fetchTaxSummary(orgId, selectedBusinessUnitId || undefined, dateFrom || undefined, dateTo || undefined, transactionType)
  }, [orgId, selectedBusinessUnitId, dateFrom, dateTo, transactionType, fetchTaxSummary, loadingBusinessUnits, scopeType])

  useEffect(() => {
    let mounted = true

    async function loadBaseCurrency() {
      try {
        if (!orgId) {
          if (mounted) setBaseCurrency('INR')
          return
        }

        const selectedBU = businessUnits.find((unit) => unit.id === selectedBusinessUnitId)
        const targetOrgId = selectedBU?.org_id || orgId
        const settings = await getOrgSettings(targetOrgId)

        if (mounted && settings?.baseCurrency) {
          setBaseCurrency('INR')
        } else if (mounted) {
          setBaseCurrency('INR')
        }
      } catch (err) {
        console.warn('[TaxSummaryReport] Failed to load base currency:', err)
        if (mounted) {
          setBaseCurrency('INR')
        }
      }
    }

    loadBaseCurrency()

    return () => {
      mounted = false
    }
  }, [orgId, selectedBusinessUnitId, businessUnits])

  const handleApplyDateFilter = () => {
    if (dateRange.from && dateRange.to && dateRange.to < dateRange.from) {
      return
    }
    if (dateRange.from || dateRange.to) {
      setStoreDateRange(dateRange.from || null, dateRange.to || null)
      setShowDateFilter(false)
    }
  }

  const handleClearDateFilter = () => {
    setDateRange({ from: '', to: '' })
    setStoreDateRange(null, null)
    setShowDateFilter(false)
  }

  const handleExportCSV = () => {
    const selectedBUName =
      businessUnits.find((unit) => unit.id === selectedBusinessUnitId)?.name ||
      getResource('optionAllBusinessUnits', 'All Business Units')

    const headers = [
      getResource('colTaxName', 'Tax Name'),
      getResource('colType', 'Type'),
      getResource('colTaxRate', 'Tax Rate'),
      getResource('colTaxableAmount', 'Taxable Amount'),
      getResource('colTaxAmount', 'Tax Amount'),
    ]

    const rows = salesTaxSummary.map((t) => [
      t.tax_name,
      t.tax_type,
      `${t.tax_rate}%`,
      t.taxable_amount.toFixed(decimalPlaces),
      t.tax_amount.toFixed(decimalPlaces),
    ])

    const summaryRows = [
      [getResource('csvBusinessUnit', 'Business Unit'), selectedBUName],
      [getResource('csvTransactionType', 'Transaction Type'), transactionType],
      [],
      [getResource('csvTotalSalesAmount', 'Total Sales Amount'), formatAmount(totalTaxableSales)],
      [getResource('csvSalesTaxLiability', 'Sales Tax Liability'), formatAmount(totalSalesTax)],
      [getResource('csvNumberOfTaxRates', 'Number of Tax Rates'), salesTaxSummary.length.toString()],
      [],
    ]

    const csv = [
      ...summaryRows.map((row) => row.map((cell) => `"${cell ?? ''}"`).join(',')),
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(',')),
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)

    const a = document.createElement('a')
    a.href = url
    a.download = 'tax-summary.csv'
    a.click()

    window.URL.revokeObjectURL(url)
  }

  if (error) {
    return (
      <div className={SI_PAGE}>
        <div className={SI_ERROR_BANNER}>
          <p className="font-medium">{getResource('errorLoadingTitle', 'Error loading tax summary:')}</p>
          <p>{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className={SI_PAGE}>
      <div className={SI_PAGE_HEADER_BAR}>
        <div className={SI_PAGE_HEADER_INNER}>
          <Calculator className={`${SI_ICON} flex-shrink-0`} size={22} />
          <div className="min-w-0">
            <div className={SI_PAGE_TITLE}>{getResource('pageTitle', 'Tax Summary Report')}</div>
            <div className={SI_PAGE_DESC}>
              {getResource('pageDescription', 'Sales tax summary for the current fiscal period.')}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center flex-shrink-0">
          <div className="relative">
            <select
              value={transactionType}
              onChange={(e) => setTransactionType(e.target.value as 'B2B' | 'B2C')}
              className={SI_TOOLBAR_SELECT}
            >
              <option value="B2B">{getResource('optionB2B', 'B2B')}</option>
              <option value="B2C">{getResource('optionB2C', 'B2C')}</option>
            </select>

            <button
              type="button"
              className={`${SI_BTN_CANCEL} flex items-center text-sm ml-2`}
              onClick={() => setShowDateFilter(!showDateFilter)}
              disabled={loading}
            >
              <Filter size={14} className="mr-2" /> {getResource('buttonFilterPeriod', 'Filter Period')}
            </button>

            {showDateFilter && (
              <div className={`${SI_DATE_POPOVER} right-0 left-auto`}>
                <div className="space-y-3">
                  <div>
                    <label className={SI_LABEL_BLOCK}>{getResource('labelFromDate', 'From Date')}</label>
                    <DateInput
                      value={dateRange.from}
                      onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
                      className={SI_FIELD}
                      min={selectedBuFiscalBounds?.startDate || undefined}
                      max={dateRange.to || selectedBuFiscalBounds?.endDate || undefined}
                    />
                  </div>
                  <div>
                    <label className={SI_LABEL_BLOCK}>{getResource('labelToDate', 'To Date')}</label>
                    <DateInput
                      value={dateRange.to}
                      onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
                      className={SI_FIELD}
                      min={dateRange.from || selectedBuFiscalBounds?.startDate || undefined}
                      max={selectedBuFiscalBounds?.endDate || undefined}
                    />
                  </div>
                  {dateRange.from && dateRange.to && dateRange.to < dateRange.from && (
                    <p className="text-xs text-rose-600">
                      {getResource('errorDateRangeInvalid', 'To Date must be on or after From Date.')}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={`flex-1 ${SI_BTN_ZATCA} justify-center`}
                      onClick={handleApplyDateFilter}
                    >
                      {getResource('buttonApply', 'Apply')}
                    </button>
                    <button
                      type="button"
                      className={`flex-1 ${SI_BTN_CANCEL} justify-center`}
                      onClick={handleClearDateFilter}
                    >
                      {getResource('buttonClear', 'Clear')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className={SI_BTN_EXPORT}
            onClick={handleExportCSV}
            disabled={loading}
          >
            <Download size={14} className="mr-2" /> {getResource('buttonExportCSV', 'Export CSV')}
          </button>
          <button type="button" className={`${SI_BTN_CANCEL} flex items-center text-sm`} disabled={loading}>
            <Printer size={14} className="mr-2" /> {getResource('buttonPrint', 'Print')}
          </button>
        </div>
      </div>

      <div className={SI_FILTER_WRAP}>
        <label className={SI_LABEL_BLOCK}>{getResource('labelFilterByBusinessUnit', 'Filter by Business Unit')}</label>
        <select
          value={selectedBusinessUnitId || ''}
          onChange={(e) => setBusinessUnitFilter(e.target.value || null)}
          disabled={
            loadingBusinessUnits ||
            businessUnits.length === 0 ||
            scopeType === 'organization' ||
            scopeType === 'branch'
          }
          className={
            SI_TOOLBAR_SELECT +
            ' w-full disabled:!opacity-100 disabled:!text-slate-900 disabled:bg-slate-50 disabled:cursor-not-allowed'
          }
        >
          <option value="">{getResource('optionAllBusinessUnits', 'All Business Units')}</option>
          {businessUnits.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.name}
            </option>
          ))}
        </select>
        {loadingBusinessUnits && (
          <p className="text-xs text-slate-500 mt-1">
            {getResource('messageLoadingBusinessUnits', 'Loading business units...')}
          </p>
        )}
        {businessUnits.length === 0 && !loadingBusinessUnits && (
          <p className="text-xs text-amber-600 mt-1">
            {getResource('messageNoBusinessUnits', 'No business units available')}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 bg-white border rounded-xl shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
            {getResource('labelTotalSalesAmount', 'Total Sales Amount')}
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{formatAmount(totalTaxableSales)}</p>
          <div className="flex items-center gap-1 text-emerald-600 text-xs mt-2">
            <ArrowUpRight size={12} /> {getResource('labelTaxableAmount', 'Taxable amount')}
          </div>
        </div>
        <div className="p-5 bg-slate-900 text-white border rounded-xl shadow-lg shadow-slate-200">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
            {getResource('labelSalesTaxLiability', 'Sales Tax Liability')}
          </p>
          <p className="text-2xl font-bold mt-1">{formatAmount(totalTaxLiability)}</p>
          <p className="text-xs text-slate-400 mt-2 italic">
            {getResource('labelTotalTaxOnSales', 'Total tax on sales transactions')}
          </p>
        </div>
        <div className="p-5 bg-blue-50 border border-blue-100 rounded-xl">
          <p className="text-xs font-bold text-blue-800 uppercase tracking-widest">
            {getResource('labelNumberOfTaxRates', 'Number of Tax Rates')}
          </p>
          <p className="text-2xl font-bold text-blue-900 mt-1">{salesTaxSummary.length}</p>
          <div className="flex items-center gap-1 text-blue-700 text-xs mt-2 font-medium">
            {getResource('labelDistinctTaxRates', 'Distinct tax rates applied')}
          </div>
        </div>
      </div>

      {loading && (
        <div className="flex flex-col justify-center items-center py-8 gap-2">
          <div className="animate-spin">
            <div className="h-8 w-8 border-4 border-indigo-200 border-t-indigo-600 rounded-full" />
          </div>
          <p className="text-sm text-slate-500">{getResource('messageLoading', 'Loading tax summary...')}</p>
        </div>
      )}

      {!loading && salesTaxSummary.length > 0 && (
        <div className={SI_TABLE_WRAP}>
          <div className="px-6 py-3 bg-slate-50 border-b">
            <h3 className="text-sm font-semibold text-slate-900">
              {getResource('sectionSalesTaxSummary', 'Sales Tax Summary')}
            </h3>
          </div>
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead>{getResource('colTaxName', 'Tax Name')}</TableHead>
                <TableHead>{getResource('colType', 'Type')}</TableHead>
                <TableHead className="text-right">{getResource('colTaxRate', 'Tax Rate')}</TableHead>
                <TableHead className="text-right">{getResource('colTaxableAmount', 'Taxable Amount')}</TableHead>
                <TableHead className="text-right">{getResource('colTaxAmount', 'Tax Amount')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {salesTaxSummary.map((tax) => (
                <TableRow key={tax.id} className="hover:bg-slate-50/50">
                  <TableCell className="font-medium text-slate-900">{tax.tax_name}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 font-normal">
                      {tax.tax_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono">{tax.tax_rate}%</TableCell>
                  <TableCell className="text-right font-mono">{formatAmount(tax.taxable_amount)}</TableCell>
                  <TableCell className="text-right font-bold text-blue-600 font-mono">
                    {formatAmount(tax.tax_amount)}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-slate-50 font-bold">
                <TableCell colSpan={3}>{getResource('rowTotalSalesTax', 'Total Sales Tax')}</TableCell>
                <TableCell className="text-right">{formatAmount(totalTaxableSales)}</TableCell>
                <TableCell className="text-right text-blue-600">{formatAmount(totalSalesTax)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      )}

      {!loading && salesTaxSummary.length === 0 && (
        <div className="p-6 bg-slate-50 rounded-lg text-center text-slate-600">
          <p>{getResource('messageNoData', 'No sales tax data available for the selected period.')}</p>
        </div>
      )}

      <div className="flex items-center gap-2 p-4 bg-amber-50 border border-amber-100 rounded-lg text-amber-800 text-sm">
        <FileText size={16} />
        <p>
          {getResource(
            'messageAuditInfoPart1',
            'This report displays tax collected on sales transactions for internal auditing. For official tax filings, please use the '
          )}
          <strong>{getResource('labelTaxJurisdictionExport', 'Tax Jurisdiction Export')}</strong>
          {getResource('messageAuditInfoPart2', ' tool.')}
        </p>
      </div>
    </div>
  )
}
