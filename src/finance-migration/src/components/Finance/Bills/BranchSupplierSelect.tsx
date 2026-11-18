/**
 * File: src/components/Finance/Bills/BranchSupplierSelect.tsx
 * Purpose: Small reusable select pair for Branch and Supplier.
 *
 * Uses centralized API services from branchesApi and suppliersApi for data loading.
 */

import React, { useEffect, useState } from 'react'
import { getBranches } from '../../../services/branchesApi'
import { getSuppliers } from '../../../services/suppliersApi'

interface Option {
  id: string
  name: string
}

interface Props {
  branchId?: string
  supplierId?: string
  onBranchChange?: (id: string) => void
  onSupplierChange?: (id: string) => void
}

/**
 * BranchSupplierSelect
 * Purpose: Combined branch + supplier selects used in forms & filters.
 */
export default function BranchSupplierSelect({ branchId, supplierId, onBranchChange, onSupplierChange }: Props) {
  const [branches, setBranches] = useState<Option[]>([])
  const [suppliers, setSuppliers] = useState<Option[]>([])

  useEffect(() => {
    const loadData = async () => {
      const branchesData = await getBranches()
      const suppliersData = await getSuppliers()
      
      setBranches(branchesData?.map((b: any) => ({ id: b.id, name: b.name })) || [])
      setSuppliers(suppliersData?.map((s: any) => ({ id: s.id, name: s.name })) || [])
    }
    
    loadData()
  }, [])

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <div className="text-xs text-gray-600 mb-1">Branch</div>
        <select value={branchId ?? ''} onChange={e => onBranchChange?.(e.target.value)} className="w-full border rounded px-2 py-1">
          <option value="">-- Select branch --</option>
          {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      <div>
        <div className="text-xs text-gray-600 mb-1">Supplier</div>
        <select value={supplierId ?? ''} onChange={e => onSupplierChange?.(e.target.value)} className="w-full border rounded px-2 py-1">
          <option value="">-- Select supplier --</option>
          {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
    </div>
  )
}