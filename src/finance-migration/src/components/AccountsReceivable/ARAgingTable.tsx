/**
 * File: src/components/AccountsReceivable/ARAgingTable.tsx
 * Purpose: Aging table and bucket calculations for AR Aging Report.
 */

import React from 'react'
import { Clock } from 'lucide-react'

/**
 * ARInvoice
 * Purpose: Represents a simplified AR invoice used for aging.
 */
export interface ARInvoice {
  id: string
  invoiceNo: string
  date: string
  dueDate: string
  customerName: string
  customerTRN?: string
  currency: string
  amount: number
  outstanding: number
  branch?: string
  vatAmount?: number
}

/**
 * Props for ARAgingTable
 */
export interface ARAgingTableProps {
  invoices: ARInvoice[]
  onOpenInvoice: (inv: ARInvoice) => void
}

/**
 * bucketKey
 * Purpose: Map invoice age (days) to string bucket keys
 */
function bucketKey(days: number) {
  if (days <= 0) return 'Current'
  if (days <= 30) return '1-30'
  if (days <= 60) return '31-60'
  if (days <= 90) return '61-90'
  return '>90'
}

/**
 * ARAgingTable
 * Purpose: Render bucketed aging table and totals.
 */
export const ARAgingTable: React.FC<ARAgingTableProps> = ({ invoices, onOpenInvoice }) => {
  const now = new Date()
  const buckets: Record<string, { total: number; items: ARInvoice[] }> = {
    Current: { total: 0, items: [] },
    '1-30': { total: 0, items: [] },
    '31-60': { total: 0, items: [] },
    '61-90': { total: 0, items: [] },
    '>90': { total: 0, items: [] }
  }

  for (const inv of invoices) {
    const due = new Date(inv.dueDate)
    const diff = Math.floor((now.getTime() - due.getTime()) / (1000 * 60 * 60 * 24))
    const key = bucketKey(diff)
    buckets[key].total += inv.outstanding
    buckets[key].items.push(inv)
  }

  const totalOutstanding = Object.values(buckets).reduce((s, b) => s + b.total, 0)

  const bucketColor = (k: string) => {
    switch (k) {
      case 'Current':
        return 'bg-emerald-100 text-emerald-800'
      case '1-30':
        return 'bg-sky-100 text-sky-800'
      case '31-60':
        return 'bg-amber-100 text-amber-800'
      case '61-90':
        return 'bg-orange-100 text-orange-800'
      case '>90':
        return 'bg-rose-100 text-rose-800'
      default:
        return 'bg-slate-100'
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        {Object.keys(buckets).map(k => (
          <div key={k} className={`p-3 rounded border ${bucketColor(k)}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Clock className="w-4 h-4" />
                <div>{k}</div>
              </div>
              <div className="text-right text-sm font-mono">{buckets[k].total.toFixed(2)}</div>
            </div>
            <div className="text-xs text-slate-700 mt-1">{buckets[k].items.length} invoices</div>
          </div>
        ))}
      </div>

      <div className="bg-white border rounded overflow-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-2 text-left">Invoice</th>
              <th className="px-4 py-2 text-left">Date</th>
              <th className="px-4 py-2 text-left">Customer</th>
              <th className="px-4 py-2 text-left">TRN</th>
              <th className="px-4 py-2 text-left">Currency</th>
              <th className="px-4 py-2 text-right">Outstanding</th>
              <th className="px-4 py-2 text-left">Bucket</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map(inv => {
              const due = new Date(inv.dueDate)
              const diff = Math.floor((new Date().getTime() - due.getTime()) / (1000 * 60 * 60 * 24))
              const key = bucketKey(diff)
              return (
                <tr key={inv.id} className="border-t hover:bg-slate-50">
                  <td className="px-4 py-2 font-mono text-xs">
                    <button onClick={() => onOpenInvoice(inv)} className="text-sky-600 hover:underline">{inv.invoiceNo}</button>
                  </td>
                  <td className="px-4 py-2">{inv.date}</td>
                  <td className="px-4 py-2">{inv.customerName}</td>
                  <td className="px-4 py-2">{inv.customerTRN || '-'}</td>
                  <td className="px-4 py-2">{inv.currency}</td>
                  <td className="px-4 py-2 text-right">{inv.outstanding.toFixed(2)}</td>
                  <td className="px-4 py-2">{key}</td>
                </tr>
              )
            })}
            {invoices.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No invoices</td></tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50">
              <td colSpan={5} className="px-4 py-2 font-semibold">Total Outstanding</td>
              <td className="px-4 py-2 text-right font-mono font-semibold">{totalOutstanding.toFixed(2)}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

export default ARAgingTable