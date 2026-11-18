/**
 * File: src/components/FinanceSettings/PeriodRow.tsx
 * Purpose: Small reusable row to render a fiscal period with lock/unlock control.
 */

import React from 'react'
import { Lock, Unlock } from 'lucide-react'

/**
 * Props for PeriodRow component.
 */
interface Props {
  id: string
  name: string
  startDate: string
  endDate: string
  locked: boolean
  onToggleLock: (id: string) => void
}

/**
 * PeriodRow - renders a single period row and a lock toggle button.
 */
export default function PeriodRow({ id, name, startDate, endDate, locked, onToggleLock }: Props) {
  return (
    <div className="grid grid-cols-12 gap-2 items-center px-3 py-2 border-b text-sm">
      <div className="col-span-6">
        <div className="font-medium">{name}</div>
        <div className="text-xs text-slate-500">{startDate} → {endDate}</div>
      </div>
      <div className="col-span-4 text-right text-sm font-mono">{/* placeholder for totals or metadata */}</div>
      <div className="col-span-2 flex justify-end">
        <button
          onClick={() => onToggleLock(id)}
          className={`flex items-center gap-2 px-3 py-1 rounded ${locked ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-700'}`}
          title={locked ? 'Unlock period' : 'Lock period'}
        >
          {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
          <span className="text-xs">{locked ? 'Locked' : 'Open'}</span>
        </button>
      </div>
    </div>
  )
}