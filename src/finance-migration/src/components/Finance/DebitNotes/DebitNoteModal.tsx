/**
 * File: src/components/Finance/DebitNotes/DebitNoteModal.tsx
 * Purpose: Modal form to create or edit a Debit Note.
 *
 * Modal includes:
 *  - Branch select & Supplier select (reuses BranchSupplierSelect)
 *  - Open Supplier Bills multi-select (reference)
 *  - Editable line items
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useState } from 'react'
import { X, FileText, Plus, Trash2 } from 'lucide-react'
import type { DebitNote, DebitNoteLine } from '../../../services/accountsPayableApi'
import { AP_API } from '../../../services/accountsPayableApi'
import BranchSupplierSelect from '../Bills/BranchSupplierSelect'
import {
  SI_MODAL_OVERLAY,
  SI_MODAL_PANEL,
  SI_MODAL_TITLE,
  SI_MODAL_SUBTITLE,
  SI_LABEL,
  SI_FIELD,
  SI_FIELD_READONLY,
  SI_SECTION_TITLE,
  SI_FORM_TABLE,
  SI_FORM_TH,
  SI_MODAL_FOOTER,
  SI_BTN_CANCEL,
  SI_BTN_SAVE,
  SI_ADD_LINE_BTN,
} from '../../../styles/salesInvoiceUiStyles'

/**
 * DebitNoteModalProps
 * Purpose: Props for DebitNoteModal component.
 */
interface DebitNoteModalProps {
  initial?: DebitNote
  onSaved: () => void
  onClose: () => void
}

/**
 * DebitNoteModal
 * Purpose: Modal form to create/edit debit notes with branch/supplier selection,
 * open bills selection and simple line-items editor.
 */
export default function DebitNoteModal({ initial, onSaved, onClose }: DebitNoteModalProps) {
  const isEdit = Boolean(initial?.id)
  const [branchId, setBranchId] = useState<string | ''>(initial?.branch_id ?? '')
  const [supplierId, setSupplierId] = useState<string>(initial?.supplier_id ?? '')
  const [noteNo, setNoteNo] = useState(initial?.note_no ?? '')
  const [noteDate, setNoteDate] = useState(initial?.note_date?.slice(0, 10) ?? new Date().toISOString().slice(0, 10))
  const [total, setTotal] = useState<string>(initial?.total_amount?.toString() ?? '0')
  const [lines, setLines] = useState<DebitNoteLine[]>(initial?.lines ?? [])
  const [openBills, setOpenBills] = useState<any[]>([])
  const [selectedOpenBills, setSelectedOpenBills] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initial) {
      setBranchId(initial.branch_id ?? '')
      setSupplierId(initial.supplier_id)
      setNoteNo(initial.note_no)
      setNoteDate(initial.note_date?.slice(0, 10) ?? noteDate)
      setTotal(String(initial.total_amount ?? '0'))
      setLines(initial.lines ?? [])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  /**
   * fetchOpenBillsForSupplier - load open bills for the selected supplier
   * @param supplier - supplier id
   */
  async function fetchOpenBillsForSupplier(supplier?: string) {
    try {
      const res = await AP_API.reports.getOpenBills()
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
  function updateLine(idx: number, patch: Partial<DebitNoteLine>) {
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
    const calc = lines.reduce((acc, l) => acc + (Number(l.quantity || 0) * Number(l.unit_price || 0)), 0)
    setTotal(String(calc.toFixed(2)))
  }, [lines])

  /**
   * handleSave - create or update debit note
   */
  async function handleSave(e?: React.FormEvent) {
    e?.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload: Partial<DebitNote> = {
        supplier_id: supplierId,
        branch_id: branchId || undefined,
        note_no: noteNo,
        note_date: noteDate,
        total_amount: Number(total || 0),
        lines: lines.length > 0 ? lines : undefined
      }

      if (isEdit && initial?.id) {
        await AP_API.debitNotes.updateDebitNote(initial.id, payload as any)
      } else {
        await AP_API.debitNotes.createDebitNote(payload as any)
      }

      onSaved()
    } catch (err: any) {
      setError(err?.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={SI_MODAL_OVERLAY}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <form
        onSubmit={handleSave}
        className={`${SI_MODAL_PANEL} max-w-7xl flex flex-col`}
        aria-label={isEdit ? 'Edit Debit Note' : 'New Debit Note'}
      >
        <div className="flex items-center justify-between mb-4 flex-shrink-0">
          <div className="flex items-center gap-3">
            <FileText className="text-sky-600" />
            <div>
              <div className={SI_MODAL_TITLE}>{isEdit ? 'Edit Debit Note' : 'New Debit Note'}</div>
              <div className={SI_MODAL_SUBTITLE}>Record supplier debit adjustments and line details.</div>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded hover:bg-slate-100" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && <div className="text-sm text-red-600 mb-2">{error}</div>}

        <div className="overflow-y-auto flex-1 min-h-0 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-3">
              <BranchSupplierSelect
                branchId={branchId}
                supplierId={supplierId}
                onBranchChange={id => setBranchId(id)}
                onSupplierChange={id => setSupplierId(id)}
              />
            </div>

            <div>
              <label className={SI_LABEL}>Note No</label>
              <input value={noteNo} onChange={e => setNoteNo(e.target.value)} className={SI_FIELD} />
            </div>

            <div>
              <label className={SI_LABEL}>Note Date</label>
              <DateInput value={noteDate} onChange={e => setNoteDate(e.target.value)} className={SI_FIELD} />
            </div>

            <div>
              <label className={SI_LABEL}>Total Amount</label>
              <input type="number" step="0.01" value={total} readOnly className={SI_FIELD_READONLY} />
            </div>
          </div>

          <div>
            <label className={SI_LABEL}>Open Supplier Bills (reference)</label>
            <select
              multiple
              value={selectedOpenBills}
              onChange={e => setSelectedOpenBills(Array.from(e.target.selectedOptions).map(o => o.value))}
              className={`${SI_FIELD} h-28`}
            >
              {openBills.map((b: any) => (
                <option key={b.id} value={b.id}>
                  {b.invoice_no} — {b.invoice_date?.slice(0, 10)} — {Number(b.total_amount || 0).toFixed(2)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div className={SI_SECTION_TITLE}>Lines</div>
              <button
                type="button"
                onClick={addLine}
                className={SI_ADD_LINE_BTN}
              >
                <Plus className="w-4 h-4" /> Add Line
              </button>
            </div>

            <div className="border rounded overflow-hidden">
              <table className={SI_FORM_TABLE}>
                <thead className="bg-slate-100 border-b">
                  <tr>
                    <th className={SI_FORM_TH}>Description</th>
                    <th className={`${SI_FORM_TH} text-right`}>Qty</th>
                    <th className={`${SI_FORM_TH} text-right`}>Unit Price</th>
                    <th className={`${SI_FORM_TH} text-center`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={i} className="border-t">
                      <td className="px-2 py-2">
                        <input
                          placeholder="Description"
                          value={l.description ?? ''}
                          onChange={e => updateLine(i, { description: e.target.value })}
                          className="w-full border rounded px-1 py-0.5 text-sm"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          value={l.quantity ?? 0}
                          onChange={e => updateLine(i, { quantity: Number(e.target.value) })}
                          className="w-full border rounded px-1 py-0.5 text-sm text-right"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          step="0.01"
                          value={l.unit_price ?? 0}
                          onChange={e => updateLine(i, { unit_price: Number(e.target.value) })}
                          className="w-full border rounded px-1 py-0.5 text-sm text-right"
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(i)}
                          className="p-1 rounded text-rose-600 hover:bg-rose-50"
                          title="Remove line"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 pt-3 border-t text-right">
              <div className="text-xs font-semibold text-slate-900">Total: {Number(total || 0).toFixed(2)}</div>
            </div>
          </div>
        </div>

        <footer className={`${SI_MODAL_FOOTER} flex-shrink-0`}>
          <button type="button" onClick={onClose} className={SI_BTN_CANCEL}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={SI_BTN_SAVE}>
            {saving ? 'Saving...' : isEdit ? 'Update' : 'Create'}
          </button>
        </footer>
      </form>
    </div>
  )
}
