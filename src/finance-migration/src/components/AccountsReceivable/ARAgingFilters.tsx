/**
 * File: src/components/AccountsReceivable/ARAgingFilters.tsx
 * Purpose: Small reusable filter component for AR Aging Report (customer, asOf date, currency, branch).
 */

import DateInput from '@/components/common/DateInput'
import React from 'react'

/**
 * Props for ARAgingFilters
 * Purpose: Define filter callbacks and values
 */
export interface ARAgingFiltersProps {
  customer?: string
  currency?: string
  branch?: string
  asOf?: string
  onChange: (next: Partial<{ customer: string; currency: string; branch: string; asOf: string }>) => void
}

/**
 * ARAgingFilters
 * Purpose: Render input controls to filter the AR Aging Report.
 */
export const ARAgingFilters: React.FC<ARAgingFiltersProps> = ({ customer = '', currency = 'AED', branch = '', asOf = new Date().toISOString().slice(0, 10), onChange }) => {
  return (
    <div className="flex flex-col md:flex-row gap-2 items-start md:items-center">
      <input
        value={customer}
        onChange={e => onChange({ customer: e.target.value })}
        placeholder="Customer"
        className="border rounded px-3 py-2 w-full md:w-64"
      />
      <DateInput
        value={asOf}
        onChange={e => onChange({ asOf: e.target.value })}
        className="border rounded px-3 py-2 w-full md:w-40"
        title="As of date"
      />
      <input
        value={currency}
        onChange={e => onChange({ currency: e.target.value })}
        placeholder="Currency"
        className="border rounded px-3 py-2 w-full md:w-28"
      />
      <input
        value={branch}
        onChange={e => onChange({ branch: e.target.value })}
        placeholder="Branch (optional)"
        className="border rounded px-3 py-2 w-full md:w-44"
      />
    </div>
  )
}

export default ARAgingFilters