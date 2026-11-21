/**
 * @file PurchaseInvoicePage.tsx
 * @description Purchase invoice entry and listing screen.
 *
 * Notes:
 * - Org-scoped suppliers / items / branches (dynamic, from master modules).
 * - Branch replaces the old Warehouse field.
 * - Date field is dd-mm-yyyy.
 * - Tonage / Lessing quantity mode (same as Purchase Order).
 * - Line fields: Item, Quantity, Discount, Actual Quantity (auto), Purchase Cost (input),
 *   Purchase Amount (auto = Purchase Cost × Actual Quantity).
 * - Additional charges (Loading Cost, Market Cess, Bags & Sticks, Freight).
 * - View / Edit / Print / Delete actions + organization-wise persistence (localStorage).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm, useFieldArray, type FieldValues } from 'react-hook-form'
import { toast } from 'sonner'
import {
  branches as mockBranches,
  items as mockItems,
  type PurchaseInvoice,
  type PurchaseInvoiceLine,
} from '../../mock/db'
import { PageHeader } from '../../components/common/PageHeader'
import { Toolbar } from '../../components/common/Toolbar'
import { SearchFilterPanel } from '../../components/common/SearchFilterPanel'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import RowActions from '../../components/common/RowActions'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import PaginationControls from '../../components/common/PaginationControls'
import { formatAmount, formatCurrency } from '../../utils/format'
import { formatDateDDMMYYYY, parseDateToIso } from '@/utils/dateFormat'
import { getSuppliers, type SupplierResponse } from '../../services/supplierservices/supplier.service'
import { getItems, type ItemResponse } from '../../services/itemservices/item.service'
import { getBranches, type Branch } from '../../services/branchesservices/branches.service'
import {
  getPurchaseInvoices,
  createPurchaseInvoice,
  updatePurchaseInvoice,
  getPurchaseInvoiceVoucher,
  postPurchaseInvoice,
  deletePurchaseInvoice,
  type PurchaseInvoiceVoucher,
} from '../../services/purchaseinvoiceservices/purchaseInvoice.service'
import { getPurchaseOrders, type PurchaseOrderDTO } from '../../services/purchaseorderservices/purchaseOrder.service'
import {
  getOrganizations,
  getCurrentOrganization,
  type OrganizationSummary,
} from '../../services/organizationservices/organization.service'
import { useAuthStore } from '../../store/authStore'
import { onScopeChange } from '../../utils/scopeEvents'
import { useIsMobile } from '../../hooks/use-mobile'
import { usePermissions } from '../../hooks/usePermissions'

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/**
 * @description Convert a date string to dd-mm-yyyy (accepts ISO YYYY-MM-DD).
 */
const toDDMMYYYY = (value: string): string => {
  return formatDateDDMMYYYY(value) || value
}

/**
 * @description Today's date formatted as dd-mm-yyyy.
 */
const todayDDMMYYYY = (): string => {
  const d = new Date()
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`
}

const PURCHASE_INVOICE_PAGE_SIZE = 10

const calculateBaseCost = (amount: number, pieces: number): number =>
  pieces > 0 && Number.isFinite(amount / pieces) ? Number((amount / pieces).toFixed(2)) : 0

/**
 * @interface PurchaseInvoiceFormValues
 * @description Form shape used inside purchase invoice modal.
 */
interface PurchaseInvoiceFormValues extends FieldValues {
  supplierId: string
  branchId: string
  purchaseOrderId: string
  invoiceNo: string
  invoiceDate: string
  lines: {
    itemId: string
    quantity?: string
    discount?: string
    piecesPercentage?: string
    pieces?: string
    actualQuantity?: number
    purchaseCost?: string
    purchaseAmount?: number
    locked?: boolean
  }[]
  loadingCost: number
  applyLoadingCostInventory: boolean
  marketCess: number
  applyMarketCessInventory: boolean
  bagsAndSticks: number
  applyBagsAndSticksInventory: boolean
  freight: number
  applyFreightInventory: boolean
}

/**
 * @component PurchaseInvoiceModal
 * @description Modal for creating/editing a purchase invoice including lines and additional charges.
 */
const PurchaseInvoiceModal: React.FC<{
  open: boolean
  onClose: () => void
  onSave: (invoice: PurchaseInvoice) => void
  existing?: PurchaseInvoice | null
  suppliers: SupplierResponse[]
  items: ItemResponse[]
  branches: Branch[]
  purchaseOrders: PurchaseOrderDTO[]
  generatePINumber: () => string
  onApprove: (invoice: PurchaseInvoice) => void
  onOpenVoucher: (invoice: PurchaseInvoice) => void
  canSave?: boolean
  canApprove?: boolean
  canPost?: boolean
  isPosting?: boolean
  isVoucherLoading?: boolean
}> = ({ open, onClose, onSave, existing, suppliers, items, branches, purchaseOrders, generatePINumber, onApprove, onOpenVoucher, canSave = true, canApprove = true, canPost = true, isPosting = false, isVoucherLoading = false }) => {
  const { t } = useTranslation()
  const { selectedOrganizationId } = useAuthStore()
  const isMobile = useIsMobile()
  const isApproved = existing?.status === 'Approved' || existing?.status === 'Posted'

  /**
   * @description Mode for actual quantity calculation.
   * 'tonage'  => actualQuantity = (quantity * 1000) / (discount + 1000)
   * 'lessing' => actualQuantity = (quantity - discount)
   */
  const [mode, setMode] = useState<'tonage' | 'lessing'>(existing?.mode === 'lessing' ? 'lessing' : 'tonage')
  const [piecesMode, setPiecesMode] = useState(false)

  /**
   * @description Build initial/default form values with string fields for editable inputs.
   */
  const buildInitial = (): PurchaseInvoiceFormValues => {
    if (existing) {
      return {
        supplierId: existing.supplierId,
        branchId: existing.branchId ?? '',
        purchaseOrderId: existing.purchaseOrderId ?? '',
        invoiceNo: existing.invoiceNo,
        invoiceDate: toDDMMYYYY(existing.invoiceDate),
        lines:
          existing.lines?.map((l) => ({
            itemId: l.itemId ?? '',
            quantity: String(l.quantityTons ?? ''),
            discount: String(l.discount ?? (((Number(l.quantityTons ?? 0) * Number(l.piecesPercentage ?? 0)) / 100) || '')),
            piecesPercentage: String(l.piecesPercentage ?? ''),
            pieces: String(Number(l.pieces ?? 0) || ''),
            actualQuantity: Math.round(Number(l.actualQuantity ?? 0)),
            purchaseCost: l.purchaseCost !== undefined ? String(l.purchaseCost) : '',
            purchaseAmount: l.purchaseAmount ?? 0,
            locked: Boolean(existing.purchaseOrderId),
          })) ?? [
            { itemId: '', quantity: '', discount: '', piecesPercentage: '', pieces: '', actualQuantity: 0, purchaseCost: '', purchaseAmount: 0 },
          ],
        loadingCost: Number(existing.loadingCost) || 0,
        applyLoadingCostInventory: Boolean(existing.applyLoadingCostInventory),
        marketCess: Number(existing.marketCess) || 0,
        applyMarketCessInventory: Boolean(existing.applyMarketCessInventory),
        bagsAndSticks: Number(existing.bagsAndSticks) || 0,
        applyBagsAndSticksInventory: Boolean(existing.applyBagsAndSticksInventory),
        freight: Number(existing.freight) || 0,
        applyFreightInventory: Boolean(existing.applyFreightInventory),
      }
    }
    return {
      supplierId: '',
      branchId: '',
      purchaseOrderId: '',
      invoiceNo: generatePINumber(),
      invoiceDate: todayDDMMYYYY(),
      lines: [{ itemId: '', quantity: '', discount: '', piecesPercentage: '', pieces: '', actualQuantity: 0, purchaseCost: '', purchaseAmount: 0 }],
      loadingCost: 0,
      applyLoadingCostInventory: false,
      marketCess: 0,
      applyMarketCessInventory: false,
      bagsAndSticks: 0,
      applyBagsAndSticksInventory: false,
      freight: 0,
      applyFreightInventory: false,
    }
  }

  const {
    register,
    control,
    watch,
    setValue,
    getValues,
    handleSubmit,
    reset,
  } = useForm<PurchaseInvoiceFormValues>({
    defaultValues: buildInitial(),
  })

  const invoiceDatePickerRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // Reset form whenever modal opens or existing changes
    setMode(existing?.mode === 'lessing' ? 'lessing' : 'tonage')
    setPiecesMode(existing?.mode === 'tonagePercentage' || existing?.lines?.some((line) => Number(line.piecesPercentage ?? 0) > 0) || false)
    reset(buildInitial())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing, open])

  const linesField = useFieldArray({ control, name: 'lines' })
  const watchedLines = (watch('lines') ?? []) as PurchaseInvoiceFormValues['lines']
  const selectedPurchaseOrderId = watch('purchaseOrderId') ?? ''
  const availablePurchaseOrders = purchaseOrders.filter(
    (order) =>
      (order.status === 'Approved' && order.purchaseOrderInvoiceStatus === false || order.id === existing?.purchaseOrderId) &&
      (!watch('supplierId') || order.supplierId === watch('supplierId'))
  )
  const applyPurchaseOrder = (orderId: string) => {
    const order = purchaseOrders.find((candidate) => candidate.id === orderId)
    setValue('purchaseOrderId', orderId)
    if (!order) return
    setValue('supplierId', order.supplierId)
    setValue('invoiceDate', toDDMMYYYY(order.date) || todayDDMMYYYY())
    setMode(order.mode === 'lessing' ? 'lessing' : 'tonage')
    setPiecesMode(order.mode === 'tonagePercentage' || order.lines.some((line) => Number(line.piecesPercentage ?? 0) > 0))
    linesField.replace(order.lines.map((line) => ({
      itemId: line.itemId,
      quantity: String(line.quantity ?? ''),
      discount: String(line.discount ?? ''),
      piecesPercentage: String(line.piecesPercentage ?? ''),
      pieces: String(Number(line.pieces ?? 0) || ''),
      actualQuantity: line.actualQuantity ?? 0,
      purchaseCost: String(line.purchaseCost ?? ''),
      purchaseAmount: line.purchaseAmount ?? line.amount ?? 0,
      locked: true,
    })))
  }

  /**
   * @description Recalculate Actual Quantity (auto from formula) and Purchase Amount (auto).
   * Purchase Cost is USER INPUT — never overwritten here.
   * Purchase Amount = Purchase Cost × Actual Quantity.
   */
  const recalcLine = (index: number, modeOverride?: 'tonage' | 'lessing', piecesModeOverride?: boolean, applyDefault = false, syncPercentageDiscount = false) => {
    const line = (getValues('lines') ?? [])[index] || (linesField.fields[index] as any)
    if (!line) return
    const quantity = Number(line.quantity ?? 0) || 0
    const discount = Number(line.discount ?? 0) || 0
    const piecesPercentage = Number(line.piecesPercentage ?? 0) || 0
    const activeMode = modeOverride ?? mode
    const activePiecesMode = piecesModeOverride ?? piecesMode
    const percentageDiscount = activePiecesMode
      ? (quantity * Math.min(Math.max(piecesPercentage, 0), 100)) / 100
      : discount
    const calculatedDiscount = activePiecesMode && (discount === 0 || syncPercentageDiscount) ? percentageDiscount : discount

    let actualQuantity = 0
    if (activeMode === 'tonage' && activePiecesMode) {
      actualQuantity = quantity - calculatedDiscount
    } else if (activeMode === 'tonage') {
      const denom = 1000 + calculatedDiscount
      const safeDenom = denom === 0 ? 1 : denom
      actualQuantity = (quantity * 1000) / safeDenom
    } else {
      actualQuantity = quantity - calculatedDiscount
    }

    const roundedActualQuantity = Number.isFinite(actualQuantity) ? Math.round(actualQuantity) : 0
    const purchaseCost = Number(line.purchaseCost ?? 0) || 0
    const purchaseAmount = purchaseCost * roundedActualQuantity

    if (activePiecesMode && (syncPercentageDiscount || ((piecesModeOverride !== undefined || applyDefault) && discount === 0)) && percentageDiscount > 0) {
      setValue(`lines.${index}.discount`, String(Number(percentageDiscount.toFixed(6))))
    }
    setValue(`lines.${index}.actualQuantity`, roundedActualQuantity)
    setValue(`lines.${index}.purchaseAmount`, Number.isFinite(purchaseAmount) ? Number(purchaseAmount.toFixed(2)) : 0)
  }

  /**
   * @description Normalize quantity on blur.
   */
  const syncLineOnBlur = (index: number) => {
    const line = (getValues('lines') ?? [])[index] || (linesField.fields[index] as any)
    if (!line) return
    const q = Number(line.quantity ?? 0) || 0
    if (piecesMode) {
      const percentage = Math.min(Math.max(Number(line.piecesPercentage ?? 0) || 0, 0), 100)
      setValue(`lines.${index}.piecesPercentage`, percentage === 0 ? '' : String(percentage))
    }
    recalcLine(index)
    setValue(`lines.${index}.quantity`, q === 0 ? '' : String(q))
  }

  /**
   * @description Normalize the user-entered Purchase Cost field on blur.
   */
  const syncPurchaseCostOnBlur = (index: number) => {
    const line = (getValues('lines') ?? [])[index] || (linesField.fields[index] as any)
    if (!line) return
    const c = Number(line.purchaseCost ?? 0) || 0
    setValue(`lines.${index}.purchaseCost`, c === 0 ? '' : String(c))
    recalcLine(index)
  }

  /**
   * @description Compute totals (inline, NOT useMemo — same lesson as Purchase Order page).
   */
  const arr = Array.isArray(watchedLines) ? watchedLines : []
  const totalQuantity = arr.reduce((s, l) => s + (Number(l?.quantity) || 0), 0)
  const totalAmount = arr.reduce((s, l) => s + (Number((l as any)?.purchaseAmount) || 0), 0)

  const loadingCost = Number(watch('loadingCost') || 0)
  const marketCess = Number(watch('marketCess') || 0)
  const bagsAndSticks = Number(watch('bagsAndSticks') || 0)
  const freight = Number(watch('freight') || 0)
  const additionalTotal = loadingCost + marketCess + bagsAndSticks + freight
  const grandTotal = totalAmount + additionalTotal

  /**
   * @description Submit handler to sanitize lines and create/update invoice.
   */
  const submit = (values: PurchaseInvoiceFormValues) => {
    const invoiceDate = parseDateToIso(values.invoiceDate)
    if (!invoiceDate) {
      toast.error(t('Enter a valid date in dd-mm-yyyy format.'))
      return
    }

    if (!selectedOrganizationId) {
      toast.error(t('Select an organization before saving the purchase invoice.'))
      return
    }
    if (!values.branchId) {
      toast.error(t('Select a branch before saving the purchase invoice.'))
      return
    }

    const linesOut: PurchaseInvoiceLine[] = values.lines.map((l, idx) => ({
      id: existing?.lines?.[idx]?.id ?? `PIL-${Date.now()}-${idx}`,
      itemId: l.itemId,
      quantityTons: Number(l.quantity) || 0,
      discount: Number(l.discount) || 0,
      piecesPercentage: piecesMode ? Number(l.piecesPercentage) || 0 : 0,
      pieces: Number(l.pieces) || 0,
      baseCost: calculateBaseCost(Number(l.purchaseAmount) || 0, Number(l.pieces) || 0),
      actualQuantity: Number(l.actualQuantity) || 0,
      purchaseCost: Number(l.purchaseCost) || 0,
      purchaseAmount: Number(l.purchaseAmount) || 0,
    }))

    const linesTotal = linesOut.reduce((sum, l) => sum + l.purchaseAmount, 0)
    const additionalTotalVal =
      (Number(values.loadingCost) || 0) +
      (Number(values.marketCess) || 0) +
      (Number(values.bagsAndSticks) || 0) +
      (Number(values.freight) || 0)

    const invoice: PurchaseInvoice = {
      id: existing?.id ?? `PINV-${Date.now()}`,
      supplierId: values.supplierId,
      branchId: values.branchId,
      purchaseOrderId: values.purchaseOrderId || null,
      invoiceNo: values.invoiceNo,
      invoiceDate,
      lines: linesOut,
      gunnyBags: [],
      grandTotal: linesTotal + additionalTotalVal,
      organizationId: selectedOrganizationId ?? null,
      status: existing?.status ?? 'Draft',
      mode,
      loadingCost: Number(values.loadingCost) || 0,
      applyLoadingCostInventory: values.applyLoadingCostInventory,
      marketCess: Number(values.marketCess) || 0,
      applyMarketCessInventory: values.applyMarketCessInventory,
      bagsAndSticks: Number(values.bagsAndSticks) || 0,
      applyBagsAndSticksInventory: values.applyBagsAndSticksInventory,
      freight: Number(values.freight) || 0,
      applyFreightInventory: values.applyFreightInventory,
    }

    onSave(invoice)
    onClose()
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/40 px-3 py-4 touch-pan-y">
      <div className="w-full max-w-5xl md:rounded-3xl rounded-t-3xl bg-white shadow-2xl md:max-h-[90vh] max-h-[94vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-semibold text-slate-900">{existing ? 'Edit Purchase Invoice' : 'New Purchase Invoice'}</h2>
          </div>

          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-xs text-slate-500 hover:bg-slate-100">
            {t('Close')}
          </button>
        </div>

        <form onSubmit={handleSubmit(submit)} className="flex-1 overflow-y-auto px-4 py-4 text-xs">
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Invoice No')}</label>
              <input disabled={isApproved} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('invoiceNo', { required: true })} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Branch')}</label>
              <select disabled={isApproved} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('branchId', { required: true })}>
                <option value="">{t('Select branch')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.branch_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Date (DD-MM-YYYY)')}</label>
              <div className="relative">
                <input disabled={isApproved} placeholder={t('DD-MM-YYYY')} className="w-full rounded-full border border-slate-200 px-3 py-1.5 pr-10 text-xs disabled:bg-slate-100" {...register('invoiceDate', { required: true, pattern: { value: /^\d{2}-\d{2}-\d{4}$/, message: t('Use DD-MM-YYYY') } })} />
                <input
                  ref={invoiceDatePickerRef}
                  type="date"
                  disabled={isApproved}
                  value={(() => {
                    const value = watch('invoiceDate') ?? ''
                    if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(value)) {
                      const [day, month, year] = value.split(/[-/]/)
                      return `${year}-${month}-${day}`
                    }
                    return value
                  })()}
                  onChange={(event) => setValue('invoiceDate', toDDMMYYYY(event.target.value), { shouldDirty: true })}
                  className="absolute right-2 top-1/2 h-6 w-6 -translate-y-1/2 cursor-pointer opacity-0"
                  aria-label={t('Select invoice date')}
                />
                <button type="button" disabled={isApproved} onClick={() => invoiceDatePickerRef.current?.showPicker?.()} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 disabled:cursor-not-allowed" aria-label={t('Open invoice date picker')}>
                  &#128197;
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Supplier')}</label>
              <select disabled={isApproved} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('supplierId', { required: true })}>
                <option value="">{t('Select supplier')}</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Purchase Order No')}</label>
              <select disabled={isApproved} value={selectedPurchaseOrderId} onChange={(event) => applyPurchaseOrder(event.target.value)} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100">
                <option value="">{t('Select purchase order')}</option>
                {availablePurchaseOrders.map((order) => <option key={order.id} value={order.id}>{order.poNumber}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Quantity Mode')}</label>
              <div className="flex h-[34px] items-center gap-3 text-[11px]">
                <div className="flex h-full items-center gap-3 rounded-full border border-slate-200 px-3">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="mode"
                      disabled={isApproved}
                      checked={mode === 'tonage'}
                      onChange={() => {
                        setMode('tonage')
                        ;(linesField.fields || []).forEach((_, idx) => recalcLine(idx, 'tonage'))
                      }}
                    />
                    <span>{t('Tonnage')}</span>
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="mode"
                      disabled={isApproved}
                      checked={mode === 'lessing'}
                      onChange={() => {
                        setMode('lessing')
                        setPiecesMode(false)
                        ;(linesField.fields || []).forEach((_, idx) => recalcLine(idx, 'lessing', false))
                      }}
                    />
                    <span>{t('Lessing')}</span>
                  </label>
                </div>
                {mode !== 'lessing' ? (
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="pieces-mode"
                      disabled={isApproved}
                      checked={piecesMode}
                      onChange={(event) => {
                        const nextPiecesMode = event.target.checked
                        setPiecesMode(nextPiecesMode)
                        ;(linesField.fields || []).forEach((_, idx) => recalcLine(idx, mode, nextPiecesMode))
                      }}
                    />
                    <span>{t('Pieces %')}</span>
                  </label>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-700">
              <span>{t('Line Items')}</span>
              {!isApproved && <button
                type="button"
                onClick={() =>
                  linesField.append({
                    itemId: '',
                    quantity: '',
                    discount: '',
                    piecesPercentage: '',
                    pieces: '',
                    actualQuantity: 0,
                    purchaseCost: '',
                    purchaseAmount: 0,
                  } as any)
                }
                className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                {t('Add Line')}
              </button>}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-100">
              <table className="min-w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2">{t('Item')}</th>
                    <th className="px-3 py-2">{mode === 'tonage' ? 'Quantity (Tons)' : 'Quantity (Pieces)'}</th>
                    {mode !== 'lessing' && piecesMode ? <th className="px-3 py-2">{t('Pieces %')}</th> : null}
                    <th className="px-3 py-2">{mode === 'tonage' ? 'Discount (Kgs)' : 'Discount (Pieces)'}</th>
                    <th className="px-3 py-2">{t('Actual Quantity')}</th>
                    <th className="px-3 py-2">{t('Purchase Cost')}</th>
                    <th className="px-3 py-2">{t('Purchase Amount')}</th>
                    <th className="px-3 py-2">{t('Pieces')}</th>
                    <th className="px-3 py-2 text-right">{t('Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {linesField.fields.map((field, index) => (
                    <tr key={field.id} className="border-t border-slate-100">
                      <td className="px-3 py-1.5">
                        <select disabled={isApproved || Boolean(field.locked)} className="w-full rounded-full border border-slate-200 px-2 py-1 text-[11px] disabled:bg-slate-100" {...register(`lines.${index}.itemId` as const, { required: true })}>
                          <option value="">{t('Select item')}</option>
                          {items.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={isApproved}
                          className="w-28 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                          {...register(`lines.${index}.quantity` as const, {
                            onChange: () => recalcLine(index, undefined, undefined, true),
                          })}
                          onBlur={() => syncLineOnBlur(index)}
                        />
                      </td>
                      {mode !== 'lessing' && piecesMode ? (
                        <>
                          <td className="px-3 py-1.5">
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={isApproved}
                              className="w-16 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                              {...register(`lines.${index}.piecesPercentage` as const, { onChange: () => recalcLine(index, undefined, undefined, true, true) })}
                            />
                          </td>
                        </>
                      ) : (
                        null
                      )}
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={isApproved}
                          className="w-20 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                          {...register(`lines.${index}.discount` as const, { onChange: () => recalcLine(index) })}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          readOnly
                          className="w-28 rounded-full border border-slate-200 bg-slate-50 px-2 py-1"
                          {...register(`lines.${index}.actualQuantity` as const)}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={isApproved}
                          className="w-24 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                          {...register(`lines.${index}.purchaseCost` as const, {
                            onChange: () => recalcLine(index),
                          })}
                          onBlur={() => syncPurchaseCostOnBlur(index)}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                          <div className="w-24 rounded-full border border-slate-200 bg-slate-50 px-2 py-1">
                            {formatAmount(Number(arr[index]?.purchaseAmount ?? 0))}
                          </div>
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={isApproved}
                          className="w-20 rounded-full border border-slate-200 px-2 py-1 disabled:bg-slate-100"
                          {...register(`lines.${index}.pieces` as const)}
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <button type="button" disabled={isApproved || Boolean(field.locked)} onClick={() => linesField.remove(index)} className="rounded-full border border-rose-100 bg-rose-50 px-2 py-1 text-[10px] text-rose-600 hover:bg-rose-100 disabled:hidden">
                          {t('Remove')}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {linesField.fields.length === 0 && (
                    <tr className="border-t border-slate-100">
                      <td colSpan={mode !== 'lessing' && piecesMode ? 10 : 9} className="px-3 py-4 text-center text-slate-400">
                        {t('No line items')}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-slate-700">{t('Total Lines Amount')}</td>
                    <td className="px-3 py-2 font-semibold text-slate-700">{totalQuantity}</td>
                    <td className="px-3 py-2" colSpan={mode !== 'lessing' && piecesMode ? 4 : 3} />
                    <td className="px-3 py-2 font-semibold text-slate-700">{formatAmount(totalAmount)}</td>
                    <td className="px-3 py-2" colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Additional Charges */}
          <div className="mt-3 grid gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Loading Cost')}</label>
              <input type="number" step="any" disabled={isApproved} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('loadingCost', { valueAsNumber: true })} />
              <label className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600">
                <input type="checkbox" disabled={isApproved} {...register('applyLoadingCostInventory')} />
                {t('Apply Inventory')}
              </label>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Market Cess')}</label>
              <input type="number" step="any" disabled={isApproved} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('marketCess', { valueAsNumber: true })} />
              <label className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600">
                <input type="checkbox" disabled={isApproved} {...register('applyMarketCessInventory')} />
                {t('Apply Inventory')}
              </label>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Bags & Sticks')}</label>
              <input type="number" step="any" disabled={isApproved} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('bagsAndSticks', { valueAsNumber: true })} />
              <label className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600">
                <input type="checkbox" disabled={isApproved} {...register('applyBagsAndSticksInventory')} />
                {t('Apply Inventory')}
              </label>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Freight')}</label>
              <input type="number" step="any" disabled={isApproved} className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs disabled:bg-slate-100" {...register('freight', { valueAsNumber: true })} />
              <label className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-600">
                <input type="checkbox" disabled={isApproved} {...register('applyFreightInventory')} />
                {t('Apply Inventory')}
              </label>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
            <div className="space-y-1 text-[11px] text-slate-500">
              <p>Lines Total: {formatAmount(totalAmount)}</p>
              <p>Additional Charges: {formatCurrency(additionalTotal)}</p>
              <p className="font-semibold text-slate-700">Grand Total: {formatCurrency(grandTotal)}</p>
            </div>
            {!isApproved && (canSave || (existing && canApprove)) && (
              <div className="flex gap-2">
                {existing && canApprove && (
                  <button type="button" onClick={() => onApprove(existing)} className="rounded-full bg-[#0EA5A4] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0b8b89]">
                    {t('Approve')}
                  </button>
                )}
                {canSave && <button type="submit" className="rounded-full bg-[#2E7D32] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#256427]">
                  {t('Save')}
                </button>}
              </div>
            )}
            {existing?.status === 'Approved' && canPost && (
              <button
                type="button"
                disabled={isPosting || isVoucherLoading}
                onClick={() => onOpenVoucher(existing)}
                className="rounded-full bg-[#1E40AF] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#12337a] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isVoucherLoading ? t('Loading...') : t('Post')}
              </button>
            )}
            {existing?.status === 'Posted' && (
              <button
                type="button"
                disabled={isVoucherLoading}
                onClick={() => onOpenVoucher(existing)}
                className="rounded-full bg-[#1E40AF] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#12337a] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isVoucherLoading ? t('Loading...') : t('Voucher Details')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

const PurchaseInvoiceVoucherModal: React.FC<{
  open: boolean
  loading: boolean
  voucher: PurchaseInvoiceVoucher | null
  posting: boolean
  onClose: () => void
  onPost: () => void
}> = ({ open, loading, voucher, posting, onClose, onPost }) => {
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
                  <p className="text-slate-500">{t('Branch')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.branchName}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Voucher No')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.voucherNumber}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Voucher Date')}</p>
                  <p className="mt-1 font-medium text-slate-900">{formatDateDDMMYYYY(voucher.date) || voucher.date}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Supplier')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.supplierName}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Invoice No')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.invoiceNo}</p>
                </div>
                <div>
                  <p className="text-slate-500">{t('Description')}</p>
                  <p className="mt-1 font-medium text-slate-900">{voucher.description}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">{t('S.No')}</th>
                      <th className="px-4 py-3 font-medium">{t('Account Name')}</th>
                      <th className="px-4 py-3 text-right font-medium">{t('Debit')}</th>
                      <th className="px-4 py-3 text-right font-medium">{t('Credit')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voucher.lines.map((line, index) => (
                      <tr key={`${line.accountId}-${index}`} className="border-t border-slate-200 text-slate-700">
                        <td className="px-4 py-3">{index + 1}</td>
                        <td className="px-4 py-3">{line.accountName}</td>
                        <td className="px-4 py-3 text-right">{Number(line.debit) ? formatCurrency(Number(line.debit)) : '-'}</td>
                        <td className="px-4 py-3 text-right">{Number(line.credit) ? formatCurrency(Number(line.credit)) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                    <tr>
                      <td colSpan={2} className="px-4 py-3 text-right">{t('Total')}:</td>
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
                <button type="button" onClick={onPost} disabled={posting || !isBalanced} className="rounded-md bg-[#0EA5A4] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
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
 * @component ViewPurchaseInvoiceModal
 * @description Read-only view of a purchase invoice with a Print button.
 */
const ViewPurchaseInvoiceModal: React.FC<{
  open: boolean
  onClose: () => void
  onPrint: () => void
  invoice: PurchaseInvoice | null
  suppliers: SupplierResponse[]
  items: ItemResponse[]
  branches: Branch[]
}> = ({ open, onClose, onPrint, invoice, suppliers, items, branches }) => {
  const { t } = useTranslation()
  if (!open || !invoice) return null

  const supplier = suppliers.find((s) => s.id === invoice.supplierId)
  const branch = branches.find((b) => b.id === invoice.branchId) ?? mockBranches.find((b) => b.id === invoice.branchId)
  const linesTotal = invoice.lines.reduce((s, l) => s + Number(l.purchaseAmount ?? 0), 0)
  const charges =
    (Number(invoice.loadingCost) || 0) +
    (Number(invoice.marketCess) || 0) +
    (Number(invoice.bagsAndSticks) || 0) +
    (Number(invoice.freight) || 0)

  return (
    <div className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/40 px-3 py-4">
      <div className="w-full max-w-3xl md:rounded-2xl rounded-t-2xl bg-white shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">{t('Purchase Invoice Details')}</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-xs text-slate-500 hover:bg-slate-100">
            {t('Close')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 text-xs">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500">{t('Invoice No')}</div>
              <div className="font-semibold text-slate-900">{invoice.invoiceNo}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">{t('Date')}</div>
              <div className="font-semibold text-slate-900">{toDDMMYYYY(invoice.invoiceDate)}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">{t('Supplier')}</div>
              <div className="font-semibold text-slate-900">{supplier?.name ?? invoice.supplierId}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">{t('Branch')}</div>
              <div className="font-semibold text-slate-900">{branch?.branch_name ?? '-'}</div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500">{t('Quantity Mode')}</div>
              <div className="font-semibold text-slate-900">{invoice.mode === 'lessing' ? 'Lessing' : 'Tonnage'}</div>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-100">
            <table className="min-w-full text-left text-[11px]">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">{t('Item')}</th>
                  <th className="px-3 py-2">{t('Qty')}</th>
                  <th className="px-3 py-2">{t('Discount')}</th>
                  <th className="px-3 py-2">{t('Actual Qty')}</th>
                  <th className="px-3 py-2">{t('Purchase Cost')}</th>
                  <th className="px-3 py-2 text-right">{t('Purchase Amount')}</th>
                  <th className="px-3 py-2 text-right">{t('Pieces')}</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((l, i) => {
                  const item = items.find((it) => it.id === l.itemId) ?? mockItems.find((it) => it.id === l.itemId)
                  return (
                    <tr key={l.id ?? i} className="border-t border-slate-100">
                      <td className="px-3 py-1.5 font-medium text-slate-800">{item?.name ?? l.itemId}</td>
                      <td className="px-3 py-1.5">{l.quantityTons}</td>
                      <td className="px-3 py-1.5">{l.discount ?? 0}</td>
                      <td className="px-3 py-1.5">{Math.round(Number(l.actualQuantity ?? 0))}</td>
                      <td className="px-3 py-1.5">{Number(l.purchaseCost ?? 0).toFixed(2)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">{formatAmount(Number(l.purchaseAmount ?? 0))}</td>
                      <td className="px-3 py-1.5 text-right">{Number(l.pieces ?? 0)}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t bg-slate-50">
                  <td className="px-3 py-2 font-semibold text-slate-700" colSpan={5}>
                    {t('Lines Total')}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-700">{formatAmount(linesTotal)}</td>
                  <td className="px-3 py-2" />
                </tr>
                {charges > 0 && (
                  <tr className="border-t bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-slate-700" colSpan={5}>
                      {t('Additional Charges')}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-700">{charges.toFixed(2)}</td>
                    <td className="px-3 py-2" />
                  </tr>
                )}
                <tr className="border-t bg-slate-100">
                  <td className="px-3 py-2 font-bold text-slate-800" colSpan={5}>
                    {t('Grand Total')}
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-slate-800">{Number(invoice.grandTotal ?? 0).toFixed(2)}</td>
                  <td className="px-3 py-2" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-full bg-[#E0E7D9] px-4 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
            {t('Close')}
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="rounded-full bg-[#1E40AF] px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#12337a]"
          >
            {t('Print')}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * @component PurchaseInvoicePage
 * @description Purchase invoice list and entry page with View / Edit / Print / Delete and org-wise persistence.
 */
const PurchaseInvoicePage: React.FC = () => {
  const { t } = useTranslation()
  const { selectedOrganizationId } = useAuthStore()
  const { can } = usePermissions()
  const canCreate = can('purchase-invoice', 'create')
  const canEdit = can('purchase-invoice', 'edit')
  const canApprove = can('purchase-invoice', 'approve')
  const canPrint = can('purchase-invoice', 'print')
  const canDelete = can('purchase-invoice', 'delete')
  const [records, setRecords] = useState<PurchaseInvoice[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<PurchaseInvoice | null>(null)
  const [postingInvoiceId, setPostingInvoiceId] = useState<string | null>(null)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [voucherLoading, setVoucherLoading] = useState(false)
  const [voucher, setVoucher] = useState<PurchaseInvoiceVoucher | null>(null)
  const [viewing, setViewing] = useState<PurchaseInvoice | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<PurchaseInvoice | null>(null)
  const [columnChooserOpen, setColumnChooserOpen] = useState(false)
  const [visibleColumnKeys, setVisibleColumnKeys] = useState(['invoiceNo', 'invoiceDate', 'supplierId', 'branchId', 'grandTotal', 'supplierPaymentReceiptStatus'])
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderDTO[]>([])

  // Org-scoped master data + organizations for invoice number generation.
  const [suppliers, setSuppliers] = useState<SupplierResponse[]>([])
  const [items, setItems] = useState<ItemResponse[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [organizations, setOrganizations] = useState<OrganizationSummary[]>([])

  const loadSuppliers = async () => {
    try {
      setSuppliers(await getSuppliers())
    } catch {
      setSuppliers([])
    }
  }

  const loadItems = async () => {
    try {
      setItems(await getItems())
    } catch {
      setItems([])
    }
  }

  const loadBranches = async () => {
    try {
      setBranches(await getBranches())
    } catch {
      setBranches([])
    }
  }

  const loadOrganizations = async () => {
    try {
      setOrganizations(await getOrganizations())
    } catch {
      try {
        const org = await getCurrentOrganization(selectedOrganizationId)
        setOrganizations([
          { id: org.id, organization_code: org.organization_code, organization_name: org.organization_name },
        ])
      } catch {
        setOrganizations([])
      }
    }
  }

  /**
   * @description Load purchase invoices from the backend (org-scoped via x-organization-id header).
   */
  const loadRecords = async () => {
    try {
      setLoading(true)
      setRecords((await getPurchaseInvoices()) as unknown as PurchaseInvoice[])
    } catch {
      setRecords([])
    } finally {
      setLoading(false)
    }
  }

  const loadPurchaseOrders = async () => {
    try {
      setPurchaseOrders(await getPurchaseOrders())
    } catch {
      setPurchaseOrders([])
    }
  }

  useEffect(() => {
    loadSuppliers()
    loadItems()
    loadBranches()
    loadOrganizations()
    loadRecords()
    loadPurchaseOrders()

    const unsubscribe = onScopeChange(() => {
      loadSuppliers()
      loadItems()
      loadBranches()
      loadOrganizations()
      loadRecords()
      loadPurchaseOrders()
    })

    return () => unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const currentOrg = organizations.find((o) => o.id === selectedOrganizationId) ?? null

  /**
   * @description Generate an organization-wise invoice number.
  * Format: `<FirstLetterOfOrgName>PI-<NN>` e.g. "Maiprosoft" -> MPI-01.
   */
  const generatePINumber = (): string => {
    const orgName = currentOrg?.organization_name ?? ''
    const firstLetter = orgName.match(/[A-Za-z]/)?.[0]
    const prefix = firstLetter ? `${firstLetter.toUpperCase()}PI` : 'PI'
    const nextNumber = records
      .filter((record) => record.organizationId === selectedOrganizationId && record.invoiceNo.startsWith(`${prefix}-`))
      .map((record) => Number(record.invoiceNo.slice(prefix.length + 1)))
      .filter((number) => Number.isFinite(number))
      .reduce((max, number) => Math.max(max, number), 0) + 1
    return `${prefix}-${String(nextNumber).padStart(2, '0')}`
  }

  const resolveSupplierName = (id: string): string =>
    suppliers.find((s) => s.id === id)?.name ?? ''

  const resolveBranchName = (id: string): string =>
    branches.find((b) => b.id === id)?.branch_name ?? mockBranches.find((b) => b.id === id)?.branch_name ?? ''

  // Organization-wise: only show the selected organization's invoices.
  const orgScopedRecords = useMemo(() => {
    if (!selectedOrganizationId) return records
    return records.filter((inv) => inv.organizationId === selectedOrganizationId)
  }, [records, selectedOrganizationId])

  const filtered = useMemo(
    () =>
      orgScopedRecords.filter((inv) => {
        const q = search.toLowerCase()
        const supplier = resolveSupplierName(inv.supplierId)
        const branch = resolveBranchName(inv.branchId)
        return !q || inv.invoiceNo.toLowerCase().includes(q) || supplier.toLowerCase().includes(q) || branch.toLowerCase().includes(q)
      }),
    [orgScopedRecords, search, suppliers, branches]
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [search, selectedOrganizationId])

  const totalPages = Math.ceil(filtered.length / PURCHASE_INVOICE_PAGE_SIZE)
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1))
  const paginatedRecords = filtered.slice(
    (safeCurrentPage - 1) * PURCHASE_INVOICE_PAGE_SIZE,
    safeCurrentPage * PURCHASE_INVOICE_PAGE_SIZE,
  )

  const openAdd = () => {
    setEditing(null)
    setModalOpen(true)
  }

  const openEdit = (row: PurchaseInvoice) => {
    setEditing(row)
    setModalOpen(true)
  }

  /**
   * @description Save (create/update) a purchase invoice to the backend, org-scoped.
   */
  const handleSave = async (invoice: PurchaseInvoice) => {
    try {
      const payload = {
        invoiceNo: invoice.invoiceNo,
        organizationId: invoice.organizationId ?? null,
        supplierId: invoice.supplierId,
        branchId: invoice.branchId ?? '',
        invoiceDate: invoice.invoiceDate,
        mode: invoice.mode ?? 'tonage',
        loadingCost: invoice.loadingCost ?? 0,
        applyLoadingCostInventory: invoice.applyLoadingCostInventory ?? false,
        marketCess: invoice.marketCess ?? 0,
        applyMarketCessInventory: invoice.applyMarketCessInventory ?? false,
        bagsAndSticks: invoice.bagsAndSticks ?? 0,
        applyBagsAndSticksInventory: invoice.applyBagsAndSticksInventory ?? false,
        freight: invoice.freight ?? 0,
        applyFreightInventory: invoice.applyFreightInventory ?? false,
        purchaseOrderId: invoice.purchaseOrderId ?? null,
        grandTotal: invoice.grandTotal,
        outstandingAmount: invoice.outstandingAmount ?? invoice.grandTotal,
        status: invoice.status ?? 'Draft',
        supplierPaymentReceiptStatus: invoice.supplierPaymentReceiptStatus ?? false,
        lines: invoice.lines.map((l) => ({
          id: l.id,
          itemId: l.itemId,
          quantityTons: l.quantityTons,
          discount: l.discount,
          piecesPercentage: l.piecesPercentage ?? 0,
          pieces: l.pieces ?? 0,
          baseCost: calculateBaseCost(Number(l.purchaseAmount ?? 0), Number(l.pieces ?? 0)),
          actualQuantity: l.actualQuantity ?? 0,
          purchaseCost: l.purchaseCost,
          purchaseAmount: l.purchaseAmount,
        })),
      }
      if (invoice.id && records.some((x) => x.id === invoice.id)) {
        await updatePurchaseInvoice(invoice.id, payload)
      } else {
        await createPurchaseInvoice({ ...payload, id: invoice.id })
      }
      await loadRecords()
      await loadPurchaseOrders()
      toast.success(t('Purchase invoice saved.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Failed to save purchase invoice.'))
    }
  }

  const handleApprove = async (invoice: PurchaseInvoice) => {
    try {
      await updatePurchaseInvoice(invoice.id, { status: 'Approved' })
      setEditing((current) => (current?.id === invoice.id ? { ...current, status: 'Approved' } : current))
      await loadRecords()
      toast.success(t('Purchase invoice approved.'))
    } catch {
      toast.error(t('Failed to approve purchase invoice.'))
    }
  }

  const handleOpenVoucher = async (invoice: PurchaseInvoice) => {
    if (voucherLoading || postingInvoiceId) return
    setVoucherModalOpen(true)
    setVoucherLoading(true)
    setVoucher(null)
    try {
      setVoucher(await getPurchaseInvoiceVoucher(invoice.id))
    } catch (error) {
      setVoucherModalOpen(false)
      toast.error(error instanceof Error ? error.message : t('Failed to load purchase invoice voucher.'))
    } finally {
      setVoucherLoading(false)
    }
  }

  const handlePostVoucher = async () => {
    if (!voucher?.canPost || postingInvoiceId) return
    setPostingInvoiceId(voucher.invoiceId)
    try {
      const postedVoucher = await postPurchaseInvoice(voucher.invoiceId)
      setVoucher(postedVoucher)
      setEditing((current) => (current?.id === voucher.invoiceId ? { ...current, status: 'Posted' } : current))
      await loadRecords()
      toast.success(t('Purchase invoice posted.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Failed to post purchase invoice.'))
    } finally {
      setPostingInvoiceId(null)
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      await deletePurchaseInvoice(confirmDelete.id)
      setConfirmDelete(null)
      await loadRecords()
      toast.success(t('Purchase invoice deleted.'))
    } catch {
      toast.error(t('Failed to delete purchase invoice.'))
    }
  }

  /**
   * @description Print a purchase invoice in a new window (printable document).
   */
  const printPurchaseInvoice = (row: PurchaseInvoice) => {
    const win = window.open('', '_blank', 'width=900,height=700')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const lineRows = row.lines
      .map((l, i) => {
        const item = items.find((it) => it.id === l.itemId) ?? mockItems.find((it) => it.id === l.itemId)
        return `<tr>
          <td style="text-align:center">${i + 1}</td>
          <td>${item?.name ?? l.itemId}</td>
          <td class="right">${l.quantityTons}</td>
          <td class="right">${l.discount ?? 0}</td>
          <td class="right">${Math.round(Number(l.actualQuantity ?? 0))}</td>
          <td class="right">${Number(l.purchaseCost ?? 0).toFixed(2)}</td>
          <td class="right">${formatAmount(Number(l.purchaseAmount ?? 0))}</td>
          <td class="right">${Number(l.pieces ?? 0)}</td>
        </tr>`
      })
      .join('')
    const linesTotal = row.lines.reduce((s, l) => s + Number(l.purchaseAmount ?? 0), 0)
    const charges =
      (Number(row.loadingCost) || 0) + (Number(row.marketCess) || 0) + (Number(row.bagsAndSticks) || 0) + (Number(row.freight) || 0)
    const supplierObj = suppliers.find((s) => s.id === row.supplierId)
    const supplierAddress = supplierObj 
      ? `${supplierObj.name}${supplierObj.address ? ', ' + supplierObj.address : ''}${supplierObj.state ? ', ' + supplierObj.state : ''}`
      : ''
    const branch = resolveBranchName(row.branchId)

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Purchase Invoice ${row.invoiceNo}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 32px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .muted { color: #555; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; }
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
      <h1>Purchase Invoice</h1>
      <div class="muted">Invoice No: ${row.invoiceNo}</div>
      <div class="muted">Date: ${toDDMMYYYY(row.invoiceDate)}</div>
    </div>
    <div class="muted" style="text-align:right">
      <div>Supplier: <b>${supplierAddress}</b></div>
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
        <th class="right">Purchase Cost</th>
        <th class="right">Purchase Amount</th>
        <th class="right">Pieces</th>
      </tr>
    </thead>
    <tbody>${lineRows}</tbody>
    <tfoot>
      <tr>
        <td colspan="6" class="right">Lines Total</td>
        <td class="right total">${formatAmount(linesTotal)}</td>
        <td></td>
      </tr>
      ${
        charges > 0
          ? `<tr>
        <td colspan="6" class="right">{t('Additional Charges')}</td>
        <td class="right">${charges.toFixed(2)}</td>
        <td></td>
      </tr>`
          : ''
      }
      <tr>
        <td colspan="6" class="right">Grand Total</td>
        <td class="right total">${formatAmount(Number(row.grandTotal ?? 0))}</td>
        <td></td>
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

  const columns: ColumnDef<PurchaseInvoice>[] = [
    { key: 'invoiceNo', label: t('Invoice No'), width: 'w-[180px]' },
    {
      key: 'invoiceDate',
      label: t('Invoice Date'),
      render: (row) => toDDMMYYYY(row.invoiceDate),
      width: 'w-[120px]',
    },
    {
      key: 'supplierId',
      label: t('Supplier'),
      render: (row) => resolveSupplierName(row.supplierId),
      width: 'w-[220px]',
    },
    {
      key: 'branchId',
      label: t('Branch'),
      render: (row) => resolveBranchName(row.branchId),
      width: 'w-[160px]',
    },
    {
      key: 'grandTotal',
      label: t('Grand Total'),
      render: (row) => formatCurrency(row.grandTotal),
      width: 'w-[140px]',
    },
    {
      key: 'supplierPaymentReceiptStatus',
      label: t('Payment Receipt'),
      render: (row) => row.supplierPaymentReceiptStatus ? 'Received' : 'Pending',
      width: 'w-[140px]',
    },
    {
      key: 'actions',
      label: t('Actions'),
      width: 'w-[200px]',
      render: (row) => (
        <div className="flex justify-end">
          <RowActions
            row={row as any}
            onView={(r: any) => setViewing(r)}
            onEdit={canEdit || (row.status === 'Approved' && canApprove) ? (r: any) => openEdit(r) : undefined}
            onPrint={canPrint ? (r: any) => printPurchaseInvoice(r) : undefined}
            onDelete={row.status === 'Approved' || row.status === 'Posted' || !canDelete ? undefined : (r: any) => setConfirmDelete(r)}
            onApprove={row.status === 'Approved' || row.status === 'Posted' || !canApprove ? undefined : (r: any) => { void handleApprove(r) }}
          />
        </div>
      ),
    },
  ]

  const visibleColumns = columns.filter((column) => String(column.key) === 'actions' || visibleColumnKeys.includes(String(column.key)))

  const getInvoiceListRows = () => filtered.map((row) => ({
    invoiceNo: row.invoiceNo,
    invoiceDate: toDDMMYYYY(row.invoiceDate),
    supplier: resolveSupplierName(row.supplierId),
    branch: resolveBranchName(row.branchId),
    grandTotal: formatCurrency(row.grandTotal),
    paymentReceipt: row.supplierPaymentReceiptStatus ? 'Received' : 'Pending',
  }))

  const exportPurchaseInvoicesToExcel = () => {
    const rows = getInvoiceListRows()
    const tableRows = rows.map((row) => `<tr><td>${escapeHtml(row.invoiceNo)}</td><td>${escapeHtml(row.invoiceDate)}</td><td>${escapeHtml(row.supplier)}</td><td>${escapeHtml(row.branch)}</td><td>${escapeHtml(row.grandTotal)}</td><td>${escapeHtml(row.paymentReceipt)}</td></tr>`).join('')
    const workbook = `<html><head><meta charset="UTF-8"></head><body><table border="1"><thead><tr><th>Invoice No</th><th>Invoice Date</th><th>Supplier</th><th>Branch</th><th>Grand Total</th><th>Payment Receipt</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`
    const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.ms-excel' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'purchase-invoices.xls'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(t('Purchase invoices exported to Excel.'))
  }

  const printPurchaseInvoiceList = (asPdf = false) => {
    const rows = getInvoiceListRows()
    if (!rows.length) {
      toast.info(t('No purchase invoices to print.'))
      return
    }
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const tableRows = rows.map((row) => `<tr><td>${escapeHtml(row.invoiceNo)}</td><td>${escapeHtml(row.invoiceDate)}</td><td>${escapeHtml(row.supplier)}</td><td>${escapeHtml(row.branch)}</td><td class="right">${escapeHtml(row.grandTotal)}</td><td>${escapeHtml(row.paymentReceipt)}</td></tr>`).join('')
    win.document.write(`<!DOCTYPE html><html><head><title>${asPdf ? 'Purchase Invoices PDF' : 'Purchase Invoices'}</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#172033}h1{font-size:20px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#e2e8f0}.right{text-align:right}</style></head><body><h1>Purchase Invoices</h1><p>Generated on ${escapeHtml(toDDMMYYYY(new Date().toISOString().slice(0, 10)))}</p><table><thead><tr><th>Invoice No</th><th>Invoice Date</th><th>Supplier</th><th>Branch</th><th class="right">Grand Total</th><th>Payment Receipt</th></tr></thead><tbody>${tableRows}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
    toast.success(asPdf ? t('Purchase invoice PDF is ready to save.') : t('Purchase invoices sent to print.'))
  }

  return (
    <div>
      <PageHeader title={t('Purchase Invoice')} breadcrumb={[t('Transactions'), t('Purchase Invoice')]} />
      <Toolbar
        onAddNew={canCreate ? openAdd : undefined}
        onExportExcel={canPrint ? exportPurchaseInvoicesToExcel : undefined}
        onExportPdf={canPrint ? () => printPurchaseInvoiceList(true) : undefined}
        onPrint={canPrint ? () => printPurchaseInvoiceList(false) : undefined}
        onRefresh={() => { void loadRecords(); toast.success(t('Purchase invoice list refreshed.')) }}
        onColumnChooser={() => setColumnChooserOpen((open) => !open)}
      />
      {columnChooserOpen ? (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-medium text-slate-700">{t('Show columns:')}</span>
          {columns.filter((column) => String(column.key) !== 'actions').map((column) => {
            const key = String(column.key)
            return <label key={key} className="inline-flex items-center gap-1.5 text-slate-600"><input type="checkbox" checked={visibleColumnKeys.includes(key)} disabled={visibleColumnKeys.length === 1 && visibleColumnKeys.includes(key)} onChange={() => setVisibleColumnKeys((keys) => keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key])} />{column.label}</label>
          })}
        </div>
      ) : null}
      <SearchFilterPanel onSearchChange={setSearch} searchPlaceholder={t('Search by invoice no, supplier, branch...')} />
      <DataGrid<PurchaseInvoice> data={paginatedRecords} columns={visibleColumns} getRowId={(row) => row.id} loading={loading} />
      <PaginationControls currentPage={safeCurrentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

      <PurchaseInvoiceModal
        open={modalOpen}
        existing={editing}
        suppliers={suppliers}
        items={items}
        branches={branches}
        purchaseOrders={purchaseOrders}
        generatePINumber={generatePINumber}
        onApprove={handleApprove}
        onOpenVoucher={handleOpenVoucher}
        canSave={editing ? canEdit : canCreate}
        canApprove={canApprove}
        canPost={canApprove}
        isPosting={postingInvoiceId === editing?.id}
        isVoucherLoading={voucherLoading}
        onClose={() => {
          setModalOpen(false)
          setEditing(null)
        }}
        onSave={handleSave}
      />

      <PurchaseInvoiceVoucherModal
        open={voucherModalOpen}
        loading={voucherLoading}
        voucher={voucher}
        posting={postingInvoiceId !== null}
        onClose={() => {
          setVoucherModalOpen(false)
          setVoucher(null)
        }}
        onPost={handlePostVoucher}
      />

      <ViewPurchaseInvoiceModal
        open={!!viewing}
        invoice={viewing}
        suppliers={suppliers}
        items={items}
        branches={branches}
        onClose={() => setViewing(null)}
        onPrint={canPrint ? () => viewing && printPurchaseInvoice(viewing) : () => undefined}
      />

      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete purchase invoice?')}
        description={confirmDelete ? `Are you sure you want to delete ${confirmDelete.invoiceNo}? This cannot be undone.` : ''}
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default PurchaseInvoicePage
