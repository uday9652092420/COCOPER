/**
 * File: src/components/Finance/Bills/BillList.tsx
 * Purpose: Table/grid component rendering supplier bills with actions.
 */

import React from 'react'
import type { SupplierBill } from '../../../services/accountsPayableApi'
import { Edit2, Trash2, CheckCircle } from 'lucide-react'
import { AP_API } from '../../../services/accountsPayableApi'

/**
 * BillListProps
 * Purpose: Props for BillList component.
 */
interface BillListProps {
  bills: SupplierBill[]
  loading: boolean
  onEdit: (b: SupplierBill) => void
  onRefresh?: () => void
  onSetFilters?: (f: { branchId?: string; supplierId?: string }) => void
}

/**
 * BillList
 * Purpose: Presentational table for bills with actions (edit/post/delete).
 */
export default function BillList({ bills, loading, onEdit, onRefresh, onSetFilters }: BillListProps) {
  const [processingId, setProcessingId] = React.useState<string | null>(null)

  /**
   * handleDelete - void/delete a bill then refresh
   * @param id - bill id
   */
  async function handleDelete(id?: string) {
    if (!id) return
    if (!confirm('Void this supplier bill?')) return
    setProcessingId(id)
    try {
      await AP_API.bills.deleteBill(id)
      onRefresh?.()
    } catch (err: any) {
      alert(err?.message || 'Delete failed')
    } finally {
      setProcessingId(null)
    }
  }

  /**
   * handlePost - post a bill
   * @param id - bill id
   */
  async function handlePost(id?: string) {
    if (!id) return
    if (!confirm('Post this supplier bill?')) return
    setProcessingId(id)
    try {
      await AP_API.bills.postBill(id)
      onRefresh?.()
    } catch (err: any) {
      alert(err?.message || 'Post failed')
    } finally {
      setProcessingId(null)
    }
  }

  if (loading) return <div className="text-sm text-muted-foreground">Loading bills...</div>

  return (
    <div className="bg-white shadow rounded overflow-auto">
      <table className="min-w-full divide-y">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-4 py-2 text-left text-sm font-medium">Invoice No</th>
            <th className="px-4 py-2 text-left text-sm font-medium">Date</th>
            <th className="px-4 py-2 text-left text-sm font-medium">Supplier</th>
            <th className="px-4 py-2 text-right text-sm font-medium">Total</th>
            <th className="px-4 py-2 text-left text-sm font-medium">Status</th>
            <th className="px-4 py-2 text-center text-sm font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y">
          {bills.map(b => (
            <tr key={b.id}>
              <td className="px-4 py-3 text-sm">{b.invoice_no}</td>
              <td className="px-4 py-3 text-sm">{b.invoice_date?.slice(0, 10)}</td>
              <td className="px-4 py-3 text-sm">{b.supplier_id}</td>
              <td className="px-4 py-3 text-sm text-right">{b.total_amount?.toFixed?.(2) ?? b.total_amount}</td>
              <td className="px-4 py-3 text-sm">{b.status}</td>
              <td className="px-4 py-3 text-center">
                <div className="inline-flex gap-2">
                  <button title="Edit" onClick={() => onEdit(b)} className="p-1 rounded hover:bg-gray-100">
                    <Edit2 size={16} />
                  </button>

                  <button
                    title="Post"
                    onClick={() => handlePost(b.id)}
                    disabled={processingId === b.id}
                    className="p-1 rounded hover:bg-gray-100"
                  >
                    <CheckCircle size={16} />
                  </button>

                  <button
                    title="Void"
                    onClick={() => handleDelete(b.id)}
                    disabled={processingId === b.id}
                    className="p-1 rounded hover:bg-gray-100 text-red-600"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </td>
            </tr>
          ))}

          {bills.length === 0 && (
            <tr>
              <td className="px-4 py-6 text-sm text-center" colSpan={6}>
                No supplier bills found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}