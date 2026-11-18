
/**
 * File: src/components/Finance/FinancialFilter.tsx
 * Purpose: Reusable filter for selecting Organization, Business Unit, and Branch.
 */

import React from 'react'
import { Filter, Building2, Layers, MapPin } from 'lucide-react'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'
import { useBranchesStore } from '../../stores/branchesStore'

interface FinancialFilterProps {
  onFilterChange?: (filters: { buId: string; branchId: string }) => void;
}

/**
 * FinancialFilter - Standardized selector for organization hierarchy.
 */
export default function FinancialFilter({ onFilterChange }: FinancialFilterProps) {
  const businessUnits = useBusinessUnitsStore((s) => s.businessUnits)
  const branches = useBranchesStore((s) => s.branches)
  
  const [selectedBU, setSelectedBU] = React.useState('all')
  const [selectedBranch, setSelectedBranch] = React.useState('all')

  const filteredBranches = selectedBU === 'all' 
    ? branches 
    : branches.filter(b => b.businessUnitId === selectedBU)

  const handleChange = (bu: string, br: string) => {
    onFilterChange?.({ buId: bu, branchId: br })
  }

  return (
    <div className="flex flex-wrap items-center gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 mb-6">
      <div className="flex items-center gap-2 text-slate-500 text-xs font-bold uppercase tracking-wider mr-2">
        <Filter size={14} /> Filter By:
      </div>
      
      {/* Business Unit Selector */}
      <div className="flex items-center gap-2 bg-white border rounded px-2 py-1 shadow-sm">
        <Building2 size={14} className="text-indigo-500" />
        <select 
          className="text-sm bg-transparent outline-none min-w-[140px]"
          value={selectedBU}
          onChange={(e) => {
            setSelectedBU(e.target.value)
            setSelectedBranch('all')
            handleChange(e.target.value, 'all')
          }}
        >
          <option value="all">All Business Units</option>
          {businessUnits.map(bu => (
            <option key={bu.id} value={bu.id}>{bu.name}</option>
          ))}
        </select>
      </div>

      {/* Branch Selector */}
      <div className="flex items-center gap-2 bg-white border rounded px-2 py-1 shadow-sm">
        <MapPin size={14} className="text-emerald-500" />
        <select 
          className="text-sm bg-transparent outline-none min-w-[140px]"
          value={selectedBranch}
          onChange={(e) => {
            setSelectedBranch(e.target.value)
            handleChange(selectedBU, e.target.value)
          }}
        >
          <option value="all">All Branches</option>
          {filteredBranches.map(br => (
            <option key={br.id} value={br.id}>{br.name}</option>
          ))}
        </select>
      </div>

      <div className="ml-auto text-[10px] text-slate-400 font-medium italic">
        Data is isolated per selected scope
      </div>
    </div>
  )
}
