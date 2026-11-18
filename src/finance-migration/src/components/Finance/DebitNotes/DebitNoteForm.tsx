/**
 * File: src/components/Finance/DebitNotes/DebitNoteForm.tsx
 * Purpose: Create/Edit form for a Debit Note. Minimal fields included for quick wiring.
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useState } from 'react'
import type { DebitNote } from '../../../services/accountsPayableApi'
import { AP_API } from '../../../services/accountsPayableApi'

/**
 * DebitNoteFormProps
 * Purpose: Props for DebitNoteForm component.
 */
interface DebitNoteFormProps {
  initial?: DebitNote
  onSaved: () => void
  onClose: () => void
}

/**
 * DebitNoteForm
 * Purpose: Modal form used to create or edit debit notes.
 */
export default function DebitNoteForm({ initial, onSaved, onClose }: DebitNoteFormProps) {
  const isEdit = Boolean(initial?.id)
  const [supplierId, setSupplierId] = useState(initial?.supplier_id ?? '')
  const [noteNo, setNoteNo] = useState(initial?.note_no ?? '')
  const [noteDate, setNoteDate] = useState(initial?.note_date?.slice(0, 10) ?? new Date().toISOString().slice(0, 10))
  const [total, setTotal] = useState<string>(initial?.total_amount?.toString() ?? '0')
  const [reason, setReason] = useState(initial?.reason ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initial) {
      setSupplierId(initial.supplier_id)
      setNoteNo(initial.note_no)
      setNoteDate(initial.note_date?.slice(0, 10) ?? noteDate)
      setTotal(String(initial.total_amount ?? '0'))
      setReason(initial.reason ?? '')
    }
  }, [initial])

  /**
   * handleSave - Create or update debit note via API.
   */
  async function handleSave(e?: React.FormEvent) {
    e?.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload: Partial<DebitNote> = {
        supplier_id: supplierId,
        note_no: noteNo,
        note_date: noteDate,
        total_amount: Number(total || 0),
        reason: reason || undefined,
      }

      if (isEdit && initial?.id) {
        await AP_API.debitNotes.updateDebitNote(initial.id, payload)
      } else {
        await AP_API.debitNotes.createDebitNote(payload as DebitNote)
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
      <form
        onSubmit={handleSave}
        className="relative bg-white rounded-lg shadow-lg w-full max-w-xl p-6 z-10"
        aria-label={isEdit ? 'Edit Debit Note' : 'New Debit Note'}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium">{isEdit ? 'Edit Debit Note' : 'New Debit Note'}</h3>
          <button type="button" onClick={onClose} className="text-sm text-gray-500">Close</button>
        </div>

        {error && <div className="text-sm text-red-600 mb-2">{error}</div>}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <div className="text-xs text-gray-600 mb-1">Supplier ID</div>
            <input value={supplierId} onChange={e => setSupplierId(e.target.value)} className="w-full border rounded px-2 py-1" />
          </label>

          <label className="block">
            <div className="text-xs text-gray-600 mb-1">Note No</div>
            <input value={noteNo} onChange={e => setNoteNo(e.target.value)} className="w-full border rounded px-2 py-1" />
          </label>

          <label className="block">
            <div className="text-xs text-gray-600 mb-1">Note Date</div>
            <DateInput value={noteDate} onChange={e => setNoteDate(e.target.value)} className="w-full border rounded px-2 py-1" />
          </label>

          <label className="block">
            <div className="text-xs text-gray-600 mb-1">Total Amount</div>
            <input type="number" step="0.01" value={total} onChange={e => setTotal(e.target.value)} className="w-full border rounded px-2 py-1" />
          </label>

          <label className="block col-span-2">
            <div className="text-xs text-gray-600 mb-1">Reason / Notes</div>
            <textarea value={reason} onChange={e => setReason(e.target.value)} className="w-full border rounded px-2 py-1" rows={3} />
          </label>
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