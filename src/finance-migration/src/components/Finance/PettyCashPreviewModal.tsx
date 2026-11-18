/**
 * File: src/components/Finance/PettyCashPreviewModal.tsx
 * Purpose: Modal to preview the Petty Cash Journal Entry before generation.
 */

import React from 'react'
import { X } from 'lucide-react'

/**
 * PettyLine - single expense line for preview.
 */
export interface PettyLine {
  /** unique account id */
  accountId: string
  /** account code for display */
  accountCode?: string
  /** account name for display */
  accountName?: string
  /** debit amount (expense) */
  amount: number
  /** narration / note */
  narration?: string
}

/**
 * Props for PettyCashPreviewModal
 */
interface Props {
  /** Whether the modal is visible */
  open: boolean
  /** Date of the entry */
  date: string
  /** Reference text */
  reference?: string
  /** Business Unit name (optional) */
  businessUnitName?: string
  /** Cash account used (credit target) */
  cashAccountName?: string
  /** Expense lines to preview */
  lines: PettyLine[]
  /** Called to confirm generation */
  onConfirm: () => void
  /** Called to close/cancel preview */
  onClose: () => void
}

/**
 * PettyCashPreviewModal - displays the composed JE (expense debits + cash credit) for confirmation.
 */
export default function PettyCashPreviewModal({ open, date, reference, businessUnitName, cashAccountName, lines, onConfirm, onClose }: Props) {
  if (!open) return null

  const totalDebit = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0)

  return (
    <div role="dialog" aria-modal="true" aria-label="Preview Petty Cash Journal Entry" className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-[var(--aq-color-overlay)]" onClick={onClose} />
      <div className="aq-surface relative flex max-h-[calc(100vh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)]">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] px-5 py-4">
          <div className="min-w-0">
            <h3 className="aq-heading !m-0 !text-[18px] !leading-[27px]">Preview Petty Cash Journal Entry</h3>
            <p className="aq-muted mt-1 text-xs">Review expense lines and the resulting cash credit before generating the entry{businessUnitName ? ` • ${businessUnitName}` : ''}.</p>
          </div>
          <button type="button" onClick={onClose} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label="Close">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 overflow-auto p-4">
          <div className="mb-3 text-[13px]"><span className="aq-muted">Reference:</span> <span className="font-medium">{reference ?? '-'}</span></div>
          <div className="mb-3 text-[13px]"><span className="aq-muted">Date:</span> <span className="font-medium">{date}</span></div>

          <div className="overflow-hidden rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)]">
            <div className="grid grid-cols-12 gap-2 border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-3 py-2 text-[11px] font-normal text-[var(--aq-color-muted)]">
              <div className="col-span-6">Account</div>
              <div className="col-span-4 text-end">Debit</div>
              <div className="col-span-2 text-end">Narration</div>
            </div>

            {lines.map((l) => (
              <div key={l.accountId} className="grid grid-cols-12 items-center gap-2 border-b border-[var(--aq-color-border)] px-3 py-2 text-[13px]">
                <div className="col-span-6 min-w-0">
                  <div className="font-medium">{l.accountCode ?? ''} — {l.accountName}</div>
                </div>
                <div className="col-span-4 text-end font-[var(--aq-font-mono)] tabular-nums">{(l.amount || 0).toFixed(2)}</div>
                <div className="col-span-2 truncate text-end">{l.narration ?? ''}</div>
              </div>
            ))}

            <div className="grid grid-cols-12 items-center gap-2 bg-[var(--aq-color-surface-subtle)] px-3 py-2 text-[13px] font-medium">
              <div className="col-span-6">Cash / Bank (Credit)</div>
              <div className="col-span-4 text-end font-[var(--aq-font-mono)] tabular-nums">{totalDebit.toFixed(2)}</div>
              <div className="col-span-2 truncate text-end">{cashAccountName ?? '-'}</div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] px-5 py-4">
          <button type="button" onClick={onClose} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs">Cancel</button>
          <button type="button" onClick={onConfirm} className="aq-button aq-button--success h-[38px] !min-h-[38px] !px-[13px] !text-xs">
            Confirm &amp; Generate
          </button>
        </div>
      </div>
    </div>
  )
}