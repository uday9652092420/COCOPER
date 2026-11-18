/**
 * Printable journal entry document for PDF preview / download.
 */

import React from 'react'
import { formatLocalizedAmount, type AmountFormatSettings } from '../../utils/amountFormat'
import type { JournalEntryPayload } from './JournalEntryForm'

interface JournalEntryPrintPreviewProps {
  entry: JournalEntryPayload
  status?: string
  branchName?: string
  amountSettings: AmountFormatSettings
}

const JournalEntryPrintPreview: React.FC<JournalEntryPrintPreviewProps> = ({
  entry,
  status = 'Draft',
  branchName,
  amountSettings,
}) => {
  const totalDebit = (entry.lines || []).reduce((s, l) => s + (Number(l.debit) || 0), 0)
  const totalCredit = (entry.lines || []).reduce((s, l) => s + (Number(l.credit) || 0), 0)
  const fmt = (n: number) => formatLocalizedAmount(n, amountSettings)

  return (
    <div className="journal-entry-print-container bg-white text-slate-900 p-6 max-w-4xl mx-auto">
      <h2 className="text-center text-lg font-bold mb-6">Journal Entry</h2>

      <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm mb-6">
        <div>
          <span className="font-semibold">Voucher / Reference:</span> {entry.reference || '—'}
        </div>
        <div>
          <span className="font-semibold">Date:</span> {entry.date || '—'}
        </div>
        <div>
          <span className="font-semibold">Business Unit:</span> {entry.businessUnitName || entry.businessUnitId || '—'}
        </div>
        <div>
          <span className="font-semibold">Branch:</span> {branchName || '—'}
        </div>
        <div>
          <span className="font-semibold">Entry Type:</span> {entry.entry_type || 'Journal Entry'}
        </div>
        <div>
          <span className="font-semibold">Status:</span> {status}
        </div>
        {entry.description && (
          <div className="col-span-2">
            <span className="font-semibold">Description:</span> {entry.description}
          </div>
        )}
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 p-2 text-left">Account</th>
            <th className="border border-slate-300 p-2 text-left">Narration</th>
            <th className="border border-slate-300 p-2 text-right">Debit</th>
            <th className="border border-slate-300 p-2 text-right">Credit</th>
          </tr>
        </thead>
        <tbody>
          {(entry.lines || []).map((line, idx) => (
            <tr key={line.id || idx}>
              <td className="border border-slate-300 p-2">{line.accountName || line.accountId || '—'}</td>
              <td className="border border-slate-300 p-2">{line.narration || '—'}</td>
              <td className="border border-slate-300 p-2 text-right font-mono">
                {line.debit ? fmt(line.debit) : '—'}
              </td>
              <td className="border border-slate-300 p-2 text-right font-mono">
                {line.credit ? fmt(line.credit) : '—'}
              </td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-bold">
            <td colSpan={2} className="border border-slate-300 p-2 text-right">
              TOTAL
            </td>
            <td className="border border-slate-300 p-2 text-right font-mono">{fmt(totalDebit)}</td>
            <td className="border border-slate-300 p-2 text-right font-mono">{fmt(totalCredit)}</td>
          </tr>
        </tbody>
      </table>

      <p className="text-xs text-slate-500 mt-4 text-right">
        Printed: {new Date().toLocaleString()}
      </p>
    </div>
  )
}

export default JournalEntryPrintPreview
