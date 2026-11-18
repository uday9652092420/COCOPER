
/**
 * File: src/components/Reports/ConsolidatedBalanceSheet.tsx
 * Purpose: Provides a side-by-side financial comparison of all Business Units.
 */

import React from 'react'
import { Library, Download, Printer, Share2 } from 'lucide-react'
import { Button } from '../ui/button'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'

/**
 * ConsolidatedBalanceSheet - Aggregates Asset/Liability data across BUs.
 */
export default function ConsolidatedBalanceSheet() {
  const businessUnits = useBusinessUnitsStore((s) => s.businessUnits)

  // Mock data generator for BUs
  const getMockData = (buId: string) => ({
    assets: 50000 + (Math.random() * 20000),
    liabilities: 20000 + (Math.random() * 5000),
    equity: 30000 + (Math.random() * 10000)
  })

  const consolidatedData = businessUnits.map(bu => ({
    id: bu.id,
    name: bu.name,
    ...getMockData(bu.id)
  }))

  const totals = consolidatedData.reduce((acc, curr) => ({
    assets: acc.assets + curr.assets,
    liabilities: acc.liabilities + curr.liabilities,
    equity: acc.equity + curr.equity
  }), { assets: 0, liabilities: 0, equity: 0 })

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Consolidated Balance Sheet</h1>
          <p className="text-slate-500">Aggregated financial position across {businessUnits.length} Business Units.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="bg-transparent"><Printer size={14} className="mr-2" /> Print</Button>
          <Button className="bg-slate-900 text-white"><Download size={14} className="mr-2" /> Export Excel</Button>
        </div>
      </div>

      <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="px-6 py-4 text-left font-bold text-slate-700">Account Category</th>
                {consolidatedData.map(bu => (
                  <th key={bu.id} className="px-6 py-4 text-right font-bold text-slate-700">{bu.name}</th>
                ))}
                <th className="px-6 py-4 text-right font-bold text-indigo-700 bg-indigo-50/50">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr>
                <td className="px-6 py-4 font-medium text-emerald-700">TOTAL ASSETS</td>
                {consolidatedData.map(bu => (
                  <td key={bu.id} className="px-6 py-4 text-right font-mono">${bu.assets.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                ))}
                <td className="px-6 py-4 text-right font-bold text-emerald-700 bg-emerald-50/20">${totals.assets.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              </tr>
              <tr>
                <td className="px-6 py-4 font-medium text-rose-700">TOTAL LIABILITIES</td>
                {consolidatedData.map(bu => (
                  <td key={bu.id} className="px-6 py-4 text-right font-mono">${bu.liabilities.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                ))}
                <td className="px-6 py-4 text-right font-bold text-rose-700 bg-rose-50/20">${totals.liabilities.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              </tr>
              <tr className="bg-slate-50/50">
                <td className="px-6 py-4 font-medium text-slate-900">NET EQUITY</td>
                {consolidatedData.map(bu => (
                  <td key={bu.id} className="px-6 py-4 text-right font-mono">${bu.equity.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                ))}
                <td className="px-6 py-4 text-right font-bold text-slate-900 bg-slate-100">${totals.equity.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
