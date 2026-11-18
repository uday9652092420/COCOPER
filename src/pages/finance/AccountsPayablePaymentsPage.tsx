import DateInput from '@/components/common/DateInput'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Plus, Printer, Search } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import { DataGrid, type ColumnDef } from '../../components/common/DataGrid'
import { PageHeader } from '../../components/common/PageHeader'
import { ResponsiveModal } from '../../components/common/ResponsiveModal'
import { usePermissions } from '../../hooks/usePermissions'
import { useAuthStore } from '../../store/authStore'
import { onScopeChange } from '../../utils/scopeEvents'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
import {
  createAPPayment,
  getAPPaymentInvoices,
  getAPPaymentLookups,
  getAPPaymentNextNumber,
  getAPPayments,
  type APPayment,
  type APPaymentBranch,
  type APPaymentCurrency,
  type APPaymentInvoice,
  type APPaymentLookups,
  type APPaymentPayload,
  type APPaymentSupplier,
} from '../../services/accountsPayablePayment.service'

const EMPTY_LOOKUPS: APPaymentLookups = { suppliers: [], branches: [], currencies: [], bankAccounts: [], baseCurrencyId: null }

type PaymentForm = {
  paymentNumber: string
  supplierId: string
  branchId: string
  date: string
  supplierContactNo: string
  paymentMode: string
  currencyId: string
  amount: string
  isAdvance: boolean
  bankAccountId: string
  referenceNumber: string
  notes: string
}

function localDateInput(): string {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 10)
}

function amountUnits(value: string): bigint | null {
  if (!/^\d{1,16}(?:\.\d{1,4})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, '0'))
}

function unitsAmount(units: bigint): string {
  const whole = units / 10_000n
  const fraction = String(units % 10_000n).padStart(4, '0')
  return `${whole}.${fraction}`
}

function money(value: string | null | undefined, symbol = ''): string {
  if (!value) return `${symbol}0.00`
  const numeric = Number(value)
  return Number.isFinite(numeric)
    ? `${symbol}${new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(numeric)}`
    : `${symbol}${value}`
}

function dateLabel(value: string): string {
  return formatDateDDMMYYYY(value) || value
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function emptyForm(currencyId = ''): PaymentForm {
  return {
    paymentNumber: '',
    supplierId: '',
    branchId: '',
    date: localDateInput(),
    supplierContactNo: '',
    paymentMode: 'Cash',
    currencyId,
    amount: '',
    isAdvance: false,
    bankAccountId: '',
    referenceNumber: '',
    notes: '',
  }
}

export default function AccountsPayablePaymentsPage() {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const selectedOrganizationId = useAuthStore((state) => state.selectedOrganizationId)
  const canCreate = can('accounts-payable-payments', 'create')
  const [payments, setPayments] = useState<APPayment[]>([])
  const [lookups, setLookups] = useState<APPaymentLookups>(EMPTY_LOOKUPS)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [viewPayment, setViewPayment] = useState<APPayment | null>(null)
  const [form, setForm] = useState<PaymentForm>(emptyForm())
  const [invoices, setInvoices] = useState<APPaymentInvoice[]>([])
  const [allocations, setAllocations] = useState<Record<string, string>>({})
  const [invoiceLoading, setInvoiceLoading] = useState(false)
  const [invoiceError, setInvoiceError] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const invoiceRequestId = useRef(0)

  const loadData = useCallback(async () => {
    invoiceRequestId.current += 1
    setInvoiceLoading(false)
    setInvoices([])
    setAllocations({})
    setLoading(true)
    setLoadError('')
    try {
      const [paymentRows, options] = await Promise.all([getAPPayments(), getAPPaymentLookups()])
      setPayments(paymentRows)
      setLookups(options)
    } catch (error) {
      setPayments([])
      setLookups(EMPTY_LOOKUPS)
      setLoadError(error instanceof Error ? error.message : 'Unable to load Accounts Payable Payments.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
    const unsubscribe = onScopeChange(() => void loadData())
    return unsubscribe
  }, [loadData, selectedOrganizationId])

  const loadInvoices = useCallback(async (supplierId: string) => {
    const requestId = ++invoiceRequestId.current
    setInvoices([])
    setAllocations({})
    setInvoiceError('')
    if (!supplierId) {
      setInvoiceLoading(false)
      return
    }
    setInvoiceLoading(true)
    try {
      const rows = await getAPPaymentInvoices(supplierId)
      if (requestId === invoiceRequestId.current) setInvoices(rows)
    } catch (error) {
      if (requestId === invoiceRequestId.current) {
        setInvoiceError(error instanceof Error ? error.message : 'Unable to load supplier invoices.')
      }
    } finally {
      if (requestId === invoiceRequestId.current) setInvoiceLoading(false)
    }
  }, [])

  const selectedCurrency = lookups.currencies.find((currency) => currency.id === form.currencyId)
  const invoiceCurrency = lookups.currencies.find((currency) => currency.id === lookups.baseCurrencyId)
  const selectedSupplier = lookups.suppliers.find((supplier) => supplier.id === form.supplierId)
  const canAllocateInvoices = Boolean(lookups.baseCurrencyId && lookups.baseCurrencyId === form.currencyId)
  const filteredBankAccounts = lookups.bankAccounts.filter((account) => (
    account.currencyId === form.currencyId
    && (form.paymentMode === 'Cash' ? account.accountType === 'Cash' : form.paymentMode === 'Other' || account.accountType === 'Bank')
  ))
  const currentAllocatedUnits = Object.values(allocations).reduce<bigint>((sum, value) => {
    const units = amountUnits(value)
    return units === null ? sum : sum + units
  }, 0n)
  const paymentAmountUnits = amountUnits(form.amount)
  const advanceUnits = paymentAmountUnits === null || paymentAmountUnits < currentAllocatedUnits
    ? null
    : paymentAmountUnits - currentAllocatedUnits

  const visiblePayments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return payments.filter((payment) => {
      const matchesBranch = !branchFilter || payment.branchId === branchFilter
      const matchesSearch = !query || [
        payment.paymentNumber,
        payment.supplierName,
        payment.paymentMode,
        payment.bankAccountName,
        payment.referenceNumber,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query))
      return matchesBranch && matchesSearch
    })
  }, [payments, search, branchFilter])

  const columns: ColumnDef<APPayment>[] = [
    { key: 'paymentNumber', label: 'Payment No.' },
    { key: 'date', label: 'Payment Date', render: (row) => dateLabel(row.date) },
    { key: 'supplierName', label: 'Supplier' },
    {
      key: 'paymentMode',
      label: 'Account / Mode',
      render: (row) => row.bankAccountName || row.paymentMode,
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (row) => <span className="font-medium">{money(row.amount, row.currencySymbol)}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
          {t(row.status)}
        </span>
      ),
    },
  ]

  async function openNewPayment() {
    setFormError('')
    setInvoiceError('')
    setInvoices([])
    setAllocations({})
    const defaultCurrencyId = lookups.baseCurrencyId ?? lookups.currencies[0]?.id ?? ''
    setForm(emptyForm(defaultCurrencyId))
    try {
      const paymentNumber = await getAPPaymentNextNumber()
      setForm((current) => ({ ...current, paymentNumber, currencyId: defaultCurrencyId }))
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to generate a payment number.')
    }
    setFormOpen(true)
  }

  function updateForm<K extends keyof PaymentForm>(key: K, value: PaymentForm[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function toggleInvoice(invoice: APPaymentInvoice, checked: boolean) {
    if (!checked) {
      setAllocations((current) => {
        const next = { ...current }
        delete next[invoice.id]
        return next
      })
      return
    }
    const invoiceUnits = amountUnits(invoice.outstanding)
    const paymentUnits = amountUnits(form.amount)
    if (invoiceUnits === null || paymentUnits === null) {
      setFormError('Enter a valid payment amount before allocating invoices.')
      return
    }
    const otherAllocated = currentAllocatedUnits
    const availableUnits = paymentUnits > otherAllocated ? paymentUnits - otherAllocated : 0n
    const allocationUnits = invoiceUnits < availableUnits ? invoiceUnits : availableUnits
    if (allocationUnits <= 0n) {
      setFormError('No unallocated payment amount remains.')
      return
    }
    setFormError('')
    setAllocations((current) => ({ ...current, [invoice.id]: unitsAmount(allocationUnits) }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    const amount = amountUnits(form.amount)
    if (!form.paymentNumber.trim() || !form.supplierId || !form.date || !form.currencyId || amount === null || amount <= 0n) {
      setFormError('Payment number, supplier, date, currency, and a valid amount are required.')
      return
    }
    if (currentAllocatedUnits > amount) {
      setFormError('Invoice allocations cannot exceed the payment amount.')
      return
    }
    if (Object.values(allocations).some((value) => {
      const units = amountUnits(value)
      return units === null || units <= 0n
    })) {
      setFormError('Each selected invoice must have a valid allocation amount greater than zero.')
      return
    }
    if (form.isAdvance && Object.keys(allocations).length) {
      setFormError('An advance payment cannot also be allocated to invoices.')
      return
    }
    if (!form.isAdvance && Object.keys(allocations).length === 0) {
      setFormError('Allocate the payment to an invoice or mark it as an advance payment.')
      return
    }
    if (form.paymentMode !== 'Cash' && form.paymentMode !== 'Other' && !form.bankAccountId) {
      setFormError('Select a bank account for this payment mode.')
      return
    }

    const payload: APPaymentPayload = {
      paymentNumber: form.paymentNumber.trim(),
      supplierId: form.supplierId,
      branchId: form.branchId || null,
      date: form.date,
      supplierContactNo: form.supplierContactNo.trim(),
      paymentMode: form.paymentMode,
      currencyId: form.currencyId,
      amount: form.amount,
      isAdvance: form.isAdvance,
      bankAccountId: form.bankAccountId || null,
      referenceNumber: form.referenceNumber.trim(),
      notes: form.notes.trim(),
      allocations: Object.entries(allocations).map(([invoiceId, allocationAmount]) => ({
        invoiceId,
        amount: allocationAmount,
      })),
    }

    setSaving(true)
    try {
      await createAPPayment(payload)
      toast.success(t('Accounts Payable payment recorded.'))
      setFormOpen(false)
      await loadData()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save the payment.')
    } finally {
      setSaving(false)
    }
  }

  function printPayment(payment: APPayment) {
    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      toast.error(t('Allow pop-ups to print this payment.'))
      return
    }
    const allocationRows = payment.allocations.map((allocation) => (
      `<tr><td>${escapeHtml(allocation.invoiceNumber)}</td><td>${escapeHtml(money(allocation.amount, payment.currencySymbol))}</td></tr>`
    )).join('')
    printWindow.document.write(`<!doctype html><html><head><title>${escapeHtml(payment.paymentNumber)}</title>
      <style>body{font:14px Arial,sans-serif;margin:32px;color:#1f2937}h1{font-size:20px}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border:1px solid #d1d5db;padding:8px;text-align:left}.meta{line-height:1.8}</style>
      </head><body><h1>Accounts Payable Payment</h1><div class="meta">
      <strong>Payment No.:</strong> ${escapeHtml(payment.paymentNumber)}<br>
      <strong>Date:</strong> ${escapeHtml(dateLabel(payment.date))}<br>
      <strong>Supplier:</strong> ${escapeHtml(payment.supplierName)}<br>
      <strong>Payment Mode:</strong> ${escapeHtml(payment.paymentMode)}<br>
      <strong>Account:</strong> ${escapeHtml(payment.bankAccountName || '—')}<br>
      <strong>Amount:</strong> ${escapeHtml(money(payment.amount, payment.currencySymbol))}<br>
      <strong>Advance:</strong> ${escapeHtml(money(payment.advanceAmount, payment.currencySymbol))}<br>
      <strong>Reference:</strong> ${escapeHtml(payment.referenceNumber || '—')}<br>
      <strong>Notes:</strong> ${escapeHtml(payment.notes || '—')}</div>
      <table><thead><tr><th>Invoice</th><th>Allocated Amount</th></tr></thead><tbody>${allocationRows || '<tr><td colspan="2">No invoice allocation</td></tr>'}</tbody></table>
      <script>window.onload=()=>window.print()</script></body></html>`)
    printWindow.document.close()
  }

  const supplierOptions = (items: APPaymentSupplier[]) => items.map((supplier) => (
    <option key={supplier.id} value={supplier.id}>{supplier.code} - {supplier.name}</option>
  ))
  const branchOptions = (items: APPaymentBranch[]) => items.map((branch) => (
    <option key={branch.id} value={branch.id}>{branch.code ? `${branch.code} - ` : ''}{branch.name}</option>
  ))
  const currencyOptions = (items: APPaymentCurrency[]) => items.map((currency) => (
    <option key={currency.id} value={currency.id}>{currency.code} - {currency.name}</option>
  ))
  const fieldClass = 'mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500'
  const labelClass = 'block text-sm font-medium text-slate-700'

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Vendor Payments"
        breadcrumb={['Finance', 'Accounts Payable', 'Payments']}
        extra={canCreate ? (
          <button type="button" onClick={() => void openNewPayment()} className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800">
            <Plus className="h-4 w-4" /> {t('New Payment')}
          </button>
        ) : undefined}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <label className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search payments')} className="w-full rounded-full border border-slate-200 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-1 focus:ring-emerald-300" />
        </label>
        <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} className="min-w-[180px] rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
          <option value="">{t('All Branches')}</option>
          {branchOptions(lookups.branches)}
        </select>
      </div>

      {loadError ? <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}</div> : null}
      <DataGrid
        data={visiblePayments}
        columns={columns}
        getRowId={(row) => row.id}
        loading={loading}
        onView={setViewPayment}
        onPrint={printPayment}
      />

      <ResponsiveModal open={formOpen} onClose={() => !saving && setFormOpen(false)} title="New Vendor Payment" maxWidth="max-w-5xl" contentMaxHeight="76vh">
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            <label className={labelClass}>{t('Branch')}
              <select value={form.branchId} onChange={(event) => updateForm('branchId', event.target.value)} className={fieldClass}>
                <option value="">{t('Select Branch')}</option>{branchOptions(lookups.branches)}
              </select>
            </label>
            <label className={labelClass}>{t('Supplier')} *
              <select required value={form.supplierId} onChange={(event) => {
                const supplier = lookups.suppliers.find((item) => item.id === event.target.value)
                updateForm('supplierId', event.target.value)
                updateForm('supplierContactNo', supplier?.contactNo ?? '')
                void loadInvoices(event.target.value)
              }} className={fieldClass}>
                <option value="">{t('Select Supplier')}</option>{supplierOptions(lookups.suppliers)}
              </select>
            </label>
            <label className={labelClass}>{t('Payment No.')} *
              <input required value={form.paymentNumber} onChange={(event) => updateForm('paymentNumber', event.target.value)} className={fieldClass} maxLength={80} />
            </label>
            <label className={labelClass}>{t('Payment Date')} *
              <DateInput required value={form.date} onChange={(event) => updateForm('date', event.target.value)} className={fieldClass} />
            </label>
            <label className={labelClass}>{t('Supplier Contact No.')}
              <input value={form.supplierContactNo} onChange={(event) => updateForm('supplierContactNo', event.target.value)} className={fieldClass} maxLength={40} />
            </label>
            <label className={labelClass}>{t('Payment Mode')} *
              <select required value={form.paymentMode} onChange={(event) => {
                updateForm('paymentMode', event.target.value)
                updateForm('bankAccountId', '')
              }} className={fieldClass}>
                {['Cash', 'Bank Transfer', 'Cheque', 'Credit Card', 'Other'].map((mode) => <option key={mode} value={mode}>{t(mode)}</option>)}
              </select>
            </label>
            <label className={labelClass}>{t('Currency')} *
              <select required value={form.currencyId} onChange={(event) => {
                updateForm('currencyId', event.target.value)
                updateForm('bankAccountId', '')
                setAllocations({})
              }} className={fieldClass}>
                <option value="">{t('Select Currency')}</option>{currencyOptions(lookups.currencies)}
              </select>
            </label>
            <label className={labelClass}>{t('Amount')} *
              <input required inputMode="decimal" value={form.amount} onChange={(event) => updateForm('amount', event.target.value)} className={fieldClass} placeholder="0.00" />
            </label>
            <label className={labelClass}>{t('Bank / Cash Account')}
              <select value={form.bankAccountId} onChange={(event) => updateForm('bankAccountId', event.target.value)} className={fieldClass} disabled={!form.currencyId || form.paymentMode === 'Other'}>
                <option value="">{t('Select Bank / Cash Account')}</option>
                {filteredBankAccounts.map((account) => <option key={account.id} value={account.id}>{account.name} ({account.accountType})</option>)}
              </select>
            </label>
            <label className={labelClass}>{t('Reference / Cheque No.')}
              <input value={form.referenceNumber} onChange={(event) => updateForm('referenceNumber', event.target.value)} className={fieldClass} maxLength={120} />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.isAdvance} onChange={(event) => {
              updateForm('isAdvance', event.target.checked)
              if (event.target.checked) setAllocations({})
            }} className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-500" />
            {t('Mark as Advance Payment')}
          </label>

          {!form.isAdvance ? (
            <section className="overflow-hidden rounded-lg border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2">
                <h2 className="text-sm font-semibold text-slate-800">{t('Invoice Allocations')}</h2>
                <span className="text-xs text-slate-600">{t('Advance Amount')}: <strong>{advanceUnits === null ? '—' : money(unitsAmount(advanceUnits), selectedCurrency?.symbol)}</strong></span>
              </div>
              {invoiceError ? <div role="alert" className="p-3 text-sm text-rose-700">{invoiceError}</div> : null}
              {form.supplierId && !canAllocateInvoices ? (
                <div role="alert" className="p-3 text-sm text-amber-800">
                  {lookups.baseCurrencyId
                    ? t('Invoice allocations require the finance base currency.')
                    : t('Set the finance base currency before allocating payments to purchase invoices.')}
                </div>
              ) : null}
              {invoiceLoading ? <p className="p-4 text-sm text-slate-500">{t('Loading invoices...')}</p> : null}
              {!invoiceLoading && !invoiceError && form.supplierId && invoices.length === 0 ? <p className="p-4 text-sm text-slate-500">{t('No outstanding approved invoices for this supplier.')}</p> : null}
              {invoices.length ? (
                <div className="max-h-64 overflow-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className="bg-white text-left text-xs text-slate-500">
                      <tr><th className="px-3 py-2">{t('Invoice')}</th><th className="px-3 py-2">{t('Date')}</th><th className="px-3 py-2 text-right">{t('Invoice Amount')}</th><th className="px-3 py-2 text-right">{t('Outstanding')}</th><th className="px-3 py-2 text-right">{t('Payment Amount')}</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invoices.map((invoice) => (
                        <tr key={invoice.id}>
                          <td className="px-3 py-2">
                            <label className="flex items-center gap-2">
                              <input type="checkbox" checked={Boolean(allocations[invoice.id])} disabled={form.isAdvance || !canAllocateInvoices} onChange={(event) => toggleInvoice(invoice, event.target.checked)} />
                              <span>{invoice.invoiceNumber}</span>
                            </label>
                          </td>
                          <td className="px-3 py-2">{dateLabel(invoice.date)}</td>
                          <td className="px-3 py-2 text-right">{money(invoice.invoiceAmount, invoiceCurrency?.symbol)}</td>
                          <td className="px-3 py-2 text-right">{money(invoice.outstanding, invoiceCurrency?.symbol)}</td>
                          <td className="px-3 py-2 text-right">
                            <input aria-label={`${t('Payment Amount')} ${invoice.invoiceNumber}`} type="number" min="0.0001" max={invoice.outstanding} step="0.0001" disabled={!allocations[invoice.id] || form.isAdvance || !canAllocateInvoices} value={allocations[invoice.id] ?? ''} onChange={(event) => setAllocations((current) => ({ ...current, [invoice.id]: event.target.value }))} className="w-32 rounded border border-slate-300 px-2 py-1 text-right disabled:bg-slate-50" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
              {t('Advance Amount')}: <strong>{money(form.amount, selectedCurrency?.symbol)}</strong>
            </div>
          )}

          <label className={labelClass}>{t('Notes')}
            <textarea value={form.notes} onChange={(event) => updateForm('notes', event.target.value)} rows={3} className={fieldClass} />
          </label>

          {formError ? <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{formError}</div> : null}
          {!lookups.currencies.length ? <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{t('Add an active currency in Finance Settings before recording payments.')}</div> : null}
          {!selectedSupplier && form.supplierId ? <p className="text-xs text-rose-600">{t('The selected supplier is unavailable.')}</p> : null}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" disabled={saving} onClick={() => setFormOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700">{t('Cancel')}</button>
            <button type="submit" disabled={saving || !lookups.currencies.length} className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? t('Saving...') : t('Save Payment')}</button>
          </div>
        </form>
      </ResponsiveModal>

      <ResponsiveModal open={Boolean(viewPayment)} onClose={() => setViewPayment(null)} title="Payment Details" maxWidth="max-w-3xl">
        {viewPayment ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['Payment No.', viewPayment.paymentNumber],
                ['Payment Date', dateLabel(viewPayment.date)],
                ['Supplier', viewPayment.supplierName],
                ['Branch', viewPayment.branchName || '—'],
                ['Payment Mode', viewPayment.paymentMode],
                ['Account', viewPayment.bankAccountName || '—'],
                ['Amount', money(viewPayment.amount, viewPayment.currencySymbol)],
                ['Allocated Amount', money(viewPayment.allocatedAmount, viewPayment.currencySymbol)],
                ['Advance Amount', money(viewPayment.advanceAmount, viewPayment.currencySymbol)],
                ['Reference / Cheque No.', viewPayment.referenceNumber || '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-md bg-slate-50 px-3 py-2">
                  <div className="text-xs text-slate-500">{t(label)}</div>
                  <div className="mt-1 text-sm font-medium text-slate-800">{value}</div>
                </div>
              ))}
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">{t('Invoice Allocations')}</h3>
              {viewPayment.allocations.length ? viewPayment.allocations.map((allocation) => (
                <div key={allocation.invoiceId} className="flex justify-between border-b border-slate-100 py-2 text-sm">
                  <span>{allocation.invoiceNumber}</span>
                  <span>{money(allocation.amount, viewPayment.currencySymbol)}</span>
                </div>
              )) : <p className="text-sm text-slate-500">{t('No invoice allocation.')}</p>}
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{viewPayment.notes || '—'}</p>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => printPayment(viewPayment)} className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white">
                <Printer className="h-4 w-4" /> {t('Print')}
              </button>
            </div>
          </div>
        ) : null}
      </ResponsiveModal>
    </div>
  )
}
