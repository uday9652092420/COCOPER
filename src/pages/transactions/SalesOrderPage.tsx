import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import { PageHeader } from '../../components/common/PageHeader'
import PaginationControls from '../../components/common/PaginationControls'
import { ResponsiveModal } from '../../components/common/ResponsiveModal'
import { Toolbar } from '../../components/common/Toolbar'
import { usePermissions } from '../../hooks/usePermissions'
import { getCustomers, type CustomerResponse } from '../../services/customerservices/customer.service'
import { getItems, type ItemResponse } from '../../services/itemservices/item.service'
import {
  getBranches,
  getMyAssignedBranches,
  type Branch,
} from '../../services/branchesservices/branches.service'
import {
  getSalesOrder,
  getSalesOrders,
  updateSalesOrder,
  type SalesOrderDTO,
} from '../../services/salesorderservices/salesOrder.service'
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
  const { t } = useTranslation()
  const { selectedOrganizationId, user } = useAuthStore()
  const { can } = usePermissions()
  const [orders, setOrders] = useState<SalesOrderDTO[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [customers, setCustomers] = useState<Pick<CustomerResponse, 'id' | 'name'>[]>([])
  const [items, setItems] = useState<Pick<ItemResponse, 'id' | 'name'>[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState<SalesOrderDTO | null>(null)
  const [editing, setEditing] = useState<SalesOrderDTO | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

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
      toast.error(t('Unable to load Sales Orders. Check the database schema and API server.'))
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

  const openEdit = async (order: SalesOrderDTO) => {
    if (order.status?.toLowerCase() !== 'draft' || !can('sales', 'edit')) return
    try {
      const details = await getSalesOrder(order.id)
      if (details.status?.toLowerCase() !== 'draft') {
        toast.error(t('Only draft Sales Orders can be edited.'))
        return
      }
      const [customerResult, itemResult] = await Promise.allSettled([getCustomers(), getItems()])
      setCustomers(customerResult.status === 'fulfilled'
        ? customerResult.value
        : details.customerId
          ? [{ id: details.customerId, name: details.customerName || details.customerId }]
          : [])
      setItems(itemResult.status === 'fulfilled'
        ? itemResult.value
        : details.lines.map((line) => ({ id: line.itemId, name: line.itemName || line.itemId })))
      if (customerResult.status === 'rejected' || itemResult.status === 'rejected') {
        console.error('Failed to load Customer or Item choices for Sales Order editing.', {
          customerError: customerResult.status === 'rejected' ? customerResult.reason : undefined,
          itemError: itemResult.status === 'rejected' ? itemResult.reason : undefined,
        })
        toast.warning(t('Some selection lists could not be loaded; saved selections remain available.'))
      }
      setEditing(details)
    } catch (error) {
      console.error('Failed to load Sales Order for editing.', error)
      toast.error(t('Unable to load Sales Order for editing.'))
    }
  }

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing || editing.status?.toLowerCase() !== 'draft' || !can('sales', 'edit')) return
    if (!editing.soNumber.trim() || !editing.date || !editing.customerId) {
      toast.error(t('Sales Order number, date, and customer are required.'))
      return
    }
    if (editing.lines.some((line) => !line.itemId)) {
      toast.error(t('Select an item for every Sales Order line.'))
      return
    }
    setSavingEdit(true)
    try {
      const saved = await updateSalesOrder(editing.id, {
        soNumber: editing.soNumber,
        customerId: editing.customerId,
        date: editing.date,
        remarks: editing.remarks,
        mode: editing.mode,
        status: 'Draft',
        lines: editing.lines.map((line) => ({
          itemId: line.itemId,
          quantity: Number(line.quantity) || 0,
          discount: Number(line.discount) || 0,
          piecesPercentage: Number(line.piecesPercentage) || 0,
          pieces: Number(line.pieces) || 0,
          baseCost: Number(line.baseCost) || 0,
          actualQuantity: Number(line.actualQuantity) || 0,
          saleCost: Number(line.saleCost) || 0,
          saleAmount: Number(line.saleAmount) || 0,
          amount: Number(line.amount) || 0,
        })),
      })
      setOrders((current) => current.map((order) => order.id === saved.id ? saved : order))
      setEditing(null)
      toast.success(t('Sales Order updated successfully.'))
    } catch (error) {
      console.error('Failed to update Sales Order.', error)
      toast.error(t('Failed to update Sales Order.'))
    } finally {
      setSavingEdit(false)
    }
  }

  const updateEditingLine = (
    index: number,
    field: keyof SalesOrderDTO['lines'][number],
    value: string,
  ) => {
    setEditing((current) => current
      ? {
          ...current,
          lines: current.lines.map((line, lineIndex) =>
            lineIndex === index
              ? { ...line, [field]: field === 'itemId' ? value : Number(value) || 0 }
              : line,
          ),
        }
      : current)
  }

  const columns: ColumnDef<SalesOrderDTO>[] = [
    { key: 'soNumber', label: t('Sales Order No.') },
    { key: 'date', label: t('Date'), render: (order) => formatDate(order.date) },
    { key: 'poNumber', label: t('Source Purchase Order'), render: (order) => order.poNumber || '-' },
    { key: 'customerName', label: t('Customer'), render: (order) => order.customerName || order.customerId || '-' },
    {
      key: 'branchId',
      label: t('Branch'),
      render: (order) => branches.find((branch) => branch.id === order.branchId)?.branch_name ?? order.branchId ?? '-',
    },
    {
      key: 'status',
      label: t('Status'),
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
    { key: 'totalAmount', label: t('Total'), render: (order) => formatAmount(Number(order.totalAmount) || 0) },
  ]

  return (
    <div>
      <PageHeader title={t('Sales Orders')} breadcrumb={[t('Transactions'), t('Sales Orders')]} />
      <Toolbar title={t('Sales Orders')} onRefresh={() => void refresh()} />
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          aria-label={t('Search Sales Orders')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('Search Sales Order, PO, customer or branch')}
          className="min-w-[220px] flex-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm"
        />
        <select
          aria-label={t('Filter Sales Order status')}
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">{t('All statuses')}</option>
          <option value="Draft">{t('Draft')}</option>
          <option value="Approved">{t('Approved')}</option>
        </select>
        <select
          aria-label={t('Filter Sales Order branch')}
          value={branchFilter}
          onChange={(event) => setBranchFilter(event.target.value)}
          className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">{t('All branches')}</option>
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
        onEdit={can('sales', 'edit') ? (order) => void openEdit(order) : undefined}
        isRowApproved={(order) => order.status?.toLowerCase() === 'approved'}
      />
      <PaginationControls currentPage={currentPage} totalPages={totalPages} onPageChange={setPage} />

      <ResponsiveModal
        open={viewing !== null}
        title={viewing ? `${t('Sales Order')} ${viewing.soNumber}` : t('Sales Order')}
        onClose={() => setViewing(null)}
        maxWidth="max-w-4xl"
        contentMaxHeight="75vh"
      >
        {viewing ? (
          <div className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div><dt className="text-slate-500">{t('Date')}</dt><dd>{formatDate(viewing.date)}</dd></div>
              <div><dt className="text-slate-500">{t('Status')}</dt><dd>{viewing.status ?? 'Draft'}</dd></div>
              <div><dt className="text-slate-500">{t('Customer')}</dt><dd>{viewing.customerName || viewing.customerId || '-'}</dd></div>
              <div><dt className="text-slate-500">{t('Source Purchase Order')}</dt><dd>{viewing.poNumber || '-'}</dd></div>
              <div><dt className="text-slate-500">{t('Branch')}</dt><dd>{branches.find((branch) => branch.id === viewing.branchId)?.branch_name ?? viewing.branchId ?? '-'}</dd></div>
              <div><dt className="text-slate-500">{t('Total')}</dt><dd>{formatAmount(Number(viewing.totalAmount) || 0)}</dd></div>
              <div className="sm:col-span-2 lg:col-span-3"><dt className="text-slate-500">{t('Remarks')}</dt><dd>{viewing.remarks || '-'}</dd></div>
            </dl>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">{t('Item')}</th>
                    <th className="px-3 py-2">{t('Quantity')}</th>
                    <th className="px-3 py-2">{t('Discount')}</th>
                    <th className="px-3 py-2">{t('Actual quantity')}</th>
                    <th className="px-3 py-2">{t('Pieces')}</th>
                    <th className="px-3 py-2">{t('Sale cost')}</th>
                    <th className="px-3 py-2">{t('Sale amount')}</th>
                    <th className="px-3 py-2">{t('Amount')}</th>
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
                    <tr><td className="px-3 py-4 text-center text-slate-500" colSpan={8}>{t('No line items.')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </ResponsiveModal>

      <ResponsiveModal
        open={editing !== null}
        title={editing ? `${t('Edit Sales Order')} ${editing.soNumber}` : t('Edit Sales Order')}
        onClose={() => setEditing(null)}
        maxWidth="max-w-5xl"
        contentMaxHeight="80vh"
      >
        {editing ? (
          <form onSubmit={saveEdit} className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1">
                <span>{t('Sales Order No.')}</span>
                <input required value={editing.soNumber} onChange={(event) => setEditing({ ...editing, soNumber: event.target.value })} className="w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span>{t('Date')}</span>
                <input required type="date" value={editing.date?.slice(0, 10) ?? ''} onChange={(event) => setEditing({ ...editing, date: event.target.value })} className="w-full rounded-lg border px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span>{t('Customer')}</span>
                <select required value={editing.customerId} onChange={(event) => setEditing({ ...editing, customerId: event.target.value })} className="w-full rounded-lg border px-3 py-2">
                  <option value="">{t('Select customer')}</option>
                  {editing.customerId && !customers.some((customer) => customer.id === editing.customerId) ? (
                    <option value={editing.customerId}>{editing.customerName || editing.customerId}</option>
                  ) : null}
                  {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                </select>
              </label>
              <div><span className="block">{t('Source Purchase Order')}</span><span>{editing.poNumber || editing.sourcePOId || '-'}</span></div>
              <div><span className="block">{t('Branch')}</span><span>{branches.find((branch) => branch.id === editing.branchId)?.branch_name ?? editing.branchId ?? '-'}</span></div>
              <label className="space-y-1 sm:col-span-2 lg:col-span-3">
                <span>{t('Remarks')}</span>
                <input value={editing.remarks ?? ''} onChange={(event) => setEditing({ ...editing, remarks: event.target.value })} className="w-full rounded-lg border px-3 py-2" />
              </label>
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50"><tr>
                  {['Item', 'Quantity', 'Discount', 'Pieces %', 'Pieces', 'Actual quantity', 'Sale cost', 'Sale amount', 'Amount'].map((label) => <th key={label} className="px-2 py-2">{t(label)}</th>)}
                </tr></thead>
                <tbody>
                  {editing.lines.map((line, index) => (
                    <tr key={line.id ?? `${editing.id}-${index}`} className="border-t">
                      <td className="px-2 py-2">
                        <select required value={line.itemId} onChange={(event) => updateEditingLine(index, 'itemId', event.target.value)} className="min-w-36 rounded border px-2 py-1">
                          <option value="">{t('Select item')}</option>
                          {line.itemId && !items.some((item) => item.id === line.itemId) ? <option value={line.itemId}>{line.itemName || line.itemId}</option> : null}
                          {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                      </td>
                      {(['quantity', 'discount', 'piecesPercentage', 'pieces', 'actualQuantity', 'saleCost', 'saleAmount', 'amount'] as const).map((field) => (
                        <td key={field} className="px-2 py-2">
                          <input type="number" step="any" value={line[field] ?? 0} onChange={(event) => updateEditingLine(index, field, event.target.value)} className="w-24 rounded border px-2 py-1" />
                        </td>
                      ))}
                    </tr>
                  ))}
                  {editing.lines.length === 0 ? <tr><td className="px-3 py-4 text-center text-slate-500" colSpan={9}>{t('No line items.')}</td></tr> : null}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t pt-3">
              <div>{t('Status')}: {t('Draft')} · {t('Total')}: {formatAmount(editing.lines.reduce((total, line) => total + (Number(line.saleAmount) || 0), 0))}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded border px-4 py-2">{t('Cancel')}</button>
                <button type="submit" disabled={savingEdit} className="rounded bg-emerald-700 px-4 py-2 text-white disabled:opacity-50">{savingEdit ? t('Saving...') : t('Save')}</button>
              </div>
            </div>
          </form>
        ) : null}
      </ResponsiveModal>
    </div>
  )
}

export default SalesOrderPage
