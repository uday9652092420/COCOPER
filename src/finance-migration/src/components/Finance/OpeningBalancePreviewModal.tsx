/**
 * File: src/components/Finance/OpeningBalancePreviewModal.tsx
 * Purpose: Modal to preview the Opening Journal Entry before generation.
 */

import React from 'react'
import { X } from 'lucide-react'

/**
 * AccountBalance - represents opening balance for a single account row.
 */
export interface AccountBalance {
  /** Account unique id */
  accountId: string
  /** Account code for display */
  accountCode?: string
  /** Account name for display */
  accountName?: string
  /** Debit amount */
  debit: number
  /** Credit amount */
  credit: number
}

/**
 * Props for OpeningBalancePreviewModal
 */
interface Props {
  /** Whether the modal is visible */
  open: boolean
  /** Lines to preview (non-zero balances) */
  lines: AccountBalance[]
  /** Total debit */
  totalDebit: number
  /** Total credit */
  totalCredit: number
  /** Optional Business Unit name to show in preview */
  businessUnitName?: string
  /** Called when user confirms generation */
  onConfirm: () => void
  /** Called to close/cancel preview */
  onClose: () => void
}

/**
 * OpeningBalancePreviewModal - shows a compact preview of the JE that will be generated.
 * - Lists non-zero lines (account name + amounts)
 * - Shows totals and a confirm button.
 */
export default function OpeningBalancePreviewModal({
  open,
  lines,
  totalDebit,
  totalCredit,
  businessUnitName,
  onConfirm,
  onClose
}: Props) {
  if (!open) return null

  return (
    <div role="dialog" aria-modal className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-2xl bg-white rounded-lg shadow-lg border">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Preview Opening Journal Entry</h3>
            <p className="text-sm text-slate-500">Review lines and totals before generating the Opening Journal Entry{businessUnitName ? ` • ${businessUnitName}` : ''}.</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-700" />
          </button>
        </div>

        <div className="p-4 max-h-[60vh] overflow-auto">
          <div className="mb-3 text-sm text-slate-600">Lines to be included ({lines.length})</div>

          <div className="border rounded overflow-hidden">
            <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-slate-50 text-xs text-slate-600 font-semibold">
              <div className="col-span-6">Account</div>
              <div className="col-span-3 text-right">Debit</div>
              <div className="col-span-3 text-right">Credit</div>
            </div>

            {lines.map((l) => (
              <div key={l.accountId} className="grid grid-cols-12 gap-2 px-3 py-2 border-t text-sm items-center">
                <div className="col-span-6">
                  <div className="font-medium">{l.accountCode ?? ''} — {l.accountName}</div>
                </div>
                <div className="col-span-3 text-right font-mono">{(l.debit || 0).toFixed(2)}</div>
                <div className="col-span-3 text-right font-mono">{(l.credit || 0).toFixed(2)}</div>
              </div>
            ))}

            <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-white font-semibold border-t">
              <div className="col-span-6">Totals</div>
              <div className="col-span-3 text-right font-mono">{totalDebit.toFixed(2)}</div>
              <div className="col-span-3 text-right font-mono">{totalCredit.toFixed(2)}</div>
            </div>
          </div>
        </div>

        <div className="px-4 py-3 border-t flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-md border text-sm bg-white">Cancel</button>
          <button onClick={onConfirm} className="px-4 py-2 rounded-md bg-emerald-600 text-white text-sm">Confirm & Generate</button>
        </div>
      </div>
    </div>
  )
}