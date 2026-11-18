/**
 * File: src/components/FinanceSettings/PeriodRowReadOnly.tsx
 * Purpose: Read-only period row display without lock/unlock controls.
 */

import React from 'react'
import { Lock, Unlock } from 'lucide-react'
import { formatDateForDisplay } from '../../utils/dateUtils'

/**
 * Props for PeriodRowReadOnly component.
 */
interface Props {
  name: string
  startDate: string
  endDate: string
  locked: boolean
}

/**
 * PeriodRowReadOnly - renders a single period row in read-only mode with status indicator.
 */
export default function PeriodRowReadOnly({ name, startDate, endDate, locked }: Props) {
  return (
    <div className="grid grid-cols-12 gap-2 items-center px-3 py-2 border-b text-sm">
      <div className="col-span-8">
        <div className="font-medium">{name}</div>
        <div className="text-xs text-slate-500">{formatDateForDisplay(startDate)} → {formatDateForDisplay(endDate)}</div>
      </div>
      <div className="col-span-4 flex justify-end">
        <div className={`flex items-center gap-2 px-3 py-1 rounded text-xs ${locked ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>
          {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
          <span>{locked ? 'Locked' : 'Open'}</span>
        </div>
      </div>
    </div>
  )
}
