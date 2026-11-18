/**
 * File: src/components/Finance/PeriodCloseModal.tsx
 * Purpose: Confirmation modal for closing a fiscal period (notes + confirm).
 */

import DateInput from '@/components/common/DateInput'
import React, { useState } from 'react'
import { X, Calendar, Check, History } from 'lucide-react'

/**
 * Props for PeriodCloseModal component
 */
export interface PeriodCloseModalProps {
  /** Visible flag */
  open: boolean
  /** Period id being closed (for display) */
  periodName?: string
  /** Callback when user confirms close (notes and optional closedAt provided) */
  onConfirm: (payload: { notes?: string; closedAt?: string }) => Promise<void> | void
  /** Close/hide modal */
  onClose: () => void
}

/**
 * PeriodCloseModal
 * Purpose: Small confirmation modal to capture optional notes and close date before calling API.
 */
const PeriodCloseModal: React.FC<PeriodCloseModalProps> = ({ open, periodName, onConfirm, onClose }) => {
  const [notes, setNotes] = useState<string>('')
  const [closedAt, setClosedAt] = useState<string>('')

  async function handleConfirm() {
    await onConfirm({ notes: notes || undefined, closedAt: closedAt || undefined })
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded shadow-lg p-4 z-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History size={18} className="text-sky-600" />
            <h3 className="font-semibold">Close Period</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100 bg-transparent">
            <X size={16} />
          </button>
        </div>

        <div className="mt-3 text-sm text-slate-700">
          <p>
            Are you sure you want to close the period <span className="font-medium">{periodName}</span>? Closing will finalise postings for the period.
          </p>

          <div className="mt-3">
            <label className="text-xs text-slate-600">Close date (optional)</label>
            <DateInput
              value={closedAt}
              onChange={(e) => setClosedAt(e.target.value)}
              className="mt-1 w-full border rounded px-2 py-1 text-sm"
            />
          </div>

          <div className="mt-3">
            <label className="text-xs text-slate-600">Notes (optional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="mt-1 w-full border rounded px-2 py-1 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1 rounded border bg-transparent text-sm">Cancel</button>
          <button
            onClick={handleConfirm}
            className="px-3 py-1 rounded bg-emerald-600 text-white text-sm flex items-center gap-2"
          >
            <Check size={14} />
            Confirm Close
          </button>
        </div>
      </div>
    </div>
  )
}

export default PeriodCloseModal