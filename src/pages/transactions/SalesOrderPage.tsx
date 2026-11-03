import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import { PageHeader } from '../../components/common/PageHeader'
import PaginationControls from '../../components/common/PaginationControls'
import { ResponsiveModal } from '../../components/common/ResponsiveModal'
import { Toolbar } from '../../components/common/Toolbar'
import { usePermissions } from '../../hooks/usePermissions'
import { getPurchaseOrders, type PurchaseOrderDTO } from '../../services/purchaseorderservices/purchaseOrder.service'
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
import { useNavigate } from 'react-router'

const PAGE_SIZE = 10

const formatDate = (value: string): string => {
  if (!value) return '-'
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (isoDate) return `${isoDate[3]}/${isoDate[2]}/${isoDate[1]}`
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-GB').format(date)
}

const parseDateInput = (value: string): string | null => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim())
  if (!match) return null
  const [, dayText, monthText, yearText] = match
  const day = Number(dayText)
  const month = Number(monthText)
  const year = Number(yearText)
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return `${yearText}-${monthText}-${dayText}`
}

const escapeHtml = (value: unknown): string => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const SalesOrderPage = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedOrganizationId, user } = useAuthStore()
  const { can } = usePermissions()
  const canCreateSalesOrders = can('sales-order', 'create')
  const canReadPurchaseOrders = can('purchase-order', 'read')
  const canReadSalesOrders = can('sales-order', 'read')
  const canEditSalesOrders = can('sales-order', 'edit')
  const canApproveSalesOrders = can('sales-order', 'approve')
  const canDeleteSalesOrders = can('sales-order', 'delete')
  const canPrintSalesOrders = can('sales-order', 'print')
  const [orders, setOrders] = useState<SalesOrderDTO[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [customers, setCustomers] = useState<Pick<CustomerResponse, 'id' | 'name'>[]>([])
  const [items, setItems] = useState<Pick<ItemResponse, 'id' | 'name'>[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [viewing, setViewing] = useState<SalesOrderDTO | null>(null)
  const [editing, setEditing] = useState<SalesOrderDTO | null>(null)
  const [editingDate, setEditingDate] = useState('')
  const [purchaseOrdersForConversion, setPurchaseOrdersForConversion] = useState<PurchaseOrderDTO[]>([])
  const [selectedPurchaseOrderId, setSelectedPurchaseOrderId] = useState('')
  const [showCreateSalesOrder, setShowCreateSalesOrder] = useState(false)
  const [loadingPurchaseOrders, setLoadingPurchaseOrders] = useState(false)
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
      if (!query) return true
      return [
        order.soNumber,
        order.poNumber,
        order.customerName ?? '',
        order.customerId,
        branches.find((branch) => branch.id === order.branchId)?.branch_name ?? '',
      ].some((value) => value.toLowerCase().includes(query))
    })
  }, [orders, selectedOrganizationId, user?.isSuperAdmin, search, branches])

  useEffect(() => setPage(1), [search, selectedOrganizationId])

  const totalPages = Math.ceil(visibleOrders.length / PAGE_SIZE)
  const currentPage = Math.min(page, Math.max(totalPages, 1))
  const pageOrders = visibleOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const openCreateSalesOrder = async () => {
    if (!canCreateSalesOrders) return
    if (!canReadPurchaseOrders) {
      toast.error(t('Purchase Order read permission is required to select an order for conversion.'))
      return
    }
    setLoadingPurchaseOrders(true)
    try {
      const [purchaseOrders, salesOrders] = await Promise.all([
        getPurchaseOrders(),
        getSalesOrders(),
      ])
      setOrders(salesOrders)
      const eligiblePurchaseOrders = purchaseOrders.filter((purchaseOrder) =>
        purchaseOrder.status.toLowerCase() === 'approved' &&
        !purchaseOrder.convertedToSalesOrder &&
        !salesOrders.some((order) => order.sourcePOId === purchaseOrder.id),
      )
      setPurchaseOrdersForConversion(eligiblePurchaseOrders)
      setSelectedPurchaseOrderId(eligiblePurchaseOrders[0]?.id ?? '')
      setShowCreateSalesOrder(true)
    } catch (error) {
      console.error('Failed to load eligible Purchase Orders for Sales Order conversion.', error)
      toast.error(error instanceof Error ? error.message : t('Unable to load purchase orders. Check the database schema and API server.'))
    } finally {
      setLoadingPurchaseOrders(false)
    }
  }

  const continueSalesOrderConversion = () => {
    if (!canCreateSalesOrders || !canReadPurchaseOrders) return
    if (!selectedPurchaseOrderId || !purchaseOrdersForConversion.some((order) => order.id === selectedPurchaseOrderId)) {
      toast.error(t('Select a Purchase Order to convert.'))
      return
    }
    setShowCreateSalesOrder(false)
    navigate('/transactions/purchase-order', {
      state: { salesOrderConversionPurchaseOrderId: selectedPurchaseOrderId },
    })
  }

  const getSalesOrderListRows = () => visibleOrders.map((order) => ({
    soNumber: order.soNumber,
    date: formatDate(order.date),
    poNumber: order.poNumber || '-',
    customer: order.customerName || order.customerId || '-',
    branch: branches.find((branch) => branch.id === order.branchId)?.branch_name ?? order.branchId ?? '-',
    status: order.status ?? 'Draft',
    total: formatAmount(Number(order.totalAmount) || 0),
    purchaseTotal: order.purchaseTotalAmount == null ? '-' : formatAmount(Number(order.purchaseTotalAmount) || 0),
    profitLoss: order.profitLossAmount == null ? '-' : formatAmount(Number(order.profitLossAmount) || 0),
  }))

  const exportSalesOrdersToExcel = () => {
    const rows = getSalesOrderListRows()
    if (!rows.length) {
      toast.info(t('No records found.'))
      return
    }
    const tableRows = rows.map((row) => `<tr><td>${escapeHtml(row.soNumber)}</td><td>${escapeHtml(row.date)}</td><td>${escapeHtml(row.poNumber)}</td><td>${escapeHtml(row.customer)}</td><td>${escapeHtml(row.branch)}</td><td>${escapeHtml(row.status)}</td><td>${escapeHtml(row.total)}</td><td>${escapeHtml(row.purchaseTotal)}</td><td>${escapeHtml(row.profitLoss)}</td></tr>`).join('')
    const workbook = `<html><head><meta charset="UTF-8"></head><body><table border="1"><thead><tr><th>Sales Order No.</th><th>Date</th><th>Source Purchase Order</th><th>Customer</th><th>Branch</th><th>Status</th><th>Total</th><th>Source Purchase Amount</th><th>Profit/Loss Amount</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`
    const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.ms-excel' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'sales-orders.xls'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(t('Sales orders exported to Excel.'))
  }

  const printSalesOrderList = (asPdf = false) => {
    const rows = getSalesOrderListRows()
    if (!rows.length) {
      toast.info(t('No records found.'))
      return
    }
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const tableRows = rows.map((row) => `<tr><td>${escapeHtml(row.soNumber)}</td><td>${escapeHtml(row.date)}</td><td>${escapeHtml(row.poNumber)}</td><td>${escapeHtml(row.customer)}</td><td>${escapeHtml(row.branch)}</td><td>${escapeHtml(row.status)}</td><td class="right">${escapeHtml(row.total)}</td><td class="right">${escapeHtml(row.profitLoss)}</td></tr>`).join('')
    win.document.write(`<!DOCTYPE html><html><head><title>${asPdf ? 'Sales Orders PDF' : 'Sales Orders'}</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#172033}h1{font-size:20px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}.right{text-align:right}</style></head><body><h1>Sales Orders</h1><p>Generated on ${escapeHtml(formatDate(new Date().toISOString()))}</p><table><thead><tr><th>Sales Order No.</th><th>Date</th><th>Source Purchase Order</th><th>Customer</th><th>Branch</th><th>Status</th><th class="right">Total</th><th class="right">Profit/Loss</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
    toast.success(asPdf ? t('Sales orders PDF is ready to save.') : t('Sales orders sent to print.'))
  }

  const printSalesOrder = async (order: SalesOrderDTO) => {
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }

    let details: SalesOrderDTO
    try {
      details = await getSalesOrder(order.id)
    } catch (error) {
      win.close()
      console.error('Failed to load Sales Order for printing.', error)
      toast.error(error instanceof Error ? error.message : t('Unable to load Sales Order details.'))
      return
    }
    const lineRows = details.lines.map((line, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(line.itemName || line.itemId)}</td><td class="right">${escapeHtml(line.quantity)}</td><td class="right">${escapeHtml(line.discount)}</td><td class="right">${escapeHtml(line.actualQuantity)}</td><td class="right">${escapeHtml(formatAmount(Number(line.saleCost) || 0))}</td><td class="right">${escapeHtml(formatAmount(Number(line.saleAmount) || 0))}</td><td class="right">${escapeHtml(Number(line.pieces) || 0)}</td></tr>`).join('')
    const branch = branches.find((item) => item.id === details.branchId)?.branch_name ?? details.branchId ?? '-'
    const profitLoss = details.profitLossAmount == null ? '' : `<p><strong>Profit/Loss:</strong> ${escapeHtml(formatAmount(Number(details.profitLossAmount) || 0))}</p>`
    win.document.write(`<!DOCTYPE html><html><head><title>Sales Order ${escapeHtml(details.soNumber)}</title><style>body{font-family:Arial,sans-serif;color:#111;margin:32px}h1{font-size:20px;margin:0 0 12px}.details{display:grid;grid-template-columns:1fr 1fr;gap:8px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #ccc;padding:6px 8px;font-size:12px;text-align:left}th{background:#f3f4f6}.right{text-align:right}.total{font-weight:bold;font-size:14px}.sign{margin-top:40px;display:flex;justify-content:space-between}</style></head><body><h1>Sales Order</h1><div class="details"><div><strong>SO No:</strong> ${escapeHtml(details.soNumber)}</div><div><strong>Date:</strong> ${escapeHtml(formatDate(details.date))}</div><div><strong>Customer:</strong> ${escapeHtml(details.customerName || details.customerId)}</div><div><strong>Source Purchase Order:</strong> ${escapeHtml(details.poNumber || '-')}</div><div><strong>Branch:</strong> ${escapeHtml(branch)}</div><div><strong>Status:</strong> ${escapeHtml(details.status || 'Draft')}</div></div>${details.remarks ? `<p><strong>Remarks:</strong> ${escapeHtml(details.remarks)}</p>` : ''}<table><thead><tr><th>#</th><th>Item</th><th class="right">Quantity</th><th class="right">Discount</th><th class="right">Actual Quantity</th><th class="right">Sale Price</th><th class="right">Sale Amount</th><th class="right">Pieces</th></tr></thead><tbody>${lineRows}</tbody><tfoot><tr><td colspan="6" class="right">Total</td><td class="right total">${escapeHtml(formatAmount(Number(details.totalAmount) || 0))}</td><td></td></tr></tfoot></table>${profitLoss}<div class="sign"><div>Prepared By: ______________________</div><div>Authorized Signature: ______________________</div></div></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  const openEdit = async (order: SalesOrderDTO) => {
    if (order.status?.toLowerCase() !== 'draft' || !canEditSalesOrders) return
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
      setEditingDate(formatDate(details.date))
      setEditing(details)
    } catch (error) {
      console.error('Failed to load Sales Order for editing.', error)
      toast.error(t('Unable to load Sales Order for editing.'))
    }
  }

  const openView = async (order: SalesOrderDTO) => {
    if (!canReadSalesOrders) return
    try {
      setViewing(await getSalesOrder(order.id))
    } catch (error) {
      console.error('Failed to load Sales Order details.', error)
      toast.error(error instanceof Error ? error.message : t('Unable to load Sales Order details.'))
    }
  }

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (savingEdit || !editing || editing.status?.toLowerCase() !== 'draft' || !canEditSalesOrders) return
    const isoDate = parseDateInput(editingDate)
    if (!editing.soNumber.trim() || !isoDate || !editing.customerId) {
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
        date: isoDate,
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
      (type === 'approve' && !canApproveSalesOrders) ||
      (type === 'delete' && !canDeleteSalesOrders)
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

  const requestRowAction = (type: 'approve' | 'delete', order: SalesOrderDTO) => {
    if (order.status?.toLowerCase() !== 'draft') return
    if (type === 'approve' ? !canApproveSalesOrders : !canDeleteSalesOrders) return
    setActionOrder({ type, order })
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

  const editTotalAmount = editing?.lines.reduce(
    (total, line) => total + (Number(line.saleAmount) || 0),
    0,
  ) ?? 0
  const editProfitLossAmount = editing
    ? editing.purchaseTotalAmount !== null && editing.purchaseTotalAmount !== undefined
      ? editTotalAmount - (Number(editing.purchaseTotalAmount) || 0)
      : editing.profitLossAmount !== null && editing.profitLossAmount !== undefined
        ? editTotalAmount - (Number(editing.totalAmount) || 0) + Number(editing.profitLossAmount)
        : null
    : null

  return (
    <div>
      <PageHeader title={t('Sales Orders')} breadcrumb={[t('Transactions'), t('Sales Orders')]} />
      <Toolbar
        title={t('Sales Orders')}
        onAddNew={canCreateSalesOrders ? () => void openCreateSalesOrder() : undefined}
        onExportExcel={canPrintSalesOrders ? exportSalesOrdersToExcel : undefined}
        onExportPdf={canPrintSalesOrders ? () => printSalesOrderList(true) : undefined}
        onPrint={canPrintSalesOrders ? () => printSalesOrderList(false) : undefined}
        onRefresh={() => { void refresh() }}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          aria-label={t('Search Sales Orders')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('Search Sales Order, PO, customer or branch')}
          className="min-w-[220px] flex-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm"
        />
      </div>
      <DataGrid
        data={pageOrders}
        columns={columns}
        getRowId={(order) => order.id}
        loading={loading}
        onView={canReadSalesOrders ? (order) => void openView(order) : undefined}
        onEdit={canEditSalesOrders ? (order) => void openEdit(order) : undefined}
        onPrint={canPrintSalesOrders ? (order) => void printSalesOrder(order) : undefined}
        onApprove={canApproveSalesOrders ? (order) => requestRowAction('approve', order) : undefined}
        onDelete={canDeleteSalesOrders ? (order) => requestRowAction('delete', order) : undefined}
        isRowApproved={(order) => (order.status ?? 'Draft').toLowerCase() !== 'draft'}
      />
      <PaginationControls currentPage={currentPage} totalPages={totalPages} onPageChange={setPage} />

      <ResponsiveModal
        open={showCreateSalesOrder}
        title={t('Create Sales Order')}
        onClose={() => setShowCreateSalesOrder(false)}
        maxWidth="max-w-xl"
      >
        <div className="space-y-4">
          <label className="block space-y-1 text-sm">
            <span>{t('Purchase Order No.')}</span>
            <select
              value={selectedPurchaseOrderId}
              onChange={(event) => setSelectedPurchaseOrderId(event.target.value)}
              disabled={loadingPurchaseOrders || purchaseOrdersForConversion.length === 0}
              className="w-full rounded-lg border border-[#8bc53f]/30 bg-white px-3 py-2 disabled:bg-slate-100"
            >
              <option value="">{t('Select Purchase Order')}</option>
              {purchaseOrdersForConversion.map((order) => (
                <option key={order.id} value={order.id}>{order.poNumber}</option>
              ))}
            </select>
          </label>
          {purchaseOrdersForConversion.length === 0 && !loadingPurchaseOrders ? (
            <p className="text-sm text-slate-600">{t('No approved Purchase Orders are available for conversion.')}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreateSalesOrder(false)} className="rounded border px-4 py-2">
              {t('Cancel')}
            </button>
            <button
              type="button"
              onClick={continueSalesOrderConversion}
              disabled={loadingPurchaseOrders || !selectedPurchaseOrderId}
              className="rounded bg-emerald-700 px-4 py-2 text-white disabled:opacity-50"
            >
              {t('Continue')}
            </button>
          </div>
        </div>
      </ResponsiveModal>

      <ResponsiveModal
        open={viewing !== null && canReadSalesOrders}
        title={viewing ? `${t('Sales Order')} ${viewing.soNumber}` : t('Sales Order')}
        onClose={() => setViewing(null)}
        maxWidth="max-w-4xl"
        contentMaxHeight="75vh"
      >
        {viewing ? (
          <div className="space-y-4 rounded-2xl border border-[#8bc53f]/50 bg-[#fff8e8] p-4 shadow-inner">
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div><dt className="text-[#00534f]/70">{t('Date')}</dt><dd className="text-slate-900">{formatDate(viewing.date)}</dd></div>
              <div><dt className="text-[#00534f]/70">{t('Status')}</dt><dd className="text-slate-900">{viewing.status ?? 'Draft'}</dd></div>
              <div><dt className="text-[#00534f]/70">{t('Customer')}</dt><dd className="text-slate-900">{viewing.customerName || viewing.customerId || '-'}</dd></div>
              <div><dt className="text-[#00534f]/70">{t('Source Purchase Order')}</dt><dd className="text-slate-900">{viewing.poNumber || '-'}</dd></div>
              <div><dt className="text-[#00534f]/70">{t('Branch')}</dt><dd className="text-slate-900">{branches.find((branch) => branch.id === viewing.branchId)?.branch_name ?? viewing.branchId ?? '-'}</dd></div>
              <div><dt className="text-[#00534f]/70">{t('Quantity Mode')}</dt><dd className="text-slate-900">{viewing.mode === 'lessing' ? t('Lessing') : viewing.mode === 'tonagePercentage' ? t('Tonnage percentage') : t('Tonnage')}</dd></div>
              <div><dt className="text-[#00534f]/70">{t('Total')}</dt><dd className="text-slate-900">{formatAmount(Number(viewing.totalAmount) || 0)}</dd></div>
              {viewing.purchaseTotalAmount !== null && viewing.purchaseTotalAmount !== undefined ? (
                <div><dt className="text-[#00534f]/70">{t('Source Purchase Amount')}</dt><dd className="text-slate-900">{formatAmount(Number(viewing.purchaseTotalAmount) || 0)}</dd></div>
              ) : null}
              {viewing.profitLossAmount !== null && viewing.profitLossAmount !== undefined ? (
                <div>
                  <dt className="text-[#00534f]/70">{t('Profit/Loss Amount')}</dt>
                  <dd className={Number(viewing.profitLossAmount) < 0 ? 'font-medium text-red-700' : 'font-medium text-emerald-700'}>
                    {formatAmount(Number(viewing.profitLossAmount) || 0)}
                  </dd>
                </div>
              ) : null}
              {viewing.approvedBy ? <div><dt className="text-[#00534f]/70">{t('Approved by')}</dt><dd className="text-slate-900">{viewing.approvedBy}</dd></div> : null}
              {viewing.approvedAt ? <div><dt className="text-[#00534f]/70">{t('Approved at')}</dt><dd className="text-slate-900">{formatDate(viewing.approvedAt)}</dd></div> : null}
              <div className="sm:col-span-2 lg:col-span-3"><dt className="text-[#00534f]/70">{t('Remarks')}</dt><dd className="text-slate-900">{viewing.remarks || '-'}</dd></div>
            </dl>
            <div className="overflow-x-auto rounded-xl border border-[#8bc53f]/30 bg-white">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-[#e8f4c8] text-[#00534f]">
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
                <tbody className="divide-y divide-[#8bc53f]/20 text-slate-900">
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
        open={editing !== null && canEditSalesOrders}
        title={editing ? `${t('Edit Sales Order')} ${editing.soNumber}` : t('Edit Sales Order')}
        onClose={() => setEditing(null)}
        maxWidth="max-w-7xl"
        contentMaxHeight="80vh"
      >
        {editing ? (
          <form onSubmit={saveEdit} className="space-y-4 rounded-2xl border border-[#8bc53f]/50 bg-[#fff8e8] p-4 shadow-inner">
            <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1">
                <span>{t('Sales Order No.')}</span>
                <input required readOnly value={editing.soNumber} className="w-full rounded-lg border border-[#8bc53f]/30 bg-[#e8f4c8] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span>{t('Date')}</span>
                <input required type="text" inputMode="numeric" placeholder="DD/MM/YYYY" value={editingDate} onChange={(event) => setEditingDate(event.target.value)} className="w-full rounded-lg border border-[#8bc53f]/30 bg-white px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span>{t('Customer')}</span>
                <select required value={editing.customerId} onChange={(event) => setEditing({ ...editing, customerId: event.target.value })} className="w-full rounded-lg border border-[#8bc53f]/30 bg-white px-3 py-2">
                  <option value="">{t('Select customer')}</option>
                  {editing.customerId && !customers.some((customer) => customer.id === editing.customerId) ? (
                    <option value={editing.customerId}>{editing.customerName || editing.customerId}</option>
                  ) : null}
                  {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                </select>
              </label>
              <label className="space-y-1">
                <span>{t('Source Purchase Order')}</span>
                <input readOnly value={editing.poNumber || editing.sourcePOId || '-'} className="w-full rounded-lg border border-[#8bc53f]/30 bg-[#e8f4c8] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span>{t('Branch')}</span>
                <input readOnly value={branches.find((branch) => branch.id === editing.branchId)?.branch_name ?? editing.branchId ?? '-'} className="w-full rounded-lg border border-[#8bc53f]/30 bg-[#e8f4c8] px-3 py-2" />
              </label>
              <label className="space-y-1 sm:col-span-2 lg:col-span-3">
                <span>{t('Remarks')}</span>
                <input value={editing.remarks ?? ''} onChange={(event) => setEditing({ ...editing, remarks: event.target.value })} className="w-full rounded-lg border border-[#8bc53f]/30 bg-white px-3 py-2" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[#8bc53f]/30 bg-white px-3 py-2 text-sm">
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
            <div className="overflow-x-auto rounded-xl border border-[#8bc53f]/30">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-[#e8f4c8] text-[#00534f]"><tr>
                  {['Item', 'Quantity', 'Discount', ...(editing.mode === 'tonagePercentage' ? ['Pieces %'] : []), 'Pieces', 'Actual quantity', 'Sale Price', 'Base Cost', 'Sale Amount', 'Amount'].map((label) => <th key={label} className="px-2 py-2">{t(label)}</th>)}
                  <th className="px-2 py-2">{t('Actions')}</th>
                </tr></thead>
                <tbody>
                  {editing.lines.map((line, index) => (
                    <tr key={line.id ?? `${editing.id}-${index}`} className="border-t border-[#8bc53f]/20">
                      <td className="px-2 py-2">
                        <select required value={line.itemId} onChange={(event) => updateEditingLine(index, 'itemId', event.target.value)} className="min-w-36 rounded border border-[#8bc53f]/30 bg-white px-2 py-1">
                          <option value="">{t('Select item')}</option>
                          {line.itemId && !items.some((item) => item.id === line.itemId) ? <option value={line.itemId}>{line.itemName || line.itemId}</option> : null}
                          {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                      </td>
                      {(['quantity', 'discount', ...(editing.mode === 'tonagePercentage' ? ['piecesPercentage' as const] : []), 'pieces', 'actualQuantity', 'saleCost', 'baseCost', 'saleAmount', 'amount'] as const).map((field) => (
                        <td key={field} className="px-2 py-2">
                          <input
                            type="number"
                            step="any"
                            readOnly={field === 'actualQuantity' || field === 'baseCost' || field === 'saleAmount' || field === 'amount'}
                            value={line[field] ?? 0}
                            onChange={(event) => updateEditingLine(index, field, event.target.value)}
                            className="w-24 rounded border border-[#8bc53f]/30 bg-white px-2 py-1 read-only:bg-[#e8f4c8]"
                          />
                        </td>
                      ))}
                      <td className="px-2 py-2">
                        <button type="button" onClick={() => removeEditingLine(index)} className="rounded px-2 py-1 text-rose-700 hover:bg-rose-50">{t('Remove')}</button>
                      </td>
                    </tr>
                  ))}
                  {editing.lines.length === 0 ? <tr><td className="px-3 py-4 text-center text-slate-500" colSpan={editing.mode === 'tonagePercentage' ? 11 : 10}>{t('No line items.')}</td></tr> : null}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#8bc53f]/30 pt-3">
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={addEditingLine} className="rounded border px-3 py-2">{t('Add item')}</button>
                <span>{t('Status')}: {t('Draft')} · {t('Total')}: {formatAmount(editTotalAmount)}</span>
                {editProfitLossAmount !== null ? (
                  <span className={`font-semibold ${editProfitLossAmount < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {t(editProfitLossAmount < 0 ? 'Loss Amount' : 'Profit Amount')}: {formatAmount(Math.abs(editProfitLossAmount))}
                  </span>
                ) : null}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded border px-4 py-2">{t('Cancel')}</button>
                {canEditSalesOrders ? <button type="submit" disabled={savingEdit} className="rounded bg-emerald-700 px-4 py-2 text-white disabled:opacity-50">{savingEdit ? t('Saving...') : t('Save Changes')}</button> : null}
                {canApproveSalesOrders ? (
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

      {actionOrder && (actionOrder.type === 'approve' ? canApproveSalesOrders : canDeleteSalesOrders) ? (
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
