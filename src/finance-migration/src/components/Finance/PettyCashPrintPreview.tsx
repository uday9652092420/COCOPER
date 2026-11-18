/**
 * Printable petty cash entry document for PDF preview / download.
 * Same pattern as JournalEntryPrintPreview and OpeningBalancePrintPreview.
 */

import React from 'react'
import { formatLocalizedAmount, type AmountFormatSettings } from '../../utils/amountFormat'

export interface PettyCashPrintLine {
  accountCode: string
  accountName: string
  supplierName?: string
  costCenterName?: string
  debit: number
  credit: number
  narration?: string
}

export interface PettyCashPrintPayload {
  reference: string
  date: string
  businessUnitName: string
  branchName: string
  description?: string
  status: string
  lines: PettyCashPrintLine[]
}

interface PettyCashPrintPreviewProps {
  entry: PettyCashPrintPayload
  amountSettings: AmountFormatSettings
}

const PettyCashPrintPreview: React.FC<PettyCashPrintPreviewProps> = ({
  entry,
  amountSettings,
}) => {
  const totalDebit = (entry.lines || []).reduce((s, l) => s + (Number(l.debit) || 0), 0)
  const totalCredit = (entry.lines || []).reduce((s, l) => s + (Number(l.credit) || 0), 0)
  const fmt = (n: number) => formatLocalizedAmount(n, amountSettings)

  return (
    <div className="petty-cash-print-container bg-white text-slate-900 p-6 max-w-4xl mx-auto">
      <h2 className="text-center text-lg font-bold mb-6">Petty Cash Entry</h2>

      <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm mb-6">
        <div>
          <span className="font-semibold">Reference:</span> {entry.reference || '—'}
        </div>
        <div>
          <span className="font-semibold">Date:</span> {entry.date || '—'}
        </div>
        <div>
          <span className="font-semibold">Business Unit:</span> {entry.businessUnitName || '—'}
        </div>
        <div>
          <span className="font-semibold">Branch:</span> {entry.branchName || '—'}
        </div>
        <div>
          <span className="font-semibold">Status:</span> {entry.status || 'Draft'}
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
            <th className="border border-slate-300 p-2 text-left">Account Name</th>
            <th className="border border-slate-300 p-2 text-left">Supplier</th>
            <th className="border border-slate-300 p-2 text-left">Cost Centre</th>
            <th className="border border-slate-300 p-2 text-left">Narration</th>
            <th className="border border-slate-300 p-2 text-right">Debit</th>
            <th className="border border-slate-300 p-2 text-right">Credit</th>
            
          </tr>
        </thead>
        <tbody>
          {(entry.lines || []).map((line, idx) => (
            <tr key={idx}>
              <td className="border border-slate-300 p-2">{line.accountCode || '—'}</td>
              <td className="border border-slate-300 p-2">{line.accountName || '—'}</td>
              <td className="border border-slate-300 p-2">{line.supplierName || '—'}</td>
              <td className="border border-slate-300 p-2">{line.costCenterName || '—'}</td>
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
            <td colSpan={5} className="border border-slate-300 p-2 text-right">
              TOTAL
            </td>
            <td className="border border-slate-300 p-2 text-right font-mono">{fmt(totalDebit)}</td>
            <td className="border border-slate-300 p-2 text-right font-mono">{fmt(totalCredit)}</td>
            {/* <td className="border border-slate-300 p-2" /> */}
          </tr>
        </tbody>
      </table>

      <p className="text-xs text-slate-500 mt-4 text-right">
        Printed: {new Date().toLocaleString()}
      </p>
    </div>
  )
}

export default PettyCashPrintPreview
