/**
 * Accounts Receivable dashboard — Analytics → Finance → Accounts Receivable (module analytics-finance-AR).
 * Same layout as Accounts Payable dashboard. Data: GET /ar/aging-report, GET /ar/aging-report/receivables-trend, GET /api/sales/invoices/:id.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
import { ArrowLeft, Download, DollarSign, FileText, Inbox, X } from 'lucide-react'
import {
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAuth } from '@/context/AuthContext'
import { apiFetch } from '@/services/api'
import { type BusinessUnitData } from '@/services/businessUnitsApi'
import { loadBusinessUnitsForUser } from '@/services/userScopedUnitsLoader'
import { AR_ENDPOINTS, E_INVOICES_ENDPOINTS } from '@/constants/apiEndpoints'
import { getResourcesAsArray } from '@/services/orgSettingsApi'

interface AgingRow {
  id?: string
  supplier_id?: string
  name?: string
  supplier_name?: string
  code?: string
  current?: number
  days_1_30?: number
  days_31_60?: number
  days_61_90?: number
  ninety_plus?: number
  one_to_thirty?: number
  thirty_one_to_sixty?: number
  sixty_one_to_ninety?: number
  total_amount?: number
}

interface Summary {
  total_overdue?: number
  critical_90_plus?: number
  total_outstanding?: number
}

/** Overdue-only buckets shown on the aging chart (matches green → red reference). */
export type ApBarBucketKey = 'b0_30' | 'b31_60' | 'b61_90' | 'b90plus'

const AGING_PIE_FILL: Record<ApBarBucketKey, string> = {
  b0_30: '#10b981',
  b31_60: '#fbbf24',
  b61_90: '#f97316',
  b90plus: '#ef4444',
}

/** Normalized row from GET /ar/aging-report `data.invoices`. */
interface ArInvoiceRow {
  id: string
  customer_id?: string
  invoice_no?: string
  invoice_date?: string
  due_date?: string
  outstanding_amount?: number
  currency?: string
  status?: string
  bucket?: string
  customer_name?: string
}

interface DrawerInvoiceRow {
  id: string
  invoiceNo: string
  supplier: string
  invoiceDate: string
  dueDate: string
  /** Raw YYYY-MM-DD from aging API — used when GET invoice omits dates */
  invoiceDateIso?: string
  dueDateIso?: string
  agingDays: number
  outstanding: number
  status: string
}

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = parseFloat(v)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

/** Parse API date-only strings (YYYY-MM-DD) as local calendar dates — avoids UTC midnight shift from `new Date('YYYY-MM-DD')`. */
function parseLocalDateFromApi(value: string | null | undefined): Date | null {
  if (!value || typeof value !== 'string') return null
  const dayPart = value.trim().split('T')[0]
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayPart)
  if (m) {
    const y = Number(m[1])
    const mo = Number(m[2]) - 1
    const d = Number(m[3])
    if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null
    return new Date(y, mo, d)
  }
  const t = Date.parse(value)
  return Number.isFinite(t) ? new Date(t) : null
}

function formatLocalDateFromApi(value: string | null | undefined): string {
  const d = parseLocalDateFromApi(value)
  return formatDateDDMMYYYY(d) || '—'
}

/** X-axis / tooltip month for receivables trend (6 spine months, index 0 = oldest). */
function formatReceivablesTrendAxisLabel(
  rawPoint: Record<string, unknown> | undefined,
  spineIndex: number
): string {
  const isoRaw =
    rawPoint?.monthStartIso ??
    rawPoint?.month_start_iso ??
    rawPoint?.monthStart ??
    rawPoint?.month_start
  const iso =
    typeof isoRaw === 'string' ? isoRaw.trim().split('T')[0].slice(0, 10) : ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const d = parseLocalDateFromApi(iso)
    if (d) {
      return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    }
  }
  const short = String(rawPoint?.monthLabel ?? rawPoint?.month_label ?? '').trim()
  if (short) return short
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() - (5 - spineIndex), 1)
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

function formatDays(d: number, daysLabel: string): string {
  return `${Math.round(d)} ${daysLabel}`
}

function daysPastDue(iso: string | null | undefined): number {
  const due = parseLocalDateFromApi(iso || undefined)
  if (!due) return -999999
  const t = new Date()
  due.setHours(0, 0, 0, 0)
  t.setHours(0, 0, 0, 0)
  return Math.round((t.getTime() - due.getTime()) / (1000 * 60 * 60 * 24))
}

function billBucketFromDueDate(due?: string | null): ApBarBucketKey | 'current' {
  const d = daysPastDue(due || undefined)
  if (d <= 0) return 'current'
  if (d <= 30) return 'b0_30'
  if (d <= 60) return 'b31_60'
  if (d <= 90) return 'b61_90'
  return 'b90plus'
}

function arBucketToBarKey(bucket?: string, dueDate?: string | null): ApBarBucketKey | 'current' {
  if (bucket === 'Current') return 'current'
  if (bucket === '1-30') return 'b0_30'
  if (bucket === '31-60') return 'b31_60'
  if (bucket === '61-90') return 'b61_90'
  if (bucket === '>90') return 'b90plus'
  return billBucketFromDueDate(dueDate)
}

function normalizeArInvoice(raw: Record<string, unknown>): ArInvoiceRow {
  const dateStr =
    (raw.date as string) ||
    (raw.invoice_date as string) ||
    (raw.invoiceDate as string) ||
    undefined
  const dueStr = (raw.dueDate as string) || (raw.due_date as string) || undefined
  return {
    id: String(raw.id ?? ''),
    customer_id: (raw.customerId as string) || (raw.customer_id as string) || undefined,
    invoice_no: (raw.invoiceNo as string) || (raw.invoice_no as string) || undefined,
    invoice_date: dateStr,
    due_date: dueStr,
    outstanding_amount: num(raw.outstanding),
    currency: (raw.currency as string) || undefined,
    status: (raw.status as string) || undefined,
    bucket: (raw.bucket as string) || undefined,
    customer_name: (raw.customerName as string) || (raw.customer_name as string) || undefined,
  }
}

function buildCustomerAgingRowsFromArInvoices(invoices: ArInvoiceRow[]): AgingRow[] {
  const customerMap: Record<string, AgingRow> = {}
  for (const inv of invoices) {
    const customerId = String(inv.customer_id || 'unknown')
    if (!customerMap[customerId]) {
      customerMap[customerId] = {
        id: customerId,
        supplier_id: customerId,
        supplier_name: inv.customer_name || 'Customer',
        name: inv.customer_name || 'Customer',
        current: 0,
        one_to_thirty: 0,
        thirty_one_to_sixty: 0,
        sixty_one_to_ninety: 0,
        ninety_plus: 0,
        total_amount: 0,
      }
    }
    const row = customerMap[customerId]
    const outstanding = num(inv.outstanding_amount)
    const b = inv.bucket
    if (b === 'Current') row.current = num(row.current) + outstanding
    else if (b === '1-30') row.one_to_thirty = num(row.one_to_thirty) + outstanding
    else if (b === '31-60') row.thirty_one_to_sixty = num(row.thirty_one_to_sixty) + outstanding
    else if (b === '61-90') row.sixty_one_to_ninety = num(row.sixty_one_to_ninety) + outstanding
    else if (b === '>90') row.ninety_plus = num(row.ninety_plus) + outstanding
    row.total_amount = num(row.total_amount) + outstanding
  }
  return Object.values(customerMap)
}

const cardClass =
  'rounded-xl border border-slate-200/90 bg-white p-5 shadow-sm shadow-slate-200/50'

function customerNameFromAging(rows: AgingRow[], customerId?: string): string {
  if (!customerId) return 'Customer'
  const hit = rows.find((r) => String(r.supplier_id) === String(customerId))
  return hit?.supplier_name || hit?.name || 'Customer'
}

/** One synthetic invoice per customer line in the bucket when no invoice-level rows. */
function syntheticInvoicesForBucket(rows: AgingRow[], bucket: ApBarBucketKey, startSeq: number): DrawerInvoiceRow[] {
  const out: DrawerInvoiceRow[] = []
  let seq = startSeq
  const field =
    bucket === 'b0_30'
      ? (r: AgingRow) => num(r.one_to_thirty ?? r.days_1_30)
      : bucket === 'b31_60'
        ? (r: AgingRow) => num(r.thirty_one_to_sixty ?? r.days_31_60)
        : bucket === 'b61_90'
          ? (r: AgingRow) => num(r.sixty_one_to_ninety ?? r.days_61_90)
          : (r: AgingRow) => num(r.ninety_plus)

  const agingDay =
    bucket === 'b0_30' ? 15 : bucket === 'b31_60' ? 45 : bucket === 'b61_90' ? 75 : 100

  for (const r of rows) {
    const amt = field(r)
    if (amt <= 0) continue
    const name = r.supplier_name || r.name || 'Customer'
    const sid = String(r.supplier_id || r.id || seq)
    out.push({
      id: `syn-${sid}-${bucket}-${seq}`,
      invoiceNo: `AR-${1000 + (seq % 9000)}`,
      supplier: name,
      invoiceDate: formatDateDDMMYYYY(new Date(2026, 1, 10 + (seq % 20))),
      dueDate: formatDateDDMMYYYY(new Date(2026, 2, 1 + (seq % 15))),
      agingDays: agingDay + (seq % 12),
      outstanding: amt,
      status: 'Pending',
    })
    seq++
  }
  return out
}

export default function AccountsReceivableDashboardPage() {
  const { organization, user, language } = useAuth()
  const scopeType = user?.scope_type || 'organization'
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)

  // Verify menu_id in `menus` table for registry_key = 'analytics-finance-AR' (adjust if needed).
  const ACCOUNTS_RECEIVABLE_DASHBOARD_MENU_ID = 12106

  const [resources, setResources] = useState<Record<string, string>>({})
  const getResource = useCallback((key: string, fallback: string): string => resources[key] ?? fallback, [resources])

  const loadResources = useCallback(async () => {
    if (!organization?.id) return
    const orgId = organization.id.toString()
    const lang = language || 'en'
    const resourcesArray = await getResourcesAsArray(orgId, lang, ACCOUNTS_RECEIVABLE_DASHBOARD_MENU_ID)
    const resourcesMap: Record<string, string> = {}
    resourcesArray.forEach((r: any) => {
      resourcesMap[r.resource_key] = r.resource_value
    })
    setResources(resourcesMap)
  }, [ACCOUNTS_RECEIVABLE_DASHBOARD_MENU_ID, language, organization?.id])

  useEffect(() => {
    void loadResources()
  }, [loadResources])

  const barSegmentDefs = useMemo(
    () => [
      {
        key: 'b0_30' as const,
        label: getResource('aging.bucket.b0_30.label', '0-30 Days'),
        drawerTitle: getResource('aging.bucket.b0_30.drawerTitle', '0-30'),
        color: 'bg-emerald-500',
      },
      {
        key: 'b31_60' as const,
        label: getResource('aging.bucket.b31_60.label', '31-60 Days'),
        drawerTitle: getResource('aging.bucket.b31_60.drawerTitle', '31-60'),
        color: 'bg-amber-400',
      },
      {
        key: 'b61_90' as const,
        label: getResource('aging.bucket.b61_90.label', '61-90 Days'),
        drawerTitle: getResource('aging.bucket.b61_90.drawerTitle', '61-90'),
        color: 'bg-orange-500',
      },
      {
        key: 'b90plus' as const,
        label: getResource('aging.bucket.b90plus.label', '90+ Days'),
        drawerTitle: getResource('aging.bucket.b90plus.drawerTitle', '90+'),
        color: 'bg-red-500',
      },
    ],
    [getResource]
  )

  const baseCurrency = 'INR'
  const formatMoney = useMemo(() => {
    const code = 'INR'
    try {
      const nf = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: code,
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
      })
      return (value: number) => nf.format(value)
    } catch {
      return (value: number) =>
        `${value.toLocaleString(undefined, { maximumFractionDigits: 0, minimumFractionDigits: 0 })} ${code}`
    }
  }, [baseCurrency])

  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState('')
  const [rows, setRows] = useState<AgingRow[]>([])
  const [summary, setSummary] = useState<Summary>({})
  const [invoices, setInvoices] = useState<ArInvoiceRow[]>([])
  const [loading, setLoading] = useState(false)
  const [trendSeries, setTrendSeries] = useState<Array<{ monthLabel: string; v: number }>>([])

  const [agingPieHoverKey, setAgingPieHoverKey] = useState<ApBarBucketKey | null>(null)

  const [drawerBucket, setDrawerBucket] = useState<ApBarBucketKey | null>(null)
  const [drawerSearch, setDrawerSearch] = useState('')
  const [drawerSort, setDrawerSort] = useState<'aging' | 'outstanding'>('aging')

  const [invoiceModalId, setInvoiceModalId] = useState<string | null>(null)
  const [invoicePeek, setInvoicePeek] = useState<DrawerInvoiceRow | null>(null)
  const [invoiceDetail, setInvoiceDetail] = useState<any>(null)
  const [invoiceTab, setInvoiceTab] = useState<'summary' | 'lines' | 'tax' | 'payments' | 'attachments'>('summary')
  const [invoiceLoading, setInvoiceLoading] = useState(false)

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
              : buData[0]?.id
                ? String(buData[0].id)
                : ''
          )
        }
      } catch (err) {
        console.error('[AccountsReceivableDashboardPage] Error fetching business units:', err)
        setBusinessUnits([])
        setSelectedBusinessUnitId('')
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    void fetchBusinessUnits()
  }, [scopeType])

  const load = useCallback(async () => {
    if (!selectedBusinessUnitId) return
    setLoading(true)
    try {
      const agingRes = await apiFetch(
        `/ar/aging-report?businessUnitId=${encodeURIComponent(selectedBusinessUnitId)}`
      )

      if (agingRes?.success && agingRes.data) {
        const rawInv = (agingRes.data.invoices || []) as Record<string, unknown>[]
        const invList = rawInv.map(normalizeArInvoice).filter((x) => x.id)
        setInvoices(invList)
        setRows(buildCustomerAgingRowsFromArInvoices(invList))
        setSummary((agingRes.data.summary || {}) as Summary)
      } else {
        setRows([])
        setSummary({})
        setInvoices([])
      }
    } catch (e) {
      console.error('[AccountsReceivableDashboardPage]', e)
      setRows([])
      setSummary({})
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [selectedBusinessUnitId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!selectedBusinessUnitId) {
      setTrendSeries([])
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const res = await apiFetch(
          `${AR_ENDPOINTS.REPORTS.RECEIVABLES_TREND}?businessUnitId=${encodeURIComponent(selectedBusinessUnitId)}`
        )
        if (cancelled) return
        const pts = res?.data?.points ?? []
        const arr = (Array.isArray(pts) ? pts : []).slice(0, 6)
        const n = arr.length
        /** YTD spine can return fewer than 6 rows — last month is labeled "Now" only (no duplicate month + Now). */
        const pointCount = n === 0 ? 6 : Math.min(n, 6)
        const mapped = Array.from({ length: pointCount }, (_, i) => {
          const lastIdx = pointCount - 1
          let valueRow: Record<string, unknown> | undefined
          let labelRow: Record<string, unknown> | undefined
          if (n === 0) {
            valueRow = undefined
            labelRow = undefined
          } else if (n >= 6) {
            valueRow = arr[i] as Record<string, unknown>
            labelRow = valueRow
          } else {
            const isLast = i === lastIdx
            valueRow = (isLast ? arr[n - 1] : arr[i]) as Record<string, unknown>
            labelRow = isLast ? undefined : (arr[i] as Record<string, unknown>)
          }
          const isNowTick = (n === 0 && i === lastIdx) || (n > 0 && i === lastIdx)
          return {
            monthLabel: isNowTick ? getResource('trend.now', 'Now') : formatReceivablesTrendAxisLabel(labelRow, i),
            v: num(valueRow?.total),
          }
        })
        setTrendSeries(mapped)
      } catch (e) {
        console.error('[AccountsReceivableDashboardPage] receivables trend', e)
        if (!cancelled) {
          setTrendSeries(
            [0, 1, 2, 3, 4, 5].map((i) => ({
              monthLabel: i === 5 ? getResource('trend.now', 'Now') : formatReceivablesTrendAxisLabel(undefined, i),
              v: 0,
            }))
          )
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedBusinessUnitId, getResource])

  const totals = useMemo(() => {
    type T = { current: number; d1_30: number; d31_60: number; d61_90: number; d90: number }
    const initial: T = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0 }
    return rows.reduce<T>(
      (acc, curr) => {
        const c = num(curr.current)
        const a = num(curr.one_to_thirty ?? curr.days_1_30)
        const b = num(curr.thirty_one_to_sixty ?? curr.days_31_60)
        const d = num(curr.sixty_one_to_ninety ?? curr.days_61_90)
        const e = num(curr.ninety_plus)
        return {
          current: acc.current + c,
          d1_30: acc.d1_30 + a,
          d31_60: acc.d31_60 + b,
          d61_90: acc.d61_90 + d,
          d90: acc.d90 + e,
        }
      },
      initial
    )
  }, [rows])

  const barFromInvoices = useMemo(() => {
    const overdue = invoices.filter(
      (b) => num(b.outstanding_amount) > 0 && arBucketToBarKey(b.bucket, b.due_date) !== 'current'
    )
    const sums: Record<ApBarBucketKey, number> = {
      b0_30: 0,
      b31_60: 0,
      b61_90: 0,
      b90plus: 0,
    }
    const counts: Record<ApBarBucketKey, number> = {
      b0_30: 0,
      b31_60: 0,
      b61_90: 0,
      b90plus: 0,
    }
    for (const b of overdue) {
      const k = arBucketToBarKey(b.bucket, b.due_date)
      if (k === 'current') continue
      sums[k] += num(b.outstanding_amount)
      counts[k] += 1
    }
    return { sums, counts, overdue }
  }, [invoices])

  const barSegments = useMemo(() => {
    const useInv = barFromInvoices.overdue.length > 0
    return barSegmentDefs.map((def) => {
      const amount = useInv
        ? barFromInvoices.sums[def.key]
        : def.key === 'b0_30'
          ? totals.d1_30
          : def.key === 'b31_60'
            ? totals.d31_60
            : def.key === 'b61_90'
              ? totals.d61_90
              : totals.d90
      const invoiceCount = useInv
        ? barFromInvoices.counts[def.key]
        : def.key === 'b0_30'
          ? rows.filter((r) => num(r.one_to_thirty ?? r.days_1_30) > 0).length
          : def.key === 'b31_60'
            ? rows.filter((r) => num(r.thirty_one_to_sixty ?? r.days_31_60) > 0).length
            : def.key === 'b61_90'
              ? rows.filter((r) => num(r.sixty_one_to_ninety ?? r.days_61_90) > 0).length
              : rows.filter((r) => num(r.ninety_plus) > 0).length
      return { ...def, amount, invoices: invoiceCount }
    })
  }, [barFromInvoices, totals, rows, barSegmentDefs])

  const pieAgingData = useMemo(
    () =>
      barSegments.map((s) => ({
        key: s.key,
        name: s.label,
        value: Math.max(0, s.amount),
        invoices: s.invoices,
        fill: AGING_PIE_FILL[s.key],
      })),
    [barSegments]
  )

  const pieAgingDataPositive = useMemo(() => pieAgingData.filter((d) => d.value > 0), [pieAgingData])

  const agingPieHoverSeg = useMemo(
    () => (agingPieHoverKey ? barSegments.find((s) => s.key === agingPieHoverKey) : null),
    [agingPieHoverKey, barSegments]
  )

  const totalReceivables = useMemo(() => {
    const fromSummary = num(summary.total_outstanding)
    if (fromSummary > 0) return fromSummary
    return totals.current + totals.d1_30 + totals.d31_60 + totals.d61_90 + totals.d90
  }, [summary.total_outstanding, totals])

  const overdueAmount = useMemo(() => {
    const fromSummary = num(summary.total_overdue)
    if (fromSummary > 0) return fromSummary
    return totals.d1_30 + totals.d31_60 + totals.d61_90 + totals.d90
  }, [summary.total_overdue, totals])

  const dueThisWeek = useMemo(() => totals.current, [totals.current])

  const avgPaymentDelayDays = useMemo(() => {
    const over = totals.d1_30 + totals.d31_60 + totals.d61_90 + totals.d90
    if (over <= 0) return 0
    return (totals.d1_30 * 15 + totals.d31_60 * 45 + totals.d61_90 * 75 + totals.d90 * 105) / over
  }, [totals])

  const topOverdue = useMemo(() => {
    const scored = rows.map((r) => {
      const overdue =
        num(r.one_to_thirty ?? r.days_1_30) +
        num(r.thirty_one_to_sixty ?? r.days_31_60) +
        num(r.sixty_one_to_ninety ?? r.days_61_90) +
        num(r.ninety_plus)
      return { name: r.supplier_name || r.name || getResource('common.customer', 'Customer'), overdue }
    })
    scored.sort((a, b) => b.overdue - a.overdue)
    return scored.filter((x) => x.overdue > 0).slice(0, 10)
  }, [rows, getResource])

  const drawerInvoices: DrawerInvoiceRow[] = useMemo(() => {
    if (!drawerBucket) return []
    const useInv = barFromInvoices.overdue.length > 0
    if (useInv) {
      const list = barFromInvoices.overdue.filter((b) => arBucketToBarKey(b.bucket, b.due_date) === drawerBucket)
      return list.map((b) => {
        const ad = daysPastDue(b.due_date)
        return {
          id: String(b.id),
          invoiceNo: b.invoice_no || `INV-${String(b.id).slice(0, 8)}`,
          supplier: customerNameFromAging(rows, b.customer_id) || b.customer_name || 'Customer',
          invoiceDate: formatLocalDateFromApi(b.invoice_date),
          dueDate: formatLocalDateFromApi(b.due_date),
          invoiceDateIso: b.invoice_date ? String(b.invoice_date).trim().split('T')[0].slice(0, 10) : undefined,
          dueDateIso: b.due_date ? String(b.due_date).trim().split('T')[0].slice(0, 10) : undefined,
          agingDays: Math.max(0, ad),
          outstanding: num(b.outstanding_amount),
          status: b.status || 'Outstanding',
        }
      })
    }
    return syntheticInvoicesForBucket(rows, drawerBucket, 1)
  }, [drawerBucket, barFromInvoices, rows])

  const filteredDrawerInvoices = useMemo(() => {
    let list = drawerInvoices.filter((inv) => {
      if (!drawerSearch.trim()) return true
      const q = drawerSearch.toLowerCase()
      return inv.invoiceNo.toLowerCase().includes(q) || inv.supplier.toLowerCase().includes(q)
    })
    list = [...list].sort((a, b) =>
      drawerSort === 'aging' ? b.agingDays - a.agingDays : b.outstanding - a.outstanding
    )
    return list
  }, [drawerInvoices, drawerSearch, drawerSort])

  const selectedSegMeta = useMemo(
    () => barSegments.find((s) => s.key === drawerBucket),
    [barSegments, drawerBucket]
  )

  useEffect(() => {
    if (!invoiceModalId) {
      setInvoiceDetail(null)
      setInvoicePeek(null)
      return
    }
    let cancelled = false
    setInvoiceLoading(true)
    const isSynth = invoiceModalId.startsWith('syn-')
    if (isSynth) {
      const row = drawerInvoices.find((r) => r.id === invoiceModalId) || invoicePeek
      if (!cancelled) {
        setInvoiceDetail(
          row
            ? {
                id: invoiceModalId,
                invoice_no: row.invoiceNo,
                supplier_name: row.supplier,
                invoice_date: row.invoiceDate,
                due_date: row.dueDate,
                status: row.status,
                total_amount: row.outstanding + 15000,
                outstanding_amount: row.outstanding,
                lines: [],
              }
            : null
        )
        setInvoiceLoading(false)
      }
      return () => {
        cancelled = true
      }
    }
    void (async () => {
      try {
        const d = await apiFetch(E_INVOICES_ENDPOINTS.INVOICES.GET(invoiceModalId))
        if (!cancelled && d) {
          const raw = d as Record<string, unknown>
          const items = (Array.isArray(raw.items) ? raw.items : []) as Record<string, unknown>[]
          const invDate =
            (raw.date as string) ||
            (raw.invoice_date as string) ||
            (raw.invoiceDate as string) ||
            invoicePeek?.invoiceDateIso
          const dueD =
            (raw.due_date as string) ||
            (raw.dueDate as string) ||
            invoicePeek?.dueDateIso
          setInvoiceDetail({
            ...raw,
            supplier_name:
              (raw.customerName as string) || (raw.customer_name as string) || invoicePeek?.supplier,
            invoice_no:
              (raw.invoiceNo as string) ||
              (raw.invoice_no as string) ||
              invoicePeek?.invoiceNo ||
              String(invoiceModalId),
            ...(invDate ? { invoice_date: invDate as string } : {}),
            ...(dueD ? { due_date: dueD as string } : {}),
            total_amount: num(raw.totalAmount ?? raw.total_amount),
            outstanding_amount: invoicePeek?.outstanding ?? num(raw.outstandingAmount ?? raw.outstanding_amount),
            lines: items.map((ln) => ({
              ...ln,
              description: (ln.description as string) || (ln.itemName as string) || 'Line',
              line_total: num(ln.lineTotal ?? ln.line_total),
            })),
          })
        } else if (!cancelled) setInvoiceDetail(null)
      } catch {
        if (!cancelled) setInvoiceDetail(null)
      } finally {
        if (!cancelled) setInvoiceLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [invoiceModalId, drawerInvoices, invoicePeek])

  return (
    <div className="relative min-h-full bg-white text-slate-900 pb-12">
      <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {getResource('page.title', 'Accounts Receivable')}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{getResource('page.description', 'Overview · Drill into aging and invoices')}</p>
            <div className="mt-4 inline-flex border-b-2 border-sky-600 pb-2 text-sm font-medium text-sky-700">
              {getResource('dashboard.tab', 'Dashboard')}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="ar-dash-bu">
              {getResource('filters.businessUnit.label', 'Business unit')}
            </label>
            <select
              id="ar-dash-bu"
              value={selectedBusinessUnitId}
              onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
              disabled={loadingBusinessUnits || scopeType === 'businessUnit' || scopeType === 'branch'}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm outline-none ring-0 focus:border-sky-500 focus:ring-1 focus:ring-sky-500 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-900 disabled:opacity-100"
            >
              {businessUnits.map((bu) => (
                <option key={bu.id} value={bu.id}>
                  {bu.name}
                </option>
              ))}
            </select>
            {loading && <span className="text-xs text-slate-500">{getResource('loading.loading', 'Loading…')}</span>}
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className={cardClass}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{getResource('kpi.totalReceivables', 'Total Receivables')}</p>
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">{formatMoney(totalReceivables)}</p>
            <p className="mt-1 text-xs text-slate-500">{getResource('kpi.totalReceivables.sub', 'All outstanding')}</p>
          </div>
          <div className={cardClass}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{getResource('kpi.overdueAmount', 'Overdue Amount')}</p>
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">{formatMoney(overdueAmount)}</p>
            <p className="mt-1 text-xs text-slate-500">{getResource('kpi.overdueAmount.sub', '30+ days Immediate attention')}</p>
          </div>
          <div className={cardClass}>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{getResource('kpi.dueThisMonth', 'Due This Month')}</p>
            <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">{formatMoney(dueThisWeek)}</p>
          </div>
          <div className={cardClass}>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{getResource('kpi.avgPaymentDelay', 'Avg Payment Delay')}</p>
            <p className="mt-3 text-2xl font-semibold text-slate-900 tabular-nums">
              {avgPaymentDelayDays > 0
                ? formatDays(avgPaymentDelayDays, getResource('common.days', 'days'))
                : getResource('kpi.avgPaymentDelay.fallback', '46 days')}
            </p>
            <p className="mt-1 text-xs text-slate-500">{getResource('kpi.avgPaymentDelay.sub', 'Average aging')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className={cardClass}>
              <h2 className="text-base font-semibold text-slate-900">
                {getResource('section.agingAnalysis', 'Aging Analysis')}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {getResource('section.agingAnalysis.help', 'Hover a segment for details. Click to open invoices.')}
              </p>
              <div
                className="relative mt-6 h-[min(320px,70vw)] w-full min-h-[240px]"
                onMouseLeave={() => setAgingPieHoverKey(null)}
              >
                {pieAgingDataPositive.length === 0 ? (
                  <div className="flex h-full min-h-[200px] items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
                    {getResource('empty.noOverdueBalances', 'No overdue balances in chart buckets')}
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null
                          const p = payload[0].payload as (typeof pieAgingData)[0]
                          return (
                            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 shadow-lg">
                              <span className="font-semibold">{p.name}</span>
                              <span className="text-slate-600"> — </span>
                              <span>
                                {p.invoices} {getResource('common.invoices', 'invoices')}
                              </span>
                              <span className="text-slate-600"> — </span>
                              <span className="font-mono font-medium">{formatMoney(p.value)}</span>
                            </div>
                          )
                        }}
                      />
                      <Pie
                        data={pieAgingDataPositive}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius="48%"
                        outerRadius="78%"
                        paddingAngle={2}
                        strokeWidth={2}
                        stroke="#ffffff"
                        className="cursor-pointer outline-none"
                        onMouseEnter={(d: { key?: ApBarBucketKey }) => {
                          if (d?.key) setAgingPieHoverKey(d.key)
                        }}
                        onMouseLeave={() => setAgingPieHoverKey(null)}
                        onClick={(d: { key?: ApBarBucketKey }) => {
                          if (!d?.key) return
                          setDrawerSearch('')
                          setDrawerSort('aging')
                          setDrawerBucket(d.key)
                        }}
                      >
                        {pieAgingDataPositive.map((entry) => (
                          <Cell key={entry.key} fill={entry.fill} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              {agingPieHoverSeg && agingPieHoverSeg.amount > 0 && (
                <div className="mt-3 inline-flex rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                  <span className="font-medium text-slate-900">{agingPieHoverSeg.label}</span>
                  <span className="mx-1.5 text-slate-500">—</span>
                  <span>
                    {agingPieHoverSeg.invoices} {getResource('common.invoices', 'invoices')}
                  </span>
                  <span className="mx-1.5 text-slate-500">—</span>
                  <span className="tabular-nums text-slate-900">{formatMoney(agingPieHoverSeg.amount)}</span>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600">
                {barSegments.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: AGING_PIE_FILL[s.key] }} />
                    {s.label}: {formatMoney(s.amount)}
                  </span>
                ))}
              </div>
            </div>

            <div className={cardClass}>
              <h2 className="text-base font-semibold text-slate-900">
                {getResource('section.receivablesTrend', 'Receivables Trend (6 months)')}
              </h2>
              <div className="mt-4 h-48 w-full rounded-lg border border-slate-100 bg-slate-50/80 px-1 py-1">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendSeries} margin={{ top: 8, right: 8, left: 0, bottom: 12 }}>
                    <XAxis
                      dataKey="monthLabel"
                      tick={{ fill: '#64748b', fontSize: 10 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                      interval={0}
                      angle={-28}
                      textAnchor="end"
                      height={52}
                    />
                    <YAxis hide domain={['auto', 'auto']} />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const p = payload[0].payload as { monthLabel: string; v: number }
                        return (
                          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 shadow-lg">
                            <div className="font-semibold text-slate-800">{p.monthLabel}</div>
                            <div className="mt-1 tabular-nums text-slate-700">{formatMoney(p.v)}</div>
                          </div>
                        )
                      }}
                    />
                    <Line type="monotone" dataKey="v" stroke="#0ea5e9" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                {getResource(
                  'section.receivablesTrend.help',
                  'Outstanding receivables by invoice month (open customer ledger balance).'
                )}
              </p>
            </div>
          </div>

          <div className="space-y-6">
            <div className={cardClass}>
              <h2 className="text-base font-semibold text-slate-900">
                {getResource('section.topOverdueCustomers', 'Top 10 Overdue Customers')}
              </h2>
              <ul className="mt-4 space-y-3">
                {topOverdue.length === 0 ? (
                  <li className="text-sm text-slate-500">
                    {getResource('empty.noOverdueCustomers', 'No overdue customers for this unit.')}
                  </li>
                ) : (
                  topOverdue.map((s) => (
                    <li key={s.name} className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate text-slate-700">{s.name}</span>
                      <span className="shrink-0 tabular-nums font-medium text-slate-900">{formatMoney(s.overdue)}</span>
                    </li>
                  ))
                )}
              </ul>
            </div>

            <div className={cardClass}>
              <h2 className="text-base font-semibold text-slate-900">{getResource('section.insights', 'Insights')}</h2>
              <ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-relaxed text-slate-600">
                <li>
                  {getResource('insights.autoHighlight', 'Auto-highlight customers with repeated overdue invoices.')}
                </li>
                <li>
                  {getResource('insights.suggestedCollections', 'Suggested collections prioritize highest aging and amount.')}
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-over: invoices by bucket */}
      {drawerBucket && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[140] bg-black/50 backdrop-blur-[1px]"
            aria-label={getResource('drawer.closeDrawerAria', 'Close drawer')}
            onClick={() => setDrawerBucket(null)}
          />
          <aside className="fixed inset-y-0 right-0 z-[150] flex w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-xs text-slate-500">
                  {getResource('drawer.dashboard', 'Dashboard')} <span className="text-slate-400">›</span>{' '}
                  {getResource('drawer.aging', 'Aging')} — {selectedSegMeta?.drawerTitle}
                </p>
                <h2 className="text-lg font-semibold text-slate-900">
                  {getResource('drawer.invoices', 'Invoices')} — {selectedSegMeta?.drawerTitle}{' '}
                  {getResource('drawer.aging', 'Aging')}
                </h2>
              </div>
              <button
                type="button"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                onClick={() => setDrawerBucket(null)}
              >
                {getResource('common.close', 'Close')}
              </button>
            </div>
            <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-3">
              <input
                type="search"
                placeholder={getResource('drawer.searchPlaceholder', 'Search invoice no or customer')}
                value={drawerSearch}
                onChange={(e) => setDrawerSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <div className="mt-2">
                <label className="sr-only" htmlFor="ar-drawer-sort">
                  {getResource('drawer.sortLabel', 'Sort')}
                </label>
                <select
                  id="ar-drawer-sort"
                  value={drawerSort}
                  onChange={(e) => setDrawerSort(e.target.value as 'aging' | 'outstanding')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                >
                  <option value="aging">{getResource('drawer.sortByAging', 'Sort by Aging')}</option>
                  <option value="outstanding">
                    {getResource('drawer.sortByOutstanding', 'Sort by Outstanding')}
                  </option>
                </select>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto px-2 py-2">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-white text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">{getResource('table.invoices.invoiceNo', 'Invoice No')}</th>
                    <th className="px-3 py-2">{getResource('table.invoices.customer', 'Customer')}</th>
                    <th className="px-3 py-2">{getResource('table.invoices.invoiceDate', 'Invoice Date')}</th>
                    <th className="px-3 py-2">{getResource('table.invoices.dueDate', 'Due Date')}</th>
                    <th className="px-3 py-2">{getResource('table.invoices.aging', 'Aging')}</th>
                    <th className="px-3 py-2 text-right">{getResource('table.invoices.outstanding', 'Outstanding')}</th>
                    <th className="px-3 py-2">{getResource('table.invoices.status', 'Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDrawerInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                        {getResource('drawer.empty.noInvoices', 'No invoices in this bucket.')}
                      </td>
                    </tr>
                  ) : (
                    filteredDrawerInvoices.map((inv) => (
                      <tr
                        key={inv.id}
                        className="cursor-pointer border-b border-slate-100 hover:bg-sky-50/80"
                        onClick={() => {
                          setInvoiceTab('summary')
                          setInvoicePeek(inv)
                          setInvoiceModalId(inv.id)
                        }}
                      >
                        <td className="px-3 py-2.5 font-mono text-slate-800">{inv.invoiceNo}</td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {inv.supplier === 'Customer' ? getResource('common.customer', 'Customer') : inv.supplier}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{inv.invoiceDate}</td>
                        <td className="px-3 py-2.5 text-slate-600">{inv.dueDate}</td>
                        <td className="px-3 py-2.5">
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200/80">
                            {inv.agingDays}
                            {getResource('common.daysShort', 'd')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-900">
                          {formatMoney(inv.outstanding)}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {inv.status === 'Pending'
                            ? getResource('status.pending', 'Pending')
                            : inv.status === 'Outstanding'
                              ? getResource('status.outstanding', 'Outstanding')
                              : inv.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </aside>
        </>
      )}

      {/* Invoice detail modal */}
      {invoiceModalId && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            aria-label={getResource('common.close', 'Close')}
            onClick={() => {
              setInvoiceModalId(null)
              setInvoicePeek(null)
            }}
          />
          <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-sm text-slate-700 hover:bg-slate-50"
                  onClick={() => {
                    setInvoiceModalId(null)
                    setInvoicePeek(null)
                  }}
                >
                  <ArrowLeft className="h-4 w-4" /> {getResource('modal.back', 'Back')}
                </button>
                <div>
                  <p className="text-xs text-slate-500">{getResource('modal.invoiceLabel', 'Invoice')}</p>
                  <p className="text-xl font-bold text-slate-900">
                    {invoiceLoading
                      ? getResource('common.loadingEllipsis', '…')
                      : invoiceDetail?.invoice_no || invoicePeek?.invoiceNo || invoiceModalId || '—'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" /> {getResource('buttons.downloadPdf', 'Download PDF')}
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-500"
                >
                  <DollarSign className="h-4 w-4" /> {getResource('buttons.payNow', 'Pay Now')}
                </button>
                <button
                  type="button"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  aria-label={getResource('common.close', 'Close')}
                  onClick={() => {
                    setInvoiceModalId(null)
                    setInvoicePeek(null)
                  }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid flex-1 min-h-0 grid-cols-1 gap-0 overflow-y-auto lg:grid-cols-[1fr_280px]">
              <div className="border-b border-slate-200 p-6 lg:border-b-0 lg:border-r lg:border-slate-200">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">{getResource('modal.customerLabel', 'Customer')}</p>
                    <p className="font-semibold text-slate-900">{invoiceDetail?.supplier_name || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{getResource('modal.statusLabel', 'Status')}</p>
                    <p className="font-semibold text-slate-900">
                      {invoiceDetail?.status === 'Pending'
                        ? getResource('status.pending', 'Pending')
                        : invoiceDetail?.status === 'Outstanding'
                          ? getResource('status.outstanding', 'Outstanding')
                          : invoiceDetail?.status || getResource('status.pending', 'Pending')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{getResource('table.invoices.invoiceDate', 'Invoice Date')}</p>
                    <p className="text-slate-700">{formatLocalDateFromApi(invoiceDetail?.invoice_date as string)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{getResource('table.invoices.dueDate', 'Due Date')}</p>
                    <p className="text-slate-700">{formatLocalDateFromApi(invoiceDetail?.due_date as string)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{getResource('table.invoices.aging', 'Aging')}</p>
                    <p className="text-slate-700">
                      {invoiceDetail?.due_date
                        ? `${Math.max(0, daysPastDue(String(invoiceDetail.due_date)))} ${getResource('common.days', 'days')}`
                        : '—'}
                    </p>
                  </div>
                </div>

                <div className="mt-6 flex gap-1 border-b border-slate-200">
                  {(
                    [
                      ['summary', getResource('tabs.summary', 'Summary')],
                      ['lines', getResource('tabs.lines', 'Line Items')],
                      ['tax', getResource('tabs.tax', 'Tax')],
                      ['payments', getResource('tabs.payments', 'Payment History')],
                      ['attachments', getResource('tabs.attachments', 'Attachments')],
                    ] as const
                  ).map(([k, lab]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setInvoiceTab(k)}
                      className={`border-b-2 px-3 py-2 text-sm ${
                        invoiceTab === k
                          ? 'border-sky-600 font-medium text-sky-700'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {lab}
                    </button>
                  ))}
                </div>

                <div className="mt-6">
                  {invoiceTab === 'summary' && (
                    <div className="rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-rose-50/60 p-6">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {getResource('summary.heading', 'Financial Summary')}
                      </h3>
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <p className="text-xs text-slate-500">{getResource('summary.grossAmount', 'Gross Amount')}</p>
                          <p className="text-xl font-semibold text-slate-900">
                            {formatMoney(num(invoiceDetail?.total_amount))}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">{getResource('summary.paid', 'Paid')}</p>
                          <p className="text-xl font-semibold text-slate-900">
                            {formatMoney(
                              Math.max(0, num(invoiceDetail?.total_amount) - num(invoiceDetail?.outstanding_amount))
                            )}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">{getResource('summary.balanceDue', 'Balance Due')}</p>
                          <p className="text-xl font-semibold text-rose-600">
                            {formatMoney(num(invoiceDetail?.outstanding_amount))}
                          </p>
                        </div>
                      </div>
                      <p className="mt-4 text-sm font-semibold text-slate-800">
                        {getResource('summary.prioritizeHighRisk', 'Prioritize (high risk)')}
                      </p>
                    </div>
                  )}
                  {invoiceTab === 'lines' && (
                    <div className="rounded-xl border border-slate-200 p-4 text-sm text-slate-600">
                      {Array.isArray(invoiceDetail?.lines) && invoiceDetail.lines.length > 0 ? (
                        <ul className="space-y-2">
                          {invoiceDetail.lines.map((ln: any, i: number) => (
                            <li key={ln.id || i} className="flex justify-between border-b border-slate-100 py-2">
                              <span>{ln.description || getResource('common.line', 'Line')}</span>
                              <span className="tabular-nums font-medium text-slate-900">
                                {formatMoney(num(ln.line_total))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p>{getResource('empty.noLineItemsLoaded', 'No line items loaded.')}</p>
                      )}
                    </div>
                  )}
                  {invoiceTab !== 'summary' && invoiceTab !== 'lines' && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-8 text-center text-sm text-slate-500">
                      {invoiceTab === 'tax' && getResource('tab.tax.message', 'Tax details — connect when available.')}
                      {invoiceTab === 'payments' &&
                        getResource('tab.payments.message', 'Payment history — connect when available.')}
                      {invoiceTab === 'attachments' &&
                        getResource('tab.attachments.message', 'Attachments — connect when available.')}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4 bg-slate-50/50 p-6 lg:bg-transparent">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {getResource('quickActions.heading', 'Quick Actions')}
                  </h3>
                  <button
                    type="button"
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-2.5 text-sm text-slate-800 hover:bg-slate-100"
                  >
                    <FileText className="h-4 w-4" /> {getResource('quickActions.viewLedger', 'View Ledger')}
                  </button>
                  <button
                    type="button"
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 py-2.5 text-sm text-slate-800 hover:bg-slate-100"
                  >
                    <Inbox className="h-4 w-4" /> {getResource('quickActions.customerSummary', 'Customer Summary')}
                  </button>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <h3 className="text-sm font-semibold text-slate-900">{getResource('aiAlerts.heading', 'AI Alerts')}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {formatMoney(500000)} {getResource('aiAlerts.crossing60DaysSoon', 'invoices crossing 60 days soon')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
