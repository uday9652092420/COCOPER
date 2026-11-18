/**
 * File: src/components/AccountsReceivable/ARAgingReportModal.tsx
 * Purpose: Modal to show invoice details and perform finance update placeholder.
 */

import React from 'react'
import { X, Check, Download } from 'lucide-react'
import type { ARInvoice } from './ARAgingTable'

/**
 * Props for ARAgingReportModal
 */
interface ARAgingReportModalProps {
  open: boolean
  invoice: ARInvoice | null
  onClose: () => void
  onPostAdjustment?: (invoice: ARInvoice, adjustment: number) => void
}

/**
 * ARAgingReportModal
 * Purpose: Display invoice detail and allow posting a simple adjustment (mock finance update).
 */
export const ARAgingReportModal: React.FC<ARAgingReportModalProps> = ({ open, invoice, onClose, onPostAdjustment }) => {
  const [adjust, setAdjust] = React.useState<number>(0)

  React.useEffect(() => {
    if (invoice) setAdjust(0)
  }, [invoice])

  if (!open || !invoice) return null

  /**
   * handlePost
   * Purpose: Trigger mock finance update with adjustment
   */
  function handlePost() {
    if (adjust === 0) {
      if (!confirm('Post with zero adjustment? This will mark as no-change.')) return
    }
    onPostAdjustment?.(invoice, adjust)
    onClose()
    alert('Finance update simulated (mock). Replace with real API to post AR/GL entries.')
  }

  function handleExport() {
    const payload = { invoice, exportedAt: new Date().toISOString() }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${invoice.invoiceNo}-aging.json`
    a.click()
    URL.revokeObjectURL(url)
    alert('Invoice export (mock) generated.')
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-6">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white rounded-lg shadow-lg border p-4 z-10 overflow-auto max-h-[90vh]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="font-semibold text-slate-800">Invoice {invoice.invoiceNo}</div>
            <div className="text-sm text-slate-500">Details & post adjustment</div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onClose} className="p-2 rounded hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <div className="text-xs text-slate-600">Date</div>
            <div className="font-medium">{invoice.date}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">Due Date</div>
            <div className="font-medium">{invoice.dueDate}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">Customer</div>
            <div className="font-medium">{invoice.customerName}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">Customer TRN</div>
            <div className="font-medium">{invoice.customerTRN || '-'}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">Currency</div>
            <div className="font-medium">{invoice.currency}</div>
          </div>
          <div>
            <div className="text-xs text-slate-600">Outstanding</div>
            <div className="font-semibold font-mono">{invoice.outstanding.toFixed(2)}</div>
          </div>
        </div>

        <div className="mb-4">
          <label className="text-xs text-slate-600">Adjustment Amount (positive to reduce outstanding)</label>
          <input type="number" value={adjust} onChange={e => setAdjust(Number(e.target.value))} className="w-full border rounded px-3 py-2 mt-1" />
          <div className="text-xs text-slate-500 mt-1">Posting will simulate updating AR and GL entries. For production replace with finance API.</div>
        </div>

        <div className="flex items-center gap-2 justify-end">
          <button onClick={handleExport} className="px-3 py-1 rounded border bg-white hover:bg-slate-50 flex items-center gap-2">
            <Download className="w-4 h-4" /> Export
          </button>
          <button onClick={handlePost} className="px-3 py-1 rounded bg-emerald-700 text-white flex items-center gap-2 hover:bg-emerald-800">
            <Check className="w-4 h-4" /> Post Adjustment
          </button>
        </div>
      </div>
    </div>
  )
}

export default ARAgingReportModal