/**
 * File: src/components/Finance/Bills/BillsPage.tsx
 * Purpose: Top-level page for Supplier Bills (list + create/edit modal).
 */

import React, { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { AP_API, SupplierBill } from '../../../services/accountsPayableApi'
import BillList from './BillList'
import BillModal from './BillModal'

/**
 * BillsPageProps
 * Purpose: Props for BillsPage (none for now).
 */
interface BillsPageProps {}

/**
 * BillsPage
 * Purpose: Container page showing Supplier Bills with filters and actions.
 */
export default function BillsPage(_: BillsPageProps) {
  const [items, setItems] = useState<SupplierBill[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<SupplierBill | null>(null)
  const [filters, setFilters] = useState<{ branchId?: string; supplierId?: string }>({})

  /**
   * fetchBills - load bills with current filters
   */
  async function fetchBills() {
    setLoading(true)
    setError(null)
    try {
      const res = await AP_API.bills.getBills(filters as any)
      setItems(res ?? [])
    } catch (err: any) {
      setError(err?.message || 'Failed to load bills')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBills()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters])

  /**
   * openCreate - open modal in create mode
   */
  function openCreate() {
    setEditing(null)
    setShowModal(true)
  }

  /**
   * openEdit - open modal to edit an existing bill
   * @param bill - bill to edit
   */
  function openEdit(bill: SupplierBill) {
    setEditing(bill)
    setShowModal(true)
  }

  /**
   * afterSaved - refresh list after save/close
   */
  function afterSaved() {
    setShowModal(false)
    setEditing(null)
    fetchBills()
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">Supplier Bills</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setFilters({})
              fetchBills()
            }}
            className="px-3 py-1 rounded border text-sm"
            title="Reset filters"
          >
            Reset
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded shadow-sm hover:bg-indigo-700"
          >
            <Plus size={16} /> New Bill
          </button>
        </div>
      </div>

      {error && <div className="text-sm text-red-600">{error}</div>}

      <BillList bills={items} loading={loading} onEdit={openEdit} onRefresh={fetchBills} onSetFilters={setFilters} />

      {showModal && (
        <BillModal initial={editing ?? undefined} onSaved={afterSaved} onClose={() => setShowModal(false)} />
      )}
    </div>
  )
}