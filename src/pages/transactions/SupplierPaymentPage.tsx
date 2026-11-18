/**
 * @file SupplierPaymentPage.tsx
 * @description Supplier payment entry and listing with optional purchase invoice selection,
 *              showing invoice total & outstanding and supporting partial payments.
 */

import type React from 'react'
import { useTranslation } from 'react-i18next'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { SupplierPayment } from '../../mock/db'
import { PageHeader } from '../../components/common/PageHeader'
import { Toolbar } from '../../components/common/Toolbar'
import { SearchFilterPanel } from '../../components/common/SearchFilterPanel'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import PaginationControls from '../../components/common/PaginationControls'
import { formatCurrency, formatDate } from '../../utils/format'
import { getSuppliers, type SupplierResponse } from '../../services/supplierservices/supplier.service'
import { getPurchaseInvoices, updatePurchaseInvoice, type PurchaseInvoiceDTO } from '../../services/purchaseinvoiceservices/purchaseInvoice.service'
import {
  approveSupplierPayment,
  createSupplierPayment,
  deleteSupplierPayment,
  getSupplierCumulativeSummary,
  getNextSupplierPaymentNo,
  getSupplierPayments,
  updateSupplierPayment,
  type SupplierCumulativeSummary,
} from '../../services/supplierpaymentservices/supplierPayment.service'
import { useAuthStore } from '../../store/authStore'
import { usePermissions } from '../../hooks/usePermissions'

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function toDisplayDate(value?: string | null): string {
  if (!value) return ''
  const displayMatch = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(value)
  if (displayMatch) return `${displayMatch[1]}-${displayMatch[2]}-${displayMatch[3]}`
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value
}

function toApiDate(value?: string | null): string {
  const match = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(value ?? '')
  return match ? `${match[3]}-${match[2]}-${match[1]}` : value ?? ''
}

function toInvoiceSortTime(value?: string | null): number {
  const match = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(value ?? '')
  if (match) return new Date(`${match[3]}-${match[2]}-${match[1]}`).getTime()
  const time = new Date(value ?? '').getTime()
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time
}

function formatDateInputText(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`
}

function formatAmountInputText(value: string | number): string {
  const digits = String(value ?? '').replace(/[^\d]/g, '')
  if (!digits) return ''
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(digits))}/-`
}

function toNumericAmount(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(String(value ?? '').replace(/[^\d.-]/g, ''))
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0
}

function toCents(value: unknown): number {
  return Math.round(toNumericAmount(value) * 100)
}

function fromCents(value: number): number {
  return Math.max(0, value) / 100
}

function formatRoundedCurrency(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(toNumericAmount(value)))
}

const SUPPLIER_PAYMENT_PAGE_SIZE = 10

/**
 * @description Supplier payment form values.
 */
interface SupplierPaymentFormValues {
  paymentNumber: string
  supplierId: string
  invoiceMode: 'Invoice by Invoice' | 'Cumulative' | 'Advance'
  date: string
  paymentMode: 'Cash' | 'Bank' | 'UPI'
  amount: number
  remarks: string
  purchaseInvoiceId?: string
  attachments?: File[]
}

interface SupplierPaymentAttachment {
  name: string
  data: string
  type: string
}

/**
 * @component SupplierPaymentPage
 * @description Supplier payment page component that lets users optionally select a purchase invoice,
 *              shows invoice total and outstanding, and allows partial payments. Remarks capture payment info.
 */
const SupplierPaymentPage: React.FC = () => {
  const { t } = useTranslation()
  const { selectedOrganizationId } = useAuthStore()
  const { can } = usePermissions()
  const canCreate = can('supplier-payment', 'create')
  const canEdit = can('supplier-payment', 'edit')
  const canApprove = can('supplier-payment', 'approve')
  const canPrint = can('supplier-payment', 'print')
  const canDelete = can('supplier-payment', 'delete')
  const [records, setRecords] = useState<SupplierPayment[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SupplierPayment | null>(null)
  const [viewing, setViewing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<SupplierPayment | null>(null)
  const [supplierOptions, setSupplierOptions] = useState<SupplierResponse[]>([])
  const [purchaseInvoiceOptions, setPurchaseInvoiceOptions] = useState<PurchaseInvoiceDTO[]>([])
  const [cumulativeSupplierSummary, setCumulativeSupplierSummary] = useState<SupplierCumulativeSummary | null>(null)
  const [attachments, setAttachments] = useState<SupplierPaymentAttachment[]>([])
  const attachmentInputRef = useRef<HTMLInputElement | null>(null)
  const dateInputRef = useRef<HTMLInputElement | null>(null)
  const [columnChooserOpen, setColumnChooserOpen] = useState(false)
  const [visibleColumnKeys, setVisibleColumnKeys] = useState(['paymentNumber', 'date', 'supplierId', 'invoiceMode', 'paymentMode', 'amount'])

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    control,
    formState: { errors },
  } = useForm<SupplierPaymentFormValues>()

  // Watch fields for reactive UI
  const watchedSupplierId = watch('supplierId')
  const watchedInvoiceId = watch('purchaseInvoiceId')
  const watchedInvoiceMode = watch('invoiceMode')
  const watchedAmount = Number(watch('amount') ?? 0)

  const loadSupplierPayments = useCallback(async () => {
    try {
      setLoading(true)
      const [supplierResult, invoiceResult, paymentResult] = await Promise.allSettled([getSuppliers(), getPurchaseInvoices(), getSupplierPayments()])
      if (supplierResult.status === 'rejected') {
        throw supplierResult.reason
      }
      const suppliers = supplierResult.value
      const supplierIds = new Set(suppliers.map((supplier) => supplier.id))
      const invoices = invoiceResult.status === 'fulfilled' ? invoiceResult.value : []
      let serverPayments = paymentResult.status === 'fulfilled' ? paymentResult.value : []
      if (invoiceResult.status === 'rejected') {
        console.error(invoiceResult.reason)
        toast.error(t('Unable to load purchase invoices. Supplier payments are still available.'))
      }
      if (paymentResult.status === 'fulfilled' && serverPayments.length === 0) {
        const legacyKeys = [
          `cocoper_supplier_payments_${selectedOrganizationId ?? 'all'}`,
          'cocoper_supplier_payments_all',
        ]
        const legacyPayments = legacyKeys
          .flatMap((key) => {
            try {
              const value = localStorage.getItem(key)
              return value ? JSON.parse(value) as SupplierPayment[] : []
            } catch {
              return []
            }
          })
          .filter((payment, index, payments) => payments.findIndex((item) => item.id === payment.id) === index)
          .filter((payment) => supplierIds.has(payment.supplierId) && toNumericAmount(payment.amount) > 0)

        const importedPayments = await Promise.all(legacyPayments.map(async (payment) => {
          try {
            return await createSupplierPayment({
              id: payment.id,
              paymentNumber: payment.paymentNumber,
              supplierId: payment.supplierId,
              supplierName: suppliers.find((supplier) => supplier.id === payment.supplierId)?.name ?? null,
              invoiceMode: payment.invoiceMode ?? 'Invoice by Invoice',
              date: toApiDate(payment.date),
              paymentMode: payment.paymentMode,
              amount: toNumericAmount(payment.amount),
              purchaseInvoiceId: payment.purchaseInvoiceId ?? null,
              remarks: payment.remarks ?? null,
            })
          } catch {
            return null
          }
        }))
        serverPayments = importedPayments.filter((payment) => payment !== null)
      }
      const payments = paymentResult.status === 'fulfilled' ? serverPayments : []
      const scopedPayments = payments
        .filter((payment) => supplierIds.has(payment.supplierId))
        .map((payment) => ({ ...payment, amount: toNumericAmount(payment.amount), organizationId: selectedOrganizationId })) as SupplierPayment[]
      setRecords(scopedPayments)
      setSupplierOptions(suppliers)
      setPurchaseInvoiceOptions(invoices)
      if (paymentResult.status === 'rejected') {
        console.error(paymentResult.reason)
        toast.error(t('Unable to load saved supplier payments.'))
      }
    } catch (error) {
      console.error(error)
      toast.error(t('Unable to load suppliers from Supplier Master.'))
    } finally {
      setLoading(false)
    }
  }, [selectedOrganizationId])

  useEffect(() => {
    void loadSupplierPayments()
  }, [loadSupplierPayments])

  /**
   * @description Filter list by search query.
   */
  const filtered = useMemo(
    () =>
      records.filter((p) => {
        const q = search.toLowerCase()
        const supplier = supplierOptions.find((s) => s.id === p.supplierId)
        const matchesSearch =
          !q ||
          p.paymentNumber.toLowerCase().includes(q) ||
          supplier?.name.toLowerCase().includes(q)
        return matchesSearch
      }),
    [records, search, supplierOptions]
  )

  useEffect(() => {
    setCurrentPage(1)
  }, [search, selectedOrganizationId])

  const totalPages = Math.ceil(filtered.length / SUPPLIER_PAYMENT_PAGE_SIZE)
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1))
  const paginatedRecords = filtered.slice(
    (safeCurrentPage - 1) * SUPPLIER_PAYMENT_PAGE_SIZE,
    safeCurrentPage * SUPPLIER_PAYMENT_PAGE_SIZE,
  )

  const columns: ColumnDef<SupplierPayment>[] = [
    { key: 'paymentNumber', label: t('Payment No') },
    {
      key: 'date',
      label: t('Date'),
      render: (row) => formatDate(row.date),
    },
    {
      key: 'supplierId',
      label: t('Supplier'),
      render: (row) => supplierOptions.find((s) => s.id === row.supplierId)?.name ?? '',
    },
    { key: 'invoiceMode', label: t('Invoice Mode'), render: (row) => row.invoiceMode ?? 'Invoice by Invoice' },
    { key: 'paymentMode', label: t('Mode') },
    {
      key: 'amount',
      label: t('Amount'),
      render: (row) => formatCurrency(toNumericAmount(row.amount)),
    },
  ]

  const visibleColumns = columns.filter((column) => visibleColumnKeys.includes(String(column.key)))

  const getExportValue = (row: SupplierPayment, key: string): string => {
    if (key === 'date') return formatDate(row.date)
    if (key === 'supplierId') return supplierOptions.find((supplier) => supplier.id === row.supplierId)?.name ?? ''
    if (key === 'invoiceMode') return row.invoiceMode ?? 'Invoice by Invoice'
    if (key === 'amount') return formatCurrency(toNumericAmount(row.amount))
    return String(row[key as keyof SupplierPayment] ?? '')
  }

  const exportSupplierPaymentsToExcel = () => {
    const headers = visibleColumns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const rows = filtered.map((row) => `<tr>${visibleColumns.map((column) => `<td>${escapeHtml(getExportValue(row, String(column.key)))}</td>`).join('')}</tr>`).join('')
    const url = URL.createObjectURL(new Blob([`<html><body><table border="1"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></body></html>`], { type: 'application/vnd.ms-excel' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'supplier-payments.xls'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(t('Supplier payments exported to Excel.'))
  }

  const printSupplierPayments = () => {
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const headers = visibleColumns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const rows = filtered.map((row) => `<tr>${visibleColumns.map((column) => `<td>${escapeHtml(getExportValue(row, String(column.key)))}</td>`).join('')}</tr>`).join('')
    win.document.write(`<html><head><title>Supplier Payments</title><style>body{font-family:Arial,sans-serif;margin:24px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left}th{background:#e2e8f0}</style></head><body><h1>Supplier Payments</h1><table><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  /**
   * @function openAdd
   * @description Prepare form for a new payment.
   */
  const openAdd = async () => {
    setEditing(null)
    setViewing(false)
    setAttachments([])
    const nextPaymentNumber = await getNextSupplierPaymentNo().catch(() => {
      const next = records.reduce((highest, payment) => {
        const match = /^SP-(\d+)$/i.exec(payment.paymentNumber.trim())
        return Math.max(highest, match ? Number(match[1]) : 0)
      }, 0) + 1
      return `SP-${String(next).padStart(2, '0')}`
    })
    reset({
      paymentNumber: nextPaymentNumber,
      supplierId: '',
      invoiceMode: 'Invoice by Invoice',
      date: toDisplayDate(new Date().toISOString().slice(0, 10)),
      paymentMode: 'Cash',
      amount: 0,
      remarks: '',
      purchaseInvoiceId: undefined,
      attachments: [],
    })
    setModalOpen(true)
  }

  /**
   * @function openEdit
   * @description Load existing payment into form for editing.
   */
  const openEdit = (row: SupplierPayment & { attachmentNames?: string | null; attachmentFiles?: string | null }, readOnly = false) => {
    setEditing(row)
    setViewing(readOnly || row.approved === true)
    let names: string[] = []
    let files: string[] = []
    try { names = row.attachmentNames ? JSON.parse(row.attachmentNames) : [] } catch { names = [] }
    try { files = row.attachmentFiles ? JSON.parse(row.attachmentFiles) : [] } catch { files = [] }
    setAttachments(files.map((data, index) => ({
      name: names[index] ?? `Attachment ${index + 1}`,
      data,
      type: data.startsWith('data:application/pdf') ? 'application/pdf' : 'image/*',
    })))
    reset({
      paymentNumber: row.paymentNumber,
      supplierId: row.supplierId,
      invoiceMode: row.invoiceMode ?? 'Invoice by Invoice',
      date: toDisplayDate(row.date),
      paymentMode: row.paymentMode,
      amount: toNumericAmount(row.amount),
      remarks: row.remarks ?? '',
      attachments: [],
      purchaseInvoiceId: (row as any).purchaseInvoiceId ?? undefined,
    })
    setModalOpen(true)
  }

  const openView = (row: SupplierPayment & { attachmentNames?: string | null; attachmentFiles?: string | null }) => {
    openEdit(row, true)
  }

  /**
   * @function onSubmit
  * @description Save a supplier payment through the backend API.
   */
  const onSubmit = async (values: SupplierPaymentFormValues) => {
    if (!values.supplierId || toNumericAmount(values.amount) <= 0) {
      toast.error(t('Supplier and amount greater than zero are required.'))
      return
    }
    const supplier = supplierOptions.find((item) => item.id === values.supplierId)
    const payload = {
      paymentNumber: values.paymentNumber,
      supplierId: values.supplierId,
      supplierName: supplier?.name ?? null,
      invoiceMode: values.invoiceMode,
      date: toApiDate(values.date),
      paymentMode: values.paymentMode,
      amount: toNumericAmount(values.amount),
      remarks: values.remarks || null,
      purchaseInvoiceId: values.invoiceMode === 'Invoice by Invoice' ? values.purchaseInvoiceId || null : null,
      attachmentNames: JSON.stringify(attachments.map((file) => file.name)),
      attachmentFiles: JSON.stringify(attachments.map((file) => file.data)),
    }

    try {
      const saved = editing
        ? await updateSupplierPayment(editing.id, payload)
        : await createSupplierPayment(payload)
      const nextRecords = editing
        ? records.map((payment) => payment.id === saved.id ? saved as SupplierPayment : payment)
        : [saved as SupplierPayment, ...records]
      setRecords(nextRecords)
      toast.success(editing ? t('Supplier payment updated.') : t('Supplier payment recorded.'))

    if (values.purchaseInvoiceId) {
      const invoice = purchaseInvoiceOptions.find((item) => item.id === values.purchaseInvoiceId)
      const paidAmount = nextRecords
        .filter((payment) => payment.purchaseInvoiceId === values.purchaseInvoiceId)
        .reduce((sum, payment) => sum + toNumericAmount(payment.amount), 0)
      const isFullyPaid = invoice ? paidAmount >= Number(invoice.grandTotal ?? 0) : false

      try {
        await updatePurchaseInvoice(values.purchaseInvoiceId, {
          supplierPaymentReceiptStatus: isFullyPaid,
        })
        setPurchaseInvoiceOptions((current) => current.map((item) => item.id === values.purchaseInvoiceId
          ? { ...item, supplierPaymentReceiptStatus: isFullyPaid }
          : item))
      } catch (error) {
        console.error(error)
        toast.error(t('Payment saved, but invoice receipt status could not be updated.'))
      }
    }
    setModalOpen(false)
    setEditing(null)
    setAttachments([])
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Unable to save supplier payment.'))
    }
  }

  /**
   * @function handleDelete
  * @description Delete a supplier payment through the backend API.
   */
  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      await deleteSupplierPayment(confirmDelete.id)
      setRecords(records.filter((p) => p.id !== confirmDelete.id))
      toast.success(t('Supplier payment deleted.'))
      setConfirmDelete(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Unable to delete supplier payment.'))
    }
  }

  const handleAttachmentSelection = async (fileList: FileList | null) => {
    if (!fileList) return
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.pdf']
    const selectedFiles = Array.from(fileList).filter((file) => {
      const lowerName = file.name.toLowerCase()
      return allowedExtensions.some((extension) => lowerName.endsWith(extension))
    })
    if (selectedFiles.length !== fileList.length) {
      toast.error(t('Attachments must be JPG, PNG, or PDF files.'))
    }
    const encodedFiles = await Promise.all(selectedFiles.map((file) => new Promise<SupplierPaymentAttachment>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve({ name: file.name, data: String(reader.result ?? ''), type: file.type })
      reader.onerror = () => reject(new Error(`Unable to read ${file.name}`))
      reader.readAsDataURL(file)
    })))
    setAttachments((current) => [...current, ...encodedFiles])
  }

  const handleApprove = async (row: SupplierPayment, makeReadOnlyOnSuccess = false) => {
    try {
      await approveSupplierPayment(row.id)
      const approvedPayment = { ...row, approved: true }
      setRecords((current) => current.map((payment) => payment.id === row.id ? approvedPayment : payment))
      if (makeReadOnlyOnSuccess) {
        setEditing(approvedPayment)
        setViewing(true)
      }
      toast.success(t('Supplier payment {{paymentNumber}} approved.', { paymentNumber: row.paymentNumber }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Unable to approve supplier payment.'))
    }
  }

  const printSupplierPayment = (row: SupplierPayment) => {
    const win = window.open('', '_blank', 'width=900,height=700')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }
    const supplier = supplierOptions.find((item) => item.id === row.supplierId)?.name ?? row.supplierId
    win.document.write(`<!DOCTYPE html><html><head><title>Supplier Payment ${escapeHtml(row.paymentNumber)}</title><style>body{font-family:Arial,sans-serif;margin:32px;color:#172033}h1{font-size:24px}.card{border:1px solid #dbe2ea;border-radius:12px;padding:16px;margin-top:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #dfe7f0;padding:9px;text-align:left;font-size:12px}th{background:#f8fafc}.right{text-align:right;font-size:16px;font-weight:700}</style></head><body><h1>Supplier Payment</h1><div class="card"><table><tbody><tr><th>Payment No</th><td>${escapeHtml(row.paymentNumber)}</td></tr><tr><th>Date</th><td>${escapeHtml(formatDate(row.date))}</td></tr><tr><th>Supplier</th><td>${escapeHtml(supplier)}</td></tr><tr><th>Invoice Mode</th><td>${escapeHtml(row.invoiceMode ?? 'Invoice by Invoice')}</td></tr><tr><th>Payment Mode</th><td>${escapeHtml(row.paymentMode)}</td></tr><tr><th>Amount</th><td class="right">${escapeHtml(formatCurrency(toNumericAmount(row.amount)))}</td></tr><tr><th>Remarks</th><td>${escapeHtml(row.remarks ?? '-')}</td></tr></tbody></table></div></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  /**
   * @description Approved invoices for the currently selected supplier.
   */
  const approvedInvoicesForSupplier = useMemo<PurchaseInvoiceDTO[]>(
    () => (watchedSupplierId
      ? purchaseInvoiceOptions.filter((inv) => inv.supplierId === watchedSupplierId && inv.status === 'Approved')
      : []),
    [purchaseInvoiceOptions, watchedSupplierId]
  )

  const paymentsForBalance = useMemo(
    () => editing && !viewing
      ? records.filter((payment) => payment.id !== editing.id)
      : records,
    [editing, records, viewing]
  )

  const supplierInvoiceBalances = useMemo(() => {
    if (!watchedSupplierId) return []

    const invoices = [...approvedInvoicesForSupplier].sort((a, b) => {
      return toInvoiceSortTime(a.invoiceDate) - toInvoiceSortTime(b.invoiceDate) || String(a.id).localeCompare(String(b.id))
    })
    const invoiceIds = new Set(invoices.map((invoice) => invoice.id))
    const paidByInvoice = new Map<string, number>()
    let cumulativePaid = 0

    paymentsForBalance
      .filter((payment) => payment.supplierId === watchedSupplierId)
      .forEach((payment) => {
        const amount = toCents(payment.amount)
        const purchaseInvoiceId = (payment as SupplierPayment & { purchaseInvoiceId?: string }).purchaseInvoiceId
        if (purchaseInvoiceId && invoiceIds.has(purchaseInvoiceId)) {
          paidByInvoice.set(purchaseInvoiceId, (paidByInvoice.get(purchaseInvoiceId) ?? 0) + amount)
        } else if (payment.invoiceMode === 'Cumulative') {
          cumulativePaid += amount
        }
      })

    return invoices.map((invoice) => {
      const total = toCents(invoice.grandTotal)
      const directPaid = paidByInvoice.get(invoice.id) ?? 0
      const cumulativeApplied = Math.min(cumulativePaid, Math.max(0, total - directPaid))
      cumulativePaid = Math.max(0, cumulativePaid - cumulativeApplied)
      const paid = Math.min(total, directPaid + cumulativeApplied)
      const outstanding = Math.max(0, total - paid)
      return { invoice, total: fromCents(total), paid: fromCents(paid), outstanding: fromCents(outstanding) }
    })
  }, [approvedInvoicesForSupplier, paymentsForBalance, watchedSupplierId])

  /**
   * @description Show approved invoices that still have an outstanding balance.
   */
  const invoicesForSupplier = useMemo<PurchaseInvoiceDTO[]>(() => {
    const outstandingByInvoiceId = new Map(
      supplierInvoiceBalances.map((entry) => [entry.invoice.id, entry.outstanding])
    )
    return approvedInvoicesForSupplier.filter((invoice) => {
      const calculatedOutstanding = outstandingByInvoiceId.get(invoice.id)
      return calculatedOutstanding !== undefined
        && Number.isFinite(calculatedOutstanding)
        && Math.round(calculatedOutstanding) > 0
    })
  }, [approvedInvoicesForSupplier, supplierInvoiceBalances])

  useEffect(() => {
    if (!viewing && !editing && watchedInvoiceId && !invoicesForSupplier.some((invoice) => invoice.id === watchedInvoiceId)) {
      setValue('purchaseInvoiceId', undefined, { shouldDirty: true })
    }
  }, [editing, invoicesForSupplier, setValue, viewing, watchedInvoiceId])

  /**
   * @description Selected invoice and computed outstanding amounts.
   */
  const selectedInvoice = useMemo<PurchaseInvoiceDTO | undefined>(() => {
    return purchaseInvoiceOptions.find((invoice) => invoice.id === watchedInvoiceId)
  }, [purchaseInvoiceOptions, watchedInvoiceId])

  const invoiceOptions = useMemo(() => {
    if (!selectedInvoice || invoicesForSupplier.some((invoice) => invoice.id === selectedInvoice.id)) {
      return invoicesForSupplier
    }
    return [selectedInvoice, ...invoicesForSupplier]
  }, [invoicesForSupplier, selectedInvoice])

  const selectedInvoiceBalance = useMemo(
    () => supplierInvoiceBalances.find((entry) => entry.invoice.id === watchedInvoiceId),
    [supplierInvoiceBalances, watchedInvoiceId]
  )

  const paidBefore = selectedInvoiceBalance?.paid ?? 0
  const outstandingBefore = selectedInvoiceBalance?.outstanding ?? 0

  const outstandingAfter = useMemo(() => {
    return viewing
      ? outstandingBefore
      : Math.max(0, outstandingBefore - Number(watchedAmount || 0))
  }, [outstandingBefore, viewing, watchedAmount])

  useEffect(() => {
    if (!watchedSupplierId || watchedInvoiceMode !== 'Cumulative') {
      setCumulativeSupplierSummary(null)
      return
    }

    const controller = new AbortController()
    const excludePaymentId = editing && !viewing ? editing.id : undefined
    setCumulativeSupplierSummary(null)
    void getSupplierCumulativeSummary(watchedSupplierId, excludePaymentId, controller.signal)
      .then(setCumulativeSupplierSummary)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        console.error(error)
        toast.error(error instanceof Error ? error.message : t('Unable to load cumulative supplier payment summary.'))
      })

    return () => controller.abort()
  }, [editing, records, t, viewing, watchedInvoiceMode, watchedSupplierId])

  const cumulativeOutstandingAfter = useMemo(() => {
    if (!cumulativeSupplierSummary) return null
    return viewing
      ? cumulativeSupplierSummary.outstanding
      : Math.max(0, cumulativeSupplierSummary.outstanding - Number(watchedAmount || 0))
  }, [cumulativeSupplierSummary, viewing, watchedAmount])

  return (
    <div>
      <PageHeader title={t('Supplier Payment')} breadcrumb={[t('Transactions'), t('Supplier Payment')]} />
      <Toolbar
        onAddNew={canCreate ? openAdd : undefined}
        onExportExcel={canPrint ? exportSupplierPaymentsToExcel : undefined}
        onExportPdf={canPrint ? printSupplierPayments : undefined}
        onPrint={canPrint ? printSupplierPayments : undefined}
        onRefresh={() => { void loadSupplierPayments(); toast.success(t('Supplier payment list refreshed.')) }}
        onColumnChooser={() => setColumnChooserOpen((open) => !open)}
      />
      {columnChooserOpen ? (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-medium text-slate-700">{t('Show columns:')}</span>
          {columns.map((column) => {
            const key = String(column.key)
            return <label key={key} className="inline-flex items-center gap-1.5 text-slate-600"><input type="checkbox" checked={visibleColumnKeys.includes(key)} disabled={visibleColumnKeys.length === 1 && visibleColumnKeys.includes(key)} onChange={() => setVisibleColumnKeys((keys) => keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key])} />{column.label}</label>
          })}
        </div>
      ) : null}
      <SearchFilterPanel
        onSearchChange={setSearch}
        searchPlaceholder={t('Search by payment no or supplier...')}
      />
      <DataGrid<SupplierPayment>
        data={paginatedRecords}
        columns={visibleColumns}
        getRowId={(row) => row.id}
        loading={loading}
        onView={can('supplier-payment', 'read') ? openView : undefined}
        onEdit={canEdit ? openEdit : undefined}
        onApprove={canApprove ? handleApprove : undefined}
        isRowApproved={(row) => row.approved === true}
        onDelete={canDelete ? (row) => setConfirmDelete(row) : undefined}
        onPrint={canPrint ? printSupplierPayment : undefined}
      />
      <PaginationControls currentPage={safeCurrentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

      {modalOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-3 py-6">
          <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                {viewing ? 'View Supplier Payment' : editing ? 'Edit Supplier Payment' : 'New Supplier Payment'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false)
                  setEditing(null)
                  setViewing(false)
                }}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-700 hover:bg-slate-50"
              >
                {t('Close')}
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="mt-3 space-y-3 text-xs">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {t('Payment Number')}
                  </label>
                  <input
                    readOnly
                    className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                    {...register('paymentNumber', { required: true })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {t('Date')}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={viewing}
                      placeholder={t('dd-mm-yyyy')}
                      className="w-full rounded-full border border-slate-200 px-3 py-1.5 pr-9"
                      {...register('date', {
                        required: true,
                        onChange: (event) => {
                          event.target.value = formatDateInputText(event.target.value)
                        },
                      })}
                    />
                    <input
                      type="date"
                      ref={dateInputRef}
                      className="sr-only"
                      value={toApiDate(watch('date'))}
                      onChange={(event) => setValue('date', toDisplayDate(event.target.value), { shouldDirty: true })}
                    />
                    <button
                      type="button"
                      disabled={viewing}
                      aria-label={t('Select date')}
                      onClick={() => dateInputRef.current?.showPicker?.() ?? dateInputRef.current?.click()}
                      className="absolute inset-y-0 right-2 flex items-center justify-center text-slate-500 hover:text-slate-700"
                    >
                      <span aria-hidden="true">&#128197;</span>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {t('Supplier')}
                  </label>
                  <select
                    disabled={viewing}
                    className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                    {...register('supplierId', {
                      required: true,
                      onChange: () => setValue('purchaseInvoiceId', undefined, { shouldDirty: true }),
                    })}
                  >
                    <option value="">{t('Select supplier')}</option>
                    {supplierOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {errors.supplierId ? (
                    <p className="mt-1 text-[10px] text-rose-500">{t('Required')}</p>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {t('Invoice Mode')}
                  </label>
                  <select
                    disabled={viewing}
                    className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                    {...register('invoiceMode', {
                      required: true,
                      onChange: (event) => {
                        if (event.target.value !== 'Invoice by Invoice') {
                          setValue('purchaseInvoiceId', undefined, { shouldDirty: true })
                        }
                      },
                    })}
                  >
                    <option value="Invoice by Invoice">{t('Invoice by Invoice')}</option>
                    <option value="Cumulative">{t('Cumulative')}</option>
                    <option value="Advance">{t('Advance')}</option>
                  </select>
                  {watchedInvoiceMode === 'Cumulative' && cumulativeSupplierSummary ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      {t('Total Invoices:')} <span className="font-medium">{formatRoundedCurrency(cumulativeSupplierSummary.totalInvoices)}</span>
                      {' • '}
                      Paid: <span className="font-medium text-slate-700">{formatRoundedCurrency(cumulativeSupplierSummary.paid)}</span>
                      {' • '}
                      Outstanding: <span className="font-semibold text-rose-600">{formatRoundedCurrency(cumulativeSupplierSummary.outstanding)}</span>
                    </p>
                  ) : null}
                </div>

                {watchedInvoiceMode === 'Invoice by Invoice' ? (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {t('Purchase Invoice (optional)')}
                  </label>
                  <select
                    disabled={viewing}
                    className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs"
                    {...register('purchaseInvoiceId')}
                  >
                    <option value="">{t('-- No invoice --')}</option>
                    {invoiceOptions.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNo} — {formatRoundedCurrency(inv.grandTotal ?? 0)}
                      </option>
                    ))}
                  </select>

                  {selectedInvoice ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      {t('Invoice Total:')} <span className="font-medium">{formatRoundedCurrency(selectedInvoice.grandTotal ?? 0)}</span>
                      {' • '}
                      Paid: <span className="font-medium text-slate-700">{formatRoundedCurrency(paidBefore)}</span>
                      {' • '}
                      Outstanding: <span className="font-semibold text-rose-600">{formatRoundedCurrency(outstandingBefore)}</span>
                    </p>
                  ) : null}
                </div>
                ) : null}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {t('Payment Mode')}
                  </label>
                  <select
                    disabled={viewing}
                    className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                    {...register('paymentMode', { required: true })}
                  >
                    <option value="Cash">{t('Cash')}</option>
                    <option value="Bank">{t('Bank')}</option>
                    <option value="UPI">{t('UPI')}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {t('Amount (partial allowed)')}
                  </label>
                  <Controller
                    name="amount"
                    control={control}
                    rules={{ required: true, min: 0.01 }}
                    render={({ field }) => (
                      <input
                        type="text"
                        inputMode="numeric"
                        disabled={viewing}
                        className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                        value={toNumericAmount(field.value) > 0 ? formatAmountInputText(field.value) : ''}
                        onBlur={field.onBlur}
                        name={field.name}
                        ref={field.ref}
                        onChange={(event) => {
                          const rawValue = event.target.value.replace(/[^\d]/g, '')
                          field.onChange(rawValue ? Number(rawValue) : 0)
                        }}
                      />
                    )}
                  />
                  {watchedInvoiceMode === 'Invoice by Invoice' && selectedInvoice ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      Outstanding after this payment:{' '}
                      <span className="font-semibold text-emerald-700">
                        {formatRoundedCurrency(outstandingAfter)}
                      </span>
                    </p>
                  ) : null}
                  {watchedInvoiceMode === 'Cumulative' && cumulativeOutstandingAfter !== null ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      Outstanding after this payment:{' '}
                      <span className="font-semibold text-emerald-700">
                        {formatRoundedCurrency(cumulativeOutstandingAfter)}
                      </span>
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Remarks')}</label>
                <input disabled={viewing} className="w-full rounded-full border border-slate-200 px-3 py-1.5" {...register('remarks')} />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Attachment')}</label>
                <div
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (!viewing) handleAttachmentSelection(event.dataTransfer.files)
                  }}
                  className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button disabled={viewing} type="button" onClick={() => attachmentInputRef.current?.click()} className="rounded-full bg-slate-200 px-3 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-300">{t('Choose files')}</button>
                    <span className="text-[10px] text-slate-500">{t('JPG, PNG, PDF')}</span>
                  </div>
                  {attachments.length > 0 ? (
                    <div className="mt-2 max-h-20 space-y-1 overflow-y-auto">
                      {attachments.map((file, index) => (
                        <div key={`${file.name}-${index}`} className="flex items-center justify-between rounded-md bg-white px-2 py-1 text-[10px] text-slate-600">
                          <span className="truncate">{file.name}</span>
                          <button
                            type="button"
                            onClick={() => {
                              const preview = window.open('', '_blank', 'width=900,height=700')
                              if (!preview) {
                                toast.error(t('Popup blocked. Please allow popups to view the attachment.'))
                                return
                              }
                              if (file.type === 'application/pdf') {
                                preview.location.href = file.data
                              } else {
                                preview.document.write(`<html><body style="margin:0;display:flex;align-items:center;justify-content:center;background:#111"><img src="${file.data}" alt="${escapeHtml(file.name)}" style="max-width:100%;max-height:100vh;object-fit:contain" /></body></html>`)
                                preview.document.close()
                              }
                            }}
                            className="ml-2 text-sky-700 hover:text-sky-900"
                          >
                            {t('View')}
                          </button>
                          {!viewing ? <button type="button" onClick={() => setAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index))} className="ml-2 text-rose-600 hover:text-rose-700">{t('Delete')}</button> : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <input disabled={viewing} ref={attachmentInputRef} type="file" multiple accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" className="hidden" onChange={(event) => handleAttachmentSelection(event.target.files)} />
                </div>
              </div>

              <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-3 text-xs">
                {!viewing && editing && canApprove ? <button
                  type="button"
                  onClick={() => { void handleApprove(editing, true) }}
                  className="rounded-full bg-emerald-600 px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-emerald-700"
                >{t('Approve')}</button> : null}
                {!viewing ? <button
                  type="submit"
                  className="rounded-full bg-[#2E7D32] px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-[#256427]"
                >{editing ? t('Save Changes') : t('Save')}</button> : null}
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete supplier payment?')}
        description={
          confirmDelete
            ? `Are you sure you want to delete ${confirmDelete.paymentNumber}? This cannot be undone.`
            : ''
        }
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default SupplierPaymentPage