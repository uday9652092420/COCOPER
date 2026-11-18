/**
 * File: src/components/Finance/DebitNotes/DebitNoteList.tsx
 * Purpose: Table component rendering Debit Notes with actions.
 *
 * Small, presentational component — actions call parent handlers.
 */

import React from 'react'
import type { DebitNote } from '../../../services/accountsPayableApi'
import { Edit3, Trash2, CheckCircle } from 'lucide-react'
import { AP_API } from '../../../services/accountsPayableApi'
import {
  SI_TABLE_WRAP,
  SI_TABLE,
  SI_TABLE_HEAD,
  SI_TH,
  SI_TH_RIGHT,
  SI_TR,
  SI_TD,
  SI_ACTION_BTN,
} from '../../../styles/salesInvoiceUiStyles'

/**
 * DebitNoteListProps
 * Purpose: Props for DebitNoteList component.
 */
interface DebitNoteListProps {
  notes: DebitNote[]
  loading: boolean
  onEdit: (n: DebitNote) => void
  onRefresh?: () => void
  onSetFilters?: (f: { branchId?: string; supplierId?: string }) => void
}

/**
 * DebitNoteList
 * Purpose: Presentational table for debit notes with actions (edit/post/void).
 */
export default function DebitNoteList({ notes, loading, onEdit, onRefresh, onSetFilters }: DebitNoteListProps) {
  const [processingId, setProcessingId] = React.useState<string | null>(null)

  /**
   * handleDelete - void/delete a debit note then refresh
   * @param id - debit note id
   */
  async function handleDelete(id?: string) {
    if (!id) return
    if (!confirm('Void this debit note?')) return
    setProcessingId(id)
    try {
      await AP_API.debitNotes.deleteDebitNote(id)
      onRefresh?.()
    } catch (err: any) {
      alert(err?.message || 'Delete failed')
    } finally {
      setProcessingId(null)
    }
  }

  /**
   * handlePost - post a debit note
   * @param id - debit note id
   */
  async function handlePost(id?: string) {
    if (!id) return
    if (!confirm('Post this debit note?')) return
    setProcessingId(id)
    try {
      await AP_API.debitNotes.postDebitNote(id)
      onRefresh?.()
    } catch (err: any) {
      alert(err?.message || 'Post failed')
    } finally {
      setProcessingId(null)
    }
  }

  if (loading) {
    return <div className="px-4 py-6 text-center text-slate-500 text-sm">Loading debit notes...</div>
  }

  return (
    <div className={SI_TABLE_WRAP}>
      <table className={SI_TABLE}>
        <thead className={SI_TABLE_HEAD}>
          <tr>
            <th className={SI_TH}>Note No</th>
            <th className={SI_TH}>Date</th>
            <th className={SI_TH}>Supplier</th>
            <th className={SI_TH_RIGHT}>Total</th>
            <th className={SI_TH}>Status</th>
            <th className={SI_TH}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {notes.map(note => (
            <tr key={note.id} className={SI_TR}>
              <td className={SI_TD}>{note.note_no}</td>
              <td className={SI_TD}>{note.note_date?.slice(0, 10)}</td>
              <td className={SI_TD}>{note.supplier_id}</td>
              <td className={`${SI_TD} text-right font-medium`}>
                {note.total_amount?.toFixed?.(2) ?? note.total_amount}
              </td>
              <td className={SI_TD}>{note.status}</td>
              <td className={SI_TD}>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Edit"
                    onClick={() => onEdit(note)}
                    className={`${SI_ACTION_BTN} text-sky-600`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    title="Post"
                    onClick={() => handlePost(note.id)}
                    disabled={processingId === note.id}
                    className={`${SI_ACTION_BTN} text-slate-600 disabled:opacity-50`}
                  >
                    <CheckCircle className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    title="Void"
                    onClick={() => handleDelete(note.id)}
                    disabled={processingId === note.id}
                    className={`${SI_ACTION_BTN} text-rose-600 disabled:opacity-50`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}

          {notes.length === 0 && (
            <tr>
              <td className="px-4 py-6 text-sm text-center text-slate-500" colSpan={6}>
                No debit notes found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
