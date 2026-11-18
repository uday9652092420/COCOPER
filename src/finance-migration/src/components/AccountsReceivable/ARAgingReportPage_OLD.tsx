/**
 * File: src/components/AccountsReceivable/ARAgingReportPage.tsx
 * Purpose: AR Aging Report page - Customer-level summary view matching AP Aging Summary style
 *
 * Features:
 * - Summary-level view with customer names and aging buckets
 * - Total Overdue and Critical 90+ Days summary boxes
 * - Export to JSON, Excel, and PDF
 * - Print preview functionality
 * - Matches AP Aging Summary design and layout
 */

import React, { useEffect, useState } from 'react'
import { History, Download, Printer, AlertCircle, X } from 'lucide-react'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Button } from '../ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '../ui/alert-dialog'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'
import { useAuth } from '../../context/AuthContext'
import { apiFetch } from '../../services/api'
import { getResourcesAsArray } from '../../services/orgSettingsApi'

interface CustomerAgingRow {
  id: string
  name: string
  code: string
  current: number
  one_to_thirty: number
  thirty_one_to_sixty: number
  sixty_one_to_ninety: number
  ninety_plus: number
  total_amount: number
}

/**
 * ARAgingReportPage - Customer-level AR aging summary
 * Fetches aging data and groups by customer showing aging buckets
 */
const ARAgingReportPage: React.FC = () => {
  const { organization, language } = useAuth()
  
  // Store hooks
  const businessUnits = useBusinessUnitsStore((s) => s.businessUnits)
  const fetchBusinessUnits = useBusinessUnitsStore((s) => s.fetchAll)
  
  // State
  const [resources, setResources] = useState<Record<string, string>>({})
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [agingData, setAgingData] = useState<CustomerAgingRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState({ total_overdue: 0, critical_90_plus: 0, total_outstanding: 0 })
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [alert, setAlert] = useState<{ isOpen: boolean; title: string; message: string }>({
    isOpen: false,
    title: '',
    message: ''
  })
  
  // Helper to get resource text with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Load resources from database
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = 705 // AR Aging Report menu_id
      if (!orgId) return

      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[ARAgingReportPage] Error loading resources:', err)
    }
  }

  // Load resources on mount and when language changes
  useEffect(() => {
    loadResources()
  }, [language, organization])

  /**
   * loadAgingData
   * Purpose: Fetch AR aging data from backend
   */
  const loadAgingData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      console.log('[ARAgingReportPage] 📤 Fetching aging report for business unit:', selectedBusinessUnitId)

      const result = await apiFetch(`/ar/aging-report?businessUnitId=${selectedBusinessUnitId}`)
      console.log('[ARAgingReportPage] ✅ Data received:', result)
      console.log('[ARAgingReportPage] Invoices array:', result.data?.invoices)
      console.log('[ARAgingReportPage] First invoice:', result.data?.invoices?.[0])

      if (result.success && result.data && result.data.invoices) {
        // Transform backend response to ARInvoice format
        const transformedInvoices: ARInvoice[] = result.data.invoices.map((inv: any) => {
          console.log('[ARAgingReportPage] Transforming invoice:', inv)
          return {
            id: inv.id,
            invoiceNo: inv.invoiceNo,
            date: inv.date,
            dueDate: inv.dueDate,
            customerName: inv.customerName,
            customerTRN: inv.customerTRN || '',
            currency: inv.currency || 'AED',
            amount: inv.amount || 0,
            outstanding: inv.outstanding || 0,
            branch: '',
            vatAmount: 0
          }
        })

        console.log('[ARAgingReportPage] ✅ Transformed invoices:', transformedInvoices)
        setInvoices(transformedInvoices)
        console.log('[ARAgingReportPage] ✅ Invoices loaded:', transformedInvoices.length)
      } else {
        throw new Error(result.message || 'Invalid response format')
      }
    } catch (err: any) {
      console.error('[ARAgingReportPage] ❌ Error loading aging data:', err)
      setError(err?.message || 'Failed to load AR aging report')
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }, [selectedBusinessUnitId])

  // Load business units on mount
  useEffect(() => {
    if (organization) {
      console.log('[ARAgingReportPage] Loading business units...')
      fetchBusinessUnits()
    }
  }, [organization, fetchBusinessUnits])
  
  // Set default business unit
  useEffect(() => {
    if (businessUnits.length > 0 && !selectedBusinessUnitId) {
      console.log('[ARAgingReportPage] Setting default business unit:', businessUnits[0].id)
      setSelectedBusinessUnitId(businessUnits[0].id)
    }
  }, [businessUnits, selectedBusinessUnitId])

  // Load aging data when business unit changes
  useEffect(() => {
    if (selectedBusinessUnitId) {
      loadAgingData()
    }
  }, [selectedBusinessUnitId, loadAgingData])

  /**
   * handleFilterChange
   * Purpose: Update local filters state
   */
  function handleFilterChange(next: Partial<{ customer: string; currency: string; branch: string; asOf: string }>) {
    setFilters(prev => ({ ...prev, ...next }))
  }

  /**
   * filteredInvoices
   * Purpose: Memoized list filtered by customer/branch/currency
   */
  const filteredInvoices = useMemo(() => {
    console.log('[ARAgingReportPage] Filtering invoices:', invoices.length, 'filters:', filters)
    const filtered = invoices.filter(inv => {
      if (filters.customer && !inv.customerName.toLowerCase().includes(filters.customer.toLowerCase())) return false
      if (filters.currency && filters.currency !== 'All' && inv.currency !== filters.currency) return false
      if (filters.branch && inv.branch && !inv.branch.toLowerCase().includes(filters.branch.toLowerCase())) return false
      return true
    })
    console.log('[ARAgingReportPage] Filtered invoices count:', filtered.length)
    return filtered
  }, [invoices, filters])

  /**
   * handleOpenInvoice
   * Purpose: Open invoice modal to view and post adjustments
   */
  function handleOpenInvoice(inv: ARInvoice) {
    setSelected(inv)
    setOpenModal(true)
  }

  /**
   * handlePostAdjustment
   * Purpose: Apply a simple adjustment to an invoice outstanding and simulate finance posting.
   */
  function handlePostAdjustment(inv: ARInvoice, adjustment: number) {
    setInvoices(prev =>
      prev.map(i => (i.id === inv.id ? { ...i, outstanding: Math.max(0, Number((i.outstanding - adjustment).toFixed(2))) } : i))
    )
    // Placeholder: call finance integration/API here
    console.info('Posting AR adjustment (mock):', { invoiceId: inv.id, adjustment })
    alert('AR adjustment posted (mock). Integrate with finance API to post AR/GL entries.')
  }

  /**
   * handleExport
   * Purpose: Export current filtered list as CSV (simple) or JSON
   */
  function handleExportJSON() {
    const payload = { asOf: filters.asOf, filters, invoices: filteredInvoices }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ar-aging-${filters.asOf || 'asof'}.json`
    a.click()
    URL.revokeObjectURL(url)
    alert('AR Aging JSON exported.')
  }

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText className="text-sky-600" />
          <div>
            <div className="text-lg font-semibold">AR Aging Report</div>
            <div className="text-sm text-slate-500">Aging analysis with GCC fields (TRN, VAT). Filter and post adjustments to finance.</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canExport && (
            <button onClick={handleExportJSON} className="flex items-center gap-2 bg-sky-600 text-white px-3 py-1 rounded hover:bg-sky-700">
              <Download className="w-4 h-4" /> Export JSON
            </button>
          )}
        </div>
      </div>

      {/* Business Unit Selector */}
      <div className="bg-white border rounded-lg p-4">
        <div className="flex items-center gap-3">
          <label className="font-semibold text-sm">Business Unit:</label>
          <select 
            value={selectedBusinessUnitId}
            onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
            className="border rounded px-3 py-2 text-sm"
          >
            <option value="">Select Business Unit</option>
            {businessUnits.map(bu => (
              <option key={bu.id} value={bu.id}>{bu.name}</option>
            ))}
          </select>
          {loading && <span className="text-xs text-slate-500">Loading...</span>}
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-red-800">{error}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="bg-white border rounded-lg p-4 space-y-4">
        <div className="flex items-center justify-between">
          <ARAgingFilters
            customer={filters.customer}
            currency={filters.currency}
            branch={filters.branch}
            asOf={filters.asOf}
            onChange={handleFilterChange}
          />
        </div>

        {loading && !invoices.length ? (
          <div className="text-center py-8 text-slate-500">Loading invoices...</div>
        ) : (
          <ARAgingTable invoices={filteredInvoices} onOpenInvoice={handleOpenInvoice} />
        )}
      </div>

      <ARAgingReportModal open={openModal} invoice={selected} onClose={() => setOpenModal(false)} onPostAdjustment={handlePostAdjustment} />
    </div>
  )
}

export default ARAgingReportPage