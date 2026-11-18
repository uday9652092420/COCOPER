/**
 * Printable opening balance document for PDF preview / download (same pattern as Journal Entry).
 */

import React from 'react'
import { formatLocalizedAmount, type AmountFormatSettings } from '../../utils/amountFormat'

export interface OpeningBalancePrintLine {
  accountCode: string
  accountName: string
  debit: number
  credit: number
  narration?: string
  costCenterName?: string
}

export interface OpeningBalancePrintPayload {
  voucherNumber: string
  voucherDate: string
  businessUnitName: string
  branchName: string
  remarks?: string
  status: string
  postedBy?: string
  postedAt?: string
  lines: OpeningBalancePrintLine[]
}

interface OpeningBalancePrintPreviewProps {
  entry: OpeningBalancePrintPayload
  amountSettings: AmountFormatSettings
}

const OpeningBalancePrintPreview: React.FC<OpeningBalancePrintPreviewProps> = ({
  entry,
  amountSettings,
}) => {
  const totalDebit = (entry.lines || []).reduce((s, l) => s + (Number(l.debit) || 0), 0)
  const totalCredit = (entry.lines || []).reduce((s, l) => s + (Number(l.credit) || 0), 0)
  const fmt = (n: number) => formatLocalizedAmount(n, amountSettings)

  return (
    <div className="opening-balance-print-container bg-white text-slate-900 p-6 max-w-4xl mx-auto">
      <h2 className="text-center text-lg font-bold mb-6">Opening Balance</h2>

      <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm mb-6">
        <div>
          <span className="font-semibold">Voucher Number:</span> {entry.voucherNumber || '—'}
        </div>
        <div>
          <span className="font-semibold">Voucher Date:</span> {entry.voucherDate || '—'}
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
        {entry.remarks && (
          <div className="col-span-2">
            <span className="font-semibold">Remarks:</span> {entry.remarks}
          </div>
        )}
        {entry.status === 'Posted' && entry.postedBy && (
          <div className="col-span-2 text-emerald-700">
            <span className="font-semibold">Posted:</span> {entry.postedBy}
            {entry.postedAt ? ` on ${new Date(entry.postedAt).toLocaleString()}` : ''}
          </div>
        )}
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 p-2 text-left">Account</th>
            <th className="border border-slate-300 p-2 text-left">Account Name</th>
            <th className="border border-slate-300 p-2 text-right">Debit</th>
            <th className="border border-slate-300 p-2 text-right">Credit</th>
            <th className="border border-slate-300 p-2 text-left">Narration</th>
            <th className="border border-slate-300 p-2 text-left">Cost Centre</th>
          </tr>
        </thead>
        <tbody>
          {(entry.lines || []).map((line, idx) => (
            <tr key={idx}>
              <td className="border border-slate-300 p-2">{line.accountCode || '—'}</td>
              <td className="border border-slate-300 p-2">{line.accountName || '—'}</td>
              <td className="border border-slate-300 p-2 text-right font-mono">
                {line.debit ? fmt(line.debit) : '—'}
              </td>
              <td className="border border-slate-300 p-2 text-right font-mono">
                {line.credit ? fmt(line.credit) : '—'}
              </td>
              <td className="border border-slate-300 p-2">{line.narration || '—'}</td>
              <td className="border border-slate-300 p-2">{line.costCenterName || '—'}</td>
            </tr>
          ))}
          <tr className="bg-slate-50 font-bold">
            <td colSpan={2} className="border border-slate-300 p-2 text-right">
              TOTAL
            </td>
            <td className="border border-slate-300 p-2 text-right font-mono">{fmt(totalDebit)}</td>
            <td className="border border-slate-300 p-2 text-right font-mono">{fmt(totalCredit)}</td>
            <td colSpan={2} className="border border-slate-300 p-2" />
          </tr>
        </tbody>
      </table>

      <p className="text-xs text-slate-500 mt-4 text-right">
        Printed: {new Date().toLocaleString()}
      </p>
    </div>
  )
}

export default OpeningBalancePrintPreview
