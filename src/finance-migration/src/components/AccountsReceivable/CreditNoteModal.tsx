/**
 * File: src/components/AccountsReceivable/CreditNoteModal.tsx
 * Purpose: Modal form for creating or editing a Credit Note (Accounts Receivable).
 *
 * Notes:
 * - GCC-ready: includes Customer TRN, VAT rate, Currency, Reference to original invoice.
 * - Provides actions: Save, Post (finance update placeholder), Print, Export e-CreditNote (mock JSON download).
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useMemo, useState } from 'react'
import { X, Undo2, Plus, Save, Download, Printer, Check } from 'lucide-react'

/**
 * Interface: ARCreditNoteItem
 * Purpose: Represents a single credit note line item for Accounts Receivable.
 */
export interface ARCreditNoteItem {
  id: string
  description: string
  uom: string
  qty: number
  unitPrice: number
  taxPercent?: number
  discount?: number
}

/**
 * Interface: CreditNote
 * Purpose: Data structure for a credit note document.
 */
export interface CreditNote {
  id: string
  creditNoteNo: string
  date: string
  originalInvoiceRef?: string
  customerName: string
  customerTRN?: string
  currency?: string
  vatRate?: number
  status?: 'Draft' | 'Posted' | 'E-Credited'
  items: ARCreditNoteItem[]
  reason?: string
  notes?: string
}

/**
 * Props for CreditNoteModal
 */
interface CreditNoteModalProps {
  open: boolean
  initial?: CreditNote | null
  onClose: () => void
  onSave: (cn: CreditNote) => void
  onPost?: (cn: CreditNote) => void
}

/**
 * CreditNoteLineRow
 * Purpose: Small reusable row component to edit a single credit note line.
 */
function CreditNoteLineRow({
  it,
  onChange,
  onRemove
}: {
  it: ARCreditNoteItem
  onChange: (id: string, field: keyof ARCreditNoteItem, value: any) => void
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
 * CreditNoteModal
 * Purpose: Modal to create/edit credit notes with GCC fields and export mock.
 */
export default function CreditNoteModal({ open, initial = null, onClose, onSave, onPost }: CreditNoteModalProps) {
  const emptyItem = (): ARCreditNoteItem => ({
    id: Math.random().toString(36).slice(2, 9),
    description: '',
    uom: 'pcs',
    qty: 1,
    unitPrice: 0,
    taxPercent: 5,
    discount: 0
  })

  const [creditNote, setCreditNote] = useState<CreditNote>(() => ({
    id: Math.random().toString(36).slice(2, 9),
    creditNoteNo: '',
    date: new Date().toISOString().slice(0, 10),
    originalInvoiceRef: '',
    customerName: '',
    customerTRN: '',
    currency: 'AED',
    vatRate: 5,
    status: 'Draft',
    items: [emptyItem()],
    reason: '',
    notes: ''
  }))

  /**
   * Effect: sync incoming initial credit note when modal opens
   */
  useEffect(() => {
    if (open && initial) {
      setCreditNote({ ...initial })
    } else if (open && !initial) {
      setCreditNote(prev => ({ ...prev, id: prev.id || Math.random().toString(36).slice(2, 9) }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial])

  /**
   * handleAddItem
   * Purpose: Append a new blank line
   */
  function handleAddItem() {
    setCreditNote(cn => ({ ...cn, items: [...cn.items, emptyItem()] }))
  }

  /**
   * handleRemoveItem
   * Purpose: Remove an item by id
   */
  function handleRemoveItem(id: string) {
    setCreditNote(cn => ({ ...cn, items: cn.items.filter(i => i.id !== id) }))
  }

  /**
   * handleItemChange
   * Purpose: Update a specific line field
   */
  function handleItemChange(id: string, field: keyof ARCreditNoteItem, value: any) {
    setCreditNote(cn => ({ ...cn, items: cn.items.map(it => (it.id === id ? { ...it, [field]: value } : it)) }))
  }

  /**
   * totals - memoized calculation of subtotal, tax and total
   */
  const totals = useMemo(() => {
    const subtotal = creditNote.items.reduce((s, it) => {
      const line = it.qty * it.unitPrice
      const discounted = line - ((it.discount ?? 0) / 100) * line
      return s + discounted
    }, 0)
    const tax = subtotal * ((creditNote.vatRate ?? 0) / 100)
    const total = subtotal + tax
    return { subtotal, tax, total }
  }, [creditNote.items, creditNote.vatRate])

  /**
   * validateMinimal
   * Purpose: Basic validation prior to save/post
   */
  function validateMinimal(): boolean {
    if (!creditNote.customerName.trim()) {
      alert('Customer name is required.')
      return false
    }
    if (creditNote.items.length === 0) {
      alert('Add at least one line item.')
      return false
    }
    return true
  }

  /**
   * handleSave
   * Purpose: Save credit note locally and pass to parent
   */
  function handleSave() {
    if (!validateMinimal()) return
    onSave({ ...creditNote })
    onClose()
  }

  /**
   * handlePost
   * Purpose: Mark credit note as Posted and trigger finance integration point.
   */
  function handlePost() {
    if (!validateMinimal()) return
    const posted = { ...creditNote, status: 'Posted' as const }
    try {
      console.info('Posting credit note to finance (placeholder):', posted)
      onPost?.(posted)
      onSave(posted)
      setCreditNote(posted)
      onClose()
      alert('Credit Note posted (mock). Integrate with finance API to persist and update GL/AR entries.')
    } catch (err) {
      console.error('Finance post failed', err)
      alert('Failed to post credit note.')
    }
  }

  /**
   * exportECreditNote
   * Purpose: Prepare a minimal e-credit-note JSON payload and trigger download (mock).
   */
  function exportECreditNote() {
    if (!validateMinimal()) return
    const payload = {
      creditNoteNo: creditNote.creditNoteNo || `CN-${new Date().toISOString().slice(0, 10)}`,
      date: creditNote.date,
      originalInvoiceRef: creditNote.originalInvoiceRef || null,
      customer: {
        name: creditNote.customerName,
        trn: creditNote.customerTRN || null
      },
      currency: creditNote.currency,
      vatRate: creditNote.vatRate,
      reason: creditNote.reason || null,
      items: creditNote.items.map(it => ({
        description: it.description,
        uom: it.uom,
        qty: it.qty,
        unitPrice: it.unitPrice,
        taxPercent: it.taxPercent ?? creditNote.vatRate ?? 0,
        discount: it.discount ?? 0
      })),
      totals
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${payload.creditNoteNo}-e-creditnote.json`
    a.click()
    URL.revokeObjectURL(url)
    setCreditNote(prev => ({ ...prev, status: 'E-Credited', creditNoteNo: prev.creditNoteNo || payload.creditNoteNo }))
    alert('E-CreditNote payload generated (mock). For production integrate with provider.')
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-6">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-4xl bg-white rounded-lg shadow-lg border p-4 z-10 overflow-auto max-h-[90vh]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Undo2 className="text-sky-600" />
            <div>
              <div className="font-semibold text-slate-800">Credit Note</div>
              <div className="text-xs text-slate-500">Create or edit a credit note. GCC fields included (TRN, VAT, Currency).</div>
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
            <label className="text-xs text-slate-600">Credit Note No</label>
            <input value={creditNote.creditNoteNo} onChange={e => setCreditNote({ ...creditNote, creditNoteNo: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Date</label>
            <DateInput value={creditNote.date} onChange={e => setCreditNote({ ...creditNote, date: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Original Invoice Ref</label>
            <input value={creditNote.originalInvoiceRef} onChange={e => setCreditNote({ ...creditNote, originalInvoiceRef: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>

          <div>
            <label className="text-xs text-slate-600">Customer</label>
            <input value={creditNote.customerName} onChange={e => setCreditNote({ ...creditNote, customerName: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Customer TRN</label>
            <input value={creditNote.customerTRN} onChange={e => setCreditNote({ ...creditNote, customerTRN: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" placeholder="e.g., 100123456789" />
          </div>
          <div>
            <label className="text-xs text-slate-600">Currency</label>
            <input value={creditNote.currency} onChange={e => setCreditNote({ ...creditNote, currency: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs text-slate-600">Reason</label>
            <input value={creditNote.reason} onChange={e => setCreditNote({ ...creditNote, reason: e.target.value })} className="w-full border rounded px-2 py-1 mt-1" />
          </div>
          <div>
            <label className="text-xs text-slate-600">VAT Rate (%)</label>
            <input type="number" value={creditNote.vatRate ?? 0} onChange={e => setCreditNote({ ...creditNote, vatRate: Number(e.target.value) })} className="w-full border rounded px-2 py-1 mt-1" />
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
            {creditNote.items.map(it => (
              <CreditNoteLineRow key={it.id} it={it} onChange={handleItemChange} onRemove={handleRemoveItem} />
            ))}
          </div>
        </div>

        {/* Totals & Actions */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="w-full md:w-1/3 bg-slate-50 border rounded p-3">
            <div className="flex justify-between text-sm pb-1"><div>Subtotal</div><div>{totals.subtotal.toFixed(2)} {creditNote.currency}</div></div>
            <div className="flex justify-between text-sm pb-1"><div>VAT ({creditNote.vatRate}%)</div><div>{totals.tax.toFixed(2)} {creditNote.currency}</div></div>
            <div className="flex justify-between font-semibold pt-2"><div>Total (Credit)</div><div>{totals.total.toFixed(2)} {creditNote.currency}</div></div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => { window.print() }} className="px-3 py-1 rounded border bg-white hover:bg-slate-50 flex items-center gap-2">
              <Printer className="w-4 h-4" /> Print
            </button>
            <button onClick={exportECreditNote} className="px-3 py-1 rounded bg-sky-600 text-white flex items-center gap-2 hover:bg-sky-700">
              <Download className="w-4 h-4" /> Export e-CreditNote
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
