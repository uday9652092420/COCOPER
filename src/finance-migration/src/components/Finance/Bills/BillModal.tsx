/**
 * File: src/components/Finance/Bills/BillModal.tsx
 * Purpose: Modal form to create or edit a Supplier Bill.
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useState } from 'react'
import type { SupplierBill, SupplierBillLine } from '../../../services/accountsPayableApi'
import { AP_API } from '../../../services/accountsPayableApi'
import { getBranches } from '../../../services/branchesApi'
import { getSuppliers } from '../../../services/suppliersApi'

/**
 * BillModalProps
 * Purpose: Props for BillModal component.
 */
interface BillModalProps {
  initial?: SupplierBill
  onSaved: () => void
  onClose: () => void
}

/**
 * BillModal
 * Purpose: Modal form to create or edit supplier bills with:
 *  - Branch selection
 *  - Supplier selection
 *  - Optionally choose open supplier bills (multi-select) for reference
 *  - Simple editable line items
 */
export default function BillModal({ initial, onSaved, onClose }: BillModalProps) {
  const isEdit = Boolean(initial?.id)
  const [branchId, setBranchId] = useState<string | ''>(initial?.branch_id ?? '')
  const [supplierId, setSupplierId] = useState<string>(initial?.supplier_id ?? '')
  const [invoiceNo, setInvoiceNo] = useState(initial?.invoice_no ?? '')
  const [invoiceDate, setInvoiceDate] = useState(initial?.invoice_date?.slice(0, 10) ?? new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState(initial?.due_date?.slice(0, 10) ?? '')
  const [total, setTotal] = useState<string>(initial?.total_amount?.toString() ?? '0')
  const [lines, setLines] = useState<SupplierBillLine[]>(initial?.lines ?? [])
  const [openBills, setOpenBills] = useState<any[]>([])
  const [selectedOpenBills, setSelectedOpenBills] = useState<string[]>([])
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([])
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initial) {
      setBranchId(initial.branch_id ?? '')
      setSupplierId(initial.supplier_id)
      setInvoiceNo(initial.invoice_no)
      setInvoiceDate(initial.invoice_date?.slice(0, 10) ?? invoiceDate)
      setDueDate(initial.due_date?.slice(0, 10) ?? '')
      setTotal(String(initial.total_amount ?? '0'))
      setLines(initial.lines ?? [])
    }
    // load branch & supplier options
    fetchBranches()
    fetchSuppliers()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  /**
   * fetchBranches - load branch options using branchesApi
   */
  async function fetchBranches() {
    try {
      const res = await getBranches()
      setBranches(res || [])
    } catch {
      setBranches([])
    }
  }

  /**
   * fetchSuppliers - load supplier options using suppliersApi
   */
  async function fetchSuppliers() {
    try {
      const res = await getSuppliers()
      setSuppliers(res || [])
    } catch {
      setSuppliers([])
    }
  }

  /**
   * fetchOpenBills - if supplier chosen, fetch open bills for reference/selection
   */
  async function fetchOpenBillsForSupplier(supplier?: string) {
    try {
      const res = await AP_API.reports.getOpenBills()
      // naive filter by supplier if backend returns supplier_id field
      const items = (res || []).filter((b: any) => (!supplier || b.supplier_id === supplier))
      setOpenBills(items)
    } catch {
      setOpenBills([])
    }
  }

  useEffect(() => {
    if (supplierId) fetchOpenBillsForSupplier(supplierId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplierId])

  /**
   * addLine - append an empty line
   */
  function addLine() {
    setLines(s => [...s, { description: '', quantity: 1, unit_price: 0 }])
  }

  /**
   * updateLine - update a single line by index
   * @param idx - index
   * @param patch - partial fields
   */
  function updateLine(idx: number, patch: Partial<SupplierBillLine>) {
    setLines(s => s.map((l, i) => (i === idx ? { ...l, ...patch } : l)))
  }

  /**
   * removeLine - remove a line by index
   * @param idx - index
   */
  function removeLine(idx: number) {
    setLines(s => s.filter((_, i) => i !== idx))
  }

  useEffect(() => {
    // keep total in sync with lines if user has not manually edited total
    const calc = lines.reduce((acc, l) => acc + (Number(l.quantity || 0) * Number(l.unit_price || 0)), 0)
    setTotal(String(calc.toFixed(2)))
  }, [lines])

  /**
   * handleSave - create or update bill
   */
  async function handleSave(e?: React.FormEvent) {
    e?.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload: Partial<SupplierBill> = {
        supplier_id: supplierId,
        branch_id: branchId || undefined,
        invoice_no: invoiceNo,
        invoice_date: invoiceDate,
        due_date: dueDate || undefined,
        total_amount: Number(total || 0),
        lines: lines.length > 0 ? lines : undefined
      }

      if (isEdit && initial?.id) {
        await AP_API.bills.updateBill(initial.id, payload as any)
      } else {
        await AP_API.bills.createBill(payload as any)
      }

      onSaved()
    } catch (err: any) {
      setError(err?.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-6">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <form onSubmit={handleSave} className="relative bg-white rounded-lg shadow-lg w-full max-w-2xl p-6 z-10" aria-label={isEdit ? 'Edit Bill' : 'New Bill'}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium">{isEdit ? 'Edit Supplier Bill' : 'New Supplier Bill'}</h3>
          <button type="button" onClick={onClose} className="text-sm text-gray-500">Close</button>
        </div>

        {error && <div className="text-sm text-red-600 mb-2">{error}</div>}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-600 mb-1">Branch</div>
            <select value={branchId} onChange={e => setBranchId(e.target.value)} className="w-full border rounded px-2 py-1">
              <option value="">-- Select branch --</option>
              {branches.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-xs text-gray-600 mb-1">Supplier</div>
            <select value={supplierId} onChange={e => setSupplierId(e.target.value)} className="w-full border rounded px-2 py-1">
              <option value="">-- Select supplier --</option>
              {suppliers.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div>
            <div className="text-xs text-gray-600 mb-1">Invoice No</div>
            <input value={invoiceNo} onChange={e => setInvoiceNo(e.target.value)} className="w-full border rounded px-2 py-1" />
          </div>

          <div>
            <div className="text-xs text-gray-600 mb-1">Invoice Date</div>
            <DateInput value={invoiceDate} onChange={e => setInvoiceDate(e.target.value)} className="w-full border rounded px-2 py-1" />
          </div>

          <div>
            <div className="text-xs text-gray-600 mb-1">Due Date</div>
            <DateInput value={dueDate} onChange={e => setDueDate(e.target.value)} className="w-full border rounded px-2 py-1" />
          </div>

          <div>
            <div className="text-xs text-gray-600 mb-1">Total Amount</div>
            <input type="number" step="0.01" value={total} onChange={e => setTotal(e.target.value)} className="w-full border rounded px-2 py-1" />
          </div>
        </div>

        {/* Open Bills selection (reference) */}
        <div className="mt-4">
          <div className="text-xs text-gray-600 mb-1">Open Supplier Bills (reference)</div>
          <select multiple value={selectedOpenBills} onChange={e => setSelectedOpenBills(Array.from(e.target.selectedOptions).map(o => o.value))} className="w-full border rounded px-2 py-1 h-28">
            {openBills.map((b: any) => (
              <option key={b.id} value={b.id}>{b.invoice_no} — {b.invoice_date?.slice(0,10)} — {Number(b.total_amount || 0).toFixed(2)}</option>
            ))}
          </select>
        </div>

        {/* Line editor */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium">Lines</div>
            <button type="button" onClick={addLine} className="px-2 py-1 rounded border text-sm">Add Line</button>
          </div>

          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-6 gap-2 items-center">
                <input placeholder="Description" value={l.description ?? ''} onChange={e => updateLine(i, { description: e.target.value })} className="col-span-3 border rounded px-2 py-1" />
                <input type="number" value={l.quantity ?? 0} onChange={e => updateLine(i, { quantity: Number(e.target.value) })} className="col-span-1 border rounded px-2 py-1" />
                <input type="number" step="0.01" value={l.unit_price ?? 0} onChange={e => updateLine(i, { unit_price: Number(e.target.value) })} className="col-span-1 border rounded px-2 py-1" />
                <button type="button" onClick={() => removeLine(i)} className="col-span-1 text-sm text-red-600">Remove</button>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded border">Cancel</button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-indigo-600 text-white">
            {saving ? 'Saving...' : isEdit ? 'Update' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  )
}