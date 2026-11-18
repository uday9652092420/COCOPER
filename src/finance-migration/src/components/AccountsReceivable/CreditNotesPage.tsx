/**
 * File: src/components/AccountsReceivable/CreditNotesPage.tsx
 * Purpose: Credit Notes page (Accounts Receivable) listing and management UI.
 *
 * Notes:
 * - GCC-ready listing for credit notes with search, create, edit, delete.
 * - Uses CreditNoteModal for create/edit. Finance update is simulated via onPost callback.
 * - UX inspired by common patterns in Zoho/Odoo credit note flows (reference original invoice, reason, VAT handling).
 */

import React, { useMemo, useState } from 'react'
import { Plus, Undo2, Edit3, Trash2, Download } from 'lucide-react'
import CreditNoteModal, { CreditNote } from './CreditNoteModal'
import { useUserPermissions } from '../../hooks/useUserPermissions'

/**
 * CreditNoteRowProps
 * Purpose: Row rendering for a credit note in the list.
 */
function CreditNoteRow({ cn, onEdit, onDelete, onExport, canEdit, canDelete, canExport }: { cn: CreditNote; onEdit: (c: CreditNote) => void; onDelete: (id: string) => void; onExport: (c: CreditNote) => void; canEdit: boolean; canDelete: boolean; canExport: boolean }) {
  return (
    <tr className="border-t hover:bg-slate-50">
      <td className="px-4 py-2 font-mono text-xs">{cn.creditNoteNo || '-'}</td>
      <td className="px-4 py-2">{cn.date}</td>
      <td className="px-4 py-2">{cn.originalInvoiceRef || '-'}</td>
      <td className="px-4 py-2">{cn.customerName}</td>
      <td className="px-4 py-2">{cn.customerTRN || '-'}</td>
      <td className="px-4 py-2">{cn.currency}</td>
      <td className="px-4 py-2">{cn.status}</td>
      <td className="px-4 py-2">
        <div className="flex items-center gap-2">
          {canEdit && (
            <button onClick={() => onEdit(cn)} title="Edit" className="p-1 rounded hover:bg-slate-100">
              <Edit3 className="w-4 h-4 text-sky-600" />
            </button>
          )}
          {canExport && (
            <button onClick={() => onExport(cn)} title="Export" className="p-1 rounded hover:bg-slate-100">
              <Download className="w-4 h-4 text-cyan-600" />
            </button>
          )}
          {canDelete && (
            <button onClick={() => onDelete(cn.id)} title="Delete" className="p-1 rounded hover:bg-slate-100">
              <Trash2 className="w-4 h-4 text-rose-600" />
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}

/**
 * CreditNotesPage
 * Purpose: Main page for Accounts Receivable credit notes.
 */
export default function CreditNotesPage() {
  const { canCreate, canEdit, canDelete, canExport } = useUserPermissions('Credit Notes')
  const sample = useMemo<CreditNote[]>(
    () => [
      {
        id: 'cn-001',
        creditNoteNo: 'CN-2025-0001',
        date: new Date().toISOString().slice(0, 10),
        originalInvoiceRef: 'INV-2001',
        customerName: 'Gulf Trading Co.',
        customerTRN: '100987654321',
        currency: 'AED',
        vatRate: 5,
        status: 'Draft',
        items: [
          { id: 'l1', description: 'Return - Widget X', uom: 'pcs', qty: 2, unitPrice: 50, taxPercent: 5, discount: 0 }
        ],
        reason: 'Goods returned',
        notes: ''
      }
    ],
    []
  )

  const [creditNotes, setCreditNotes] = useState<CreditNote[]>(sample)
  const [openModal, setOpenModal] = useState(false)
  const [editing, setEditing] = useState<CreditNote | null>(null)
  const [query, setQuery] = useState('')

  function handleNew() {
    setEditing(null)
    setOpenModal(true)
  }

  function handleEdit(cn: CreditNote) {
    setEditing(cn)
    setOpenModal(true)
  }

  function handleDelete(id: string) {
    if (!confirm('Delete this credit note?')) return
    setCreditNotes(prev => prev.filter(p => p.id !== id))
  }

  /**
   * handleSave
   * Purpose: Save credit note locally (create or update)
   */
  function handleSave(cn: CreditNote) {
    setCreditNotes(prev => {
      const exists = prev.find(p => p.id === cn.id)
      if (exists) {
        return prev.map(p => (p.id === cn.id ? cn : p))
      }
      return [cn, ...prev]
    })
  }

  /**
   * handlePost
   * Purpose: Called when modal posts credit note; placeholder to update finance.
   * Note: Replace with real finance API integration to adjust AR/GL.
   */
  function handlePost(cn: CreditNote) {
    console.info('Finance update placeholder for posted credit note:', cn)
    // Example: financeApi.postARCreditNote(cn) -> update GL / reduce AR balances
    setCreditNotes(prev => prev.map(p => (p.id === cn.id ? { ...p, status: 'Posted' } : p)))
    alert('Credit Note posted (mock). Integrate with finance API to update AR/GL.')
  }

  function handleExport(cn: CreditNote) {
    const payload = {
      creditNoteNo: cn.creditNoteNo || `CN-${new Date().toISOString().slice(0, 10)}`,
      date: cn.date,
      originalInvoiceRef: cn.originalInvoiceRef || null,
      customer: { name: cn.customerName, trn: cn.customerTRN || null },
      currency: cn.currency,
      vatRate: cn.vatRate,
      reason: cn.reason,
      items: cn.items
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${payload.creditNoteNo}-e-creditnote.json`
    a.click()
    URL.revokeObjectURL(url)
    setCreditNotes(prev => prev.map(p => (p.id === cn.id ? { ...p, creditNoteNo: p.creditNoteNo || payload.creditNoteNo } : p)))
    alert('E-CreditNote payload generated (mock).')
  }

  const filtered = creditNotes.filter(n => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (n.creditNoteNo || '').toLowerCase().includes(q) || (n.originalInvoiceRef || '').toLowerCase().includes(q) || n.customerName.toLowerCase().includes(q) || (n.customerTRN || '').toLowerCase().includes(q)
  })

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Undo2 className="text-sky-600" />
          <div>
            <div className="text-lg font-semibold">Credit Notes (Accounts Receivable)</div>
            <div className="text-sm text-slate-500">Create and manage credit notes. Includes GCC fields and finance posting placeholder.</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by CN / Invoice / Customer / TRN" className="border rounded px-3 py-1" />
          {canCreate && (
            <button onClick={handleNew} className="flex items-center gap-2 bg-emerald-600 text-white px-3 py-1 rounded hover:bg-emerald-700">
              <Plus className="w-4 h-4" /> New Credit Note
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border rounded-lg overflow-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-2 text-left">Credit Note No</th>
              <th className="px-4 py-2 text-left">Date</th>
              <th className="px-4 py-2 text-left">Original Invoice</th>
              <th className="px-4 py-2 text-left">Customer</th>
              <th className="px-4 py-2 text-left">TRN</th>
              <th className="px-4 py-2 text-left">Currency</th>
              <th className="px-4 py-2 text-left">Status</th>
              <th className="px-4 py-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(n => (
              <CreditNoteRow key={n.id} cn={n} onEdit={handleEdit} onDelete={handleDelete} onExport={handleExport} canEdit={canEdit} canDelete={canDelete} canExport={canExport} />
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-slate-500">No credit notes found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <CreditNoteModal open={openModal} initial={editing} onClose={() => setOpenModal(false)} onSave={handleSave} onPost={handlePost} />
    </div>
  )
}
