import DateInput from '@/components/common/DateInput'
import { useTranslation } from 'react-i18next'
/**
 * @file CustomerStatementPage.tsx
 * @description Customer ledger report showing organization-scoped sales and receipts.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CalendarDays, Download, Printer, RefreshCw, X } from 'lucide-react'
import { PageHeader } from '../../components/common/PageHeader'
import { API } from '../../config/api'
import { getOrgHeader } from '../../utils/apiHeaders'
import { formatCurrency, formatDate } from '../../utils/format'
import { getCustomers, type CustomerResponse } from '../../services/customerservices/customer.service'
import { getDirectSales } from '../../services/directsalesservices/directSale.service'
import { getSupplierPayments, type SupplierPaymentResponse } from '../../services/supplierpaymentservices/supplierPayment.service'
import { BusinessUnitsApi, type BusinessUnitData } from '../../services/businessUnitsApi'
import { useAuthStore } from '../../store/authStore'
import { onFinanceTransactionsChanged, onScopeChange } from '../../utils/scopeEvents'

/**
 * @description Customer statement row.
 */
interface CustomerStatementRow {
  date: string
  voucher: string
  description: string
  createdAt?: string
  transactionType: 'sale' | 'receipt' | 'payment'
  debit: number
  credit: number
  balance: number
}

interface CustomerReceiptStatementRow {
  receipt_no: string
  receipt_date: string
  customer_id: string
  amount: number
  approved?: boolean
  voucher_posted?: boolean
  invoice_no?: string | null
  created_at?: string
  organization_id?: string | null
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
  return Number.isNaN(timestamp) ? 0 : timestamp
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

/**
 * @component CustomerStatementPage
 * @description Customer ledger page component.
 */
const CustomerStatementPage: React.FC = () => {
  const { t } = useTranslation()
  const { selectedOrganizationId, user } = useAuthStore()
  const organizationId = selectedOrganizationId ?? user?.organizationId ?? null
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [businessUnitId, setBusinessUnitId] = useState('')
  const [customerOptions, setCustomerOptions] = useState<CustomerResponse[]>([])
  const [customerId, setCustomerId] = useState('')
  const [postingStatus, setPostingStatus] = useState<'all' | 'posted' | 'not-posted'>('all')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [refreshToken, setRefreshToken] = useState(0)
  const [sales, setSales] = useState<Array<{
    id: string
    directSaleNo?: string
    invoiceNo?: string
    customerId: string
    invoiceDate: string
    invoiceTotal: number
    approved?: boolean
    voucherPosted?: boolean
    createdAt?: string
    organizationId?: string | null
  }>>([])
  const [receipts, setReceipts] = useState<CustomerReceiptStatementRow[]>([])
  const [customerPayments, setCustomerPayments] = useState<SupplierPaymentResponse[]>([])
  const statementLoadId = useRef(0)

  const loadCustomers = async () => {
    try {
      const response = await getCustomers()
      const allCustomers = Array.from(
        new Map(response.map((customer) => [customer.id, customer])).values()
      ).sort((first, second) => first.name.localeCompare(second.name))
      setCustomerOptions(allCustomers)
      setCustomerId((current) => allCustomers.some((customer) => customer.id === current) ? current : '')
    } catch (error) {
      console.error(error)
      setCustomerOptions([])
      setCustomerId('')
      toast.error(t('Unable to load customers from Customer Master.'))
    }
  }

  useEffect(() => {
    void loadCustomers()
    return onScopeChange(() => { void loadCustomers() })
  }, [refreshToken, organizationId])

  useEffect(() => {
    let active = true
    const loadBusinessUnits = async () => {
      if (!organizationId) {
        setBusinessUnits([])
        setBusinessUnitId('')
        return
      }

      try {
        const units = await BusinessUnitsApi.getBusinessUnitsByOrg(organizationId)
        if (!active) return
        setBusinessUnits(units)
        setBusinessUnitId((current) =>
          units.some((unit) => unit.id === current) ? current : units[0]?.id ?? '',
        )
      } catch (error) {
        console.error('[CustomerStatementPage] Failed to load business unit:', error)
        if (!active) return
        setBusinessUnits([])
        setBusinessUnitId('')
        toast.error(t('Unable to load business unit.'))
      }
    }

    void loadBusinessUnits()
    return () => { active = false }
  }, [organizationId, refreshToken, t])

  useEffect(() => {
    let active = true
    const loadStatementData = async () => {
      const loadId = ++statementLoadId.current
      const isCurrentLoad = () => active && loadId === statementLoadId.current
      if (!organizationId) {
        if (!isCurrentLoad()) return
        setSales([])
        setReceipts([])
        setCustomerPayments([])
        return
      }

      const [salesResult, receiptsResult, paymentsResult] = await Promise.allSettled([
        getDirectSales(),
        fetch(`${API}/customer-receipts`, { headers: getOrgHeader() }),
        getSupplierPayments(),
      ])
      if (!isCurrentLoad()) return

      if (salesResult.status === 'fulfilled') {
        setSales(salesResult.value.filter((sale) => String(sale.organizationId) === String(organizationId)).map((sale) => ({
          id: sale.id,
          directSaleNo: sale.directSaleNo,
          invoiceNo: (sale as any).invoice_no,
          customerId: sale.customerId,
          invoiceDate: sale.invoiceDate,
          invoiceTotal: Number(sale.invoiceTotal ?? 0),
          approved: sale.approved,
          voucherPosted: sale.voucherPosted,
          createdAt: (sale as typeof sale & { createdAt?: string }).createdAt,
          organizationId: sale.organizationId,
        })))
      } else {
        console.error('[CustomerStatementPage] Failed to load sales:', salesResult.reason)
        setSales([])
        toast.error(t('Unable to load customer sales.'))
      }

      if (receiptsResult.status === 'fulfilled') {
        try {
          if (!receiptsResult.value.ok) throw new Error('Unable to load customer receipts.')
          const receiptPayload = await receiptsResult.value.json() as { data?: CustomerReceiptStatementRow[] }
          if (!Array.isArray(receiptPayload.data)) throw new Error('The customer receipt service returned an invalid response.')
          if (!isCurrentLoad()) return
          setReceipts(receiptPayload.data.filter(
            (receipt) => String(receipt.organization_id) === String(organizationId),
          ))
        } catch (error) {
          if (!isCurrentLoad()) return
          console.error('[CustomerStatementPage] Failed to load receipts:', error)
          setReceipts([])
          toast.error(error instanceof Error ? error.message : t('Unable to load customer receipts.'))
        }
      } else {
        if (!isCurrentLoad()) return
        console.error('[CustomerStatementPage] Failed to load receipts:', receiptsResult.reason)
        setReceipts([])
        toast.error(t('Unable to load customer receipts.'))
      }

      if (paymentsResult.status === 'fulfilled') {
        if (!isCurrentLoad()) return
        setCustomerPayments(paymentsResult.value.filter(
          (payment) => String(payment.organizationId) === String(organizationId),
        ))
      } else {
        if (!isCurrentLoad()) return
        console.error('[CustomerStatementPage] Failed to load customer payments:', paymentsResult.reason)
        setCustomerPayments([])
        toast.error(t('Unable to load customer payments.'))
      }
    }

    void loadStatementData()
    const unsubscribeScope = onScopeChange(() => { void loadStatementData() })
    const unsubscribeTransactions = onFinanceTransactionsChanged(() => { void loadStatementData() })
    const handleWindowFocus = () => { void loadStatementData() }
    window.addEventListener('focus', handleWindowFocus)
    return () => {
      active = false
      statementLoadId.current += 1
      unsubscribeScope()
      unsubscribeTransactions()
      window.removeEventListener('focus', handleWindowFocus)
    }
  }, [refreshToken, organizationId, t])

  const rows = useMemo<CustomerStatementRow[]>(() => {
    if (!customerId) return []
    const salesRows = sales
      .filter((sale) => (
        sale.customerId === customerId
        && sale.approved === true
        && (
          postingStatus === 'all'
          || (postingStatus === 'posted' ? sale.voucherPosted === true : sale.voucherPosted !== true)
        )
      ))
      .map((s) => ({
        date: s.invoiceDate,
        voucher: s.directSaleNo ?? s.invoiceNo ?? s.id,
        description: t('Sales Invoice'),
        createdAt: s.createdAt,
        transactionType: 'sale' as const,
        debit: Number(s.invoiceTotal ?? 0),
        credit: 0,
      }))
    const receiptRows = receipts
      .filter((receipt) => (
        receipt.customer_id === customerId
        && (
          postingStatus === 'all'
          || (postingStatus === 'posted' ? receipt.voucher_posted === true : receipt.voucher_posted !== true)
        )
      ))
      .map((receipt) => ({
        date: receipt.receipt_date,
        voucher: receipt.receipt_no,
        description: t('Customer Receipt'),
        createdAt: receipt.created_at,
        transactionType: 'receipt' as const,
        debit: 0,
        credit: Number(receipt.amount ?? 0),
      }))

    const customerPaymentRows = customerPayments
      .filter((payment) => (
        payment.customerId === customerId
        && (payment.partyType === 'Customer' || !payment.partyType)
        && (
          postingStatus === 'all'
          || (postingStatus === 'posted' ? payment.approved === true : payment.approved !== true)
        )
      ))
      .map((payment) => ({
        date: payment.date,
        voucher: payment.paymentNumber,
        description: payment.approved === true
          ? payment.remarks || t('Customer Payment')
          : `${payment.remarks || t('Customer Payment')} (${t('Pending Approval')})`,
        createdAt: payment.createdAt,
        transactionType: 'payment' as const,
        debit: 0,
        credit: Number(payment.amount ?? 0),
      }))

    const combined = [...salesRows, ...receiptRows, ...customerPaymentRows]
      .filter((row) => {
        const date = statementDateValue(row.date)
        const from = fromDate ? statementDateValue(fromDate) : 0
        const to = toDate ? statementDateValue(toDate) + 86400000 - 1 : Number.MAX_SAFE_INTEGER
        return date >= from && date <= to
      })
      .sort((a, b) => {
        const dateDifference = statementDateValue(a.date) - statementDateValue(b.date)
        if (dateDifference !== 0) return dateDifference
        const timestampDifference = transactionTimestamp(a.createdAt) - transactionTimestamp(b.createdAt)
        if (timestampDifference !== 0) return timestampDifference
        if (a.transactionType !== b.transactionType) {
          const typeOrder = { receipt: 0, sale: 1, payment: 2 }
          return typeOrder[a.transactionType] - typeOrder[b.transactionType]
        }
        return a.voucher.localeCompare(b.voucher, undefined, { numeric: true })
      })

    return combined.reduce<CustomerStatementRow[]>((statementRows, row, index) => {
      const previousRunningBalance = statementRows.at(-1)?.balance ?? 0
      const balance = index === 0
        ? Number(row.debit || 0) - Number(row.credit || 0)
        : previousRunningBalance + Number(row.debit || 0) - Number(row.credit || 0)
      statementRows.push({ ...row, balance })
      return statementRows
    }, [])
  }, [customerId, customerPayments, fromDate, postingStatus, receipts, sales, toDate, t])

  useEffect(() => {
    setCurrentPage(1)
  }, [customerId, fromDate, postingStatus, toDate])

  const totalPages = Math.ceil(rows.length / STATEMENT_PAGE_SIZE)
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1))
  const paginatedRows = rows.slice(
    (safeCurrentPage - 1) * STATEMENT_PAGE_SIZE,
    safeCurrentPage * STATEMENT_PAGE_SIZE,
  )

  const totalDebit = rows.reduce((sum, r) => sum + r.debit, 0)
  const totalCredit = rows.reduce((sum, r) => sum + r.credit, 0)
  const closingBalance = rows.length ? rows[rows.length - 1].balance : 0

  const customer = customerOptions.find((c) => c.id === customerId)
  const selectedCustomerLabel = customer?.name ?? ''
  const statementColumns = [
    { key: 'voucher', label: t('Voucher') },
    { key: 'date', label: t('Date') },
    { key: 'description', label: t('Description') },
    { key: 'debit', label: t('Debit') },
    { key: 'credit', label: t('Credit') },
    { key: 'balance', label: t('Balance') },
  ]
  const visibleColumns = statementColumns

  const getStatementValue = (row: CustomerStatementRow, key: string): string => {
    if (key === 'date') return formatDate(row.date)
    if (key === 'debit') return row.debit ? formatStatementCurrency(row.debit) : ''
    if (key === 'credit') return row.credit ? formatStatementCurrency(row.credit) : ''
    if (key === 'balance') return formatStatementCurrency(row.balance)
    if (key === 'description') return row.description
    return row.voucher
  }

  const exportStatementToExcel = () => {
    const headers = visibleColumns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const body = rows.map((row) => `<tr>${visibleColumns.map((column) => `<td>${escapeHtml(getStatementValue(row, column.key))}</td>`).join('')}</tr>`).join('')
    const workbook = `<html><head><meta charset="UTF-8"></head><body><h1>${t('Customer Ledger')} - ${escapeHtml(selectedCustomerLabel)}</h1><table border="1"><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table></body></html>`
    const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.ms-excel' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'customer-ledger.xls'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(t('Customer ledger exported to Excel.'))
  }

  const printStatement = (asPdf = false) => {
    if (!rows.length) {
      toast.info(t('No customer ledger transactions to print.'))
      return
    }
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const headers = visibleColumns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const body = rows.map((row) => `<tr>${visibleColumns.map((column) => `<td>${escapeHtml(getStatementValue(row, column.key))}</td>`).join('')}</tr>`).join('')
    win.document.write(`<!DOCTYPE html><html><head><title>${asPdf ? `${t('Customer Ledger')} PDF` : t('Customer Ledger')}</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#172033}h1{font-size:20px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}</style></head><body><h1>${t('Customer Ledger')}</h1><p>${t('Customer')}: ${escapeHtml(selectedCustomerLabel || '-')}</p><table><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
    toast.success(asPdf ? t('Customer ledger PDF is ready to save.') : t('Customer ledger sent to print.'))
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Customer Ledger')}
        breadcrumb={[t('Reports'), t('Customer Ledger')]}
        extra={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportStatementToExcel}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              {t('Export')}
            </button>
            <button
              type="button"
              onClick={() => printStatement(true)}
              className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('PDF')}
            </button>
            <button
              type="button"
              onClick={() => printStatement(false)}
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
                toast.success(t('Customer ledger refreshed.'))
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        }
      />
      <p className="-mt-3 text-sm text-slate-500">{t('Transaction history and outstanding balances by customer.')}</p>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1.5 text-xs font-medium text-slate-600">
            {t('Business Unit')}
            <select
              value={businessUnitId}
              onChange={(event) => setBusinessUnitId(event.target.value)}
              disabled={businessUnits.length < 2}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 disabled:bg-slate-50"
            >
              {businessUnits.length === 0 ? <option value="">{t('No business unit available')}</option> : null}
              {businessUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-slate-600">
            {t('Customer Selection')}
            <select
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800"
            >
              <option value="">{t('Select Customer')}</option>
              {customerOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}{item.status === 'Inactive' ? ` (${t('Inactive')})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-slate-600">
            {t('Posting Status')}
            <select
              value={postingStatus}
              onChange={(event) => setPostingStatus(event.target.value as 'all' | 'posted' | 'not-posted')}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800"
            >
              <option value="all">{t('All')}</option>
              <option value="posted">{t('Posted')}</option>
              <option value="not-posted">{t('Not Posted')}</option>
            </select>
          </label>
          <div className="grid gap-1.5 text-xs font-medium text-slate-600">
            <span>{t('Select Date Range')}</span>
            <div className="flex h-10 min-w-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-2">
              <CalendarDays className="h-4 w-4 shrink-0 text-slate-500" />
              <DateInput
                aria-label={t('From Date')}
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => setFromDate(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none"
              />
              <span className="text-slate-400">{t('to')}</span>
              <DateInput
                aria-label={t('To Date')}
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => setToDate(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-xs text-slate-800 outline-none"
              />
              {fromDate || toDate ? (
                <button
                  type="button"
                  aria-label={t('Clear date range')}
                  onClick={() => { setFromDate(''); setToDate('') }}
                  className="shrink-0 rounded p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-100 bg-sky-50 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{t('Outstanding Balance')}</p>
            <p className="mt-1 text-xl font-semibold text-sky-800">{formatStatementCurrency(closingBalance)}</p>
          </div>
          <p className="text-xs text-slate-500">{rows.length} {t('transactions')}</p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-[720px] w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                {visibleColumns.map((column) => (
                  <th key={column.key} className="px-4 py-3 font-medium">{column.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {paginatedRows.map((row, idx) => (
                <tr key={`${row.voucher}-${idx}`}>
                  {visibleColumns.map((column) => (
                    <td key={column.key} className="px-4 py-3">{getStatementValue(row, column.key)}</td>
                  ))}
                </tr>
              ))}
              {!paginatedRows.length ? (
                <tr>
                  <td colSpan={visibleColumns.length} className="h-28 px-4 text-center text-sm text-slate-500">
                    {customerId ? t('No customer transactions found for this date range.') : t('Please select a customer to view transactions.')}
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot className="border-t border-slate-200 bg-slate-50 font-medium text-slate-700">
              <tr>
                {visibleColumns.map((column) => (
                  <td key={column.key} className="px-4 py-3">
                    {column.key === 'description' ? t('Totals')
                      : column.key === 'debit' ? formatStatementCurrency(totalDebit)
                        : column.key === 'credit' ? formatStatementCurrency(totalCredit)
                          : column.key === 'balance' ? formatStatementCurrency(closingBalance)
                            : ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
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

export default CustomerStatementPage