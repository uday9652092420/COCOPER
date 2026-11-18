/**
 * File: src/components/AccountsReceivable/CustomerInvoiceModal.tsx
 * Purpose: Modal form for creating or editing a Customer Invoice (Accounts Receivable).
 *
 * Notes:
 * - GCC-ready: includes Customer TRN, VAT rate, Currency, Sales Order ref.
 * - Provides actions: Save, Post (finance update placeholder), Print, Generate e-Invoice (mock JSON download).
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useMemo, useState } from 'react'
import { X, FileText, Plus, Save, Download, Printer, Check } from 'lucide-react'

/**
 * Interface: ARInvoiceItem
 * Purpose: Represents a single invoice line item for Accounts Receivable.
 */
export interface ARInvoiceItem {
  id: string
  description: string
  uom: string
  qty: number
  unitPrice: number
  taxPercent?: number
  discount?: number
}

/**
 * Interface: CustomerInvoice
 * Purpose: Data structure for a customer invoice document.
 */
export interface CustomerInvoice {
  id: string
  invoiceNo: string
  date: string
  salesOrderRef?: string
  customerName: string
  customerTRN?: string
  currency?: string
  vatRate?: number
  status?: 'Draft' | 'Posted' | 'E-Invoiced'
  items: ARInvoiceItem[]
  notes?: string
}

/**
 * Props for CustomerInvoiceModal
 */
interface CustomerInvoiceModalProps {
  open: boolean
  initial?: CustomerInvoice | null
  onClose: () => void
  onSave: (inv: CustomerInvoice) => void
  onPost?: (inv: CustomerInvoice) => void
}

/**
 * InvoiceLineRow
 * Purpose: Small reusable row component to edit a single invoice line.
 */
function InvoiceLineRow({
  it,
  onChange,
  onRemove
}: {
  it: ARInvoiceItem
  onChange: (id: string, field: keyof ARInvoiceItem, value: any) => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="grid grid-cols-12 gap-2 items-center border rounded p-2">
      <input
        className="col-span-5 border rounded px-2 py-1"
        placeholder="Description"
        value={it.description}
        onChange={e => onChange(it.id, 'description', e.target.value)}
      />
      <input
        className="col-span-1 border rounded px-2 py-1"
        placeholder="UOM"
        value={it.uom}
        onChange={e => onChange(it.id, 'uom', e.target.value)}
      />
      <input
        type="number"
        className="col-span-1 border rounded px-2 py-1"
        value={it.qty}
        onChange={e => onChange(it.id, 'qty', Number(e.target.value))}
      />
      <input
        type="number"
        className="col-span-2 border rounded px-2 py-1"
        value={it.unitPrice}
        onChange={e => onChange(it.id, 'unitPrice', Number(e.target.value))}
      />
      <input
        type="number"
        className="col-span-1 border rounded px-2 py-1"
        value={it.taxPercent ?? 0}
        onChange={e => onChange(it.id, 'taxPercent', Number(e.target.value))}
      />
      <input
        type="number"
        className="col-span-1 border rounded px-2 py-1"
        value={it.discount ?? 0}
        onChange={e => onChange(it.id, 'discount', Number(e.target.value))}
      />
      <div className="col-span-1 text-right">
        <button onClick={() => onRemove(it.id)} className="text-rose-600 px-2 py-1 rounded hover:bg-rose-50">
          Remove
        </button>
      </div>
    </div>
  )
}

/**
 * CustomerInvoiceModal
 * Purpose: Modal to create/edit customer invoices with GCC fields and e-Invoice export mock.
 */
export default function CustomerInvoiceModal({ open, initial = null, onClose, onSave, onPost }: CustomerInvoiceModalProps) {
  const emptyItem = (): ARInvoiceItem => ({
    id: Math.random().toString(36).slice(2, 9),
    description: '',
    uom: 'pcs',
    qty: 1,
    unitPrice: 0,
    taxPercent: 5,
    discount: 0
  })

  const [invoice, setInvoice] = useState<CustomerInvoice>(() => ({
    id: Math.random().toString(36).slice(2, 9),
    invoiceNo: '',
    date: new Date().toISOString().slice(0, 10),
    salesOrderRef: '',
    customerName: '',
    customerTRN: '',
    currency: 'AED',
    vatRate: 5,
    status: 'Draft',
    items: [emptyItem()],
    notes: ''
  }))

  /**
   * Effect: sync incoming initial invoice when modal opens
   */
  useEffect(() => {
    if (open && initial) {
      setInvoice({ ...initial })
    } else if (open && !initial) {
      setInvoice(prev => ({ ...prev, id: prev.id || Math.random().toString(36).slice(2, 9) }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial])

  function handleAddItem() {
    setInvoice(inv => ({ ...inv, items: [...inv.items, emptyItem()] }))
  }

  function handleRemoveItem(id: string) {
    setInvoice(inv => ({ ...inv, items: inv.items.filter(i => i.id !== id) }))
  }

  function handleItemChange(id: string, field: keyof ARInvoiceItem, value: any) {
    setInvoice(inv => ({ ...inv, items: inv.items.map(it => (it.id === id ? { ...it, [field]: value } : it)) }))
  }

  /**
   * totals - memoized calculation of subtotal, tax and total
   */
  const totals = useMemo(() => {
    const subtotal = invoice.items.reduce((s, it) => {
      const line = it.qty * it.unitPrice
      const discounted = line - ((it.discount ?? 0) / 100) * line
      return s + discounted
    }, 0)
    const tax = subtotal * ((invoice.vatRate ?? 0) / 100)
    const total = subtotal + tax
    return { subtotal, tax, total }
  }, [invoice.items, invoice.vatRate])

  /**
   * validateMinimal
   * Purpose: Simple validation before saving/posting
   */
  function validateMinimal(): boolean {
    if (!invoice.customerName.trim()) {
      alert('Customer name is required.')
      return false
    }
    if (invoice.items.length === 0) {
      alert('Add at least one line item.')
      return false
    }
    return true
  }

  /**
   * handleSave
   * Purpose: Save invoice locally and pass to parent
   */
  function handleSave() {
    if (!validateMinimal()) return
    onSave({ ...invoice })
    onClose()
  }

  /**
   * handlePost
   * Purpose: Mark invoice as Posted and trigger finance integration point.
   */
  function handlePost() {
    if (!validateMinimal()) return
    const posted = { ...invoice, status: 'Posted' as const }
    // Placeholder integration: replace with API call to finance or ledger update.
    // Example integration: financeApi.postInvoice(posted).then(...)
    // For now call optional onPost callback and log.
    try {
      console.info('Posting invoice to finance (placeholder):', posted)
      onPost?.(posted)
      onSave(posted)
      setInvoice(posted)
      onClose()
      alert('Invoice posted (mock). Integrate with finance API to persist and update GL entries.')
    } catch (err) {
      console.error('Finance post failed', err)
      alert('Failed to post invoice.')
    }
  }

  /**
   * generateEInvoice
   * Purpose: Prepare a minimal e-invoice JSON payload and trigger download (mock).
   */
  function generateEInvoice() {
    if (!validateMinimal()) return
    const payload = {
      invoiceNo: invoice.invoiceNo || `INV-${new Date().toISOString().slice(0, 10)}`,
      date: invoice.date,
      customer: {
        name: invoice.customerName,
        trn: invoice.customerTRN || null
      },
      currency: invoice.currency,
      vatRate: invoice.vatRate,
      items: invoice.items.map(it => ({
        description: it.description,
        uom: it.uom,
        qty: it.qty,
        unitPrice: it.unitPrice,
        taxPercent: it.taxPercent ?? invoice.vatRate ?? 0,
        discount: it.discount ?? 0
      })),
      totals
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${payload.invoiceNo}-einvoice.json`
    a.click()
    URL.revokeObjectURL(url)
    setInvoice(prev => ({ ...prev, status: 'E-Invoiced', invoiceNo: prev.invoiceNo || payload.invoiceNo }))
    alert('E-Invoice payload generated (mock). For production integrate with e-invoice provider.')
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-6">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-4xl bg-white rounded-lg shadow-lg border p-4 z-10 overflow-auto max-h-[90vh]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <FileText className="text-sky-600" />
            <div>
              <div className="font-semibold text-slate-800">Customer Invoice</div>
              <div className="text-xs text-slate-500">Create or edit a customer invoice. GCC fields included (TRN, VAT, Currency).</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="p-2 rounded hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="text-xs text-slate-600">Invoice No</label>
            <input value={invoice.invoiceNo} onChange={e => setInvoice({ ...invoice, invoiceNo: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Date</label>
            <DateInput value={invoice.date} onChange={e => setInvoice({ ...invoice, date: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Sales Order Ref</label>
            <input value={invoice.salesOrderRef} onChange={e => setInvoice({ ...invoice, salesOrderRef: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>

          <div>
            <label className="text-xs text-slate-600">Customer</label>
            <input value={invoice.customerName} onChange={e => setInvoice({ ...invoice, customerName: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Customer TRN</label>
            <input value={invoice.customerTRN} onChange={e => setInvoice({ ...invoice, customerTRN: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" placeholder="e.g., 100123456789" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Currency</label>
            <input value={invoice.currency} onChange={e => setInvoice({ ...invoice, currency: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs text-slate-600">Notes</label>
            <textarea value={invoice.notes} onChange={e => setInvoice({ ...invoice, notes: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" rows={2} />
          </div>
          <div>
            <label className="text-xs text-slate-600">VAT Rate (%)</label>
            <input type="number" value={invoice.vatRate ?? 0} onChange={e => setInvoice({ ...invoice, vatRate: Number(e.target.value) })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
        </div>

        {/* Items */}
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="font-medium text-slate-700">Items</div>
            <button onClick={handleAddItem} className="flex items-center gap-2 px-2 py-1 rounded bg-sky-50 border text-sky-600 hover:bg-sky-100">
              <Plus className="w-4 h-4" /> Add Line
            </button>
          </div>

          <div className="space-y-2">
            {invoice.items.map(it => (
              <InvoiceLineRow key={it.id} it={it} onChange={handleItemChange} onRemove={handleRemoveItem} />
            ))}
          </div>
        </div>

        {/* Totals & Actions */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="w-full md:w-1/3 bg-slate-50 border rounded p-3">
            <div className="flex justify-between text-sm pb-1"><div>Subtotal</div><div>{totals.subtotal.toFixed(2)} {invoice.currency}</div></div>
            <div className="flex justify-between text-sm pb-1"><div>VAT ({invoice.vatRate}%)</div><div>{totals.tax.toFixed(2)} {invoice.currency}</div></div>
            <div className="flex justify-between font-semibold pt-2"><div>Total</div><div>{totals.total.toFixed(2)} {invoice.currency}</div></div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => { window.print() }} className="px-3 py-1 rounded border bg-white hover:bg-slate-50 flex items-center gap-2">
              <Printer className="w-4 h-4" /> Print
            </button>
            <button onClick={generateEInvoice} className="px-3 py-1 rounded bg-sky-600 text-white flex items-center gap-2 hover:bg-sky-700">
              <Download className="w-4 h-4" /> Generate e-Invoice
            </button>
            <button onClick={handlePost} className="px-3 py-1 rounded bg-emerald-700 text-white flex items-center gap-2 hover:bg-emerald-800">
              <Check className="w-4 h-4" /> Post
            </button>
            <button onClick={handleSave} className="px-3 py-1 rounded bg-emerald-600 text-white flex items-center gap-2 hover:bg-emerald-700">
              <Save className="w-4 h-4" /> Save
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}