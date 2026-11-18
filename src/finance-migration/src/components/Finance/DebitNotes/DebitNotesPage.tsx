/**
 * File: src/components/Finance/DebitNotes/DebitNotesPage.tsx
 * Purpose: Top-level page for Accounts Payable -> Debit Notes.
 *
 * This page provides:
 *  - Filters (Branch / Supplier)
 *  - Action bar (Reset, New)
 *  - Grid/table listing debit notes (with mock fallback data)
 *  - Create/Edit modal
 */

import React, { useEffect, useState } from 'react'
import { Plus, FileText } from 'lucide-react'
import { AP_API, DebitNote } from '../../../services/accountsPayableApi'
import {
  SI_PAGE,
  SI_PAGE_TITLE,
  SI_PAGE_DESC,
  SI_ICON,
  SI_BTN_PRIMARY,
  SI_BTN_CANCEL,
  SI_ERROR_BANNER,
} from '../../../styles/salesInvoiceUiStyles'
import DebitNoteList from './DebitNoteList'
import DebitNoteModal from './DebitNoteModal'

/**
 * DebitNotesPageProps
 * Purpose: Props for DebitNotesPage (none currently)
 */
interface DebitNotesPageProps {}

/**
 * SAMPLE_MOCK_DATA
 * Purpose: Provide a few mock debit notes to display in the grid when API is unavailable
 */
const SAMPLE_MOCK_DATA: DebitNote[] = [
  {
    id: 'DN-1001',
    supplier_id: 'SUP-001',
    branch_id: 'BR-01',
    note_no: 'DN-1001',
    note_date: '2025-12-01',
    total_amount: 1250.0,
    currency: 'INR',
    status: 'Draft',
    reason: 'Return of damaged goods',
    lines: [
      { id: 'L1', description: 'Widget A - return', quantity: 5, unit_price: 200, line_total: 1000 },
      { id: 'L2', description: 'Service charge', quantity: 1, unit_price: 250, line_total: 250 }
    ]
  },
  {
    id: 'DN-1002',
    supplier_id: 'SUP-002',
    branch_id: 'BR-02',
    note_no: 'DN-1002',
    note_date: '2025-11-20',
    total_amount: 480.5,
    currency: 'INR',
    status: 'Posted',
    reason: 'Price adjustment',
    lines: [{ id: 'L1', description: 'Adjustment - Item B', quantity: 1, unit_price: 480.5, line_total: 480.5 }]
  },
  {
    id: 'DN-1003',
    supplier_id: 'SUP-003',
    branch_id: 'BR-01',
    note_no: 'DN-1003',
    note_date: '2025-11-28',
    total_amount: 75.0,
    currency: 'INR',
    status: 'Draft',
    reason: 'Incorrect billing',
    lines: [{ id: 'L1', description: 'Credit for overcharge', quantity: 1, unit_price: 75, line_total: 75 }]
  }
]

/**
 * DebitNotesPage
 * Purpose: Container page showing Debit Notes with filters and actions.
 */
export default function DebitNotesPage(_: DebitNotesPageProps) {
  const [items, setItems] = useState<DebitNote[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<DebitNote | null>(null)
  const [filters, setFilters] = useState<{ branchId?: string; supplierId?: string }>({})
  const [usingMock, setUsingMock] = useState(false)

  /**
   * fetchDebitNotes - Load debit notes from API using current filters.
   * If API fails or returns no data, fall back to SAMPLE_MOCK_DATA to ensure the grid is visible.
   */
  async function fetchDebitNotes() {
    setLoading(true)
    setError(null)
    setUsingMock(false)
    try {
      const res = await AP_API.debitNotes.getDebitNotes(filters as any)
      const data = (res ?? []) as DebitNote[]
      if (!data || data.length === 0) {
        // Use mock data when API returns nothing
        setItems(SAMPLE_MOCK_DATA)
        setUsingMock(true)
      } else {
        setItems(data)
      }
    } catch (err: any) {
      // On error use mock data so page remains usable
      setError(err?.message || 'Failed to load debit notes, showing sample data.')
      setItems(SAMPLE_MOCK_DATA)
      setUsingMock(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDebitNotes()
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
   * openEdit - open modal to edit an existing debit note
   * @param note - note to edit
   */
  function openEdit(note: DebitNote) {
    setEditing(note)
    setShowModal(true)
  }

  /**
   * afterSaved - refresh list after save and close modal
   */
  function afterSaved() {
    setShowModal(false)
    setEditing(null)
    fetchDebitNotes()
  }

  /**
   * loadMockNow - user-triggered action to force mock data into the grid
   */
  function loadMockNow() {
    setItems(SAMPLE_MOCK_DATA)
    setUsingMock(true)
    setError(null)
  }

  return (
    <div className={SI_PAGE}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText className={SI_ICON} />
          <div>
            <div className={SI_PAGE_TITLE}>Debit Notes</div>
            <div className={SI_PAGE_DESC}>Create and manage supplier debit notes.</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFilters({})
              fetchDebitNotes()
            }}
            className={SI_BTN_CANCEL}
            title="Reset filters"
          >
            Reset
          </button>

          <button type="button" onClick={loadMockNow} className={SI_BTN_CANCEL} title="Show sample data">
            Load Sample Data
          </button>

          <button type="button" onClick={openCreate} className={SI_BTN_PRIMARY}>
            <Plus className="w-4 h-4" /> New Debit Note
          </button>
        </div>
      </div>

      {error && (
        <div className={SI_ERROR_BANNER}>{error}</div>
      )}
      {usingMock && <div className="text-sm text-slate-500">Showing sample data (mock).</div>}

      <DebitNoteList notes={items} loading={loading} onEdit={openEdit} onRefresh={fetchDebitNotes} onSetFilters={setFilters} />

      {showModal && <DebitNoteModal initial={editing ?? undefined} onSaved={afterSaved} onClose={() => setShowModal(false)} />}
    </div>
  )
}
