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
  approveSalesOrder,
  deleteSalesOrder,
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
  const [actionOrder, setActionOrder] = useState<{ type: 'approve' | 'delete'; order: SalesOrderDTO } | null>(null)
  const [savingAction, setSavingAction] = useState(false)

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

  const openView = async (order: SalesOrderDTO) => {
    try {
      setViewing(await getSalesOrder(order.id))
    } catch (error) {
      console.error('Failed to load Sales Order details.', error)
      toast.error(error instanceof Error ? error.message : t('Unable to load Sales Order details.'))
    }
  }

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (savingEdit || !editing || editing.status?.toLowerCase() !== 'draft' || !can('sales', 'edit')) return
    if (!editing.soNumber.trim() || !editing.date || !editing.customerId) {
      toast.error(t('Sales Order number, date, and customer are required.'))
      return
    }
    if (editing.lines.some((line) => !line.itemId)) {
      toast.error(t('Select an item for every Sales Order line.'))
      return
    }
    if (editing.lines.length === 0) {
      toast.error(t('A Sales Order must contain at least one item.'))
      return
    }
    setSavingEdit(true)
    try {
      const saved = await updateSalesOrder(editing.id, {
        soNumber: editing.soNumber,
        organizationId: editing.organizationId,
        customerId: editing.customerId,
        date: editing.date,
        remarks: editing.remarks,
        mode: editing.mode,
        status: 'Draft',
        lines: editing.lines.map((line) => ({
          id: line.id,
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
      void refresh()
      toast.success(t('Sales Order updated successfully.'))
    } catch (error) {
      console.error('Failed to update Sales Order.', error)
      toast.error(error instanceof Error ? error.message : t('Failed to update Sales Order.'))
    } finally {
      setSavingEdit(false)
    }
  }

  const updateEditingLine = (
    index: number,
    field: keyof SalesOrderDTO['lines'][number],
    value: string,
  ) => {
    setEditing((current) => {
      if (!current) return current
      return {
        ...current,
        lines: current.lines.map((line, lineIndex) => {
          if (lineIndex !== index) return line
          const updated = { ...line, [field]: field === 'itemId' ? value : Number(value) || 0 }
          if (['quantity', 'discount', 'piecesPercentage', 'pieces', 'saleCost'].includes(field)) {
            return recalculateSalesLine(updated, current.mode, field)
          }
          return updated
        }),
      }
    })
  }

  const updateEditingMode = (mode: string) => {
    setEditing((current) => current
      ? {
          ...current,
          mode,
          lines: current.lines.map((line) => {
            const percentageDiscount = (Number(line.quantity) * Number(line.piecesPercentage ?? 0)) / 100
            const adjustedLine = mode === 'tonagePercentage' && !line.discount
              ? { ...line, discount: percentageDiscount }
              : line
            return recalculateSalesLine(adjustedLine, mode)
          }),
        }
      : current)
  }

  const addEditingLine = () => {
    setEditing((current) => current
      ? {
          ...current,
          lines: [...current.lines, {
            itemId: '',
            quantity: 0,
            discount: 0,
            piecesPercentage: 0,
            pieces: 0,
            actualQuantity: 0,
            saleCost: 0,
            saleAmount: 0,
            amount: 0,
          }],
        }
      : current)
  }

  const removeEditingLine = (index: number) => {
    setEditing((current) => current
      ? { ...current, lines: current.lines.filter((_, lineIndex) => lineIndex !== index) }
      : current)
  }

  const confirmRowAction = async () => {
    if (!actionOrder || savingAction) return
    const { type, order } = actionOrder
    if (
      order.status?.toLowerCase() !== 'draft' ||
      (type === 'approve' && !can('sales', 'approve')) ||
      (type === 'delete' && !can('sales', 'delete'))
    ) return
    setSavingAction(true)
    try {
      if (type === 'approve') {
        const approved = await approveSalesOrder(order.id, order.organizationId)
        setOrders((current) => current.map((item) => item.id === approved.id ? approved : item))
        if (viewing?.id === approved.id || editing?.id === approved.id) {
          setEditing(null)
          setViewing(approved)
        }
        toast.success(t('Sales Order approved successfully.'))
      } else {
        await deleteSalesOrder(order.id)
        setOrders((current) => current.filter((item) => item.id !== order.id))
        if (viewing?.id === order.id) setViewing(null)
        toast.success(t('Sales Order deleted successfully.'))
      }
      setActionOrder(null)
    } catch (error) {
      console.error(`Failed to ${type} Sales Order.`, error)
      toast.error(error instanceof Error ? error.message : t(`Failed to ${type} Sales Order.`))
    } finally {
      setSavingAction(false)
    }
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
        onView={can('sales', 'read') ? (order) => void openView(order) : undefined}
        onEdit={can('sales', 'edit') ? (order) => void openEdit(order) : undefined}
        onApprove={can('sales', 'approve') ? (order) => setActionOrder({ type: 'approve', order }) : undefined}
        onDelete={can('sales', 'delete') ? (order) => setActionOrder({ type: 'delete', order }) : undefined}
        isRowApproved={(order) => (order.status ?? 'Draft').toLowerCase() !== 'draft'}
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
              <div><dt className="text-slate-500">{t('Quantity Mode')}</dt><dd>{viewing.mode === 'lessing' ? t('Lessing') : viewing.mode === 'tonagePercentage' ? t('Tonnage percentage') : t('Tonnage')}</dd></div>
              <div><dt className="text-slate-500">{t('Total')}</dt><dd>{formatAmount(Number(viewing.totalAmount) || 0)}</dd></div>
              {viewing.purchaseTotalAmount !== null && viewing.purchaseTotalAmount !== undefined ? (
                <div><dt className="text-slate-500">{t('Source Purchase Amount')}</dt><dd>{formatAmount(Number(viewing.purchaseTotalAmount) || 0)}</dd></div>
              ) : null}
              {viewing.profitLossAmount !== null && viewing.profitLossAmount !== undefined ? (
                <div>
                  <dt className="text-slate-500">{t('Profit/Loss Amount')}</dt>
                  <dd className={Number(viewing.profitLossAmount) < 0 ? 'text-red-700' : 'text-emerald-700'}>
                    {formatAmount(Number(viewing.profitLossAmount) || 0)}
                  </dd>
                </div>
              ) : null}
              {viewing.approvedBy ? <div><dt className="text-slate-500">{t('Approved by')}</dt><dd>{viewing.approvedBy}</dd></div> : null}
              {viewing.approvedAt ? <div><dt className="text-slate-500">{t('Approved at')}</dt><dd>{formatDate(viewing.approvedAt)}</dd></div> : null}
              <div className="sm:col-span-2 lg:col-span-3"><dt className="text-slate-500">{t('Remarks')}</dt><dd>{viewing.remarks || '-'}</dd></div>
            </dl>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">{t('Item')}</th>
                    <th className="px-3 py-2">{t('Quantity')}</th>
                    <th className="px-3 py-2">{t('Discount')}</th>
                    <th className="px-3 py-2">{t('Pieces %')}</th>
                    <th className="px-3 py-2">{t('Actual quantity')}</th>
                    <th className="px-3 py-2">{t('Pieces')}</th>
                    <th className="px-3 py-2">{t('Sale Price')}</th>
                    <th className="px-3 py-2">{t('Base Cost')}</th>
                    <th className="px-3 py-2">{t('Sale Amount')}</th>
                    <th className="px-3 py-2">{t('Amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewing.lines.map((line) => (
                    <tr key={line.id ?? `${viewing.id}-${line.itemId}`}>
                      <td className="px-3 py-2">{line.itemName || line.itemId}</td>
                      <td className="px-3 py-2">{line.quantity}</td>
                      <td className="px-3 py-2">{line.discount}</td>
                      <td className="px-3 py-2">{line.piecesPercentage ?? 0}</td>
                      <td className="px-3 py-2">{line.actualQuantity}</td>
                      <td className="px-3 py-2">{line.pieces ?? 0}</td>
                      <td className="px-3 py-2">{formatAmount(Number(line.saleCost) || 0)}</td>
                      <td className="px-3 py-2">{formatAmount(Number(line.baseCost) || 0)}</td>
                      <td className="px-3 py-2">{formatAmount(Number(line.saleAmount) || 0)}</td>
                      <td className="px-3 py-2">{formatAmount(Number(line.amount) || 0)}</td>
                    </tr>
                  ))}
                  {viewing.lines.length === 0 && (
                    <tr><td className="px-3 py-4 text-center text-slate-500" colSpan={10}>{t('No line items.')}</td></tr>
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
                <input required readOnly value={editing.soNumber} className="w-full rounded-lg border bg-slate-50 px-3 py-2" />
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
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-sm">
              <span className="font-semibold text-slate-700">{t('Quantity Mode')}</span>
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="sales-order-edit-mode" checked={editing.mode !== 'lessing'} onChange={() => updateEditingMode('tonage')} />
                <span>{t('Tonnage')}</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="radio" name="sales-order-edit-mode" checked={editing.mode === 'lessing'} onChange={() => updateEditingMode('lessing')} />
                <span>{t('Lessing')}</span>
              </label>
              {editing.mode !== 'lessing' ? (
                <label className="inline-flex items-center gap-2">
                  <input type="checkbox" checked={editing.mode === 'tonagePercentage'} onChange={(event) => updateEditingMode(event.target.checked ? 'tonagePercentage' : 'tonage')} />
                  <span>{t('Pieces %')}</span>
                </label>
              ) : null}
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50"><tr>
                  {['Item', 'Quantity', 'Discount', 'Pieces %', 'Pieces', 'Actual quantity', 'Sale Price', 'Base Cost', 'Sale Amount', 'Amount'].map((label) => <th key={label} className="px-2 py-2">{t(label)}</th>)}
                  <th className="px-2 py-2">{t('Actions')}</th>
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
                      {(['quantity', 'discount', 'piecesPercentage', 'pieces', 'actualQuantity', 'saleCost', 'baseCost', 'saleAmount', 'amount'] as const).map((field) => (
                        <td key={field} className="px-2 py-2">
                          <input
                            type="number"
                            step="any"
                            readOnly={field === 'actualQuantity' || field === 'baseCost' || field === 'saleAmount' || field === 'amount'}
                            value={line[field] ?? 0}
                            onChange={(event) => updateEditingLine(index, field, event.target.value)}
                            className="w-24 rounded border px-2 py-1 read-only:bg-slate-50"
                          />
                        </td>
                      ))}
                      <td className="px-2 py-2">
                        <button type="button" onClick={() => removeEditingLine(index)} className="rounded px-2 py-1 text-rose-700 hover:bg-rose-50">{t('Remove')}</button>
                      </td>
                    </tr>
                  ))}
                  {editing.lines.length === 0 ? <tr><td className="px-3 py-4 text-center text-slate-500" colSpan={11}>{t('No line items.')}</td></tr> : null}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t pt-3">
              <div className="flex items-center gap-3">
                <button type="button" onClick={addEditingLine} className="rounded border px-3 py-2">{t('Add item')}</button>
                <span>{t('Status')}: {t('Draft')} · {t('Total')}: {formatAmount(editing.lines.reduce((total, line) => total + (Number(line.saleAmount) || 0), 0))}</span>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded border px-4 py-2">{t('Cancel')}</button>
                <button type="submit" disabled={savingEdit} className="rounded bg-emerald-700 px-4 py-2 text-white disabled:opacity-50">{savingEdit ? t('Saving...') : t('Save Changes')}</button>
                {can('sales', 'approve') ? (
                  <button
                    type="button"
                    disabled={savingEdit || savingAction}
                    onClick={() => setActionOrder({ type: 'approve', order: editing })}
                    className="rounded bg-teal-700 px-4 py-2 text-white disabled:opacity-50"
                  >
                    {t('Approve')}
                  </button>
                ) : null}
              </div>
            </div>
          </form>
        ) : null}
      </ResponsiveModal>

      {actionOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="mb-2 text-lg font-semibold">
              {actionOrder.type === 'approve' ? t('Approve Sales Order') : t('Delete Sales Order')}
            </h2>
            <p className="mb-5 text-sm text-slate-600">
              {actionOrder.type === 'approve'
                ? t('Are you sure you want to approve this Sales Order? Once approved, it cannot be edited or deleted.')
                : t('Delete draft Sales Order {{number}}?', { number: actionOrder.order.soNumber })}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" disabled={savingAction} onClick={() => setActionOrder(null)} className="rounded border px-4 py-2 disabled:opacity-50">{t('Cancel')}</button>
              <button
                type="button"
                disabled={savingAction}
                onClick={() => void confirmRowAction()}
                className={`rounded px-4 py-2 text-white disabled:opacity-50 ${actionOrder.type === 'approve' ? 'bg-emerald-700' : 'bg-rose-700'}`}
              >
                {savingAction ? t('Saving...') : actionOrder.type === 'approve' ? t('Approve') : t('Delete')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function recalculateSalesLine(
  line: SalesOrderDTO['lines'][number],
  mode: string,
  changedField?: keyof SalesOrderDTO['lines'][number],
): SalesOrderDTO['lines'][number] {
  const quantity = Number(line.quantity) || 0
  const piecesPercentage = Math.min(Math.max(Number(line.piecesPercentage) || 0, 0), 100)
  let discount = Number(line.discount) || 0
  if (mode.toLowerCase() === 'tonagepercentage' && changedField === 'piecesPercentage') {
    discount = (quantity * piecesPercentage) / 100
  }
  let actualQuantity = 0
  if (mode.toLowerCase() === 'tonagepercentage') {
    actualQuantity = quantity - (discount || (quantity * piecesPercentage) / 100)
  } else if (mode.toLowerCase() === 'tonage') {
    const denominator = 1000 + discount
    actualQuantity = (quantity * 1000) / (denominator === 0 ? 1 : denominator)
  } else {
    actualQuantity = quantity - discount
  }
  actualQuantity = Number(Math.max(actualQuantity, 0).toFixed(6))
  const saleAmount = Number(((Number(line.saleCost) || 0) * actualQuantity).toFixed(2))
  const pieces = Number(line.pieces) || 0
  const baseCost = pieces > 0 ? Math.round((saleAmount / pieces) * 100) / 100 : 0
  return { ...line, discount, actualQuantity, saleAmount, amount: saleAmount, baseCost }
}

export default SalesOrderPage
