/**
 * @file DashboardPage.tsx
 * @description Main analytics dashboard for COCOS.
 */

import type React from 'react'
import { useMemo, useState, useEffect } from 'react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DirectSales } from '../../mock/db'
import { StatCard } from '../../components/common/StatCard'
import { ChartCard } from '../../components/common/ChartCard'
import { PageHeader } from '../../components/common/PageHeader'
import { LoadingSpinner } from '../../components/common/LoadingSpinner'
import { formatCurrency } from '../../utils/format'
import { Factory, UserCircle2, ShoppingBag, ReceiptIndianRupee, Truck, CircleDollarSign } from 'lucide-react'
import { getSuppliers } from '../../services/supplierservices/supplier.service'
import { getCustomers } from '../../services/customerservices/customer.service'
import { getPurchaseInvoices, type PurchaseInvoiceDTO } from '../../services/purchaseinvoiceservices/purchaseInvoice.service'
import { getDirectSales } from '../../services/directsalesservices/directSale.service'
import { getLoadingDispatches } from '../../services/loadingdispatch.service'
import { API } from '../../config/api'
import { getOrgHeader } from '../../utils/apiHeaders'
import { onScopeChange } from '../../utils/scopeEvents'
import { useAuthStore } from '../../store/authStore'
import { useTranslation } from 'react-i18next'

interface CustomerReceipt {
  customer_id: string
  amount: number
  organization_id?: string | null
}

interface DashboardStats {
  suppliers: number
  customers: number
  todaysPurchase: number
  todaysSales: number
  pendingDispatch: number
  customerOutstanding: number
}

interface RankedDashboardRow {
  name: string
  value: number
}

interface DispatchOrganizationRecord {
  organizationId?: string | null
  organization_id?: string | null
}

interface SuperAdminDashboardSummary {
  stats: DashboardStats
  monthlyPurchase: number[]
  monthlySales: number[]
  topCustomers: RankedDashboardRow[]
  topSuppliers: RankedDashboardRow[]
}

const normalizeDate = (value: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value)
  return match ? `${match[3]}-${match[2]}-${match[1]}` : ''
}

const todayLocalDate = (): string => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/**
 * @component DashboardPage
 * @description Dashboard page component with KPIs and charts.
 */
const DashboardPage: React.FC = () => {
  const { t } = useTranslation()
  const { selectedOrganizationId, user } = useAuthStore()
  const [loading, setLoading] = useState(true)
  const [dashboardStats, setDashboardStats] = useState<DashboardStats>({
    suppliers: 0,
    customers: 0,
    todaysPurchase: 0,
    todaysSales: 0,
    pendingDispatch: 0,
    customerOutstanding: 0,
  })
  const [topCustomers, setTopCustomers] = useState<RankedDashboardRow[]>([])
  const [topSuppliers, setTopSuppliers] = useState<RankedDashboardRow[]>([])
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoiceDTO[]>([])
  const [directSales, setDirectSales] = useState<DirectSales[]>([])
  const [allOrganizationSummary, setAllOrganizationSummary] = useState<SuperAdminDashboardSummary | null>(null)

  useEffect(() => {
    const loadDashboardStats = async () => {
      try {
        setLoading(true)
        if (user?.isSuperAdmin && !selectedOrganizationId) {
          const response = await fetch(
            `${API}/dashboard/summary?date=${encodeURIComponent(todayLocalDate())}`,
            { headers: getOrgHeader() },
          )
          const payload = await response.json().catch(() => ({})) as {
            data?: SuperAdminDashboardSummary
            message?: string
          }
          if (!response.ok) {
            throw new Error(payload.message ?? 'Unable to load dashboard summary.')
          }
          if (!payload.data) {
            throw new Error('The dashboard summary response was invalid.')
          }

          setDashboardStats(payload.data.stats)
          setTopCustomers(payload.data.topCustomers)
          setTopSuppliers(payload.data.topSuppliers)
          setAllOrganizationSummary(payload.data)
          setPurchaseInvoices([])
          setDirectSales([])
          return
        }

        setAllOrganizationSummary(null)
        const [supplierRows, customerRows, purchaseRows, salesRows, dispatchRows, receiptsResponse] = await Promise.all([
          getSuppliers(),
          getCustomers(),
          getPurchaseInvoices(),
          getDirectSales(),
          getLoadingDispatches(),
          fetch(`${API}/customer-receipts`, { headers: getOrgHeader() }),
        ])
        if (!receiptsResponse.ok) throw new Error(t('Unable to load customer receipts.'))
        const receiptPayload = await receiptsResponse.json()
        const receipts: CustomerReceipt[] = Array.isArray(receiptPayload.data) ? receiptPayload.data : []
        const scopedSuppliers = selectedOrganizationId
          ? supplierRows.filter((supplier) => supplier.organization_id === selectedOrganizationId)
          : supplierRows
        const scopedCustomers = selectedOrganizationId
          ? customerRows.filter((customer) => customer.organization_id === selectedOrganizationId)
          : customerRows
        const scopedPurchases = selectedOrganizationId
          ? purchaseRows.filter((invoice) => invoice.organizationId === selectedOrganizationId)
          : purchaseRows
        const scopedSales = selectedOrganizationId
          ? salesRows.filter((sale) => sale.organizationId === selectedOrganizationId)
          : salesRows
        const scopedDispatches = selectedOrganizationId
          ? dispatchRows.filter((dispatch) => {
            const record = dispatch as DispatchOrganizationRecord
            return (record.organizationId ?? record.organization_id) === selectedOrganizationId
          })
          : dispatchRows
        setPurchaseInvoices(scopedPurchases)
        setDirectSales(scopedSales)
        const today = todayLocalDate()
        const scopedReceipts = selectedOrganizationId
          ? receipts.filter((receipt) => receipt.organization_id === selectedOrganizationId)
          : receipts
        const customerOutstanding = scopedSales
          .filter((sale) => sale.approved === true)
          .reduce((total, sale) => total + Number(sale.invoiceTotal || 0), 0)
          - scopedReceipts.reduce((total, receipt) => total + Number(receipt.amount || 0), 0)

        const customerSales = new Map<string, number>()
        scopedSales.forEach((sale) => {
          customerSales.set(sale.customerId, (customerSales.get(sale.customerId) ?? 0) + Number(sale.invoiceTotal || 0))
        })
        setTopCustomers(
          scopedCustomers
            .map((customer) => ({ name: customer.name, value: (customerSales.get(customer.id) ?? 0) / 1000 }))
            .sort((first, second) => second.value - first.value)
            .slice(0, 5),
        )

        const supplierPurchases = new Map<string, number>()
        scopedPurchases.forEach((invoice) => {
          supplierPurchases.set(invoice.supplierId, (supplierPurchases.get(invoice.supplierId) ?? 0) + Number(invoice.grandTotal || 0))
        })
        setTopSuppliers(
          scopedSuppliers
            .map((supplier) => ({ name: supplier.name, value: (supplierPurchases.get(supplier.id) ?? 0) / 1000 }))
            .sort((first, second) => second.value - first.value)
            .slice(0, 5),
        )

        setDashboardStats({
          suppliers: scopedSuppliers.length,
          customers: scopedCustomers.length,
          todaysPurchase: scopedPurchases
            .filter((invoice) => normalizeDate(invoice.invoiceDate) === today)
            .reduce((total, invoice) => total + Number(invoice.grandTotal || 0), 0),
          todaysSales: scopedSales
            .filter((sale) => normalizeDate(sale.invoiceDate) === today)
            .reduce((total, sale) => total + Number(sale.invoiceTotal || 0), 0),
          pendingDispatch: scopedDispatches.filter((dispatch) => dispatch.dispatchStatus !== 'Dispatched').length,
          customerOutstanding,
        })
      } catch (error) {
        console.error(error)
      } finally {
        setLoading(false)
      }
    }

    void loadDashboardStats()
    return onScopeChange(() => { void loadDashboardStats() })
  }, [selectedOrganizationId, t, user?.isSuperAdmin])

  const monthlyPurchase = useMemo(
    () => monthLabels.map((month, idx) => ({
        month: t(month),
        value: allOrganizationSummary
          ? allOrganizationSummary.monthlyPurchase[idx] ?? 0
          : purchaseInvoices
          .filter((invoice) => new Date(normalizeDate(invoice.invoiceDate)).getMonth() === idx)
          .reduce((sum, invoice) => sum + Number(invoice.grandTotal || 0), 0) / 1000,
      })),
    [allOrganizationSummary, purchaseInvoices, selectedOrganizationId, t]
  )

  const monthlySales = useMemo(
    () => monthLabels.map((month, idx) => ({
        month: t(month),
        value: allOrganizationSummary
          ? allOrganizationSummary.monthlySales[idx] ?? 0
          : directSales
          .filter((sale) => new Date(normalizeDate(sale.invoiceDate)).getMonth() === idx)
          .reduce((sum, sale) => sum + Number(sale.invoiceTotal || 0), 0) / 1000,
      })),
    [allOrganizationSummary, directSales, selectedOrganizationId, t]
  )

  if (loading) {
    return (
      <div>
        <PageHeader title={t('Dashboard')} breadcrumb={[t('Home'), t('Dashboard')]} />
        <LoadingSpinner label={t('Loading dashboard metrics...')} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t('Dashboard')} breadcrumb={[t('Home'), t('Dashboard')]} />

      <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6">
        <StatCard label={t('Total Suppliers')} value={dashboardStats.suppliers.toString()} icon={<Factory className="h-4 w-4" />} accentClassName="bg-emerald-100 text-emerald-700" />
        <StatCard label={t('Total Customers')} value={dashboardStats.customers.toString()} icon={<UserCircle2 className="h-4 w-4" />} accentClassName="bg-lime-100 text-lime-700" />
        <StatCard label={t("Today's Purchase")} value={formatCurrency(dashboardStats.todaysPurchase)} icon={<ShoppingBag className="h-4 w-4" />} accentClassName="bg-blue-100 text-blue-700" />
        <StatCard label={t("Today's Sales")} value={formatCurrency(dashboardStats.todaysSales)} icon={<ReceiptIndianRupee className="h-4 w-4" />} accentClassName="bg-amber-100 text-amber-700" />
        <StatCard label={t('Pending Dispatch')} value={dashboardStats.pendingDispatch.toString()} icon={<Truck className="h-4 w-4" />} accentClassName="bg-violet-100 text-violet-700" />
        <StatCard label={t('Customer Outstanding Amount')} value={formatCurrency(dashboardStats.customerOutstanding)} icon={<CircleDollarSign className="h-4 w-4" />} accentClassName="bg-rose-100 text-rose-700" />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard title={t('Monthly Purchase (₹ in thousands)')}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyPurchase}>
              <XAxis dataKey="month" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'rgba(16,185,129,0.08)' }} />
              <Bar dataKey="value" radius={6} fill="#2E7D32" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title={t('Monthly Sales (₹ in thousands)')}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySales}>
              <XAxis dataKey="month" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'rgba(52,211,153,0.08)' }} />
              <Bar dataKey="value" radius={6} fill="#66BB6A" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <ChartCard title={t('Top Customers (₹ in thousands)')}>
          <div className="space-y-2 text-xs">
            {topCustomers.map((row) => (
              <div key={row.name} className="flex items-center justify-between rounded-2xl bg-white/80 p-2 shadow-sm">
                <span className="truncate text-slate-700">{row.name}</span>
                <span className="font-semibold text-emerald-700">{row.value.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </ChartCard>

        <ChartCard title={t('Top Suppliers (₹ in thousands)')}>
          <div className="space-y-2 text-xs">
            {topSuppliers.map((row) => (
              <div key={row.name} className="flex items-center justify-between rounded-2xl bg-white/80 p-2 shadow-sm">
                <span className="truncate text-slate-700">{row.name}</span>
                <span className="font-semibold text-emerald-700">{row.value.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </ChartCard>
      </div>
    </div>
  )
}

export default DashboardPage
