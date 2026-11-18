
/**
 * File: src/components/Reports/ConsolidatedProfitLoss.tsx
 * Purpose: Aggregated income statement for the entire organization.
 */

import React from 'react'
import { TrendingUp, Download, Printer, PieChart } from 'lucide-react'
import { Button } from '../ui/button'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'

/**
 * ConsolidatedProfitLoss - Comparative P&L view.
 */
export default function ConsolidatedProfitLoss() {
  const businessUnits = useBusinessUnitsStore((s) => s.businessUnits)

  const getMockPL = () => ({
    income: 120000 + (Math.random() * 50000),
    expense: 80000 + (Math.random() * 20000)
  })

  const plData = businessUnits.map(bu => {
    const data = getMockPL()
    return {
      id: bu.id,
      name: bu.name,
      income: data.income,
      expense: data.expense,
      profit: data.income - data.expense
    }
  })

  const grandTotals = plData.reduce((acc, curr) => ({
    income: acc.income + curr.income,
    expense: acc.expense + curr.expense,
    profit: acc.profit + curr.profit
  }), { income: 0, expense: 0, profit: 0 })

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Consolidated Profit & Loss</h1>
          <p className="text-slate-500">Operational performance comparison for the current fiscal year.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="bg-transparent"><PieChart size={14} className="mr-2" /> View Analytics</Button>
          <Button className="bg-emerald-600 text-white"><Download size={14} className="mr-2" /> Export PDF</Button>
        </div>
      </div>

      <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="px-6 py-4 text-left font-bold text-slate-700 uppercase tracking-wider">Metrics</th>
                {plData.map(bu => (
                  <th key={bu.id} className="px-6 py-4 text-right font-bold text-slate-700">{bu.name}</th>
                ))}
                <th className="px-6 py-4 text-right font-bold text-emerald-700 bg-emerald-50">Grand Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              <tr>
                <td className="px-6 py-4 text-slate-600">Total Income</td>
                {plData.map(bu => (
                  <td key={bu.id} className="px-6 py-4 text-right font-mono">${bu.income.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                ))}
                <td className="px-6 py-4 text-right font-bold text-slate-900 bg-slate-50/50">${grandTotals.income.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              </tr>
              <tr>
                <td className="px-6 py-4 text-slate-600">Total Expenses</td>
                {plData.map(bu => (
                  <td key={bu.id} className="px-6 py-4 text-right font-mono text-rose-600">(${bu.expense.toLocaleString(undefined, { maximumFractionDigits: 0 })})</td>
                ))}
                <td className="px-6 py-4 text-right font-bold text-rose-600 bg-slate-50/50">(${grandTotals.expense.toLocaleString(undefined, { maximumFractionDigits: 0 })})</td>
              </tr>
              <tr className="bg-emerald-50/30">
                <td className="px-6 py-4 font-bold text-emerald-800">NET PROFIT / (LOSS)</td>
                {plData.map(bu => (
                  <td key={bu.id} className="px-6 py-4 text-right font-bold text-emerald-700">${bu.profit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                ))}
                <td className="px-6 py-4 text-right font-black text-emerald-900 bg-emerald-100/50">${grandTotals.profit.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
