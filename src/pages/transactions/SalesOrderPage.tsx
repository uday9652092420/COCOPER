import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import { PageHeader } from '../../components/common/PageHeader'
import PaginationControls from '../../components/common/PaginationControls'
import { ResponsiveModal } from '../../components/common/ResponsiveModal'
import { Toolbar } from '../../components/common/Toolbar'
import {
  getBranches,
  getMyAssignedBranches,
  type Branch,
} from '../../services/branchesservices/branches.service'
import { getSalesOrders, type SalesOrderDTO } from '../../services/salesorderservices/salesOrder.service'
import { useAuthStore } from '../../store/authStore'
import { onScopeChange } from '../../utils/scopeEvents'
import { formatAmount } from '../../utils/format'

const PAGE_SIZE = 10

const formatDate = (value: string): string => {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

const SalesOrderPage = () => {
  const { selectedOrganizationId, user } = useAuthStore()
  const [orders, setOrders] = useState<SalesOrderDTO[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState<SalesOrderDTO | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const branchRequest = user?.isSuperAdmin
        ? getBranches()
        : getMyAssignedBranches().then((result) => result.branches)
      const [salesOrders, availableBranches] = await Promise.all([
        getSalesOrders(),
        branchRequest,
      ])
      setOrders(salesOrders)
      setBranches(availableBranches)
    } catch (error) {
      console.error('Failed to load Sales Orders.', error)
      toast.error('Unable to load Sales Orders. Check the database schema and API server.')
    } finally {
      setLoading(false)
    }
  }, [user?.isSuperAdmin])

  useEffect(() => {
    void refresh()
    return onScopeChange(() => {
      setPage(1)
      setBranchFilter(localStorage.getItem('cocoper_branch_id') ?? '')
      void refresh()
    })
  }, [refresh, selectedOrganizationId])

  const visibleOrders = useMemo(() => {
    const query = search.trim().toLowerCase()
    return orders.filter((order) => {
      if (selectedOrganizationId && order.organizationId !== selectedOrganizationId) return false
      if (
        !user?.isSuperAdmin &&
        order.branchId &&
        !branches.some((branch) => branch.id === order.branchId)
      ) return false
      if (branchFilter && order.branchId !== branchFilter) return false
      if (statusFilter && order.status?.toLowerCase() !== statusFilter.toLowerCase()) return false
      if (!query) return true
      return [
        order.soNumber,
        order.poNumber,
        order.customerName ?? '',
        order.customerId,
        branches.find((branch) => branch.id === order.branchId)?.branch_name ?? '',
      ].some((value) => value.toLowerCase().includes(query))
    })
  }, [orders, selectedOrganizationId, user?.isSuperAdmin, branchFilter, statusFilter, search, branches])

  useEffect(() => setPage(1), [search, branchFilter, statusFilter, selectedOrganizationId])

  const totalPages = Math.ceil(visibleOrders.length / PAGE_SIZE)
  const currentPage = Math.min(page, Math.max(totalPages, 1))
  const pageOrders = visibleOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const columns: ColumnDef<SalesOrderDTO>[] = [
    { key: 'soNumber', label: 'Sales Order No.' },
    { key: 'date', label: 'Date', render: (order) => formatDate(order.date) },
    { key: 'poNumber', label: 'Source Purchase Order', render: (order) => order.poNumber || '-' },
    { key: 'customerName', label: 'Customer', render: (order) => order.customerName || order.customerId || '-' },
    {
      key: 'branchId',
      label: 'Branch',
      render: (order) => branches.find((branch) => branch.id === order.branchId)?.branch_name ?? order.branchId ?? '-',
    },
    {
      key: 'status',
      label: 'Status',
      render: (order) => (
        <span className={`rounded-full px-2 py-1 text-xs ${
          order.status?.toLowerCase() === 'approved'
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-amber-50 text-amber-700'
        }`}>
          {order.status ?? 'Draft'}
        </span>
      ),
    },
    { key: 'totalAmount', label: 'Total', render: (order) => formatAmount(Number(order.totalAmount) || 0) },
  ]

  return (
    <div>
      <PageHeader title="Sales Orders" breadcrumb={['Transactions', 'Sales Orders']} />
      <Toolbar title="Sales Orders" onRefresh={() => void refresh()} />
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          aria-label="Search Sales Orders"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search Sales Order, PO, customer or branch"
          className="min-w-[220px] flex-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm"
        />
        <select
          aria-label="Filter Sales Order status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="Draft">Draft</option>
          <option value="Approved">Approved</option>
        </select>
        <select
          aria-label="Filter Sales Order branch"
          value={branchFilter}
          onChange={(event) => setBranchFilter(event.target.value)}
          className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">All branches</option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>{branch.branch_name}</option>
          ))}
        </select>
      </div>
      <DataGrid
        data={pageOrders}
        columns={columns}
        getRowId={(order) => order.id}
        loading={loading}
        onView={setViewing}
      />
      <PaginationControls currentPage={currentPage} totalPages={totalPages} onPageChange={setPage} />

      <ResponsiveModal
        open={viewing !== null}
        title={viewing ? `Sales Order ${viewing.soNumber}` : 'Sales Order'}
        onClose={() => setViewing(null)}
        maxWidth="max-w-4xl"
        contentMaxHeight="75vh"
      >
        {viewing ? (
          <div className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div><dt className="text-slate-500">Date</dt><dd>{formatDate(viewing.date)}</dd></div>
              <div><dt className="text-slate-500">Status</dt><dd>{viewing.status ?? 'Draft'}</dd></div>
              <div><dt className="text-slate-500">Customer</dt><dd>{viewing.customerName || viewing.customerId || '-'}</dd></div>
              <div><dt className="text-slate-500">Source Purchase Order</dt><dd>{viewing.poNumber || '-'}</dd></div>
              <div><dt className="text-slate-500">Branch</dt><dd>{branches.find((branch) => branch.id === viewing.branchId)?.branch_name ?? viewing.branchId ?? '-'}</dd></div>
              <div><dt className="text-slate-500">Total</dt><dd>{formatAmount(Number(viewing.totalAmount) || 0)}</dd></div>
              <div className="sm:col-span-2 lg:col-span-3"><dt className="text-slate-500">Remarks</dt><dd>{viewing.remarks || '-'}</dd></div>
            </dl>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2">Quantity</th>
                    <th className="px-3 py-2">Discount</th>
                    <th className="px-3 py-2">Actual quantity</th>
                    <th className="px-3 py-2">Pieces</th>
                    <th className="px-3 py-2">Sale cost</th>
                    <th className="px-3 py-2">Sale amount</th>
                    <th className="px-3 py-2">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewing.lines.map((line) => (
                    <tr key={line.id ?? `${viewing.id}-${line.itemId}`}>
                      <td className="px-3 py-2">{line.itemName || line.itemId}</td>
                      <td className="px-3 py-2">{line.quantity}</td>
                      <td className="px-3 py-2">{line.discount}</td>
                      <td className="px-3 py-2">{line.actualQuantity}</td>
                      <td className="px-3 py-2">{line.pieces ?? 0}</td>
                      <td className="px-3 py-2">{formatAmount(Number(line.saleCost) || 0)}</td>
                      <td className="px-3 py-2">{formatAmount(Number(line.saleAmount) || 0)}</td>
                      <td className="px-3 py-2">{formatAmount(Number(line.amount) || 0)}</td>
                    </tr>
                  ))}
                  {viewing.lines.length === 0 && (
                    <tr><td className="px-3 py-4 text-center text-slate-500" colSpan={8}>No line items.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </ResponsiveModal>
    </div>
  )
}

export default SalesOrderPage
