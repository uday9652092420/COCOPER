/**
 * Unposted voucher counts for Year Closing — checks document screens for non-Posted records.
 */

import { apiFetch, ERP_API } from './api'
import { PROCUREMENT_ENDPOINTS } from '@/constants/apiEndpoints'
import { getAllTransfers } from '@/services/stockTransfersApi'
import CustomerPaymentsApi from '@/services/customerPaymentsApi'
import { supplierPaymentApi } from '@/services/supplierPaymentApi'
import { getJournalEntries, listOpeningBalances } from '@/services/journalEntriesApi'
import { getPettyCashEntries } from '@/services/pettyCashApi'
import {
  isDateInFiscalYearRange,
  type FiscalYearDateRange,
} from '@/utils/fiscalYearDateFilter'

export interface UnpostedScreenCount {
  key: string
  label: string
  count: number
}

export interface UnpostedVoucherSummary {
  hasUnposted: boolean
  items: UnpostedScreenCount[]
  totalPending: number
}

const SCREEN_LABELS: Record<string, string> = {
  purchaseInvoice: 'Purchase Invoice',
  purchaseReturn: 'Purchase Return',
  salesInvoice: 'Sales Invoice',
  salesReturn: 'Sales Return',
  payments: 'Payments',
  receiptVoucher: 'Receipt Voucher',
  stockTransfer: 'Stock Transfer',
  openingBalance: 'Opening Balance',
  journalEntry: 'Journal Entry',
  pettyCash: 'Petty Cash',
}

/** Journal Entry screen — exclude types counted on other rows */
const EXCLUDED_JOURNAL_ENTRY_TYPES = new Set([
  'petty cash',
  'opening balance',
  'year close opening',
])

/** Posted / terminal statuses — excluded from pending count */
const EXCLUDED_STATUSES = new Set(['posted', 'paid', 'void', 'cancelled'])

export function isPendingVoucherStatus(status: unknown): boolean {
  const normalized = String(status ?? '')
    .trim()
    .toLowerCase()
  if (!normalized) return true
  return !EXCLUDED_STATUSES.has(normalized)
}

function countPendingRecords(records: unknown[]): number {
  return records.filter((row) => isPendingVoucherStatus(getRecordStatus(row))).length
}

function getRecordStatus(row: unknown): unknown {
  if (!row || typeof row !== 'object') return ''
  const r = row as Record<string, unknown>
  return r.status ?? r.Status ?? ''
}

/** Keep only documents whose transaction date falls inside the closing fiscal period. */
function filterByFiscalPeriod<T>(
  rows: T[],
  fiscalPeriod: FiscalYearDateRange | null | undefined,
  getDate: (row: T) => unknown,
): T[] {
  if (!fiscalPeriod?.dateFrom || !fiscalPeriod?.dateTo) return rows
  return rows.filter((row) => isDateInFiscalYearRange(getDate(row), fiscalPeriod))
}

/** Matches: is_direct_sales = false */
function isNonDirectSalesRow(row: unknown): boolean {
  if (!row || typeof row !== 'object') return true
  const r = row as Record<string, unknown>
  const flag = r.is_direct_sales ?? r.isDirectSales
  if (flag === undefined || flag === null) return true
  return flag === false || flag === 'false' || flag === 0
}

/** Matches: status != 'Posted' (sales_invoices / sales_returns) */
function countSalesUnposted(records: unknown[]): number {
  return records.filter((row) => {
    if (!isNonDirectSalesRow(row)) return false
    const status = String(getRecordStatus(row)).trim().toLowerCase()
    return status !== 'posted'
  }).length
}

function countOpeningBalanceUnposted(records: unknown[]): number {
  return records.filter((row) => {
    if (!row || typeof row !== 'object') return false
    const r = row as Record<string, unknown>
    if (r.is_posted === true) return false
    const status = String(r.status ?? '').trim().toLowerCase()
    if (status === 'posted') return false
    return true
  }).length
}

function countJournalEntryUnposted(records: unknown[]): number {
  return records.filter((row) => {
    if (!row || typeof row !== 'object') return false
    const r = row as Record<string, unknown>
    const entryType = String(r.entry_type ?? r.entryType ?? 'Journal Entry')
      .trim()
      .toLowerCase()
    if (EXCLUDED_JOURNAL_ENTRY_TYPES.has(entryType)) return false
    if (entryType !== 'journal entry' && entryType !== 'manual') return false
    const status = String(getRecordStatus(row)).trim().toLowerCase()
    return status !== 'posted'
  }).length
}

async function safeSalesCount(fetcher: () => Promise<unknown[]>): Promise<number> {
  try {
    const rows = await fetcher()
    return countSalesUnposted(rows)
  } catch (err) {
    console.warn('[unpostedVouchersApi] Sales count failed:', err)
    return 0
  }
}

async function fetchPurchaseInvoices(
  orgId: string,
  businessUnitId: string,
  fiscalPeriod?: FiscalYearDateRange | null,
): Promise<unknown[]> {
  const params = new URLSearchParams({
    orgId,
    businessUnitId,
    limit: '10000',
    offset: '0',
  })
  if (fiscalPeriod?.dateFrom) {
    params.set('dateFrom', fiscalPeriod.dateFrom)
    params.set('date_from', fiscalPeriod.dateFrom)
  }
  if (fiscalPeriod?.dateTo) {
    params.set('dateTo', fiscalPeriod.dateTo)
    params.set('date_to', fiscalPeriod.dateTo)
  }
  const data = await apiFetch(`/procurement/purchase-invoices?${params.toString()}`)
  const rows = Array.isArray(data) ? data : data?.data || []
  return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
    const row = r as Record<string, unknown>
    return row.invoice_date ?? row.date
  })
}

async function fetchPurchaseReturns(
  orgId: string,
  businessUnitId: string,
  fiscalPeriod?: FiscalYearDateRange | null,
): Promise<unknown[]> {
  const params = new URLSearchParams({
    orgId,
    businessUnitId,
    limit: '10000',
    offset: '0',
  })
  if (fiscalPeriod?.dateFrom) {
    params.set('dateFrom', fiscalPeriod.dateFrom)
    params.set('date_from', fiscalPeriod.dateFrom)
  }
  if (fiscalPeriod?.dateTo) {
    params.set('dateTo', fiscalPeriod.dateTo)
    params.set('date_to', fiscalPeriod.dateTo)
  }
  const data = await apiFetch(`${PROCUREMENT_ENDPOINTS.PURCHASE_RETURNS.LIST}?${params.toString()}`)
  const rows = Array.isArray(data) ? data : data?.data || []
  return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
    const row = r as Record<string, unknown>
    return row.return_date ?? row.date
  })
}

async function safeCount(fetcher: () => Promise<unknown[]>): Promise<number> {
  try {
    const rows = await fetcher()
    return countPendingRecords(rows)
  } catch (err) {
    console.warn('[unpostedVouchersApi] Count failed:', err)
    return 0
  }
}

async function safeCountWith<T extends unknown[]>(
  fetcher: () => Promise<T>,
  counter: (rows: T) => number,
): Promise<number> {
  try {
    const rows = await fetcher()
    return counter(rows)
  } catch (err) {
    console.warn('[unpostedVouchersApi] Count failed:', err)
    return 0
  }
}

/**
 * Count non-Posted documents across procurement, sales, payments, and inventory screens.
 * When fiscalPeriod is set (Year Closing), only documents dated within that period are counted.
 */
export async function fetchUnpostedVoucherSummary(
  orgId: string,
  businessUnitId?: string,
  fiscalPeriod?: FiscalYearDateRange | null,
): Promise<UnpostedVoucherSummary> {
  const buId = businessUnitId?.trim() || ''

  const [
    purchaseInvoice,
    purchaseReturn,
    salesInvoice,
    salesReturn,
    payments,
    receiptVoucher,
    stockTransfer,
    openingBalance,
    journalEntry,
    pettyCash,
  ] = await Promise.all([
    buId
      ? safeCount(() => fetchPurchaseInvoices(orgId, buId, fiscalPeriod))
      : Promise.resolve(0),
    buId
      ? safeCount(() => fetchPurchaseReturns(orgId, buId, fiscalPeriod))
      : Promise.resolve(0),
    buId
      ? safeSalesCount(async () => {
          const data = await ERP_API.sales.invoices.getInvoices(
            undefined,
            false,
            buId,
            undefined,
            undefined,
            fiscalPeriod,
            null,
          )
          const rows = Array.isArray(data) ? data : data?.data || []
          return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
            const row = r as Record<string, unknown>
            return row.date ?? row.invoice_date
          })
        })
      : Promise.resolve(0),
    buId
      ? safeSalesCount(async () => {
          const data = await ERP_API.sales.returns.getReturns(
            undefined,
            false,
            buId,
            undefined,
            undefined,
            fiscalPeriod,
            null,
          )
          const rows = Array.isArray(data) ? data : data?.data || []
          return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
            const row = r as Record<string, unknown>
            return row.date ?? row.return_date
          })
        })
      : Promise.resolve(0),
    safeCount(async () => {
      const res = await supplierPaymentApi.getPayments(orgId, {
        business_unit_id: buId || undefined,
        fiscalRange: fiscalPeriod ?? undefined,
      })
      const rows = res.data || []
      return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
        const row = r as { payment_date?: string; paymentDate?: string; date?: string }
        return row.payment_date ?? row.paymentDate ?? row.date
      })
    }),
    safeCount(async () => {
      const res = await CustomerPaymentsApi.getPayments(orgId, {
        business_unit_id: buId || undefined,
        fiscalRange: fiscalPeriod ?? undefined,
      })
      const rows = res.data || []
      return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
        const row = r as { receipt_date?: string; receiptDate?: string; date?: string }
        return row.receipt_date ?? row.receiptDate ?? row.date
      })
    }),
    safeCount(async () => {
      const data = await getAllTransfers(buId || undefined)
      const rows = data || []
      return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
        const row = r as {
          transferDate?: string
          departure_date?: string
          departureDate?: string
          date?: string
        }
        return row.transferDate ?? row.departure_date ?? row.departureDate ?? row.date
      })
    }),
    buId
      ? safeCountWith(
          () =>
            listOpeningBalances(buId, 10000, 0, fiscalPeriod ?? null, null).then((rows) =>
              filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
                const row = r as Record<string, unknown>
                return row.voucher_date ?? row.posting_date ?? row.date
              }),
            ),
          countOpeningBalanceUnposted,
        )
      : Promise.resolve(0),
    safeCountWith(async () => {
      const rows = await getJournalEntries({
        businessUnitId: buId || undefined,
        orgId,
        limit: 10000,
        offset: 0,
        dateFrom: fiscalPeriod?.dateFrom,
        dateTo: fiscalPeriod?.dateTo,
      })
      return filterByFiscalPeriod(rows || [], fiscalPeriod, (r) => {
        const row = r as Record<string, unknown>
        return row.transaction_date ?? row.transactionDate ?? row.date
      })
    }, countJournalEntryUnposted),
    safeCountWith(async () => {
      const data = await getPettyCashEntries(buId || undefined)
      const rows = Array.isArray(data) ? data : data?.data || []
      return filterByFiscalPeriod(rows, fiscalPeriod, (r) => {
        const row = r as Record<string, unknown>
        return row.postingDate ?? row.transactionDate ?? row.transaction_date ?? row.date
      })
    }, countPendingRecords),
  ])

  const counts: Record<string, number> = {
    purchaseInvoice,
    purchaseReturn,
    salesInvoice,
    salesReturn,
    payments,
    receiptVoucher,
    stockTransfer,
    openingBalance,
    journalEntry,
    pettyCash,
  }

  const items: UnpostedScreenCount[] = Object.entries(SCREEN_LABELS).map(([key, label]) => ({
    key,
    label,
    count: counts[key] ?? 0,
  }))

  const totalPending = items.reduce((sum, item) => sum + item.count, 0)

  return {
    hasUnposted: totalPending > 0,
    items,
    totalPending,
  }
}
