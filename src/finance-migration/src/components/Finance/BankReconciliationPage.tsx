/**
 * File: src/components/Finance/BankReconciliationPage.tsx
 * Purpose: Tool for matching bank statements with internal ledger records.
 */

import React, { useState } from 'react'
import { Scale, CheckCircle2, AlertCircle, Search, Landmark, ArrowRight, Check } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { Badge } from '../ui/badge'
import { useBankAccountStore } from '../../stores/bankAccountStore'
import { toast } from 'sonner'

/**
 * BankReconciliationPage - Interactive reconciliation workspace.
 */
export default function BankReconciliationPage() {
  const { accounts } = useBankAccountStore()
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '')
  
  // Simulated uncleared transactions
  const [transactions, setTransactions] = useState([
    { id: '1', date: '2023-12-15', desc: 'Office Supplies - Amazon', amount: -150.20, status: 'unmatched' },
    { id: '2', date: '2023-12-16', desc: 'Customer Payment - Acme Corp', amount: 2400.00, status: 'unmatched' },
    { id: '3', date: '2023-12-17', desc: 'Monthly Rent Payment', amount: -3200.00, status: 'unmatched' },
    { id: '4', date: '2023-12-18', desc: 'POS Sales - Daily Batch', amount: 840.50, status: 'unmatched' }
  ])

  const selectedAccount = accounts.find(a => a.id === selectedAccountId)
  const clearedCount = transactions.filter(t => t.status === 'matched').length
  const totalUnmatched = transactions.filter(t => t.status === 'unmatched').length

  /**
   * handleMatch - Marks a transaction as matched.
   */
  const handleMatch = (id: string) => {
    setTransactions(prev => prev.map(t => t.id === id ? { ...t, status: 'matched' } : t))
    toast.success("Transaction matched successfully")
  }

  return (
    <div className="p-6 space-y-6 animate-in slide-in-from-bottom-2 duration-500">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="text-sky-600" size={24} />
            Bank Reconciliation
          </h1>
          <p className="text-slate-500">Reconcile ledger entries with your bank statement.</p>
        </div>
        <div className="flex gap-2">
          <select 
            className="h-10 border rounded-md px-3 text-sm bg-white outline-none focus:ring-2 focus:ring-sky-500"
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
          >
            {accounts.map(acc => (
              <option key={acc.id} value={acc.id}>{acc.name} - {acc.accountNumber}</option>
            ))}
          </select>
          <Button className="bg-sky-600 hover:bg-sky-700">
            Import Statement
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white border rounded-xl shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase">System Balance</p>
          <p className="text-xl font-bold text-slate-900">${selectedAccount?.balance.toLocaleString()}</p>
        </div>
        <div className="p-4 bg-white border rounded-xl shadow-sm">
          <p className="text-xs font-bold text-slate-400 uppercase">Statement Balance</p>
          <div className="flex items-center gap-2">
             <Input className="h-7 text-sm font-bold w-32 border-dashed" defaultValue={selectedAccount?.balance} />
             <Button variant="ghost" size="icon" className="h-7 w-7 bg-transparent"><Check size={14} /></Button>
          </div>
        </div>
        <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl">
          <p className="text-xs font-bold text-emerald-800 uppercase">Cleared Items</p>
          <p className="text-xl font-bold text-emerald-900">{clearedCount} Transactions</p>
        </div>
        <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl">
          <p className="text-xs font-bold text-amber-800 uppercase">Difference</p>
          <p className="text-xl font-bold text-amber-900">$0.00</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border shadow-sm overflow-hidden">
        <div className="p-4 border-b bg-slate-50/50 flex justify-between items-center">
          <h3 className="font-bold text-slate-700">Unmatched Ledger Transactions</h3>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <Input placeholder="Search transaction..." className="pl-9 h-8 text-xs bg-white" />
          </div>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[120px]">Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map(t => (
              <TableRow key={t.id} className={t.status === 'matched' ? 'bg-slate-50 opacity-50' : ''}>
                <TableCell className="text-slate-500">{t.date}</TableCell>
                <TableCell className="font-medium">{t.desc}</TableCell>
                <TableCell className={`text-right font-mono ${t.amount < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {t.amount < 0 ? '-' : '+'}${Math.abs(t.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </TableCell>
                <TableCell>
                  {t.status === 'matched' ? (
                    <Badge className="bg-emerald-100 text-emerald-700"><CheckCircle2 size={12} className="mr-1" /> Matched</Badge>
                  ) : (
                    <Badge variant="outline" className="bg-transparent text-amber-600 border-amber-200">Uncleared</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {t.status === 'unmatched' && (
                    <Button 
                      size="sm" 
                      variant="outline" 
                      className="bg-transparent text-xs h-7 hover:bg-sky-50 hover:text-sky-700"
                      onClick={() => handleMatch(t.id)}
                    >
                      Match Statement <ArrowRight size={12} className="ml-1" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="p-4 bg-slate-900 rounded-xl text-white flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white/10 rounded-lg"><AlertCircle size={20} /></div>
          <div>
            <p className="font-bold">Finalize Reconciliation</p>
            <p className="text-xs text-slate-400">Confirm that system balance and statement balance match exactly.</p>
          </div>
        </div>
        <Button disabled={totalUnmatched > 0} className="bg-emerald-500 hover:bg-emerald-600 text-white">
          Confirm & Reconcile
        </Button>
      </div>
    </div>
  )
}
