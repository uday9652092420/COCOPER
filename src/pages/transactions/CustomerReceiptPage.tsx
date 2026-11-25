import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { PageHeader } from '../../components/common/PageHeader'
import { Toolbar } from '../../components/common/Toolbar'
import { SearchFilterPanel } from '../../components/common/SearchFilterPanel'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import PaginationControls from '../../components/common/PaginationControls'
import { API } from '../../config/api'
import { getBranchHeader, getOrgHeader } from '../../utils/apiHeaders'
import { formatAmount, formatCurrency, formatDate } from '../../utils/format'
import { getCustomers, type CustomerResponse } from '../../services/customerservices/customer.service'
import { getSuppliers, type SupplierResponse } from '../../services/supplierservices/supplier.service'
import { getPurchaseInvoices, type PurchaseInvoiceDTO } from '../../services/purchaseinvoiceservices/purchaseInvoice.service'
import { getFinanceBankAccounts, getFinanceJournal, type FinanceBankAccount, type FinanceJournalDetail } from '../../services/finance.service'
import { usePermissions } from '../../hooks/usePermissions'

interface CustomerReceiptRow {
  id: string
  receipt_no: string
  receipt_date: string
  party_type?: 'Customer' | 'Supplier'
  customer_id?: string | null
  supplier_id?: string | null
  customer_name?: string
  supplier_name?: string
  invoice_mode: 'Invoice by Invoice' | 'Cumulative' | 'Advance'
  invoice_no?: string | null
  payment_mode: 'Cash' | 'UPI'
  bank_account_id?: string | null
  journal_id?: string | null
  amount: number
  approved?: boolean
  remarks?: string | null
  attachment_names?: string | null
  attachment_files?: string | null
}

interface CustomerReceiptFormValues {
  receipt_no: string
  receipt_date: string
  party_type: 'Customer' | 'Supplier'
  party_id: string
  invoice_mode: 'Invoice by Invoice' | 'Cumulative' | 'Advance'
  invoice_no?: string
  payment_mode: 'Cash' | 'UPI'
  bank_account_id: string
  amount: number
  attachment?: File[] | null
  remarks?: string
}

interface DirectSaleOption {
  id: string
  customerId?: string
  customer_id?: string
  directSaleNo?: string
  invoice_no?: string
  invoiceTotal?: number
  total_amount?: number
  invoiceDate?: string
  sale_date?: string
  createdAt?: string
  customerReceiptStatus?: boolean
  approved?: boolean
  voucherPosted?: boolean
}

const CUSTOMER_RECEIPT_PAGE_SIZE = 10

function getTodayIsoDate(): string {
  const today = new Date()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${today.getFullYear()}-${month}-${day}`
}

function normalizeReceiptNo(value?: string | null): string {
  const raw = (value ?? '').trim()
  if (!raw) return 'RCP-01'
  const match = /^(RCP-?)(\d+)$/i.exec(raw)
  if (!match) return raw
  return `RCP-${String(Number(match[2])).padStart(2, '0')}`
}

function normalizeSupplierReceiptNo(value?: string | null): string {
  const raw = (value ?? '').trim()
  if (!raw) return 'SRCP-01'
  const match = /^(SRCP-?)(\d+)$/i.exec(raw)
  if (!match) return raw
  return `SRCP-${String(Number(match[2])).padStart(2, '0')}`
}

function parseApiDate(input?: string | null): string {
  if (!input) return getTodayIsoDate()
  const isoMatch = /^\d{4}-\d{2}-\d{2}$/.exec(input)
  if (isoMatch) return input
  const match = /^([0-9]{2})[-/]([0-9]{2})[-/]([0-9]{4})$/.exec(input)
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`
  }
  return input
}

function formatDateForInput(dateValue?: string | null): string {
  const value = parseApiDate(dateValue)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : getTodayIsoDate()
}

function formatDisplayDate(dateValue?: string | null): string {
  const value = parseApiDate(dateValue)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return match ? `${match[3]}-${match[2]}-${match[1]}` : ''
}

function formatDateInputText(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (!digits) return ''
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}-${digits.slice(2)}`
  return `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`
}

function formatAmountInputText(value: string | number): string {
  const digits = String(value ?? '').replace(/[^\d]/g, '')
  if (!digits) return ''
  const numeric = Number(digits)
  if (!Number.isFinite(numeric)) return ''
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(numeric)}/-`
}

function formatOutstandingAfter(value: number): string {
  return value < 0 ? `+${formatAmount(Math.abs(value))}` : formatAmount(value)
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function resolveCustomerInvoiceBalances(
  customerId: string,
  allSales: DirectSaleOption[],
  allReceipts: CustomerReceiptRow[],
) {
  const customerSales = allSales
    .filter((sale) => (
      (sale.customerId ?? sale.customer_id) === customerId
      && sale.approved === true
      && sale.voucherPosted === true
    ))
    .sort((a, b) => {
      const dateA = new Date(a.invoiceDate ?? a.sale_date ?? '1970-01-01').getTime()
      const dateB = new Date(b.invoiceDate ?? b.sale_date ?? '1970-01-01').getTime()
      if (dateA !== dateB) return dateA - dateB
      const createdA = new Date(a.createdAt ?? '1970-01-01').getTime()
      const createdB = new Date(b.createdAt ?? '1970-01-01').getTime()
      if (createdA !== createdB) return createdA - createdB
      return String(a.id).localeCompare(String(b.id))
    })

  let remainingCumulativeReceipts = allReceipts
    .filter((receipt) => receipt.customer_id === customerId && receipt.invoice_mode === 'Cumulative')
    .reduce((sum, receipt) => sum + Number(receipt.amount ?? 0), 0)

  return customerSales.map((sale) => {
    const invoiceNo = sale.directSaleNo ?? sale.invoice_no ?? sale.id
    const invoiceKeys = new Set([sale.directSaleNo, sale.invoice_no, sale.id].filter(Boolean))
    const total = Number(sale.invoiceTotal ?? sale.total_amount ?? 0)
    const directInvoicePaid = allReceipts
      .filter((receipt) => receipt.customer_id === customerId && receipt.invoice_no && invoiceKeys.has(receipt.invoice_no))
      .reduce((sum, receipt) => sum + Number(receipt.amount ?? 0), 0)

    let outstanding = Math.max(0, total - directInvoicePaid)
    if (remainingCumulativeReceipts > 0) {
      const applied = Math.min(remainingCumulativeReceipts, outstanding)
      outstanding = Math.max(0, outstanding - applied)
      remainingCumulativeReceipts = Math.max(0, remainingCumulativeReceipts - applied)
    }

    return {
      id: sale.id ?? invoiceNo,
      invoiceNo,
      storedInvoiceNo: sale.invoice_no,
      total,
      paid: Math.max(0, total - outstanding),
      outstanding,
      customerReceiptStatus: sale.customerReceiptStatus,
    }
  })
}

const CustomerReceiptPage: React.FC = () => {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const canCreate = can('customer-receipt', 'create')
  const canEdit = can('customer-receipt', 'edit')
  const canApprove = can('customer-receipt', 'approve')
  const canPrint = can('customer-receipt', 'print')
  const canDelete = can('customer-receipt', 'delete')
  const canViewFinanceJournal = can('finance-transactions', 'read')
  const [records, setRecords] = useState<CustomerReceiptRow[]>([])
  const [customers, setCustomers] = useState<CustomerResponse[]>([])
  const [suppliers, setSuppliers] = useState<SupplierResponse[]>([])
  const [supplierInvoices, setSupplierInvoices] = useState<PurchaseInvoiceDTO[]>([])
  const [bankAccounts, setBankAccounts] = useState<FinanceBankAccount[]>([])
  const [bankAccountsLoaded, setBankAccountsLoaded] = useState(false)
  const [directSales, setDirectSales] = useState<DirectSaleOption[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CustomerReceiptRow | null>(null)
  const [viewing, setViewing] = useState(false)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [voucherLoading, setVoucherLoading] = useState(false)
  const [receiptVoucher, setReceiptVoucher] = useState<FinanceJournalDetail | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<CustomerReceiptRow | null>(null)
  const [columnChooserOpen, setColumnChooserOpen] = useState(false)
  const [visibleColumnKeys, setVisibleColumnKeys] = useState<string[]>([
    'receipt_no',
    'receipt_date',
    'party_id',
    'invoice_no',
    'payment_mode',
    'amount',
  ])

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CustomerReceiptFormValues>()

  const attachmentInputRef = useRef<HTMLInputElement | null>(null)
  const dateInputRef = useRef<HTMLInputElement | null>(null)
  const [isDraggingAttachment, setIsDraggingAttachment] = useState(false)
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState<string | null>(null)
  const [attachmentFileInfo, setAttachmentFileInfo] = useState<{ name: string; type: string } | null>(null)
  const [savedAttachments, setSavedAttachments] = useState<{ name: string; data: string }[]>([])

  const watchedCustomerId = watch('party_id')
  const watchedPartyType = watch('party_type')
  const watchedInvoiceMode = watch('invoice_mode')
  const watchedInvoiceNo = watch('invoice_no')
  const watchedPaymentMode = watch('payment_mode')
  const watchedAmount = Number.isFinite(Number(watch('amount'))) ? Number(watch('amount')) : 0
  const watchedAttachment = watch('attachment')
  const receiptBankAccounts = useMemo(
    () => bankAccounts.filter((account) =>
      account.isActive
      && Boolean(account.ledgerAccountId)
      && account.type === (watchedPaymentMode === 'Cash' ? 'Cash' : 'Bank')),
    [bankAccounts, watchedPaymentMode],
  )

  const ensureBankAccountsLoaded = async () => {
    if (bankAccountsLoaded) return
    try {
      setBankAccounts(await getFinanceBankAccounts())
      setBankAccountsLoaded(true)
    } catch (error) {
      console.error('Failed to load receipt bank accounts.', error)
      toast.error(error instanceof Error ? error.message : t('Unable to load Bank & Cash Accounts.'))
    }
  }
  const selectedAttachmentName = attachmentFileInfo
    ? attachmentFileInfo.name
    : watchedAttachment && watchedAttachment.length > 0
      ? watchedAttachment[0].name
      : savedAttachments.length > 0
        ? savedAttachments.map((file) => file.name).join(', ')
        : 'No file chosen'
  const getReceiptPartyName = (receipt: CustomerReceiptRow): string => {
    if (receipt.party_type === 'Supplier') {
      return receipt.supplier_name ?? suppliers.find((supplier) => supplier.id === receipt.supplier_id)?.name ?? ''
    }
    return receipt.customer_name ?? customers.find((customer) => customer.id === receipt.customer_id)?.name ?? ''
  }

  const handleAttachmentSelection = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) {
      setAttachmentPreviewUrl(null)
      setAttachmentFileInfo(null)
      setValue('attachment', [], { shouldDirty: true })
      return
    }

    const files = Array.from(fileList)
    const file = files[0]
    setAttachmentFileInfo({ name: file.name, type: file.type })

    if (attachmentPreviewUrl) {
      URL.revokeObjectURL(attachmentPreviewUrl)
    }

    const nextPreview = file.type.startsWith('image/') || file.type === 'application/pdf' ? URL.createObjectURL(file) : null
    setAttachmentPreviewUrl(nextPreview)
    setValue('attachment', files, { shouldDirty: true })
  }

  useEffect(() => {
    return () => {
      if (attachmentPreviewUrl) {
        URL.revokeObjectURL(attachmentPreviewUrl)
      }
    }
  }, [attachmentPreviewUrl])

  async function loadData() {
    try {
      setLoading(true)
      const [customerList, supplierList, invoiceList, receiptsResponse, supplierReceiptsResponse, directSalesResponse] = await Promise.all([
        getCustomers(),
        getSuppliers(),
        getPurchaseInvoices(),
        fetch(`${API}/customer-receipts`, { headers: getOrgHeader() }),
        fetch(`${API}/customer-receipts/suppliers`, { headers: getOrgHeader() }),
        fetch(`${API}/direct-sales`, { headers: getOrgHeader() }),
      ])
      setCustomers(customerList)
      setSuppliers(supplierList)
      setSupplierInvoices(invoiceList)

      const receiptData = await receiptsResponse.json().catch(() => ({ data: [] }))
      const supplierReceiptData = await supplierReceiptsResponse.json().catch(() => ({ data: [] }))
      const directSaleData = await directSalesResponse.json().catch(() => [])

      const customerReceipts = Array.isArray(receiptData.data)
        ? receiptData.data.map((receipt: CustomerReceiptRow) => ({ ...receipt, party_type: 'Customer' as const }))
        : []
      const supplierReceipts = Array.isArray(supplierReceiptData.data)
        ? supplierReceiptData.data.map((receipt: CustomerReceiptRow) => ({ ...receipt, party_type: 'Supplier' as const }))
        : []
      setRecords([...customerReceipts, ...supplierReceipts])
      setDirectSales(Array.isArray(directSaleData) ? directSaleData : Array.isArray(directSaleData.data) ? directSaleData.data : [])
    } catch (error) {
      console.error(error)
      toast.error(t('Unable to load customer receipts data.'))
      setRecords([])
      setCustomers([])
      setSuppliers([])
      setSupplierInvoices([])
      setDirectSales([])
    } finally {
      setLoading(false)
    }

  }

  useEffect(() => {
    loadData()
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return records.filter((receipt) => {
      const label = `${receipt.receipt_no} ${getReceiptPartyName(receipt)}`.toLowerCase()
      return !q || label.includes(q)
    })
  }, [records, customers, suppliers, search])

  useEffect(() => {
    setCurrentPage(1)
  }, [search])

  const totalPages = Math.ceil(filtered.length / CUSTOMER_RECEIPT_PAGE_SIZE)
  const safeCurrentPage = Math.min(currentPage, Math.max(totalPages, 1))
  const paginatedRecords = filtered.slice(
    (safeCurrentPage - 1) * CUSTOMER_RECEIPT_PAGE_SIZE,
    safeCurrentPage * CUSTOMER_RECEIPT_PAGE_SIZE,
  )

  const columns: ColumnDef<CustomerReceiptRow>[] = [
    { key: 'receipt_no', label: t('Receipt No') },
    {
      key: 'receipt_date',
      label: t('Date'),
      render: (row) => formatDisplayDate(row.receipt_date),
    },
    {
      key: 'party_id',
      label: t('Customer / Supplier'),
      render: getReceiptPartyName,
    },
    {
      key: 'invoice_no',
      label: t('Invoice No'),
      render: (row) => row.invoice_no ?? (row.invoice_mode === 'Advance' ? t('Advance') : '-'),
    },
    { key: 'payment_mode', label: t('Mode') },
    {
      key: 'amount',
      label: t('Amount'),
      render: (row) => formatCurrency(Number(row.amount ?? 0)),
    },
  ]

  const visibleColumns = columns.filter((column) => visibleColumnKeys.includes(String(column.key)))

  const getExportValue = (row: CustomerReceiptRow, key: string): string => {
    if (key === 'receipt_date') return formatDisplayDate(row.receipt_date)
    if (key === 'party_id') return getReceiptPartyName(row)
    if (key === 'invoice_no') return row.invoice_no ?? (row.invoice_mode === 'Advance' ? t('Advance') : '-')
    if (key === 'amount') return formatCurrency(Number(row.amount ?? 0))
    return String(row[key as keyof CustomerReceiptRow] ?? '')
  }

  const exportCustomerReceiptsToExcel = () => {
    const headers = visibleColumns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const rows = filtered.map((row) => `<tr>${visibleColumns.map((column) => `<td>${escapeHtml(getExportValue(row, String(column.key)))}</td>`).join('')}</tr>`).join('')
    const workbook = `<html><head><meta charset="UTF-8"></head><body><table border="1"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></body></html>`
    const url = URL.createObjectURL(new Blob([workbook], { type: 'application/vnd.ms-excel' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'customer-receipts.xls'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(t('Customer receipts exported to Excel.'))
  }

  const printCustomerReceipts = () => {
    const win = window.open('', '_blank', 'width=1100,height=750')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }

    const headers = visibleColumns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')
    const rows = filtered.map((row) => `<tr>${visibleColumns.map((column) => `<td>${escapeHtml(getExportValue(row, String(column.key)))}</td>`).join('')}</tr>`).join('')
    win.document.write(`<!DOCTYPE html><html><head><title>Customer Receipts</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#172033}h1{font-size:20px}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left}th{background:#e2e8f0}</style></head><body><h1>Customer Receipts</h1><p>Generated on ${escapeHtml(formatDisplayDate(new Date().toISOString()))}</p><table><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  const customerInvoiceBalances = useMemo(() => {
    if (!watchedCustomerId || watchedPartyType !== 'Customer') return []
    const receiptsForBalance = editing
      ? records.filter((receipt) => receipt.id !== editing.id)
      : records
    return resolveCustomerInvoiceBalances(watchedCustomerId, directSales, receiptsForBalance)
  }, [directSales, editing, records, watchedCustomerId, watchedPartyType])

  const invoicesForCustomer = useMemo(() => {
    if (!watchedCustomerId) return []
    if (watchedPartyType === 'Supplier') {
      return supplierInvoices
        .filter((invoice) => invoice.supplierId === watchedCustomerId && invoice.status === 'Posted')
        .map((invoice) => ({
          id: invoice.id,
          directSaleNo: invoice.invoiceNo,
          invoice_no: invoice.invoiceNo,
          invoiceTotal: Number(invoice.grandTotal ?? 0),
          total: Number(invoice.grandTotal ?? 0),
          outstanding: Number(invoice.outstandingAmount ?? invoice.grandTotal ?? 0),
          paid: Math.max(0, Number(invoice.grandTotal ?? 0) - Number(invoice.outstandingAmount ?? invoice.grandTotal ?? 0)),
          storedInvoiceNo: invoice.invoiceNo,
        }))
    }
    return customerInvoiceBalances
      .filter((invoice) => Number.isFinite(invoice.outstanding) && invoice.outstanding > 0.01)
      .map((invoice) => ({
        ...invoice,
        directSaleNo: invoice.invoiceNo,
        invoice_no: invoice.storedInvoiceNo ?? invoice.invoiceNo,
        invoiceTotal: invoice.total,
      }))
  }, [customerInvoiceBalances, supplierInvoices, watchedCustomerId, watchedPartyType])

  const selectedInvoice = useMemo(() => {
    const value = watchedInvoiceNo || ''
    return invoicesForCustomer.find((sale) => (sale.invoice_no ?? sale.directSaleNo ?? sale.id) === value)
  }, [invoicesForCustomer, watchedInvoiceNo])

  useEffect(() => {
    if (editing || watchedPartyType !== 'Supplier') return

    let suggestedAmount = 0
    if (watchedInvoiceMode === 'Invoice by Invoice') {
      suggestedAmount = Number(selectedInvoice?.invoiceTotal ?? 0)
    } else if (watchedInvoiceMode === 'Cumulative') {
      suggestedAmount = invoicesForCustomer.reduce(
        (total, invoice) => total + Number(invoice.invoiceTotal ?? 0),
        0,
      )
    }

    setValue('amount', suggestedAmount)
  }, [editing, invoicesForCustomer, selectedInvoice, setValue, watchedInvoiceMode, watchedPartyType])

  const outstandingBefore = useMemo(() => {
    if (!selectedInvoice) return 0
    return Number(selectedInvoice.outstanding ?? 0)
  }, [selectedInvoice])

  const paidAmountBefore = useMemo(() => {
    if (!selectedInvoice) return 0
    return Number(selectedInvoice.paid ?? 0)
  }, [selectedInvoice])

  const customerUnpaidInvoices = useMemo(() => {
    if (!watchedCustomerId || watchedPartyType !== 'Customer') return []
    return customerInvoiceBalances.filter((invoice) => invoice.outstanding > 0)
  }, [customerInvoiceBalances, watchedCustomerId, watchedPartyType])

  const cumulativeCustomerSummary = useMemo(() => {
    if (!watchedCustomerId || watchedPartyType !== 'Customer') return { totalInvoices: 0, paid: 0, outstanding: 0 }

    const totalInvoices = directSales
      .filter((sale) => (
        (sale.customerId ?? sale.customer_id) === watchedCustomerId
        && sale.approved === true
        && sale.voucherPosted === true
      ))
      .reduce((sum, sale) => sum + Number(sale.invoiceTotal ?? sale.total_amount ?? 0), 0)

    const paid = customerInvoiceBalances.reduce((sum, invoice) => sum + invoice.paid, 0)
    const outstanding = customerInvoiceBalances.reduce((sum, invoice) => sum + invoice.outstanding, 0)

    return {
      totalInvoices,
      paid,
      outstanding,
    }
  }, [customerInvoiceBalances, directSales, watchedCustomerId, watchedPartyType])

  const cumulativeSupplierSummary = useMemo(() => {
    if (!watchedCustomerId || watchedPartyType !== 'Supplier') {
      return { totalInvoices: 0, paid: 0, outstanding: 0 }
    }

    return invoicesForCustomer.reduce(
      (summary, invoice) => ({
        totalInvoices: summary.totalInvoices + Number(invoice.invoiceTotal ?? invoice.total ?? 0),
        paid: summary.paid + Number(invoice.paid ?? 0),
        outstanding: summary.outstanding + Number(invoice.outstanding ?? 0),
      }),
      { totalInvoices: 0, paid: 0, outstanding: 0 },
    )
  }, [invoicesForCustomer, watchedCustomerId, watchedPartyType])

  const outstandingAfter = useMemo(
    () => outstandingBefore - watchedAmount,
    [outstandingBefore, watchedAmount]
  )

  const cumulativeOutstandingAfter = useMemo(() => {
    if (!watchedCustomerId || watchedPartyType !== 'Customer') return cumulativeCustomerSummary.outstanding
    return cumulativeCustomerSummary.outstanding - watchedAmount
  }, [cumulativeCustomerSummary.outstanding, watchedCustomerId, watchedAmount, watchedPartyType])

  const openAdd = async () => {
    await ensureBankAccountsLoaded()
    try {
      const response = await fetch(`${API}/customer-receipts/next-no`, { headers: getOrgHeader() })
      const payload = await response.json().catch(() => null) as {
        data?: unknown
        message?: unknown
      } | null
      if (!response.ok) {
        throw new Error(
          typeof payload?.message === 'string'
            ? payload.message
            : t('Unable to generate next receipt number.')
        )
      }
      if (typeof payload?.data !== 'string' || !payload.data.trim()) {
        throw new Error(t('The receipt-number service returned an invalid number.'))
      }
      const nextNo = normalizeReceiptNo(payload.data)
      setEditing(null)
      setViewing(false)
      setVoucherModalOpen(false)
      setReceiptVoucher(null)
      setAttachmentPreviewUrl(null)
      setAttachmentFileInfo(null)
      setSavedAttachments([])
      reset({
        receipt_no: nextNo,
        receipt_date: formatDisplayDate(getTodayIsoDate()),
        party_type: 'Customer',
        party_id: '',
        invoice_mode: 'Invoice by Invoice',
        invoice_no: '',
        payment_mode: 'Cash',
        bank_account_id: '',
        amount: 0,
        attachment: null,
        remarks: '',
      })
      setModalOpen(true)
    } catch (error) {
      console.error('Failed to generate the next customer receipt number.', error)
      toast.error(error instanceof Error ? error.message : t('Unable to generate next receipt number.'))
    }
  }

  const openEdit = async (row: CustomerReceiptRow, readOnly = false) => {
    await ensureBankAccountsLoaded()
    setEditing(row)
    setViewing(readOnly || row.approved === true)
    setVoucherModalOpen(false)
    setReceiptVoucher(null)
    setAttachmentPreviewUrl(null)
    setAttachmentFileInfo(null)
    let attachmentNames: string[] = []
    let attachmentFiles: string[] = []
    try {
      attachmentNames = row.attachment_names ? JSON.parse(row.attachment_names) : []
      attachmentFiles = row.attachment_files ? JSON.parse(row.attachment_files) : []
    } catch (error) {
      console.error('Unable to read saved customer receipt attachments.', error)
    }
    setSavedAttachments(attachmentFiles.map((data, index) => ({
      name: attachmentNames[index] ?? `Attachment ${index + 1}`,
      data,
    })))
    reset({
      receipt_no: row.party_type === 'Supplier' ? normalizeSupplierReceiptNo(row.receipt_no) : normalizeReceiptNo(row.receipt_no),
      receipt_date: formatDisplayDate(row.receipt_date),
      party_type: row.party_type ?? 'Customer',
      party_id: row.party_type === 'Supplier' ? row.supplier_id ?? '' : row.customer_id ?? '',
      invoice_mode: row.invoice_mode,
      invoice_no: row.invoice_no ?? '',
      payment_mode: row.payment_mode,
      bank_account_id: row.bank_account_id ?? '',
      amount: Number(row.amount ?? 0),
      attachment: null,
      remarks: row.remarks ?? '',
    })
    setModalOpen(true)
  }

  const openView = (row: CustomerReceiptRow) => {
    void openEdit(row, true)
  }

  const onSubmit = async (values: CustomerReceiptFormValues) => {
    const attachmentFiles = values.attachment && values.attachment.length > 0 ? values.attachment : []
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.pdf']
    const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf']

    if (attachmentFiles.length > 0) {
      const invalidFile = attachmentFiles.find((file) => {
        const fileName = file.name.toLowerCase()
        const fileType = file.type.toLowerCase()
        const isAllowedExtension = allowedExtensions.some((ext) => fileName.endsWith(ext))
        const isAllowedType = allowedTypes.includes(fileType)
        return !isAllowedExtension && !isAllowedType
      })

      if (invalidFile) {
        toast.error(t('Attachment must be a JPG, PNG or PDF file.'))
        return
      }
    }

    const attachmentData = await Promise.all(
      attachmentFiles.map(async (file) => {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result ?? ''))
          reader.onerror = () => reject(new Error('Failed to read attachment file.'))
          reader.readAsDataURL(file)
        })

        return {
          name: file.name,
          data: base64,
        }
      })
    )

    const partyId = values.party_id
    const supplierReceipt = values.party_type === 'Supplier'
    const receiptPayload = {
      receipt_no: supplierReceipt ? normalizeSupplierReceiptNo(values.receipt_no) : normalizeReceiptNo(values.receipt_no),
      receipt_date: parseApiDate(values.receipt_date),
      invoice_mode: values.invoice_mode,
      invoice_no: values.invoice_mode === 'Invoice by Invoice' ? (values.invoice_no || null) : null,
      payment_mode: values.payment_mode,
      bank_account_id: values.bank_account_id || null,
      amount: Number(values.amount),
      attachment_names: savedAttachments.length + attachmentData.length > 0
        ? JSON.stringify([...savedAttachments.map((item) => item.name), ...attachmentData.map((item) => item.name)])
        : null,
      attachment_files: savedAttachments.length + attachmentData.length > 0
        ? JSON.stringify([...savedAttachments.map((item) => item.data), ...attachmentData.map((item) => item.data)])
        : null,
      remarks: values.remarks || null,
    }

    if (!partyId) {
      toast.error(supplierReceipt ? t('Please select a supplier.') : t('Please select a customer.'))
      return
    }

    if (values.invoice_mode === 'Invoice by Invoice' && !values.invoice_no) {
      toast.error(t('Please select an invoice number.'))
      return
    }

    if (!Number(values.amount) || Number(values.amount) <= 0) {
      toast.error(t('Amount must be greater than zero.'))
      return
    }
    if (receiptBankAccounts.length > 1 && !values.bank_account_id) {
      toast.error(t('Select a Bank & Cash Account.'))
      return
    }
    try {
      const basePath = supplierReceipt ? `${API}/customer-receipts/suppliers` : `${API}/customer-receipts`
      const payload = supplierReceipt
        ? { ...receiptPayload, supplier_id: partyId }
        : { ...receiptPayload, customer_id: partyId }
      const response = await fetch(editing ? `${basePath}/${editing.id}` : basePath, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', ...getOrgHeader() },
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message ?? 'Unable to save receipt')

      toast.success(editing
        ? (supplierReceipt ? t('Supplier receipt updated.') : t('Customer receipt updated.'))
        : (supplierReceipt ? t('Supplier receipt recorded.') : t('Customer receipt recorded.')))
      setModalOpen(false)
      setEditing(null)
      await loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Unable to save receipt.'))
    }
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      const basePath = confirmDelete.party_type === 'Supplier'
        ? `${API}/customer-receipts/suppliers`
        : `${API}/customer-receipts`
      const response = await fetch(`${basePath}/${confirmDelete.id}`, {
        method: 'DELETE',
        headers: getOrgHeader(),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message ?? 'Unable to delete receipt')
      toast.success(t('Receipt deleted.'))
      setConfirmDelete(null)
      await loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Unable to delete receipt.'))
    }
  }

  const handleApprove = async (row: CustomerReceiptRow, makeReadOnlyOnSuccess = false) => {
    try {
      const basePath = row.party_type === 'Supplier'
        ? `${API}/customer-receipts/suppliers`
        : `${API}/customer-receipts`
      const response = await fetch(`${basePath}/${row.id}/approve`, {
        method: 'POST',
        headers: { ...getOrgHeader(), ...getBranchHeader() },
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message ?? 'Unable to approve receipt')
      const approvedReceipt = {
        ...row,
        approved: true,
        journal_id: data.data?.journal_id ?? row.journal_id ?? null,
      }
      setRecords((current) => current.map((receipt) => receipt.id === row.id ? approvedReceipt : receipt))
      if (makeReadOnlyOnSuccess) {
        setEditing(approvedReceipt)
        setViewing(true)
      }
      toast.success(t('Receipt {{receiptNumber}} approved.', { receiptNumber: row.receipt_no }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message: t('Unable to approve receipt.'))
    }
  }

  const handleOpenVoucherDetails = async (journalId?: string | null) => {
    if (!journalId || voucherLoading) return
    setVoucherModalOpen(true)
    setVoucherLoading(true)
    setReceiptVoucher(null)
    try {
      setReceiptVoucher(await getFinanceJournal(journalId))
    } catch (error) {
      setVoucherModalOpen(false)
      toast.error(error instanceof Error ? error.message : t('Unable to load journal details.'))
    } finally {
      setVoucherLoading(false)
    }
  }

  const handlePartyTypeChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextType = event.target.value as 'Customer' | 'Supplier'
    setValue('party_id', '')
    setValue('invoice_no', '')
    try {
      const suffix = nextType === 'Supplier' ? 'suppliers/next-no' : 'next-no'
      const response = await fetch(`${API}/customer-receipts/${suffix}`, { headers: getOrgHeader() })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message ?? 'Unable to generate receipt number')
      setValue('receipt_no', nextType === 'Supplier'
        ? normalizeSupplierReceiptNo(data.data)
        : normalizeReceiptNo(data.data))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Unable to generate next receipt number.'))
    }
  }

  const printCustomerReceipt = (row: CustomerReceiptRow) => {
    const win = window.open('', '_blank', 'width=900,height=700')
    if (!win) {
      toast.error(t('Popup blocked. Please allow popups and try again.'))
      return
    }

    const partyName = getReceiptPartyName(row)
    const partyLabel = row.party_type === 'Supplier' ? 'Supplier' : 'Customer'
    const invoiceLabel = row.invoice_no || row.invoice_mode
    const paymentLabel = row.payment_mode || 'Cash'

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>Customer Receipt ${row.receipt_no}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; margin: 32px; color: #111827; }
    h1 { margin: 0 0 6px; font-size: 24px; }
    .meta { font-size: 12px; color: #475569; line-height: 1.8; }
    .card { border: 1px solid #dbe2ea; border-radius: 12px; padding: 16px; margin-top: 18px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border: 1px solid #dfe7f0; padding: 8px 10px; text-align: left; font-size: 12px; }
    th { background: #f8fafc; }
    .right { text-align: right; }
    .total { font-size: 16px; font-weight: 700; }
    .foot { margin-top: 30px; font-size: 12px; color: #475569; }
  </style>
</head>
<body>
  <h1>${partyLabel} Receipt</h1>
  <div class="meta">
    <div>Receipt No: <b>${row.receipt_no}</b></div>
    <div>Date: ${formatDisplayDate(row.receipt_date)}</div>
    <div>${partyLabel}: ${partyName || '-'}</div>
  </div>

  <div class="card">
    <table>
      <tbody>
        <tr>
          <th style="width:180px">Invoice Mode</th>
          <td>${row.invoice_mode}</td>
        </tr>
        <tr>
          <th>Invoice No</th>
          <td>${invoiceLabel}</td>
        </tr>
        <tr>
          <th>Payment Mode</th>
          <td>${paymentLabel}</td>
        </tr>
        <tr>
          <th>Amount</th>
          <td class="right total">${formatAmount(Number(row.amount ?? 0))}</td>
        </tr>
        <tr>
          <th>Remarks</th>
          <td>${row.remarks || '-'}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="foot">
    <div>Generated on: ${formatDisplayDate(new Date().toISOString())}</div>
  </div>
</body>
</html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  return (
    <div>
      <PageHeader title={t('Customer Receipt')} breadcrumb={[t('Transactions'), t('Customer Receipt')]} />
      <Toolbar
        onAddNew={canCreate ? openAdd : undefined}
        onExportExcel={canPrint ? exportCustomerReceiptsToExcel : undefined}
        onExportPdf={canPrint ? printCustomerReceipts : undefined}
        onPrint={canPrint ? printCustomerReceipts : undefined}
        onRefresh={() => { void loadData() }}
        onColumnChooser={() => setColumnChooserOpen((open) => !open)}
      />
      {columnChooserOpen ? (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
          <span className="font-medium text-slate-700">{t('Show columns:')}</span>
          {columns.map((column) => {
            const key = String(column.key)
            return (
              <label key={key} className="inline-flex items-center gap-1.5 text-slate-600">
                <input
                  type="checkbox"
                  checked={visibleColumnKeys.includes(key)}
                  disabled={visibleColumnKeys.length === 1 && visibleColumnKeys.includes(key)}
                  onChange={() => setVisibleColumnKeys((keys) => keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key])}
                />
                {column.label}
              </label>
            )
          })}
        </div>
      ) : null}
      <SearchFilterPanel onSearchChange={setSearch} searchPlaceholder={t('Search by receipt no or customer or supplier...')} />

      <DataGrid<CustomerReceiptRow>
        data={paginatedRecords}
        columns={visibleColumns}
        getRowId={(row) => row.id}
        loading={loading}
        onView={can('customer-receipt', 'read') ? openView : undefined}
        onEdit={canEdit ? openEdit : undefined}
        onApprove={canApprove ? (row) => { void handleApprove(row) } : undefined}
        isRowApproved={(row) => row.approved === true}
        onDelete={canDelete ? (row) => setConfirmDelete(row) : undefined}
        onPrint={canPrint ? (row) => printCustomerReceipt(row) : undefined}
      />
      <PaginationControls currentPage={safeCurrentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

      {modalOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-3 py-6">
          <div className="w-full max-w-lg max-h-[85vh] overflow-hidden rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                {viewing
                  ? `View ${watchedPartyType ?? 'Customer'} Receipt`
                  : editing
                    ? `Edit ${watchedPartyType ?? 'Customer'} Receipt`
                    : `New ${watchedPartyType ?? 'Customer'} Receipt`}
              </h2>
              <button
                type="button"
                onClick={() => { setModalOpen(false); setEditing(null); setViewing(false) }}
                className="rounded-full border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
              >
                {t('Close')}
              </button>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="mt-3 max-h-[72vh] overflow-y-auto pr-1 text-xs">
              <fieldset disabled={viewing}>
              <div className="space-y-3">
                <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Receipt Number')}</label>
                  <input className="w-full rounded-full border border-slate-200 px-3 py-1.5" {...register('receipt_no', { required: true })} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Date')}</label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder={t('dd-mm-yyyy')}
                      className="w-full rounded-full border border-slate-200 px-3 py-1.5 pr-9"
                      {...register('receipt_date', {
                        required: true,
                        onChange: (event) => {
                          const formatted = formatDateInputText(event.target.value)
                          if (formatted !== event.target.value) {
                            event.target.value = formatted
                          }
                        },
                      })}
                    />
                    <input
                      type="date"
                      ref={dateInputRef}
                      className="sr-only"
                      value={watch('receipt_date') ? formatDateForInput(watch('receipt_date')) : ''}
                      onChange={(event) => {
                        const formatted = formatDisplayDate(event.target.value)
                        setValue('receipt_date', formatted, { shouldDirty: true })
                      }}
                    />
                    <button
                      type="button"
                      aria-label={t('Select date')}
                      onClick={() => dateInputRef.current?.showPicker?.() ?? dateInputRef.current?.click()}
                      className="absolute inset-y-0 right-2 flex items-center justify-center text-slate-500 hover:text-slate-700"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="16" rx="2" />
                        <path d="M8 3v4M16 3v4M3 10h18" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <div className="mb-2 flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                      <input
                        type="radio"
                        value="Customer"
                        {...register('party_type', { required: true, onChange: handlePartyTypeChange })}
                      />
                      {t('Customer')}
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                      <input
                        type="radio"
                        value="Supplier"
                        {...register('party_type', { required: true, onChange: handlePartyTypeChange })}
                      />
                      {t('Supplier')}
                    </label>
                  </div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    {watchedPartyType === 'Supplier' ? t('Supplier') : t('Customer')}
                  </label>
                  <select className="w-full rounded-full border border-slate-200 px-3 py-1.5" {...register('party_id', { required: true })}>
                    <option value="">{watchedPartyType === 'Supplier' ? t('Select supplier') : t('Select customer')}</option>
                    {watchedPartyType === 'Supplier'
                      ? suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>{supplier.name} ({supplier.type})</option>
                      ))
                      : customers.map((customer) => {
                        const customerType = customer.type === 'Red' ? 'National' : customer.type
                        return <option key={customer.id} value={customer.id}>{customer.name} ({customerType})</option>
                      })}
                  </select>
                  {errors.party_id ? <p className="mt-1 text-[10px] text-rose-500">{t('Required')}</p> : null}
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Invoice Mode')}</label>
                  <select className="w-full rounded-full border border-slate-200 px-3 py-1.5" {...register('invoice_mode', { required: true })}>
                    <option value="Invoice by Invoice">{t('Invoice by Invoice')}</option>
                    <option value="Cumulative">{t('Cumulative')}</option>
                    <option value="Advance">{t('Advance')}</option>
                  </select>

                  {watchedInvoiceMode === 'Cumulative' && watchedCustomerId && watchedPartyType === 'Customer' ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      {t('Total Invoices:')} <span className="font-medium">{formatAmount(cumulativeCustomerSummary.totalInvoices)}</span>
                      {' • '}
                      Paid: <span className="font-medium text-slate-700">{formatAmount(cumulativeCustomerSummary.paid)}</span>
                      {' • '}
                      Outstanding: <span className="font-semibold text-rose-600">{formatAmount(cumulativeCustomerSummary.outstanding)}</span>
                    </p>
                  ) : null}
                  {watchedInvoiceMode === 'Cumulative' && watchedCustomerId && watchedPartyType === 'Supplier' ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      {t('Total Invoices:')} <span className="font-medium">{formatAmount(cumulativeSupplierSummary.totalInvoices)}</span>
                      {' • '}
                      Paid: <span className="font-medium text-slate-700">{formatAmount(cumulativeSupplierSummary.paid)}</span>
                      {' • '}
                      Outstanding: <span className="font-semibold text-rose-600">{formatAmount(cumulativeSupplierSummary.outstanding)}</span>
                    </p>
                  ) : null}

                </div>

                {watchedInvoiceMode === 'Invoice by Invoice' ? (
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Invoice No')}</label>
                    <select className="w-full rounded-full border border-slate-200 px-3 py-1.5 text-xs" {...register('invoice_no')}>
                      <option value="">{t('Select invoice')}</option>
                      {invoicesForCustomer.map((invoice) => {
                        const invoiceNo = invoice.directSaleNo ?? invoice.invoice_no ?? invoice.id
                        const invoiceValue = invoice.invoice_no ?? invoiceNo
                        return <option key={invoice.id} value={invoiceValue}>{invoiceNo} - {formatAmount(Number(invoice.invoiceTotal ?? invoice.total ?? 0))}</option>
                      })}
                    </select>
                    {selectedInvoice && watchedPartyType === 'Supplier' ? (
                      <p className="mt-1 text-[11px] text-slate-600">
                        {t('Invoice Total:')} <span className="font-medium">{formatAmount(Number(selectedInvoice.invoiceTotal ?? selectedInvoice.total ?? 0))}</span>
                        {' • '}
                        Paid: <span className="font-medium text-slate-700">{formatAmount(paidAmountBefore)}</span>
                        {' • '}
                        Outstanding: <span className="font-semibold text-rose-600">{formatAmount(outstandingBefore)}</span>
                      </p>
                    ) : null}
                    {selectedInvoice && watchedPartyType === 'Supplier' ? (
                      <p className="mt-1 text-[10px] text-slate-500">
                        {t('Supplier receipts are recorded without changing purchase invoice balances.')}
                      </p>
                    ) : selectedInvoice ? (
                      <p className="mt-1 text-[11px] text-slate-600">
                        {t('Invoice Total:')} <span className="font-medium">{formatAmount(Number(selectedInvoice.invoiceTotal ?? selectedInvoice.total ?? 0))}</span>
                        {' • '}
                        Paid: <span className="font-medium text-slate-700">{formatAmount(paidAmountBefore)}</span>
                        {' • '}
                        Outstanding: <span className="font-semibold text-rose-600">{formatAmount(outstandingBefore)}</span>
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Payment Mode')}</label>
                  <select
                    className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                    {...register('payment_mode', {
                      required: true,
                      onChange: () => setValue('bank_account_id', ''),
                    })}
                  >
                    <option value="Cash">{t('Cash')}</option>
                    <option value="UPI">{t('UPI')}</option>
                  </select>
                </div>

                {receiptBankAccounts.length > 1 ? (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Cash / Bank Account')}</label>
                    <select
                      className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                      {...register('bank_account_id', { required: true })}
                    >
                      <option value="">{t('Select account')}</option>
                      {receiptBankAccounts.map((account) => (
                        <option key={account.id} value={account.id}>{account.name}</option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Amount')}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="w-full rounded-full border border-slate-200 px-3 py-1.5"
                    value={watch('amount') && Number(watch('amount')) > 0 ? formatAmountInputText(Number(watch('amount'))) : ''}
                    onChange={(event) => {
                      const rawValue = event.target.value.replace(/[^\d]/g, '')
                      const numericValue = rawValue ? Number(rawValue) : 0
                      setValue('amount', numericValue, { shouldDirty: true })
                    }}
                  />
                  {watchedInvoiceMode === 'Invoice by Invoice' && selectedInvoice && watchedPartyType === 'Customer' ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      {t('Outstanding after this payment:')} <span className={`font-semibold ${outstandingAfter <= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{formatOutstandingAfter(outstandingAfter)}</span>
                    </p>
                  ) : null}
                  {watchedInvoiceMode === 'Cumulative' && watchedCustomerId && watchedPartyType === 'Customer' ? (
                    <p className="mt-1 text-[11px] text-slate-600">
                      {t('Outstanding after this payment:')} <span className={`font-semibold ${cumulativeOutstandingAfter <= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>{formatOutstandingAfter(cumulativeOutstandingAfter)}</span>
                    </p>
                  ) : null}
                </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Payment Screenshot')}</label>
                <div
                  onClick={() => { if (!viewing) attachmentInputRef.current?.click() }}
                  onDragOver={(event) => {
                    event.preventDefault()
                    setIsDraggingAttachment(true)
                  }}
                  onDragLeave={() => setIsDraggingAttachment(false)}
                  onDrop={(event) => {
                    event.preventDefault()
                    setIsDraggingAttachment(false)
                    if (!viewing) handleAttachmentSelection(event.dataTransfer.files)
                  }}
                  className={`cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-3 py-2 ${isDraggingAttachment ? 'border-green-400 bg-green-50' : ''}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <button type="button" className="rounded-full bg-slate-200 px-3 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-300">
                      {t('Choose file')}
                    </button>
                    <span className="ml-3 truncate text-[11px] text-slate-600">{selectedAttachmentName}</span>
                  </div>

                  {watchedAttachment && watchedAttachment.length > 0 ? (
                    <div className="mt-3 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
                      <div className="space-y-2">
                        {watchedAttachment.map((file, index) => {
                          const url = file.type.startsWith('image/') || file.type === 'application/pdf' ? URL.createObjectURL(file) : null
                          return (
                            <div key={`${file.name}-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="truncate text-[11px] text-slate-700">{file.name}</span>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      if (url) {
                                        window.open(url, '_blank', 'noopener,noreferrer')
                                      }
                                    }}
                                    className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    {t('View')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      setValue('attachment', watchedAttachment.filter((_, fileIndex) => fileIndex !== index), { shouldDirty: true })
                                    }}
                                    className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-medium text-rose-700 hover:bg-rose-100"
                                  >
                                    {t('Delete')}
                                  </button>
                                </div>
                              </div>
                              {url ? (
                                file.type.startsWith('image/') ? (
                                  <img src={url} alt={file.name} className="max-h-28 w-full rounded-md object-contain" />
                                ) : (
                                  <embed src={url} type="application/pdf" className="h-28 w-full rounded-md" />
                                )
                              ) : (
                                <div className="rounded-md border border-dashed border-slate-200 bg-white p-3 text-[10px] text-slate-500">{t('Preview unavailable for this file type.')}</div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}
                  {savedAttachments.length > 0 ? (
                    <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-2">
                      {savedAttachments.map((file, index) => (
                        <div key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                          <span className="truncate text-[11px] text-slate-700">{file.name}</span>
                          {!viewing ? (
                            <div className="flex shrink-0 gap-1">
                              <button type="button" onClick={(event) => { event.stopPropagation(); window.open(file.data, '_blank', 'noopener,noreferrer') }} className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px]">{t('View')}</button>
                              <button type="button" onClick={(event) => { event.stopPropagation(); setSavedAttachments((current) => current.filter((_, fileIndex) => fileIndex !== index)) }} className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] text-rose-700">{t('Delete')}</button>
                            </div>
                          ) : (
                            <button type="button" onClick={(event) => { event.stopPropagation(); window.open(file.data, '_blank', 'noopener,noreferrer') }} className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px]">{t('View')}</button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <input
                    ref={(element) => {
                      attachmentInputRef.current = element
                      const { ref } = register('attachment')
                      if (typeof ref === 'function') {
                        ref(element)
                      }
                    }}
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                    className="hidden"
                    multiple
                    onChange={(event) => {
                      handleAttachmentSelection(event.target.files)
                    }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-slate-500">{t('Accepted formats: JPG, PNG, PDF')}</p>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-700">{t('Remarks')}</label>
                <input className="w-full rounded-full border border-slate-200 px-3 py-1.5" {...register('remarks')} />
              </div>
              </fieldset>

              <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-3 text-xs">
                {viewing && editing?.approved && editing.journal_id && canViewFinanceJournal ? (
                  <button
                    type="button"
                    onClick={() => { void handleOpenVoucherDetails(editing.journal_id) }}
                    className="rounded-full bg-blue-700 px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={voucherLoading}
                  >
                    {voucherLoading ? t('Loading...') : t('Voucher Details')}
                  </button>
                ) : null}
                {!viewing && editing && canApprove ? <button
                  type="button"
                  onClick={() => { void handleApprove(editing, true) }}
                  className="rounded-full bg-emerald-600 px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-emerald-700"
                >{t('Approve')}</button> : null}
                {!viewing ? <button type="submit" className="rounded-full bg-green-600 px-4 py-1.5 font-semibold text-white shadow-sm hover:bg-green-700">{editing ? t('Save Changes') : t('Save')}</button> : null}
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {voucherModalOpen ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-3 py-4">
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900">{t('Voucher Details')}</h2>
              <button
                type="button"
                onClick={() => { setVoucherModalOpen(false); setReceiptVoucher(null) }}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                {t('Close')}
              </button>
            </div>
            {voucherLoading || !receiptVoucher ? (
              <div className="px-5 py-12 text-center text-sm text-slate-500">{t('Loading voucher details...')}</div>
            ) : (
              <div className="space-y-5 overflow-y-auto px-5 py-5">
                <div className="grid gap-x-8 gap-y-4 rounded-md border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
                  <div>
                    <p className="text-slate-500">{t('Voucher No')}</p>
                    <p className="mt-1 font-medium text-slate-900">{receiptVoucher.voucherNumber}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t('Voucher Date')}</p>
                    <p className="mt-1 font-medium text-slate-900">{formatDate(receiptVoucher.date)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t('Branch')}</p>
                    <p className="mt-1 font-medium text-slate-900">{receiptVoucher.branchName || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t('Reference')}</p>
                    <p className="mt-1 font-medium text-slate-900">{receiptVoucher.reference || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t('Description')}</p>
                    <p className="mt-1 font-medium text-slate-900">{receiptVoucher.description || '-'}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t('Status')}</p>
                    <p className="mt-1 font-medium text-slate-900">{receiptVoucher.status}</p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">{t('S.No')}</th>
                        <th className="px-4 py-3 font-medium">{t('Account')}</th>
                        <th className="px-4 py-3 font-medium">{t('Narration')}</th>
                        <th className="px-4 py-3 text-right font-medium">{t('Debit')}</th>
                        <th className="px-4 py-3 text-right font-medium">{t('Credit')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {receiptVoucher.lines.map((line, index) => (
                        <tr key={line.id} className="border-t border-slate-200 text-slate-700">
                          <td className="px-4 py-3">{index + 1}</td>
                          <td className="px-4 py-3">
                            <span className="font-medium">{line.accountCode}</span> - {line.accountName}
                          </td>
                          <td className="px-4 py-3">{line.narration || '-'}</td>
                          <td className="px-4 py-3 text-right">{formatCurrency(Number(line.debit))}</td>
                          <td className="px-4 py-3 text-right">{formatCurrency(Number(line.credit))}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                      <tr>
                        <td colSpan={3} className="px-4 py-3 text-right">{t('Total')}</td>
                        <td className="px-4 py-3 text-right">
                          {formatCurrency(receiptVoucher.lines.reduce((sum, line) => sum + Number(line.debit), 0))}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {formatCurrency(receiptVoucher.lines.reduce((sum, line) => sum + Number(line.credit), 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={!!confirmDelete}
        title={t('Delete customer receipt?')}
        description={confirmDelete ? `Are you sure you want to delete ${confirmDelete.receipt_no}? This cannot be undone.` : ''}
        confirmLabel={t('Delete')}
        cancelLabel={t('Cancel')}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default CustomerReceiptPage