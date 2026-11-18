/**
 * File: src/components/Finance/BudgetModal.tsx
 * Purpose: Modal form to create or edit a Budget with optional Business Unit scope.
 */

import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'

/**
 * Props for BudgetModal.
 */
interface Props {
  open: boolean
  initial?: {
    id?: string
    name?: string
    amount?: number
    businessUnitId?: string | null
    businessUnitName?: string | null
  } | null
  onSave: (payload: { name: string; amount: number; businessUnitId?: string | null; businessUnitName?: string | null }, id?: string) => void
  onClose: () => void
}

/**
 * BudgetModal - modal component to create/edit budgets.
 */
export default function BudgetModal({ open, initial = null, onSave, onClose }: Props) {
  const businessUnits = useBusinessUnitsStore((s) => s.businessUnits)

  const [name, setName] = useState('')
  const [amount, setAmount] = useState<number | ''>('')
  const [businessUnitId, setBusinessUnitId] = useState<string | null>(null)

  useEffect(() => {
    if (initial) {
      setName(initial.name ?? '')
      setAmount(typeof initial.amount === 'number' ? initial.amount : '')
      setBusinessUnitId(initial.businessUnitId ?? null)
    } else {
      setName('')
      setAmount('')
      setBusinessUnitId(null)
    }
  }, [initial, open])

  if (!open) return null

  /**
   * handleSave - validate and call onSave
   */
  function handleSave() {
    if (!name.trim()) {
      window.alert('Name is required.')
      return
    }
    const amt = typeof amount === 'number' ? amount : parseFloat(String(amount || '0'))
    if (isNaN(amt) || amt <= 0) {
      window.alert('Enter a valid positive amount.')
      return
    }
    const payload = {
      name: name.trim(),
      amount: amt,
      businessUnitId: businessUnitId ?? null,
      businessUnitName: businessUnitId ? (businessUnits.find((b) => b.id === businessUnitId)?.name ?? null) : null
    }
    onSave(payload, initial?.id)
  }

  return (
    <div role="dialog" aria-modal className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-lg shadow-lg border">
        <div className="px-4 py-3 border-b flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">{initial ? 'Edit Budget' : 'New Budget'}</h3>
            <p className="text-sm text-slate-500">Define budget name, amount and optional Business Unit scope.</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-700" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div>
            <label className="text-xs text-slate-600">Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full mt-1 px-3 py-2 border rounded" placeholder="e.g. Operations Q1" />
          </div>

          <div>
            <label className="text-xs text-slate-600">Amount</label>
            <input value={amount} onChange={(e) => setAmount(e.target.value === '' ? '' : Number(e.target.value))} type="number" min="0" step="0.01" className="w-full mt-1 px-3 py-2 border rounded" placeholder="0.00" />
          </div>

          <div>
            <label className="text-xs text-slate-600">Business Unit (optional)</label>
            <select value={businessUnitId ?? ''} onChange={(e) => setBusinessUnitId(e.target.value || null)} className="w-full mt-1 px-3 py-2 border rounded bg-white text-sm">
              <option value="">-- All Business Units --</option>
              {businessUnits.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
            <div className="text-xs text-slate-400 mt-2">Scope this budget to a Business Unit or leave blank for global.</div>
          </div>
        </div>

        <div className="px-4 py-3 border-t flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-md border text-sm bg-white">Cancel</button>
          <button onClick={handleSave} className="px-4 py-2 rounded-md bg-emerald-600 text-white text-sm">Save Budget</button>
        </div>
      </div>
    </div>
  )
}