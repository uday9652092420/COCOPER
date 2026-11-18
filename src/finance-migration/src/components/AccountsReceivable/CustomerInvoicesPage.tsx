/**
 * File: src/components/AccountsReceivable/CustomerInvoicesPage.tsx
 * Purpose: Customer Invoices page (Accounts Receivable) listing and management UI.
 *
 * Notes:
 * - GCC-ready listing for customer invoices with search, create, edit, delete.
 * - Uses CustomerInvoiceModal for create/edit. Finance update is simulated via onPost callback.
 */

import React, { useMemo, useState } from 'react'
import { Plus, FileText, Edit3, Trash2, Download } from 'lucide-react'
import CustomerInvoiceModal, { CustomerInvoice } from './CustomerInvoiceModal'
import { useUserPermissions } from '../../hooks/useUserPermissions'

/**
 * InvoiceRowProps
 * Purpose: Row rendering for a customer invoice in the list.
 */
function InvoiceRow({ inv, onEdit, onDelete, onEInvoice, canEdit, canDelete }: { inv: CustomerInvoice; onEdit: (i: CustomerInvoice) => void; onDelete: (id: string) => void; onEInvoice: (i: CustomerInvoice) => void; canEdit?: boolean; canDelete?: boolean }) {
  return (
    <tr className="border-t hover:bg-slate-50">
      <td className="px-4 py-2 font-mono text-xs">{inv.invoiceNo || '-'}</td>
      <td className="px-4 py-2">{inv.date}</td>
      <td className="px-4 py-2">{inv.salesOrderRef || '-'}</td>
      <td className="px-4 py-2">{inv.customerName}</td>
      <td className="px-4 py-2">{inv.customerTRN || '-'}</td>
      <td className="px-4 py-2">{inv.currency}</td>
      <td className="px-4 py-2">{inv.status}</td>
      <td className="px-4 py-2">
        <div className="flex items-center gap-2">
          {canEdit && (
            <button onClick={() => onEdit(inv)} title="Edit" className="p-1 rounded hover:bg-slate-100">
              <Edit3 className="w-4 h-4 text-sky-600" />
            </button>
          )}
          <button onClick={() => onEInvoice(inv)} title="E-Invoice" className="p-1 rounded hover:bg-slate-100">
            <Download className="w-4 h-4 text-cyan-600" />
          </button>
          {canDelete && (
            <button onClick={() => onDelete(inv.id)} title="Delete" className="p-1 rounded hover:bg-slate-100">
              <Trash2 className="w-4 h-4 text-rose-600" />
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}

/**
 * CustomerInvoicesPage
 * Purpose: Main page for Accounts Receivable customer invoices.
 */
export default function CustomerInvoicesPage() {
  const { canCreate, canEdit, canDelete } = useUserPermissions('Customer Invoices')
  const sample = useMemo<CustomerInvoice[]>(
    () => [
      {
        id: 'ar-001',
        invoiceNo: 'CINV-2025-0001',
        date: new Date().toISOString().slice(0, 10),
        salesOrderRef: 'SO-2001',
        customerName: 'Gulf Trading Co.',
        customerTRN: '100987654321',
        currency: 'AED',
        vatRate: 5,
        status: 'Draft',
        items: [
          { id: 'li1', description: 'Widget X', uom: 'pcs', qty: 10, unitPrice: 50, taxPercent: 5, discount: 0 }
        ],
        notes: ''
      }
    ],
    []
  )

  const [invoices, setInvoices] = useState<CustomerInvoice[]>(sample)
  const [openModal, setOpenModal] = useState(false)
  const [editing, setEditing] = useState<CustomerInvoice | null>(null)
  const [query, setQuery] = useState('')

  function handleNew() {
    setEditing(null)
    setOpenModal(true)
  }

  function handleEdit(inv: CustomerInvoice) {
    setEditing(inv)
    setOpenModal(true)
  }

  function handleDelete(id: string) {
    if (!confirm('Delete this invoice?')) return
    setInvoices(prev => prev.filter(p => p.id !== id))
  }

  function handleSave(inv: CustomerInvoice) {
    setInvoices(prev => {
      const exists = prev.find(p => p.id === inv.id)
      if (exists) {
        return prev.map(p => (p.id === inv.id ? inv : p))
      }
      return [inv, ...prev]
    })
  }

  /**
   * handlePost
   * Purpose: Called when modal posts invoice; update finance and mark posted.
   * Note: Replace placeholder logic with real finance API integration.
   */
  function handlePost(inv: CustomerInvoice) {
    console.info('Finance update placeholder for posted invoice:', inv)
    // Example: financeApi.postARInvoice(inv) -> update GL / Accounts Receivable balances
    setInvoices(prev => prev.map(p => (p.id === inv.id ? { ...p, status: 'Posted' } : p)))
  }

  function handleEInvoice(inv: CustomerInvoice) {
    const payload = { invoiceNo: inv.invoiceNo || `CINV-${new Date().toISOString().slice(0, 10)}`, date: inv.date, customer: { name: inv.customerName, trn: inv.customerTRN || null }, items: inv.items }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${payload.invoiceNo}-einvoice.json`
    a.click()
    URL.revokeObjectURL(url)
    setInvoices(prev => prev.map(p => (p.id === inv.id ? { ...p, status: 'E-Invoiced' } : p)))
    alert('E-Invoice payload generated (mock).')
  }

  const filtered = invoices.filter(n => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (n.invoiceNo || '').toLowerCase().includes(q) || (n.salesOrderRef || '').toLowerCase().includes(q) || n.customerName.toLowerCase().includes(q) || (n.customerTRN || '').toLowerCase().includes(q)
  })

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText className="text-sky-600" />
          <div>
            <div className="text-lg font-semibold">Customer Invoices (Accounts Receivable)</div>
            <div className="text-sm text-slate-500">Create and manage customer invoices. Includes GCC fields and finance posting placeholder.</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by Invoice / Customer / SO / TRN" className="border rounded px-3 py-1" />
          {canCreate && (
            <button onClick={handleNew} className="flex items-center gap-2 bg-emerald-600 text-white px-3 py-1 rounded hover:bg-emerald-700">
              <Plus className="w-4 h-4" /> New Invoice
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border rounded-lg overflow-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-2 text-left">Invoice No</th>
              <th className="px-4 py-2 text-left">Date</th>
              <th className="px-4 py-2 text-left">Sales Order</th>
              <th className="px-4 py-2 text-left">Customer</th>
              <th className="px-4 py-2 text-left">TRN</th>
              <th className="px-4 py-2 text-left">Currency</th>
              <th className="px-4 py-2 text-left">Status</th>
              <th className="px-4 py-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(n => (
              <InvoiceRow key={n.id} inv={n} onEdit={handleEdit} onDelete={handleDelete} onEInvoice={handleEInvoice} canEdit={canEdit} canDelete={canDelete} />
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-slate-500">No invoices found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <CustomerInvoiceModal open={openModal} initial={editing} onClose={() => setOpenModal(false)} onSave={handleSave} onPost={handlePost} />
    </div>
  )
}