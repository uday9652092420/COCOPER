/**
 * @file DirectSalesPage.tsx
 * @description Direct sales list and entry page implementing Red-customer receipt rule.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm, useFieldArray, type FieldValues } from 'react-hook-form'
import { toast } from 'sonner'
import {
  directSales as dbDirectSales,
  customers as mockCustomers,
  type DirectSales,
  type DirectSalesLine,
} from '../../mock/db'
import { PageHeader } from '../../components/common/PageHeader'
import { Toolbar } from '../../components/common/Toolbar'
import { SearchFilterPanel } from '../../components/common/SearchFilterPanel'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import RowActions from '../../components/common/RowActions'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import PaginationControls from '../../components/common/PaginationControls'
import { formatAmount, formatCurrency, formatDate } from '../../utils/format'
import { parseDateToIso } from '@/utils/dateFormat'
import { getCustomers, type CustomerResponse } from '../../services/customerservices/customer.service'
import { getBranches, type Branch } from '../../services/branchesservices/branches.service'
import { getItems, type ItemResponse } from '../../services/itemservices/item.service'
import { getSalesOrders, type SalesOrderDTO } from '../../services/salesorderservices/salesOrder.service'
import { getGunnyBags, type GunnyBagResponse } from '../../services/gunnybagservices/gunnybag.service'
import {
  approveDirectSale,
  createDirectSale,
  deleteDirectSale,
  getDirectSaleVoucher,
  getDirectSales,
  postDirectSale,
  updateDirectSale,
  type DirectSaleVoucher,
} from '../../services/directsalesservices/directSale.service'
import { getCurrentOrganization } from '../../services/organizationservices/organization.service'
import { useAuthStore } from '../../store/authStore'
import { onScopeChange } from '../../utils/scopeEvents'
import { usePermissions } from '../../hooks/usePermissions'

const todayDDMMYYYY = (): string => {
  const date = new Date()
  return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`
}

const DIRECT_SALES_PAGE_SIZE = 10

const calculateBaseCost = (amount: number, pieces: number): number =>
  pieces > 0 ? Number((amount / pieces).toFixed(2)) : 0

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/**
 * @interface DirectSalesFormValues
 * @description Form values used for direct sales modal.
 */
interface DirectSalesFormValues extends FieldValues {
  directSaleNo: string
  customerId: string
  branchId: string
  /** Optional Sales Order No selection at header level */
  salesOrderNo?: string
  invoiceDate: string
  lines: {
    itemId: string
    quantity: number
    discount: number
    piecesPercentage: number
    pieces: number
    actualQuantity: number
    salesPrice: number
    salesAmount: number
  }[]
  gunnyBags: {
    bagTypeId: string
    bagBharthi?: string
    bharthiTypeId?: string
    quantity: number
    rate: number
    amount: number
  }[]
  loadingCharges: number
  applyLoadingChargesToCustomer: boolean
}

interface DirectSalesCharges {
  gunnyBags: number
  transportation: number
  loadingCharges: number
}

/**
 * @component ReceiptPopup
 * @description Small modal prompting immediate receipt collection for Red customers.
 */
const ReceiptPopup: React.FC<{
  open: boolean
  amount: number
  onConfirm: () => void
  onCancel: () => void
}> = ({ open, amount, onConfirm, onCancel }) => {
  const { t } = useTranslation()
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-3">
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="text-sm font-semibold text-slate-900">{t('Receipt Collection')}</h2>
        <p className="mt-2 text-xs text-slate-600">
          {t('Customer type is')} <span className="font-semibold">Red</span>. Please collect cash receipt immediately for an amount of{' '}
          <span className="font-semibold text-emerald-700">{formatCurrency(amount)}</span>.
        </p>
        <div className="mt-4 flex justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-slate-200 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
          >
            {t('Close')}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-full bg-[#2E7D32] px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-[#256427]"
          >
            {t('Receipt Collected')}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * @component DirectSalesModal
 * @description Modal to create or edit direct sales invoices with Tonage/Lessing mode and actual quantity.
 */
const DirectSalesModal: React.FC<{
  open: boolean
  onClose: () => void
  onSave: (invoice: DirectSales, requiresReceipt: boolean) => Promise<void>
  onApprove?: (invoice: DirectSales) => Promise<void> | void
  onOpenVoucher?: (invoice: DirectSales) => void
  voucherLoading?: boolean
  posting?: boolean
  voucherPosted?: boolean
  onPrint?: (invoice: DirectSales) => void
  existing?: DirectSales | null
  viewOnly?: boolean
  customers: CustomerResponse[]
  branches: Branch[]
  items: ItemResponse[]
  salesOrders: SalesOrderDTO[]
  gunnyBags: GunnyBagResponse[]
  generateDirectSaleNo: () => string
}> = ({ open, onClose, onSave, onApprove, onOpenVoucher, voucherLoading = false, posting = false, voucherPosted = false, onPrint, existing, viewOnly = false, customers, branches, items, salesOrders, gunnyBags, generateDirectSaleNo }) => {
  const { t } = useTranslation()
  const {
    register,
    control,
    watch,
    getValues,
    setValue,
    handleSubmit,
    reset,
  } = useForm<DirectSalesFormValues>({
    defaultValues:
      (existing ? { ...existing, invoiceDate: formatDate(existing.invoiceDate) } : null) ??
      ({
        directSaleNo: generateDirectSaleNo(),
        customerId: '',
        branchId: '',
        salesOrderNo: '',
        invoiceDate: todayDDMMYYYY(),
        lines: [{ itemId: '', quantity: 0, discount: 0, piecesPercentage: 0, pieces: 0, actualQuantity: 0, salesPrice: 0, salesAmount: 0 }],
        gunnyBags: [{ bagTypeId: '', quantity: 0, rate: 0, amount: 0 }],
        loadingCharges: 0,
        applyLoadingChargesToCustomer: true,
      } as DirectSalesFormValues),
  })

  const linesField = useFieldArray({ control, name: 'lines' })
  const gunnyField = useFieldArray({ control, name: 'gunnyBags' })

  const lines = watch('lines') ?? []
  const gunny = watch('gunnyBags') ?? []
  const loadingCharges = watch('loadingCharges') || 0
  const applyLoadingChargesToCustomer = watch('applyLoadingChargesToCustomer') ?? true
  const customerId = watch('customerId') ?? ''
  const selectedSalesOrderNo = watch('salesOrderNo') ?? ''
  const isApproved = !!existing?.approved || viewOnly
  const isReadOnly = viewOnly || isApproved
  const availableSalesOrders = salesOrders.filter(
    (order) =>
      Boolean(order.sourcePOId) &&
      (order.salesInvoiceStatus !== true || order.soNumber === existing?.salesOrderNo) &&
      Boolean(customerId) &&
      order.customerId === customerId
  )

  /**
   * @description Mode for actual quantity calculation. 'tonage' => (q/(1000+discount))*1000, 'lessing' => q-discount
   */
  const [mode, setMode] = useState<'tonage' | 'lessing'>('tonage')
  const [piecesMode, setPiecesMode] = useState(false)

  useEffect(() => {
    // reset when modal opens or existing changes
    reset(
      existing
        ? {
            directSaleNo: existing.directSaleNo ?? generateDirectSaleNo(),
            customerId: existing.customerId,
            branchId: existing.branchId ?? '',
            salesOrderNo: (existing as any).salesOrderNo ?? '',
            invoiceDate: existing.invoiceDate,
            lines:
              existing.lines?.map((l) => ({
                itemId: l.itemId,
                quantity: l.quantity,
                discount: l.discount ?? ((Number(l.quantity ?? 0) * Number(l.piecesPercentage ?? 0)) / 100),
                piecesPercentage: l.piecesPercentage ?? 0,
                pieces: l.pieces ?? 0,
                actualQuantity: l.salesAmount && l.salesPrice ? Number((l.salesAmount / l.salesPrice).toFixed(6)) : 0,
                salesPrice: l.salesPrice ?? 0,
                salesAmount: l.salesAmount ?? 0,
              })) ?? [
                {
                  itemId: '',
                  quantity: 0,
                  discount: 0,
                  piecesPercentage: 0,
                  pieces: 0,
                  actualQuantity: 0,
                  salesPrice: 0,
                  salesAmount: 0,
                },
              ],
            gunnyBags: existing.gunnyBags?.length
              ? existing.gunnyBags.map((bag) => ({
                  bagTypeId: bag.bagTypeId ?? '',
                  bagBharthi: bag.bagBharthi ?? '',
                  bharthiTypeId: bag.bharthiTypeId ?? '',
                  quantity: Number(bag.quantity ?? 0),
                  rate: Number(bag.rate ?? 0),
                  amount: Number(bag.amount ?? 0),
                }))
              : [{ bagTypeId: '', bagBharthi: '', quantity: 0, rate: 0, amount: 0 }],
            loadingCharges: Number(existing.charges?.loadingCharges ?? 0),
            applyLoadingChargesToCustomer: existing.applyLoadingChargesToCustomer ?? true,
          }
        : {
            directSaleNo: generateDirectSaleNo(),
            customerId: '',
            branchId: '',
            salesOrderNo: '',
            invoiceDate: todayDDMMYYYY(),
            lines: [{ itemId: '', quantity: 0, discount: 0, piecesPercentage: 0, pieces: 0, actualQuantity: 0, salesPrice: 0, salesAmount: 0 }],
            gunnyBags: [{ bagTypeId: '', bagBharthi: '', quantity: 0, rate: 0, amount: 0 }],
            loadingCharges: 0,
            applyLoadingChargesToCustomer: true,
          }
    )
    setMode(existing?.mode === 'lessing' ? 'lessing' : 'tonage')
    setPiecesMode(existing?.mode === 'tonagePercentage' || existing?.lines?.some((line) => Number(line.piecesPercentage ?? 0) > 0) || false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing, open])

  const invoiceDatePickerRef = useRef<HTMLInputElement>(null)
  const applySalesOrder = (salesOrderNo: string) => {
    const order = salesOrders.find((candidate) => candidate.soNumber === salesOrderNo)
    setValue('salesOrderNo', salesOrderNo)
    if (!order) return
    setValue('customerId', order.customerId)
    const orderMode = order.mode === 'lessing'
      ? 'lessing'
      : order.mode === 'tonagePercentage'
        ? 'tonagePercentage'
        : 'tonage'
    setMode(orderMode === 'lessing' ? 'lessing' : 'tonage')
    setPiecesMode(orderMode === 'tonagePercentage' || order.lines.some((line) => Number(line.piecesPercentage ?? 0) > 0))
    setValue('invoiceDate', order.date ? order.date.split('-').reverse().join('-') : todayDDMMYYYY())
    linesField.replace(order.lines.map((line) => ({
      itemId: line.itemId,
      quantity: line.quantity,
      discount: line.discount,
      piecesPercentage: line.piecesPercentage ?? 0,
      pieces: line.pieces ?? 0,
      actualQuantity: line.actualQuantity,
      salesPrice: line.saleCost,
      salesAmount: line.saleAmount,
    })))
  }

  const handleCustomerChange = (nextCustomerId: string) => {
    if (!selectedSalesOrderNo) return
    const selectedOrder = salesOrders.find((order) => order.soNumber === selectedSalesOrderNo)
    if (selectedOrder && selectedOrder.customerId !== nextCustomerId) {
      setValue('salesOrderNo', '')
    }
  }

  /**
   * @function recalcLine
   * @description Recalculate actualQuantity and salesAmount for a given line index.
   *
   * Formula:
   * - Tonage:  actualQuantity = (quantity / (1000 + discount)) * 1000
   * - Lessing: actualQuantity = (quantity - discount)
   * SalesAmount = actualQuantity * salesPrice
   */
  const recalcLine = (index: number, modeOverride: 'tonage' | 'lessing' = mode, piecesModeOverride?: boolean, applyDefault = false, syncPercentageDiscount = false) => {
    const line = (watch('lines') ?? [])[index]
    if (!line) return
    const quantity = Number(line.quantity) || 0
    const piecesPercentage = Number(line.piecesPercentage) || 0
    const activePiecesMode = piecesModeOverride ?? piecesMode
    const percentageDiscount = activePiecesMode
      ? (quantity * Math.min(Math.max(piecesPercentage, 0), 100)) / 100
      : Number(line.discount) || 0
    const enteredDiscount = Number(line.discount) || 0
    const discount = activePiecesMode && (enteredDiscount === 0 || syncPercentageDiscount) ? percentageDiscount : enteredDiscount

    let actualQuantity = 0
    if (modeOverride === 'tonage' && activePiecesMode) {
      actualQuantity = quantity - discount
    } else if (modeOverride === 'tonage') {
      const denom = 1000 + discount
      const safeDenom = denom === 0 ? 1 : denom
      actualQuantity = (quantity * 1000) / safeDenom
    } else {
      actualQuantity = quantity - discount
    }

    const salesPrice = Number(line.salesPrice) || 0
    const salesAmount = actualQuantity * salesPrice

    if (activePiecesMode && (syncPercentageDiscount || ((piecesModeOverride !== undefined || applyDefault) && enteredDiscount === 0)) && percentageDiscount > 0) {
      setValue(`lines.${index}.discount`, Number.isFinite(percentageDiscount) ? Number(percentageDiscount.toFixed(6)) : 0)
    }
    setValue(`lines.${index}.actualQuantity`, Number.isFinite(actualQuantity) ? Number(actualQuantity.toFixed(6)) : 0)
    setValue(`lines.${index}.salesAmount`, Number.isFinite(salesAmount) ? Number(salesAmount.toFixed(2)) : 0)
  }

  /**
   * @function onSalesPriceChange
   * @description Recalculate sales amount when sales price is manually changed.
   */
  const onSalesPriceChange = (index: number, value: number) => {
    const actualQuantity = Number((watch('lines') ?? [])[index]?.actualQuantity) || 0
    const salesPrice = Number(value) || 0
    const salesAmount = actualQuantity * salesPrice
    setValue(`lines.${index}.salesPrice`, Number.isFinite(salesPrice) ? Number(salesPrice) : 0)
    setValue(`lines.${index}.salesAmount`, Number.isFinite(salesAmount) ? Number(salesAmount.toFixed(2)) : 0)
  }

  /**
   * @function recalcGunny
   * @description Recalculate gunny bag rate and amount for a given index.
   */
  const recalcGunny = (index: number, useDefaultRate = false) => {
    const row = (getValues('gunnyBags') ?? [])[index]
    if (!row) return
    const bag = gunnyBags.find((b) => b.id === row.bagTypeId)
    const rate = useDefaultRate && bag ? Number(bag.rate_per_bag) : Number(row.rate || 0)
    const qty = Number(row.quantity) || 0
    const amount = qty * rate
    setValue(`gunnyBags.${index}.rate`, Number.isFinite(rate) ? Number(rate.toFixed(2)) : 0)
    setValue(`gunnyBags.${index}.amount`, Number.isFinite(amount) ? Number(amount.toFixed(2)) : 0)
  }

  /**
   * @function submit
   * @description Assemble model and forward to parent on save.
   */
  const submit = (values: DirectSalesFormValues) => {
    const invoiceDate = parseDateToIso(values.invoiceDate)
    if (!invoiceDate) {
      toast.error(t('Enter a valid date in dd-mm-yyyy format.'))
      return
    }

    const linesOut: DirectSalesLine[] = values.lines.map((l, idx) => ({
      id: existing?.lines?.[idx]?.id ?? `DSL-${Date.now()}-${idx}`,
      itemId: l.itemId,
      quantity: Number(l.quantity),
      discount: Number(l.discount),
      piecesPercentage: piecesMode ? Number(l.piecesPercentage) || 0 : 0,
      pieces: Number(l.pieces) || 0,
      baseCost: calculateBaseCost(Number(l.salesAmount) || 0, Number(l.pieces) || 0),
      actualQuantity: Number(l.actualQuantity),
      salesPrice: Number(l.salesPrice),
      salesAmount: Number(l.salesAmount),
    }))

    const gunnyTotal = values.gunnyBags?.reduce((s, g) => s + Number(g.amount || 0), 0) ?? 0
    const chargesOut: DirectSalesCharges = {
      gunnyBags: gunnyTotal,
      transportation: 0,
      loadingCharges: Number(values.loadingCharges || 0),
    }

    const invoiceTotal = linesOut.reduce((sum, l) => sum + l.salesAmount, 0)
      + gunnyTotal
      + (values.applyLoadingChargesToCustomer ? Number(values.loadingCharges || 0) : 0)

    const customer = customers.find((c) => c.id === values.customerId)
    const invoice: DirectSales = {
      id: existing?.id ?? `DS-${Date.now()}`,
      customerId: values.customerId,
      customerType: (customer?.type as DirectSales['customerType']) ?? 'Local',
      directSaleNo: values.salesOrderNo ? undefined : values.directSaleNo,
      branchId: values.branchId,
      invoiceDate,
      salesOrderNo: values.salesOrderNo,
      lines: linesOut,
      mode,
      gunnyBags: values.gunnyBags.map((g) => ({
        bagTypeId: g.bagTypeId,
        bagBharthi: g.bagBharthi ?? '',
        bharthiTypeId: g.bharthiTypeId ?? '',
        quantity: Number(g.quantity || 0),
        rate: Number(g.rate || 0),
        amount: Number(g.amount || 0),
      })),
      charges: {
        gunnyBags: chargesOut.gunnyBags,
        transportation: chargesOut.transportation,
        loadingCharges: chargesOut.loadingCharges,
      },
      applyLoadingChargesToCustomer: values.applyLoadingChargesToCustomer,
      invoiceTotal,
    }

    const requiresReceipt = customer?.type === 'Red'
    void onSave(invoice, requiresReceipt).then(onClose)
  }

  if (!open) return null

  const lineTotal = lines?.reduce((sum, l) => sum + Number(l.salesAmount || 0), 0) ?? 0
  const calculatedGunnyTotal = gunny?.reduce((sum, g) => sum + Number(g.amount || 0), 0) ?? 0
  const gunnyTotal = existing?.gunnyBags?.length
    ? calculatedGunnyTotal
    : Number(existing?.charges?.gunnyBags ?? calculatedGunnyTotal)
  const gunnyQuantityTotal = gunny?.reduce((sum, g) => sum + Number(g.quantity || 0), 0) ?? 0
  const calculatedInvoiceTotal = lineTotal
    + gunnyTotal
    + (applyLoadingChargesToCustomer ? Number(loadingCharges || 0) : 0)
  const invoiceTotal = calculatedInvoiceTotal
  const getItemName = (itemId: string) => items.find((it) => it.id === itemId)?.name ?? (itemId || 'Select item')

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-3 py-6">
      <div className="max-h-full w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-semibold text-slate-900">{existing ? 'Edit Direct Sales' : 'New Direct Sales'}</h2>

          </div>

          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-xs text-slate-500 hover:bg-slate-100">
            {t('Close')}
          </button>
        </div>

        <form onSubmit={handleSubmit(submit)} className="grid max-h-[80vh] grid-rows-[auto,1fr,auto] gap-3 overflow-y-auto px-5 py-4 text-xs">
          <div className="grid gap-3 md:grid-cols-5">
            {!selectedSalesOrderNo && <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Direct Sale No')}</label>
              <input readOnly className="w-full rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs" {...register('directSaleNo', { required: !selectedSalesOrderNo })} />
            </div>}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Invoice Date')}</label>
              <div className="relative">
                <input placeholder={t('dd-mm-yyyy')} readOnly={isReadOnly} className="w-full rounded-full border border-slate-200 px-3 py-1.5 pr-10 text-xs disabled:bg-slate-100" {...register('invoiceDate', { required: true })} />
                <input ref={invoiceDatePickerRef} type="date" className="absolute right-2 top-1/2 h-6 w-6 -translate-y-1/2 cursor-pointer opacity-0" onChange={(event) => setValue('invoiceDate', event.target.value.split('-').reverse().join('-'))} />
                <button type="button" onClick={() => invoiceDatePickerRef.current?.showPicker?.()} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600" aria-label={t('Open invoice date picker')}>&#128197;</button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Customer')}</label>
              <select
                disabled={isReadOnly}
                className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100"
                {...register('customerId', {
                  required: true,
                  onChange: (event) => {
                    const nextCustomerId = event.target.value
                    setValue('customerId', nextCustomerId)
                    handleCustomerChange(nextCustomerId)
                  },
                })}
              >
                <option value="">{t('Select customer')}</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.type})</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Sales Order No')}</label>
              <select
                className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100 disabled:text-slate-400"
                disabled={!customerId || isReadOnly}
                {...register('salesOrderNo', {
                  onChange: (event) => {
                    const value = event.target.value
                    if (!value) {
                      setValue('salesOrderNo', '')
                      return
                    }
                    applySalesOrder(value)
                  },
                })}
              >
                <option value="">{customerId ? 'Select sales order' : 'Select customer first'}</option>
                {availableSalesOrders.map((order) => (
                  <option key={order.id} value={order.soNumber}>
                    {order.soNumber}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Branch')}</label>
              <select disabled={isReadOnly} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('branchId', { required: true })}>
                <option value="">{t('Select branch')}</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.branch_name}</option>)}
              </select>
            </div>
          </div>

          {!selectedSalesOrderNo && <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px]">
            <span className="font-semibold text-slate-700">{t('Quantity Mode')}</span>
            <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-3 py-2">
              <label className="inline-flex items-center gap-2"><input type="radio" name="ds-mode" disabled={isReadOnly} checked={mode === 'tonage'} onChange={() => { if (isReadOnly) return; setMode('tonage'); linesField.fields.forEach((_, idx) => recalcLine(idx, 'tonage')) }} /><span>{t('Tonnage')}</span></label>
              <label className="inline-flex items-center gap-2"><input type="radio" name="ds-mode" disabled={isReadOnly} checked={mode === 'lessing'} onChange={() => { if (isReadOnly) return; setMode('lessing'); setPiecesMode(false); linesField.fields.forEach((_, idx) => recalcLine(idx, 'lessing', false)) }} /><span>{t('Lessing')}</span></label>
            </div>
            {mode !== 'lessing' && <label className="inline-flex items-center gap-2"><input type="checkbox" name="ds-pieces-mode" disabled={isReadOnly} checked={piecesMode} onChange={(event) => { if (isReadOnly) return; const nextPiecesMode = event.target.checked; setPiecesMode(nextPiecesMode); linesField.fields.forEach((_, idx) => recalcLine(idx, mode, nextPiecesMode)) }} /><span>{t('Pieces %')}</span></label>}
          </div>}

          <div className="mt-2 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-slate-700">{t('Sales Details')}</p>
              {!selectedSalesOrderNo && !isReadOnly && <button
                type="button"
                onClick={() => linesField.append({ itemId: '', quantity: 0, discount: 0, piecesPercentage: 0, pieces: 0, actualQuantity: 0, salesPrice: 0, salesAmount: 0 })}
                className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                {t('Add Line')}
              </button>}
            </div>
            <div className="max-h-[28vh] overflow-y-auto overflow-x-auto rounded-2xl border border-slate-100">
              <table className="min-w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">{t('Item')}</th>
                    <th className="px-3 py-2">{mode === 'tonage' ? 'Quantity (Tons)' : 'Quantity (Pieces)'}</th>
                    {mode !== 'lessing' && piecesMode && <th className="px-3 py-2">{t('Pieces %')}</th>}
                    <th className="px-3 py-2">{mode === 'tonage' ? 'Discount (Kgs)' : 'Discount (Pieces)'}</th>
                    <th className="px-3 py-2">{t('Actual Quantity')}</th>
                    <th className="px-3 py-2">{t('Sales Price')}</th>
                    <th className="px-3 py-2">{t('Sales Amount')}</th>
                    <th className="px-3 py-2">{t('Pieces')}</th>
                    {!selectedSalesOrderNo && <th className="px-3 py-2 text-right">{t('Actions')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {linesField.fields.map((field, index) => (
                    <tr key={field.id} className="border-t border-slate-100">
                      <td className="px-3 py-1.5">
                        {Boolean(selectedSalesOrderNo) || isReadOnly ? (
                          <div className="w-full rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-slate-700">
                            {getItemName(String(lines[index]?.itemId ?? ''))}
                          </div>
                        ) : (
                          <select className="w-full rounded-full border border-slate-200 px-2 py-1" {...register(`lines.${index}.itemId` as const, { required: true })}>
                            <option value="">{t('Select item')}</option>
                            {items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          disabled={Boolean(selectedSalesOrderNo) || isApproved}
                          className="w-24 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                          {...register(`lines.${index}.quantity` as const, {
                            valueAsNumber: true,
                            onChange: () => recalcLine(index, mode, undefined, true),
                          })}
                        />
                      </td>
                      {mode !== 'lessing' && piecesMode ? (
                        <>
                          <td className="px-3 py-1.5">
                            <input type="number" min="0" max="100" step="any" disabled={Boolean(selectedSalesOrderNo) || isApproved} className="w-16 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100" {...register(`lines.${index}.piecesPercentage` as const, { valueAsNumber: true, onChange: () => recalcLine(index, mode, undefined, true, true) })} />
                          </td>
                        </>
                      ) : (
                        null
                      )}
                      <td className="px-3 py-1.5">
                        <input type="number" disabled={Boolean(selectedSalesOrderNo) || isApproved} className="w-20 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100" {...register(`lines.${index}.discount` as const, { valueAsNumber: true, onChange: () => recalcLine(index) })} />
                      </td>

                      {/* Actual Quantity */}
                      <td className="px-3 py-1.5">
                        <div className="w-28 rounded-full border border-slate-200 bg-slate-50 px-2 py-1">
                          {Math.round(Number(lines[index]?.actualQuantity ?? 0))}
                        </div>
                        <input type="hidden" {...register(`lines.${index}.actualQuantity` as const, { valueAsNumber: true })} />
                      </td>

                      {/* Sales Price editable */}
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          step="any"
                          disabled={Boolean(selectedSalesOrderNo) || isApproved}
                          className="w-24 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                          {...register(`lines.${index}.salesPrice` as const, {
                            valueAsNumber: true,
                            onChange: (e) => onSalesPriceChange(index, Number(e.target.value)),
                          })}
                        />
                      </td>

                      <td className="px-3 py-1.5">
                        <div className="w-28 rounded-full border border-slate-200 bg-slate-50 px-2 py-1">
                          {formatAmount(Number(lines[index]?.salesAmount ?? 0))}
                        </div>
                        <input type="hidden" {...register(`lines.${index}.salesAmount` as const, { valueAsNumber: true })} />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          disabled={Boolean(selectedSalesOrderNo) || isApproved}
                          className="w-20 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                          {...register(`lines.${index}.pieces` as const, { valueAsNumber: true })}
                        />
                      </td>
                      {!selectedSalesOrderNo && !isReadOnly && <td className="px-3 py-1.5 text-right">
                        <button type="button" onClick={() => linesField.remove(index)} className="rounded-full border border-rose-100 bg-rose-50 px-2 py-1 text-[10px] text-rose-600 hover:bg-rose-100">
                          {t('Remove')}
                        </button>
                      </td>}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t bg-slate-50">
                    <td colSpan={piecesMode ? 6 : 5} className="px-3 py-2 font-semibold text-slate-700">{t('Total Sales Line Amount')}</td>
                    <td className="px-3 py-2 font-semibold text-slate-700">{formatAmount(lineTotal)}</td>
                    <td colSpan={selectedSalesOrderNo ? 1 : 2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Additional Charges Section */}
          <div className="mt-4 space-y-2">
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-[11px] font-medium text-slate-700">{t('Gunny Bags')}</label>
                  {!isReadOnly && <button
                    type="button"
                    onClick={() => gunnyField.append({ bagTypeId: '', bagBharthi: '', quantity: 0, rate: 0, amount: 0 })}
                    className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    {t('Add Bag')}
                  </button>}
                </div>

                <div className="max-h-[22vh] overflow-y-auto overflow-x-auto rounded-2xl border border-slate-100">
                  <table className="min-w-full text-left text-[11px]">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2">{t('Bag Type')}</th>
                        <th className="px-3 py-2">{t('Bag Bharthi')}</th>
                        <th className="px-3 py-2">{t('Quantity')}</th>
                        <th className="px-3 py-2">{t('Rate')}</th>
                        <th className="px-3 py-2">{t('Amount')}</th>
                        <th className="px-3 py-2 text-right">{t('Actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gunnyField.fields.map((field, index) => (
                        <tr key={field.id} className="border-t border-slate-100">
                          <td className="px-3 py-1.5">
                            <select
                              disabled={isApproved}
                              className="w-full rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                              {...register(`gunnyBags.${index}.bagTypeId` as const, {
                                onChange: () => recalcGunny(index, true),
                              })}
                            >
                              <option value="">{t('Select bag')}</option>
                              {gunnyBags.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name} ({b.size})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              disabled={isApproved}
                              className="w-28 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                              placeholder={t('Bag Bharthi')}
                              {...register(`gunnyBags.${index}.bagBharthi` as const)}
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="number"
                              disabled={isApproved}
                              className="w-24 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                              {...register(`gunnyBags.${index}.quantity` as const, {
                                valueAsNumber: true,
                                onChange: () => recalcGunny(index),
                              })}
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <input
                              type="number"
                              step="any"
                              disabled={isApproved}
                              className="w-28 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                              {...register(`gunnyBags.${index}.rate` as const, {
                                valueAsNumber: true,
                                onChange: () => recalcGunny(index),
                              })}
                            />
                          </td>
                          <td className="px-3 py-1.5">
                            <div className="w-28 rounded-full border border-slate-200 bg-slate-50 px-2 py-1">
                              {formatAmount(Number(gunny[index]?.amount ?? 0))}
                            </div>
                            <input type="hidden" {...register(`gunnyBags.${index}.amount` as const, { valueAsNumber: true })} />
                          </td>
                          {!isReadOnly && <td className="px-3 py-1.5 text-right">
                            <button type="button" onClick={() => gunnyField.remove(index)} className="rounded-full border border-rose-100 bg-rose-50 px-2 py-1 text-[10px] text-rose-600 hover:bg-rose-100">
                              {t('Remove')}
                            </button>
                          </td>}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t bg-slate-50">
                        <td className="px-3 py-2 font-semibold text-slate-700"> </td>
                        <td className="px-3 py-2 font-semibold text-slate-700">Total Gunnybags Quantity = {gunnyQuantityTotal}</td>
                        <td className="px-3 py-2 font-semibold text-slate-700"> </td>
                        <td className="px-3 py-2 font-semibold text-slate-700"> </td>
                        <td className="px-3 py-2 font-semibold text-slate-700">Total Lines Amount = {formatAmount(gunnyTotal)}</td>
                        <td className="px-3 py-2 font-semibold text-slate-700"> </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div className="max-w-xs">
                <p className="mb-1 text-[11px] font-medium text-slate-700">{t('Additional Charges')}</p>
                <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Loading Charges')}</label>
                <input
                  type="number"
                  step="any"
                  disabled={isReadOnly}
                  className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100"
                  {...register('loadingCharges', { valueAsNumber: true })}
                />
                <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-700">
                  <input
                    type="checkbox"
                    disabled={isReadOnly}
                    className="rounded border-slate-300 disabled:opacity-60"
                    {...register('applyLoadingChargesToCustomer')}
                  />
                  {t('Apply to customer')}
                </label>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <div className="space-y-1 text-[11px] text-slate-600">
              <p>Total Sales Lines Amount: {formatAmount(lineTotal)}</p>
              <p>Total Gunny Bags Line Amount: {formatAmount(gunnyTotal)}</p>
              <p>Charges Total: {formatAmount(Number(loadingCharges || 0))}</p>
              <p className="font-semibold text-slate-800">Invoice Total: {formatAmount(invoiceTotal)}</p>
            </div>
            {viewOnly ? (
              <div className="flex items-center gap-2">
                {existing?.approved && (
                  <button
                    type="button"
                    disabled={voucherLoading || posting}
                    onClick={() => onOpenVoucher?.(existing)}
                    className="rounded-full bg-[#1E40AF] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#12337a] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {voucherLoading ? t('Loading...') : voucherPosted ? t('View Voucher Details') : t('Post')}
                  </button>
                )}
                <button type="button" onClick={() => onPrint?.(existing!)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  {t('Print')}
                </button>
                <button type="button" onClick={onClose} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  {t('Close')}
                </button>
              </div>
            ) : existing ? (
              <div className="flex items-center gap-2">
                {existing.approved ? (
                  <button
                    type="button"
                    disabled={voucherLoading || posting}
                    onClick={() => onOpenVoucher?.(existing)}
                    className="rounded-full bg-[#1E40AF] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#12337a] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {voucherLoading ? t('Loading...') : voucherPosted ? t('View Voucher Details') : t('Post')}
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => onApprove?.(existing)} className="rounded-full bg-[#0EA5A4] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0b8b89]">
                      {t('Approve')}
                    </button>
                    <button type="submit" className="rounded-full bg-[#2E7D32] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#256427]">
                      {t('Update')}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <button type="submit" className="rounded-full bg-[#2E7D32] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#256427]">
                {t('Save')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

const DirectSaleVoucherModal: React.FC<{
  open: boolean
  loading: boolean
  voucher: DirectSaleVoucher | null
  posting: boolean
  canPost: boolean
  onClose: () => void
  onPost: () => void
}> = ({ open, loading, voucher, posting, canPost, onClose, onPost }) => {
  const { t } = useTranslation()
  if (!open) return null

  const isBalanced = voucher !== null &&
    voucher.debitTotal === voucher.creditTotal &&
    Number(voucher.debitTotal) > 0

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-3 py-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">{t('Voucher Details')}</h2>
          <button type="button" onClick={onClose} disabled={posting} className="text-xs text-slate-500 hover:text-slate-900 disabled:opacity-50">
            {t('Close')}
          </button>
        </div>

        {loading || !voucher ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">{t('Loading voucher details...')}</div>
        ) : (
          <>
            <div className="space-y-5 overflow-y-auto px-5 py-5">
              <div className="grid gap-x-8 gap-y-4 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-slate-500">{t('Direct Sale No')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.directSaleNo}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Branch')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.branchName}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Customer')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.customerName}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Voucher No')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.voucherNumber}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Voucher Date')}</p>
                  <p className="mt-1 font-medium text-slate-900">{formatDate(voucher.date)}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Description')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.description}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t('S.No')}</th>
                      <th className="px-4 py-3 font-medium">{t('Account Name')}</th>
                      <th className="px-4 py-3 font-medium">{t('Account Code')}</th>
                      <th className="px-4 py-3 font-medium">{t('Cost Center')}</th>
                      <th className="px-4 py-3 text-right font-medium">{t('Debit')}</th>
                      <th className="px-4 py-3 text-right font-medium">{t('Credit')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voucher.lines.map((line, index) => (
                      <tr key={`${line.accountId}-${index}`} className="border-t border-slate-200 text-slate-700">
                        <td className="px-4 py-3">{index + 1}</td>
                        <td className="px-4 py-3">{line.accountName}</td>
                        <td className="px-4 py-3">{line.accountCode}</td>
                        <td className="px-4 py-3">{line.costCenter || '-'}</td>
                        <td className="px-4 py-3 text-right">{Number(line.debit) ? formatCurrency(Number(line.debit)) : '-'}</td>
                        <td className="px-4 py-3 text-right">{Number(line.credit) ? formatCurrency(Number(line.credit)) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                    <tr>
                      <td colSpan={4} className="px-4 py-3 text-right">{t('Total')}:</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(Number(voucher.debitTotal))}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(Number(voucher.creditTotal))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className={`rounded-md border px-4 py-3 text-xs font-medium ${isBalanced ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
                {isBalanced ? t('Voucher is balanced') : t('Voucher is not balanced')}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-4">
              <button type="button" onClick={onClose} disabled={posting} className="rounded-md bg-slate-100 px-4 py-2 text-xs font-medium text-slate-700 disabled:opacity-50">
                {t('Cancel')}
              </button>
              {voucher.canPost ? (
                <button type="button" onClick={onPost} disabled={posting || !canPost || !isBalanced} className="rounded-md bg-[#0EA5A4] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  {posting ? t('Posting...') : t('Post')}
                </button>
              ) : (
                <button type="button" disabled className="rounded-md bg-emerald-700/60 px-4 py-2 text-xs font-semibold text-white">
                  {t('Already Posted')}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * @component DirectSalesPage
 * @description Page displaying direct sales list and entry modal with Red-customer receipt rule.
 */
const DirectSalesPage: React.FC = () => {
  const { t } = useTranslation()
  const { selectedOrganizationId } = useAuthStore()
  const { can } = usePermissions()
  const canCreate = can('sales', 'create')
  const canEdit = can('sales', 'edit')
  const canApprove = can('sales', 'approve')
  const canPrint = can('sales', 'print')
  const canDelete = can('sales', 'delete')
  const [records, setRecords] = useState<DirectSales[]>([])
  const [organizationName, setOrganizationName] = useState('')
  const [masterCustomers, setMasterCustomers] = useState<CustomerResponse[]>([])
  const [masterBranches, setMasterBranches] = useState<Branch[]>([])
  const [masterItems, setMasterItems] = useState<ItemResponse[]>([])
  const [convertedSalesOrders, setConvertedSalesOrders] = useState<SalesOrderDTO[]>([])
  const [masterGunnyBags, setMasterGunnyBags] = useState<GunnyBagResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<DirectSales | null>(null)
  const [viewing, setViewing] = useState<DirectSales | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<DirectSales | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [receiptAmount, setReceiptAmount] = useState(0)
  const [voucherOpen, setVoucherOpen] = useState(false)
  const [voucherLoading, setVoucherLoading] = useState(false)
  const [voucherPosting, setVoucherPosting] = useState(false)
  const [voucher, setVoucher] = useState<DirectSaleVoucher | null>(null)

  const loadRecords = async () => {
    try {
      setLoading(true)
      const directSales = await getDirectSales()
      setRecords(directSales as DirectSales[])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Failed to load direct sales'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    getCustomers().then(setMasterCustomers).catch(() => setMasterCustomers([]))
    getBranches().then(setMasterBranches).catch(() => setMasterBranches([]))
    getItems().then(setMasterItems).catch(() => setMasterItems([]))
    getSalesOrders().then(setConvertedSalesOrders).catch(() => setConvertedSalesOrders([]))
    getGunnyBags(undefined, false).then(setMasterGunnyBags).catch(() => setMasterGunnyBags([]))
    getCurrentOrganization(selectedOrganizationId).then((organization) => setOrganizationName(organization.organization_name)).catch(() => setOrganizationName(''))
    loadRecords()

    const unsubscribe = onScopeChange(() => {
      getCurrentOrganization(selectedOrganizationId).then((organization) => setOrganizationName(organization.organization_name)).catch(() => setOrganizationName(''))
      loadRecords()
    })

    return () => unsubscribe()
  }, [selectedOrganizationId])

  const generateDirectSaleNo = (): string => {
    const next = records.length + 1
    const firstLetter = organizationName.match(/[A-Za-z]/)?.[0]?.toUpperCase() ?? 'M'
    return `${firstLetter}DSO-${String(next).padStart(2, '0')}`
  }

  const orgScopedRecords = useMemo(() => {
    if (!selectedOrganizationId) return records
    return records.filter((inv) => inv.organizationId === selectedOrganizationId)
  }, [records, selectedOrganizationId])

  const filtered = useMemo(
    () =>
      orgScopedRecords.filter((inv) => {
        const q = search.toLowerCase()
        const customer = masterCustomers.find((c) => c.id === inv.customerId) ?? mockCustomers.find((c) => c.id === inv.customerId)
        const branch = masterBranches.find((b) => b.id === inv.branchId)
        return !q || customer?.name.toLowerCase().includes(q) || branch?.branch_name.toLowerCase().includes(q) || inv.id.toLowerCase().includes(q)
      }),
    [orgScopedRecords, search, masterCustomers, masterBranches]
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [search, selectedOrganizationId])

  const totalPages = Math.ceil(filtered.length / DIRECT_SALES_PAGE_SIZE)
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1))
  const paginatedRecords = filtered.slice(
    (safeCurrentPage - 1) * DIRECT_SALES_PAGE_SIZE,
    safeCurrentPage * DIRECT_SALES_PAGE_SIZE,
  )

  const columns: ColumnDef<DirectSales>[] = [
    {
      key: 'invoiceDate',
      label: t('Invoice Date'),
      render: (row) => formatDate(row.invoiceDate),
    },
    {
      key: 'customerId',
      label: t('Customer'),
      render: (row) => masterCustomers.find((c) => c.id === row.customerId)?.name ?? mockCustomers.find((c) => c.id === row.customerId)?.name ?? '',
    },
    {
      key: 'customerType',
      label: t('Type'),
    },
    {
      key: 'branchId',
      label: t('Branch'),
      render: (row) => masterBranches.find((b) => b.id === row.branchId)?.branch_name ?? '',
    },
    {
      key: 'invoiceTotal',
      label: t('Invoice Total'),
      render: (row) => formatCurrency(row.invoiceTotal),
    },
    {
      key: 'actions',
      label: t('Actions'),
      width: 'w-[200px]',
      render: (row) => (
        <div className="flex justify-end">
          <RowActions
            row={row as any}
            onView={(r: any) => {
              setViewing(r)
              setEditing(null)
              setModalOpen(true)
            }}
            onEdit={!canEdit || row.voucherPosted ? undefined : ((r: any) => {
              setEditing(r)
              setViewing(null)
              setModalOpen(true)
            })}
            onPrint={canPrint ? (r: any) => printDirectSale(r) : undefined}
            onDelete={row.approved || !canDelete ? undefined : ((r: any) => setConfirmDelete(r))}
            onApprove={row.approved || !canApprove ? undefined : ((r: any) => { void handleApprove(r) })}
          />
        </div>
      ),
    },
  ]

  const getSalesListRows = () => filtered.map((row) => {
    const customer = masterCustomers.find((c) => c.id === row.customerId) ?? mockCustomers.find((c) => c.id === row.customerId)
    const branch = masterBranches.find((b) => b.id === row.branchId)?.branch_name ?? '-'
    return {
      date: formatDate(row.invoiceDate),
      customer: customer?.name ?? '-',
      type: row.customerType ?? '-',
      branch,
      total: formatCurrency(row.invoiceTotal),
    }
  })

  const exportDirectSalesToExcel = () => {
    const rows = getSalesListRows()
    const tableRows = rows.map((row) => `<tr><td>${escapeHtml(row.date)}</td><td>${escapeHtml(row.customer)}</td><td>${escapeHtml(row.type)}</td><td>${escapeHtml(row.branch)}</td><td>${escapeHtml(row.total)}</td></tr>`).join('')
    const workbook = `<html><head><meta charset="UTF-8"></head><body><table border="1"><thead><tr><th>Invoice Date</th><th>Customer</th><th>Type</th><th>Branch</th><th>Invoice Total</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`
    const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.ms-excel' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'direct-sales.xls'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(t('Direct sales exported to Excel.'))
  }

  const printDirectSalesList = (asPdf = false) => {
    const rows = getSalesListRows()
    if (!rows.length) {
      toast.info(t('No direct sales to print.'))
      return
    }
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const tableRows = rows.map((row) => `<tr><td>${escapeHtml(row.date)}</td><td>${escapeHtml(row.customer)}</td><td>${escapeHtml(row.type)}</td><td>${escapeHtml(row.branch)}</td><td class="right">${escapeHtml(row.total)}</td></tr>`).join('')
    win.document.write(`<!DOCTYPE html><html><head><title>${asPdf ? 'Direct Sales PDF' : 'Direct Sales'}</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#172033}h1{font-size:20px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}.right{text-align:right}</style></head><body><h1>Direct Sales</h1><p>Generated on ${escapeHtml(formatDate(new Date().toISOString()))}</p><table><thead><tr><th>Invoice Date</th><th>Customer</th><th>Type</th><th>Branch</th><th class="right">Invoice Total</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
    toast.success(asPdf ? t('Direct sales PDF is ready to save.') : t('Direct sales sent to print.'))
  }

  const openAdd = () => {
    setEditing(null)
    setViewing(null)
    setModalOpen(true)
  }

  const handleSave = async (invoice: DirectSales, requiresReceipt: boolean) => {
    try {
      if (!editing) {
        invoice = await createDirectSale(invoice)
      } else {
        invoice = await updateDirectSale(editing.id, { ...editing, ...invoice, id: editing.id })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Failed to save direct sale'))
      return
    }
    setRecords((prev) => {
      const exists = prev.some((x) => x.id === invoice.id)
      if (exists) {
        return prev.map((x) => (x.id === invoice.id ? invoice : x))
      }
      return [invoice, ...prev]
    })
    toast.success(editing ? t('Direct sales updated.') : t('Direct sales saved.'))

    if (requiresReceipt) {
      setReceiptAmount(invoice.invoiceTotal)
      setReceiptOpen(true)
    } else {
      setReceiptOpen(false)
    }
  }

  const handleApprove = async (row: DirectSales) => {
    try {
      await approveDirectSale(row.id)
      setRecords((prev) => prev.map((item) => item.id === row.id ? { ...item, approved: true } : item))
      setEditing((current) => current?.id === row.id ? { ...current, approved: true } : current)
      toast.success(t('Direct sales approved.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Failed to approve direct sale'))
    }
  }

  const handleOpenVoucher = async (row: DirectSales) => {
    setVoucherOpen(true)
    setVoucherLoading(true)
    setVoucher(null)
    try {
      setVoucher(await getDirectSaleVoucher(row.id))
    } catch (error) {
      setVoucherOpen(false)
      toast.error(error instanceof Error ? error.message : t('Failed to load direct sale voucher'))
    } finally {
      setVoucherLoading(false)
    }
  }

  const handlePostVoucher = async () => {
    const saleToPost = editing ?? viewing
    if (!saleToPost) return
    setVoucherPosting(true)
    try {
      setVoucher(await postDirectSale(saleToPost.id))
      setRecords((prev) => prev.map((item) => item.id === saleToPost.id ? { ...item, voucherPosted: true } : item))
      setEditing((current) => current?.id === saleToPost.id ? { ...current, voucherPosted: true } : current)
      setViewing((current) => current?.id === saleToPost.id ? { ...current, voucherPosted: true } : current)
      toast.success(t('Direct sale posted successfully.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Failed to post direct sale'))
    } finally {
      setVoucherPosting(false)
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      await deleteDirectSale(confirmDelete.id)
      setRecords((prev) => prev.filter((x) => x.id !== confirmDelete.id))
      toast.success(t('Direct sales deleted.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Failed to delete direct sale'))
      return
    } finally {
      setConfirmDelete(null)
    }
  }

  const printDirectSale = (row: DirectSales) => {
    const win = window.open('', '_blank', 'width=900,height=700')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }

    const customer = masterCustomers.find((c) => c.id === row.customerId) ?? mockCustomers.find((c) => c.id === row.customerId)
    const branch = masterBranches.find((b) => b.id === row.branchId)?.branch_name ?? '-'
    const customerExtra = customer as (Partial<CustomerResponse> & { city?: string; pincode?: string }) | undefined
    const customerAddress = [
      customer?.address,
      customerExtra?.city,
      customer?.state,
      customerExtra?.pincode,
    ]
      .filter(Boolean)
      .join(', ')
    const itemRows = row.lines.map((line, index) => {
      const item = masterItems.find((it) => it.id === line.itemId)
      const amount = Number(line.salesAmount ?? 0)
      return `<tr>
        <td style="text-align:center">${index + 1}</td>
        <td>${item?.name ?? line.itemId}</td>
        <td style="text-align:right">${Number(line.quantity ?? 0)}</td>
        <td style="text-align:right">${Number(line.discount ?? 0)}</td>
        <td style="text-align:right">${Number(line.actualQuantity ?? 0).toFixed(2)}</td>
        <td style="text-align:right">${Number(line.salesPrice ?? 0).toFixed(2)}</td>
        <td style="text-align:right">${formatAmount(amount)}</td>
        <td style="text-align:right">${Number(line.pieces ?? 0)}</td>
      </tr>`
    }).join('')

    const lineTotal = row.lines.reduce((sum, line) => sum + Number(line.salesAmount ?? 0), 0)
    const gunnyTotal = Number(row.charges?.gunnyBags ?? 0)
    const loadingCharges = row.applyLoadingChargesToCustomer === false
      ? 0
      : Number(row.charges?.loadingCharges ?? 0)
    const otherCharges = loadingCharges + Number(row.charges?.transportation ?? 0)
    const total = Number(row.invoiceTotal ?? lineTotal + gunnyTotal + otherCharges)

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Sales Invoice ${row.directSaleNo ?? row.id}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 32px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .muted { color: #555; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; }
    .info { font-size: 12px; line-height: 1.8; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; font-size: 12px; text-align: left; }
    th { background: #f3f4f6; }
    .right { text-align: right; }
    .total { font-weight: bold; font-size: 14px; }
    .sign { margin-top: 40px; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <h1>Sales Invoice</h1>
      <div class="muted">Invoice No: ${row.directSaleNo ?? row.id}</div>
      <div class="muted">Date: ${formatDate(row.invoiceDate)}</div>
    </div>
    <div class="info muted" style="text-align:right">
      <div>Customer: <b>${customer?.name ?? '-'}</b></div>
      <div>Address: ${customerAddress || '-'}</div>
      <div>Branch: ${branch}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:32px">#</th>
        <th>Item</th>
        <th class="right">Qty</th>
        <th class="right">Discount</th>
        <th class="right">Actual Qty</th>
        <th class="right">Sales Price</th>
        <th class="right">Sales Amount</th>
        <th class="right">Pieces</th>
      </tr>
    </thead>
    <tbody>${itemRows}</tbody>
    <tfoot>
      <tr>
        <td colspan="7" class="right">Total Sales Lines Amount</td>
        <td class="right total">${formatAmount(lineTotal)}</td>
      </tr>
      <tr>
        <td colspan="7" class="right">Gunny Bags Line Amount</td>
        <td class="right">${formatAmount(gunnyTotal)}</td>
      </tr>
      <tr>
        <td colspan="7" class="right">Other Charges</td>
        <td class="right">${formatAmount(otherCharges)}</td>
      </tr>
      <tr>
        <td colspan="7" class="right">Invoice Total</td>
        <td class="right total">${formatAmount(total)}</td>
      </tr>
    </tfoot>
  </table>
  <div class="sign">
    <div>Prepared By: ______________________</div>
    <div>Authorized Signature: ______________________</div>
  </div>
</body>
</html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  const handleReceiptCancel = () => {
    setReceiptOpen(false)
    toast.warning(t('Receipt not collected for Red customer. Please ensure cash collection.'))
  }

  const handleReceiptConfirm = () => {
    setReceiptOpen(false)
    toast.success(t('Receipt collection confirmed.'))
  }

  return (
    <div>
      <PageHeader title={t('Direct Sales')} breadcrumb={[t('Transactions'), t('Direct Sales')]} />
      <Toolbar
        onAddNew={canCreate ? openAdd : undefined}
        onExportExcel={canPrint ? exportDirectSalesToExcel : undefined}
        onExportPdf={canPrint ? () => printDirectSalesList(true) : undefined}
        onPrint={canPrint ? () => printDirectSalesList(false) : undefined}
        onRefresh={() => { void loadRecords(); toast.success(t('Direct sales list refreshed.')) }}
      />
      <SearchFilterPanel onSearchChange={setSearch} searchPlaceholder={t('Search by customer, branch, direct sale no...')} />
      <DataGrid<DirectSales>
        data={paginatedRecords}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
      />
      <PaginationControls currentPage={safeCurrentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

      <DirectSalesModal
        open={modalOpen}
        existing={editing ?? viewing}
        viewOnly={!!viewing}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
          setViewing(null)
        }}
        onSave={canCreate || canEdit ? handleSave : async () => undefined}
        onApprove={canApprove ? async (invoice) => {
          await handleApprove(invoice)
        } : undefined}
        onOpenVoucher={handleOpenVoucher}
        voucherLoading={voucherLoading}
        posting={voucherPosting}
        voucherPosted={Boolean((editing ?? viewing)?.voucherPosted)}
        onPrint={canPrint ? (invoice) => printDirectSale(invoice) : undefined}
        customers={masterCustomers}
        branches={masterBranches}
        items={masterItems}
        salesOrders={convertedSalesOrders}
        gunnyBags={masterGunnyBags}
        generateDirectSaleNo={generateDirectSaleNo}
      />

      <DirectSaleVoucherModal
        open={voucherOpen}
        loading={voucherLoading}
        voucher={voucher}
        posting={voucherPosting}
        canPost={canApprove}
        onClose={() => {
          if (voucherPosting) return
          setVoucherOpen(false)
          setVoucher(null)
        }}
        onPost={() => { void handlePostVoucher() }}
      />

      <ReceiptPopup open={receiptOpen} amount={receiptAmount} onConfirm={handleReceiptConfirm} onCancel={handleReceiptCancel} />

      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete direct sales?')}
        description={confirmDelete ? `Are you sure you want to delete invoice dated ${formatDate(confirmDelete.invoiceDate)}? This cannot be undone.` : ''}
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default DirectSalesPage