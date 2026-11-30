import DateInput from '@/components/common/DateInput'
import { useTranslation } from 'react-i18next'
/**
 * @file SupplierStatementPage.tsx
 * @description Organization-scoped supplier statement report.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CalendarDays, Download, Printer, RefreshCw, X } from 'lucide-react'
import { PageHeader } from '../../components/common/PageHeader'
import { API } from '../../config/api'
import { formatCurrency, formatDate } from '../../utils/format'
import { getSuppliers, type SupplierResponse } from '../../services/supplierservices/supplier.service'
import { getPurchaseInvoices, type PurchaseInvoiceDTO } from '../../services/purchaseinvoiceservices/purchaseInvoice.service'
import { getSupplierPayments, type SupplierPaymentResponse } from '../../services/supplierpaymentservices/supplierPayment.service'
import { getAPPayments, type APPayment } from '../../services/accountsPayablePayment.service'
import { BusinessUnitsApi, type BusinessUnitData } from '../../services/businessUnitsApi'
import { useAuthStore } from '../../store/authStore'
import { getOrgHeader } from '../../utils/apiHeaders'
import { onFinanceTransactionsChanged, onScopeChange } from '../../utils/scopeEvents'

interface SupplierReceiptResponse {
  id: string
  receipt_no: string
  supplier_id: string
  receipt_date: string
  amount: number
  approved?: boolean
  organization_id?: string
  created_at?: string
  remarks?: string | null
}

interface SupplierStatementRow {
  id: string
  date: string
  voucher: string
  description: string
  createdAt?: string
  type: 'purchase' | 'payment' | 'opening'
  purchase: number
  payment: number
  balance: number
}

const STATEMENT_PAGE_SIZE = 15

function statementDateValue(value: string): number {
  const ddmmyyyy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value ?? '')
  const normalized = ddmmyyyy ? `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}` : value
  const timestamp = new Date(normalized).getTime()
  return Number.isNaN(timestamp) ? 0 : timestamp
}

function transactionTimestamp(value?: string): number {
  const timestamp = value ? new Date(value).getTime() : 0
  return Number.isNaN(timestamp) ? Number.MAX_SAFE_INTEGER : timestamp
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function formatStatementCurrency(value: number): string {
  const amount = Number(value || 0)
  return amount < 0 ? `(${formatCurrency(Math.abs(amount))})` : formatCurrency(amount)
}

async function fetchSupplierReceipts(): Promise<SupplierReceiptResponse[]> {
  const response = await fetch(`${API}/customer-receipts/suppliers`, { headers: getOrgHeader() })
  const result = await response.json().catch(() => null) as {
    data?: SupplierReceiptResponse[]
    message?: string
  } | null
  if (!response.ok) {
    throw new Error(result?.message ?? 'Unable to load supplier receipts.')
  }
  if (!Array.isArray(result?.data)) {
    throw new Error('The supplier receipt service returned an invalid response.')
  }
  return result.data
}

const SupplierStatementPage: React.FC = () => {
  const { t } = useTranslation()
  const { selectedOrganizationId, user } = useAuthStore()
  const organizationId = selectedOrganizationId ?? user?.organizationId ?? null
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [businessUnitId, setBusinessUnitId] = useState('')
  const [supplierOptions, setSupplierOptions] = useState<SupplierResponse[]>([])
  const [supplierId, setSupplierId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [refreshToken, setRefreshToken] = useState(0)
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoiceDTO[]>([])
  const [supplierPayments, setSupplierPayments] = useState<SupplierPaymentResponse[]>([])
  const [accountsPayablePayments, setAccountsPayablePayments] = useState<APPayment[]>([])
  const [supplierReceipts, setSupplierReceipts] = useState<SupplierReceiptResponse[]>([])
  const [showDateRange, setShowDateRange] = useState(false)
  const statementLoadId = useRef(0)

  useEffect(() => {
    const loadStatementData = async () => {
      const loadId = ++statementLoadId.current
      if (!organizationId) {
        setSupplierOptions([])
        setBusinessUnits([])
        setBusinessUnitId('')
        setSupplierId('')
        setPurchaseInvoices([])
        setSupplierPayments([])
        setAccountsPayablePayments([])
        setSupplierReceipts([])
        return
      }

      try {
        const [suppliersResult, invoicesResult, paymentsResult, accountsPayablePaymentsResult, supplierReceiptsResult, businessUnitsResult] = await Promise.allSettled([
          getSuppliers(organizationId),
          getPurchaseInvoices(),
          getSupplierPayments(),
          getAPPayments(),
          fetchSupplierReceipts(),
          BusinessUnitsApi.getBusinessUnitsByOrg(organizationId),
        ])
        if (loadId !== statementLoadId.current) return

        const businessUnitResponse = businessUnitsResult.status === 'fulfilled'
          ? businessUnitsResult.value
          : []
        if (businessUnitsResult.status === 'rejected') {
          console.error('[SupplierStatementPage] Failed to load business unit:', businessUnitsResult.reason)
        }
        setBusinessUnits(businessUnitResponse)
        setBusinessUnitId((current) =>
          businessUnitResponse.some((unit) => unit.id === current)
            ? current
            : businessUnitResponse[0]?.id ?? '',
        )
        if (suppliersResult.status === 'fulfilled') {
          const scopedSuppliers = Array.from(
            new Map(suppliersResult.value.map((supplier) => [supplier.id, supplier])).values(),
          )
          .sort((first, second) => first.name.localeCompare(second.name))
          setSupplierOptions(scopedSuppliers)
          setSupplierId((current) => scopedSuppliers.some((supplier) => supplier.id === current) ? current : '')
        } else {
          console.error('[SupplierStatementPage] Failed to load suppliers:', suppliersResult.reason)
          setSupplierOptions([])
          setSupplierId('')
          toast.error(t('Unable to load suppliers from Supplier Master.'))
        }
        if (invoicesResult.status === 'fulfilled') {
          setPurchaseInvoices(invoicesResult.value.filter(
            (invoice) => String(invoice.organizationId) === String(organizationId),
          ))
        } else {
          console.error('[SupplierStatementPage] Failed to load purchase invoices:', invoicesResult.reason)
          setPurchaseInvoices([])
          toast.error(t('Unable to load supplier invoices.'))
        }
        if (paymentsResult.status === 'fulfilled') {
          setSupplierPayments(paymentsResult.value.filter(
            (payment) => String(payment.organizationId) === String(organizationId),
          ))
        } else {
          console.error('[SupplierStatementPage] Failed to load supplier payments:', paymentsResult.reason)
          setSupplierPayments([])
          toast.error(t('Unable to load supplier payments.'))
        }
        if (accountsPayablePaymentsResult.status === 'fulfilled') {
          setAccountsPayablePayments(accountsPayablePaymentsResult.value)
        } else {
          console.error('[SupplierStatementPage] Failed to load Accounts Payable payments:', accountsPayablePaymentsResult.reason)
          setAccountsPayablePayments([])
          toast.error(t('Unable to load Accounts Payable payments.'))
        }
        if (supplierReceiptsResult.status === 'fulfilled') {
          setSupplierReceipts(supplierReceiptsResult.value.filter(
            (receipt) => String(receipt.organization_id) === String(organizationId),
          ))
        } else {
          console.error('[SupplierStatementPage] Failed to load supplier receipts:', supplierReceiptsResult.reason)
          setSupplierReceipts([])
          toast.error(t('Unable to load supplier receipts.'))
        }
      } catch (error) {
        if (loadId !== statementLoadId.current) return
        console.error('[SupplierStatementPage] Failed to load statement data:', error)
        setSupplierOptions([])
        setBusinessUnits([])
        setBusinessUnitId('')
        setSupplierId('')
        setPurchaseInvoices([])
        setSupplierPayments([])
        setAccountsPayablePayments([])
        setSupplierReceipts([])
        toast.error(t('Unable to load supplier statement data.'))
      }
    }

    void loadStatementData()
    const unsubscribeScope = onScopeChange(() => { void loadStatementData() })
    const unsubscribeTransactions = onFinanceTransactionsChanged(() => { void loadStatementData() })
    const handleWindowFocus = () => { void loadStatementData() }
    window.addEventListener('focus', handleWindowFocus)
    return () => {
      statementLoadId.current += 1
      unsubscribeScope()
      unsubscribeTransactions()
      window.removeEventListener('focus', handleWindowFocus)
    }
  }, [refreshToken, organizationId, t])

  const rows = useMemo<SupplierStatementRow[]>(() => {
    if (!supplierId) return []

    const purchaseRows = purchaseInvoices
      .filter((invoice) => (
        invoice.supplierId === supplierId
        && (invoice.status === 'Approved' || invoice.status === 'Posted')
      ))
      .map((invoice) => ({
        id: invoice.id,
        date: invoice.invoiceDate,
        voucher: invoice.invoiceNo,
        description: t('Purchase Invoice'),
        createdAt: invoice.createdAt,
        type: 'purchase' as const,
        purchase: Number(invoice.grandTotal ?? 0),
        payment: 0,
      }))

    const paymentRows = supplierPayments
      .filter((payment) => payment.supplierId === supplierId && payment.partyType !== 'Customer')
      .map((payment) => ({
        id: payment.id,
        date: payment.date,
        voucher: payment.paymentNumber,
        description: payment.approved === true
          ? payment.remarks || t('Supplier Payment')
          : `${payment.remarks || t('Supplier Payment')} (${t('Pending Approval')})`,
        createdAt: payment.createdAt,
        type: 'payment' as const,
        purchase: 0,
        payment: Number(payment.amount ?? 0),
      }))

    const supplierReceiptRows = supplierReceipts
      .filter((receipt) => receipt.supplier_id === supplierId)
      .map((receipt) => ({
        id: receipt.id,
        date: receipt.receipt_date,
        voucher: receipt.receipt_no,
        description: receipt.approved === true
          ? receipt.remarks || t('Supplier Receipt')
          : `${receipt.remarks || t('Supplier Receipt')} (${t('Pending Approval')})`,
        createdAt: receipt.created_at,
        type: 'purchase' as const,
        purchase: Number(receipt.amount ?? 0),
        payment: 0,
      }))

    const accountsPayablePaymentRows: Omit<SupplierStatementRow, 'balance'>[] = []
    accountsPayablePayments
      .filter((payment) => payment.supplierId === supplierId)
      .forEach((payment) => {
        const allocatedAmount = Number(payment.allocatedAmount ?? 0)
        const advanceAmount = Number(payment.advanceAmount ?? 0)
        const common = {
          date: payment.date,
          voucher: payment.paymentNumber,
          type: 'payment' as const,
          purchase: 0,
        }

        if (allocatedAmount > 0) {
          accountsPayablePaymentRows.push({
            ...common,
            id: payment.id,
            description: t('Supplier Payment'),
            payment: allocatedAmount,
          })
        }
        if (advanceAmount > 0) {
          accountsPayablePaymentRows.push({
            ...common,
            id: `${payment.id}-advance`,
            description: t('Supplier Advance'),
            payment: advanceAmount,
          })
        }
        if (allocatedAmount <= 0 && advanceAmount <= 0 && Number(payment.amount) > 0) {
          accountsPayablePaymentRows.push({
            ...common,
            id: payment.id,
            description: t('Supplier Payment'),
            payment: Number(payment.amount),
          })
        }
      })

    const combined = [...purchaseRows, ...supplierReceiptRows, ...paymentRows, ...accountsPayablePaymentRows]
      .sort((first, second) => {
        const dateDifference = statementDateValue(first.date) - statementDateValue(second.date)
        if (dateDifference !== 0) return dateDifference
        const timestampDifference = transactionTimestamp(first.createdAt) - transactionTimestamp(second.createdAt)
        if (timestampDifference !== 0) return timestampDifference
        if (first.type !== second.type) return first.type === 'purchase' ? -1 : 1
        return first.voucher.localeCompare(second.voucher, undefined, { numeric: true })
      })

    let balance = 0
    const datedRows = combined.map((row) => {
      balance += row.payment - row.purchase
      return { ...row, balance }
    })

    const from = fromDate ? statementDateValue(fromDate) : 0
    const to = toDate ? statementDateValue(toDate) + 86400000 - 1 : Number.MAX_SAFE_INTEGER
    const periodRows = datedRows.filter((row) => {
      const date = statementDateValue(row.date)
      return date >= from && date <= to
    })
    if (!fromDate) return periodRows

    const openingBalance = datedRows
      .filter((row) => statementDateValue(row.date) < from)
      .at(-1)?.balance ?? 0
    return [
      {
        id: `opening-${supplierId}-${fromDate}`,
        date: fromDate,
        voucher: '',
        description: t('Opening Balance'),
        type: 'opening' as const,
        purchase: 0,
        payment: 0,
        balance: openingBalance,
      },
      ...periodRows,
    ]
  }, [accountsPayablePayments, fromDate, purchaseInvoices, supplierId, supplierPayments, supplierReceipts, toDate, t])

  useEffect(() => {
    setCurrentPage(1)
  }, [supplierId, fromDate, toDate])

  const totalPages = Math.ceil(rows.length / STATEMENT_PAGE_SIZE)
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1))
  const paginatedRows = rows.slice(
    (safeCurrentPage - 1) * STATEMENT_PAGE_SIZE,
    safeCurrentPage * STATEMENT_PAGE_SIZE,
  )

  const totalPurchase = rows.reduce((sum, row) => sum + row.purchase, 0)
  const totalPayment = rows.reduce((sum, row) => sum + row.payment, 0)
  const closingBalance = rows.length ? rows[rows.length - 1].balance : 0
  const supplier = supplierOptions.find((item) => item.id === supplierId)
  const supplierLabel = supplier?.name ?? ''
  const supplierOutstandingInvoices = purchaseInvoices.filter((invoice) =>
    invoice.supplierId === supplierId
      && (invoice.status === 'Approved' || invoice.status === 'Posted')
      && Number(invoice.outstandingAmount ?? 0) > 0,
  )
  const outstandingInvoiceCount = supplierOutstandingInvoices.length
  const outstandingBalance = closingBalance

  const columns = [
    { key: 'voucher', label: t('Voucher No') },
    { key: 'date', label: t('Date') },
    { key: 'description', label: t('Description') },
    { key: 'payment', label: t('Debit') },
    { key: 'purchase', label: t('Credit') },
    { key: 'balance', label: t('Balance') },
  ]

  const getStatementValue = (row: SupplierStatementRow, key: string): string => {
    if (key === 'date') return formatDate(row.date)
    if (key === 'description') return row.description
    if (key === 'purchase') return row.purchase ? formatStatementCurrency(row.purchase) : ''
    if (key === 'payment') return row.payment ? formatStatementCurrency(row.payment) : ''
    if (key === 'balance') return formatStatementCurrency(row.balance)
    return row.voucher
  }

  const exportStatementToExcel = () => {
    const headers = columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const body = rows.map((row) => `<tr>${columns.map((column) => `<td>${escapeHtml(getStatementValue(row, column.key))}</td>`).join('')}</tr>`).join('')
    const workbook = `<html><head><meta charset="UTF-8"></head><body><h1>${t('Supplier Ledger')} - ${escapeHtml(supplierLabel)}</h1><table border="1"><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table></body></html>`
    const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.ms-excel' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'supplier-ledger.xls'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(t('Supplier ledger exported.'))
  }

  const printStatement = (asPdf = false) => {
    if (!rows.length) {
      toast.info(t('No supplier ledger transactions to print.'))
      return
    }
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const headers = columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const body = rows.map((row) => `<tr>${columns.map((column) => `<td>${escapeHtml(getStatementValue(row, column.key))}</td>`).join('')}</tr>`).join('')
    win.document.write(`<!DOCTYPE html><html><head><title>${asPdf ? `${t('Supplier Ledger')} PDF` : t('Supplier Ledger')}</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#172033}h1{font-size:20px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}</style></head><body><h1>${t('Supplier Ledger')}</h1><p>${t('Supplier')}: ${escapeHtml(supplierLabel || '-')}</p><table><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
    toast.success(asPdf ? t('Supplier ledger PDF is ready to save.') : t('Supplier ledger sent to print.'))
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Supplier Ledger')}
        breadcrumb={[t('Operations'), t('Finance'), t('Supplier Ledger')]}
        extra={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDateRange((visible) => !visible)}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <CalendarDays className="h-4 w-4" />
              {t('Select Date Range')}
            </button>
            <button
              type="button"
              onClick={exportStatementToExcel}
              disabled={!rows.length}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {t('Export')}
            </button>
            <button
              type="button"
              onClick={() => printStatement()}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              {t('Print')}
            </button>
            <button
              type="button"
              aria-label={t('Refresh')}
              onClick={() => {
                setRefreshToken((value) => value + 1)
                toast.success(t('Supplier ledger refreshed.'))
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {showDateRange ? (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
          <label className="grid gap-1 text-xs font-medium text-slate-600">
            {t('From Date')}
            <DateInput
              value={fromDate}
              max={toDate || undefined}
              onChange={(event) => setFromDate(event.target.value)}
              className="h-9 rounded-md border border-slate-300 px-3 text-sm text-slate-800"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-slate-600">
            {t('To Date')}
            <DateInput
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) => setToDate(event.target.value)}
              className="h-9 rounded-md border border-slate-300 px-3 text-sm text-slate-800"
            />
          </label>
          <button
            type="button"
            onClick={() => { setFromDate(''); setToDate('') }}
            className="inline-flex h-9 items-center gap-1 rounded-md px-3 text-xs text-slate-600 hover:bg-slate-100"
          >
            <X className="h-3.5 w-3.5" />
            {t('Clear')}
          </button>
        </div>
      ) : null}

      <section className="grid min-h-[310px] grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-[minmax(230px,0.32fr)_minmax(0,1fr)]">
        <aside className="space-y-4">
          <label className="grid gap-1.5 text-xs font-medium text-slate-600">
            {t('Business Unit')}
            <select
              value={businessUnitId}
              onChange={(event) => setBusinessUnitId(event.target.value)}
              disabled={businessUnits.length < 2}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 disabled:bg-slate-50"
            >
              {businessUnits.length === 0 ? <option value="">{t('No business unit available')}</option> : null}
              {businessUnits.map((unit) => (
                <option key={unit.id} value={unit.id}>{unit.name}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-slate-600">
            {t('Supplier Selection')}
            <select
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"
            >
              <option value="">{t('Select Supplier')}</option>
              {supplierOptions.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          {supplier ? <p className="-mt-2 text-xs text-slate-500">{t('Code')}: {supplier.code}</p> : null}

          <div className="rounded-lg bg-sky-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t('Outstanding Balance')}</p>
            <p className="mt-1 text-2xl font-semibold text-sky-700">{formatStatementCurrency(outstandingBalance)}</p>
            <p className="mt-1 text-xs text-slate-500">
              {outstandingInvoiceCount} {t('invoices outstanding')}
            </p>
          </div>
        </aside>

        <div className="min-w-0 overflow-hidden rounded-lg border border-slate-200">
          <div className="overflow-x-auto">
            <table className="min-w-[700px] w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>{columns.map((column) => (
                  <th key={column.key} className="px-4 py-3 font-medium">{column.label}</th>
                ))}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {paginatedRows.map((row, index) => (
                  <tr key={`${row.voucher}-${index}`}>
                    {columns.map((column) => (
                      <td key={column.key} className="px-4 py-3">
                        {getStatementValue(row, column.key)}
                      </td>
                    ))}
                  </tr>
                ))}
                {!paginatedRows.length ? (
                  <tr>
                    <td colSpan={columns.length} className="h-48 px-4 text-center text-sm text-slate-500">
                      {supplierId ? t('No transactions found for this supplier.') : t('Please select a supplier to view ledger transactions')}
                    </td>
                  </tr>
                ) : null}
              </tbody>
              {supplierId && rows.length ? (
                <tfoot className="border-t border-slate-200 bg-slate-50 font-medium text-slate-700">
                  <tr>
                    {columns.map((column) => (
                      <td key={column.key} className="px-4 py-3">
                        {column.key === 'description' ? t('Totals')
                          : column.key === 'purchase' ? formatStatementCurrency(totalPurchase)
                            : column.key === 'payment' ? formatStatementCurrency(totalPayment)
                              : column.key === 'balance' ? formatStatementCurrency(closingBalance)
                                : ''}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
          {totalPages > 1 ? (
            <div className="flex items-center justify-center gap-1 border-t border-slate-100 px-3 py-3 text-xs">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(page - 1, 1))}
                disabled={safeCurrentPage === 1}
                className="rounded-md px-3 py-1.5 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t('Previous')}
              </button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  aria-current={safeCurrentPage === page ? 'page' : undefined}
                  className={`min-w-8 rounded-md px-2 py-1.5 ${safeCurrentPage === page ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.min(page + 1, totalPages))}
                disabled={safeCurrentPage === totalPages}
                className="rounded-md px-3 py-1.5 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t('Next')}
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  )
}

export default SupplierStatementPage