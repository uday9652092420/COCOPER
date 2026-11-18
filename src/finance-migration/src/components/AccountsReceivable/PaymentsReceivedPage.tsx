/**
 * File: src/components/AccountsReceivable/PaymentsReceivedPage.tsx
 * Purpose: Payments Received (Accounts Receivable) listing page with create/edit modal.
 *
 * Notes:
 * - Provides search, list, new payment, edit/delete, post and export receipt (mock).
 * - Uses PaymentsReceivedModal for create/edit operations and includes finance posting placeholder.
 */

import React, { useMemo, useState, useEffect } from 'react'
import { Plus, CreditCard, Edit3, Trash2, Search, Lock } from 'lucide-react'

import {
  SI_PAGE,
  SI_PAGE_TITLE,
  SI_PAGE_DESC,
  SI_ICON,
  SI_TOOLBAR_SELECT,
  SI_SEARCH,
  SI_BTN_PRIMARY,
  SI_TABLE_WRAP,
  SI_TABLE,
  SI_TABLE_HEAD,
  SI_TH,
  SI_TH_RIGHT,
  SI_TR,
  SI_TD,
  SI_ACTION_BTN,
} from '../../styles/salesInvoiceUiStyles'
import PaymentsReceivedModal, { PaymentReceived } from './PaymentsReceivedModal'
import { useUserPermissions } from '../../hooks/useUserPermissions'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import { BusinessUnitData } from '../../services/businessUnitsApi'
import BranchesApi, { BranchData } from '../../services/branchesApi'
import { loadBusinessUnitsForUser, loadBranchesForUser } from '../../services/userScopedUnitsLoader'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYearListScope } from '@/hooks/useFiscalYearListScope'
import CustomerPaymentsApi from '../../services/customerPaymentsApi'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { toast } from 'sonner'

import { getOrgSettings } from '../../services/orgSettingsApi'
import { useLocalizationStore } from '../../stores/localizationStore'
import dayjs from 'dayjs'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'

/** Receipt Voucher (Payments Received) — menu_id 902 */
const RECEIPT_VOUCHER_MENU_ID = 902

/**
 * Format date to dd-mm-yyyy
 */
// function formatDate(dateString: string | undefined): string {
//   if (!dateString) return '-'
  
//   try {
//     const date = new Date(dateString)
//     const day = String(date.getDate()).padStart(2, '0')
//     const month = String(date.getMonth() + 1).padStart(2, '0')
//     const year = date.getFullYear()
//     return `${day}-${month}-${year}`
//   } catch {
//     return dateString
//   }
// }


/**
 * PaymentRowProps
 * Purpose: Row rendering for a payment in the list.
 */
function PaymentRow({
  p,
  onEdit,
  onDelete,
  onPost,
  canEdit,
  canDelete,
  getResource,
  getStatusLabel,
  formatDate,
  decimalPlaces,
}: {
  p: PaymentReceived
  onEdit: (p: PaymentReceived) => void
  onDelete: (id: string) => void
  onPost: (p: PaymentReceived) => void
  canEdit?: boolean
  canDelete?: boolean
  getResource: (key: string, fallback: string) => string
  getStatusLabel: (status: string | undefined) => string
  formatDate: (dateValue: any) => string
  decimalPlaces: number
}) {
  return (
    <tr className={SI_TR} data-global-search-record={String(p.id)}>
      <td className={`${SI_TD} font-mono text-xs font-medium`}>{p.receiptNo || '-'}</td>
      <td className={SI_TD}>{formatDate(p.date)}</td>
      <td className={SI_TD}>{p.customerName}</td>
      <td className={`${SI_TD} text-slate-600`}>{p.customerTRN || '-'}</td>
      <td className={`${SI_TD} text-slate-600`}>{p.currency || 'AED'}</td>
      <td className={`${SI_TD} text-right font-medium`}>{p.amount.toFixed(decimalPlaces || 2)}</td>
      <td className={SI_TD}>
        <span className={`text-xs font-semibold px-2 py-1 rounded-full ${p.status === 'Posted' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
          {getStatusLabel(p.status)}
        </span>
      </td>
      <td className={SI_TD}>
        <div className="flex items-center gap-2">
          {canEdit && (
            <>
              <button type="button" onClick={() => onEdit(p)} title={getResource('tooltips.edit', 'Edit')} className={SI_ACTION_BTN}>
                <Edit3 className="w-4 h-4 text-sky-600" />
              </button>
              {/* <button onClick={() => onPost(p)} title="Post" className="p-1 rounded hover:bg-emerald-100">
                <CreditCard className="w-4 h-4 text-emerald-600" />
              </button> */}
            </>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete(p.id)}
              title={p.status === 'Posted' ? getResource('tooltips.cannotDeletePosted', 'Cannot delete posted receipts') : getResource('tooltips.delete', 'Delete')}
              disabled={p.status === 'Posted'}
              className={`${SI_ACTION_BTN} ${p.status === 'Posted' ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}

/**
 * PaymentsReceivedPage
 * Purpose: Main page for Receipt Vouchers showing list, search, business unit filter, and new payment modal.
 */
export default function PaymentsReceivedPage() {
  const { canCreate, canEdit, canDelete } = useUserPermissions('Payments Received')
  const { organization, user, language } = useAuth() as any
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } = useGlobalSearchTarget('ar-payments')
  const { fiscalDateRange, excludeClosedDateRanges, selectedFiscalYearId, applyListFilter } =
    useFiscalYearListScope()
  const [resources, setResources] = useState<Record<string, string>>({})

  const getResource = (key: string, fallback: string): string => resources[key] ?? fallback

  const getStatusLabel = (status: string | undefined): string => {
    switch (status) {
      case 'Posted':
        return getResource('status.posted', 'Posted')
      case 'Draft':
        return getResource('status.draft', 'Draft')
      case 'Submitted':
        return getResource('status.submitted', 'Submitted')
      default:
        return status || '-'
    }
  }

  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      if (!orgId) return
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', RECEIPT_VOUCHER_MENU_ID)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: { resource_key: string; resource_value: string }) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[PaymentsReceivedPage] Error loading resources:', err)
    }
  }

  useEffect(() => {
    loadResources()
  }, [language, organization])
  const sample = useMemo<PaymentReceived[]>(
    () => [],
    []
  )

  const [items, setItems] = useState<PaymentReceived[]>(sample)
  const [openModal, setOpenModal] = useState(false)
  const [editing, setEditing] = useState<PaymentReceived | null>(null)
  const [query, setQuery] = useState('')
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [isLoadingBU, setIsLoadingBU] = useState(true)
  const [branches, setBranches] = useState<BranchData[]>([])
  const [selectedBranchId, setSelectedBranchId] = useState<string>('')
  const [isLoadingBranches, setIsLoadingBranches] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [goToPageInput, setGoToPageInput] = useState('')
  const itemsPerPage = 10

  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  
  
  // Extract scope info from user
  const scopeType = user?.scope_type || 'organization'
  const scopeValue = user?.scope_value
  const userBusinessUnitId = user?.business_unit_id

  /**
   * Load Business Units on component mount - using user-scoped loader
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        setIsLoadingBU(true)
        const buData = await loadBusinessUnitsForUser()
        console.log('[PaymentsReceivedPage] Business units loaded:', buData)
        setBusinessUnits(buData)
        
        // For scoped users (businessUnit or branch), auto-select the first allowed BU
        if ((scopeType === 'businessUnit' || scopeType === 'branch') && buData.length > 0) {
          const firstBuId = String(buData[0]?.id || '')
          console.log('[PaymentsReceivedPage] Auto-selecting BU for scoped user:', firstBuId)
          setSelectedBusinessUnitId(firstBuId)
        } else if (buData.length > 0 && !selectedBusinessUnitId) {
          // For org-scoped users, auto-select the first BU
          const firstBuId = String(buData[0]?.id || '')
          console.log('[PaymentsReceivedPage] Auto-selecting first BU for org-scoped user:', firstBuId)
          setSelectedBusinessUnitId(firstBuId)
        }
      } catch (err) {
        console.error('[PaymentsReceivedPage] Failed to load business units:', err)
        toast.error('Failed to load business units')
        setBusinessUnits([])
      } finally {
        setIsLoadingBU(false)
      }
    }

    fetchBusinessUnits()
  }, [scopeType])

  useEffect(() => {
    if (!globalSearchTarget || isLoadingBU) return

    const targetBusinessUnit = businessUnits.find(
      (businessUnit) => String(businessUnit.id) === globalSearchTarget.businessUnitId,
    )
    if (!targetBusinessUnit) {
      clearGlobalSearchTarget()
      return
    }

    const targetBusinessUnitId = String(targetBusinessUnit.id)
    if (selectedBusinessUnitId !== targetBusinessUnitId) {
      setSelectedBusinessUnitId(targetBusinessUnitId)
      return
    }

    if (globalSearchTarget.branchId) setSelectedBranchId(globalSearchTarget.branchId)
    setQuery(globalSearchTarget.sequenceCode || globalSearchTarget.recordName || '')
    clearGlobalSearchTarget()
  }, [globalSearchTarget, isLoadingBU, businessUnits, selectedBusinessUnitId, clearGlobalSearchTarget])

  /**
   * Load Branches by Business Unit - using user-scoped loader
   */
  useEffect(() => {
    const loadBranches = async () => {
      if (!selectedBusinessUnitId) {
        setBranches([])
        setSelectedBranchId('')
        return
      }

      try {
        setIsLoadingBranches(true)
        const branchData = await loadBranchesForUser(selectedBusinessUnitId)
        setBranches(branchData)
        
        // For branch-scoped users, auto-select the first allowed branch
        if (scopeType === 'branch') {
          setSelectedBranchId(branchData[0]?.id ? String(branchData[0].id) : '')
        }
      } catch (err) {
        console.error('[PaymentsReceivedPage] Failed to load branches:', err)
        setBranches([])
        setSelectedBranchId('')
      } finally {
        setIsLoadingBranches(false)
      }
    }

    loadBranches()
  }, [selectedBusinessUnitId, scopeType])


  //Load organization settings
      useEffect(() => {
      const loadOrganizationSettings = async () => {
        try {
          if (!organization?.id) return
    
          const settings = await getOrgSettings(
            organization.id.toString()
          )
    
          console.log(
            '[SalesReturnPage] Org Settings:',
            settings
          )
    
          if (settings?.dateFormat) {
            setDateFormat('DD-MM-YYYY')
          }
        } catch (err) {
          console.error(
            '[SalesReturnPage] Failed loading org settings',
            err
          )
        }
      }
    
      loadOrganizationSettings()
    }, [organization])
    
    const formatDate = (dateValue: any) => {
      if (!dateValue) return ''
      return formatDateDDMMYYYY(dateValue) || dayjs(dateValue).format(dateFormat)
    }


  /**
   * Load Payments from database on component mount - with branch filtering
   */
  useEffect(() => {
    const loadPayments = async () => {
      try {
        if (!organization?.id) {
          console.log('[PaymentsReceivedPage] Org ID not available yet')
          return
        }

        // ✅ CRITICAL: Must have a business unit selected to filter data correctly
        if (!selectedBusinessUnitId) {
          console.log('[PaymentsReceivedPage] No business unit selected yet - waiting for selection')
          setItems([])
          return
        }
        
        console.log('[PaymentsReceivedPage] Loading payments from database...', { selectedBusinessUnitId, selectedBranchId, selectedFiscalYearId })
        const response = await CustomerPaymentsApi.getPayments(organization.id, {
          business_unit_id: selectedBusinessUnitId,
          branch_id: selectedBranchId || undefined,
          fiscal_year_id: selectedFiscalYearId || undefined,
          fiscalRange: fiscalDateRange,
          // ✅ REMOVED: excludeClosedRanges - don't filter out records in closed fiscal years
        })
        console.log('[PaymentsReceivedPage] Payments loaded:', response)
        
        // Map database records to PaymentReceived format (no client-side filtering)
        const mappedPayments = (response.data || []).map((p: any) => ({
          id: p.id,
          receiptNo: p.receipt_no,
          date: p.receipt_date,
          customerId: p.customer_id,
          customerName: p.customer_name || '',
          customerTRN: p.customer_trn,
          customerContactNo: p.customer_contact_no,
          businessUnitId: p.business_unit_id,
          branchId: p.branch_id,
          paymentMode: p.payment_mode,
          amount: Number(p.amount),
          currency: p.currency,
          accountId: p.account_id,
          accountName: p.account_name,
          reference: p.reference_no,
          chequeDate: p.cheque_date,
          status: p.status || 'Draft',
          allocations: [],
          notes: p.notes,
          isAdvancePayment: p.is_advance_payment || false,
          advanceAmount: Number(p.advance_amount) || 0,
        }))
        
        setItems(mappedPayments)
      } catch (error: any) {
        console.error('[PaymentsReceivedPage] Failed to load payments:', error.message)
        // Don't show error toast - this is just initial load
        setItems([])
      }
    }

    loadPayments()
  }, [organization?.id, selectedBusinessUnitId, selectedBranchId, selectedFiscalYearId])

  function handleNew() {
    // ✅ Backend now handles receipt number generation atomically via transactional service
    // Just create a new payment record - backend will assign receipt_no on save
    const newPayment: PaymentReceived = {
      id: `temp-${Date.now()}`,
      receiptNo: '',  // Will be assigned by backend
      date: new Date().toISOString().slice(0, 10),
      customerId: '',
      customerName: '',
      customerTRN: '',
      customerContactNo: '',
      businessUnitId: selectedBusinessUnitId,
      branchId: selectedBranchId,
      paymentMode: 'Bank',
      amount: 0,
      currency: '',
      accountId: '',
      accountName: '',
      reference: '',
      chequeDate: '',
      status: 'Draft',
      allocations: [],
      notes: '',
      isAdvancePayment: false,
      advanceAmount: 0
    }
    
    setEditing(newPayment)
    setOpenModal(true)
  }

  function handleEdit(p: PaymentReceived) {
    // Fetch full payment data including allocations
    const loadPaymentDetails = async () => {
      try {
        console.log('[PaymentsReceivedPage] Fetching full payment details for editing:', p.id)
        const fullPayment = await CustomerPaymentsApi.getPaymentById(p.id, organization?.id || '')
        
        if (!fullPayment.data) {
          toast.error('Payment data not found')
          return
        }

        console.log('[PaymentsReceivedPage] Full payment data loaded:', fullPayment.data)
        console.log('[PaymentsReceivedPage] Raw allocations from backend:', fullPayment.data.allocations)
        
        const data = fullPayment.data as any
        
        // Helper to format ISO date to yyyy-MM-dd
        const formatDateToInput = (dateString: string | undefined): string => {
          if (!dateString) return ''
          try {
            const date = new Date(dateString)
            const year = date.getFullYear()
            const month = String(date.getMonth() + 1).padStart(2, '0')
            const day = String(date.getDate()).padStart(2, '0')
            return `${year}-${month}-${day}`
          } catch {
            return ''
          }
        }
        
        // Map allocations from backend response
        const mappedPayment: PaymentReceived = {
          id: data.id || p.id,
          receiptNo: data.receipt_no ?? p.receiptNo,
          date: formatDateToInput(data.receipt_date) || formatDateToInput(p.date),
          customerId: data.customer_id ?? p.customerId,
          customerName: data.customer_name ?? '',
          customerTRN: data.customer_trn ?? '',
          customerContactNo: data.customer_contact_no ?? '',
          businessUnitId: data.business_unit_id ?? p.businessUnitId,
          branchId: data.branch_id ?? p.branchId,
          paymentMode: data.payment_mode ?? 'Bank',
          amount: Number(data.amount) || 0,
          currency: data.currency ?? 'AED',
          accountId: data.account_id ?? p.accountId,
          accountName: data.account_name ?? p.accountName,
          reference: data.reference_no ?? '',
          chequeDate: formatDateToInput(data.cheque_date) || '',
          status: data.status ?? 'Draft',
          allocations: (data.allocations || []).map((a: any) => ({
            id: a.id,
            invoiceNo: a.invoiceNo ?? a.invoice_no ?? '',
            invoiceDate: formatDateToInput(a.invoiceDate) || formatDateToInput(a.invoice_date) || '',
            invoiceAmount: a.invoiceAmount == null ? undefined : Number(a.invoiceAmount),
            returnAmount: Number(a.returnAmount) || 0,
            balance: Number(a.balance) || 0,
            applyAmount: Number(a.applyAmount ?? a.allocated_amount) || 0,
            document_id: a.document_id ?? a.documentId ?? undefined
          })),
          notes: data.notes ?? '',
          isAdvancePayment: data.is_advance_payment ?? false,
          advanceAmount: Number(data.advance_amount) || 0
        }
        
        console.log('[PaymentsReceivedPage] Mapped allocations:', mappedPayment.allocations)
        
        setEditing(mappedPayment)
        setOpenModal(true)
      } catch (error) {
        console.error('[PaymentsReceivedPage] Failed to load payment details:', error)
        toast.error('Failed to load payment details')
      }
    }
    
    loadPaymentDetails()
  }

  function handleDelete(id: string) {
    if (!confirm('Delete this payment and revert allocations?')) return
    
    const deletePayment = async () => {
      try {
        const orgId = organization?.id || ''
        const userId = user?.id || ''
        
        const response = await CustomerPaymentsApi.deletePayment(id, orgId, userId)
        
        if (response.success) {
          toast.success('Payment deleted successfully. Allocations reverted.')
          setItems(prev => prev.filter(x => x.id !== id))
        } else {
          toast.error(response.message || 'Failed to delete payment')
        }
      } catch (error: any) {
        console.error('Delete error:', error)
        toast.error(error.message || 'Failed to delete payment')
      }
    }
    
    deletePayment()
  }

  async function handleSave(p: PaymentReceived): Promise<boolean> {
    try {
        console.log('[PaymentsReceivedPage] Saving payment:', p)
        
        const basePayload = {
          receipt_no: p.receiptNo || null,
          receipt_date: p.date,
          customer_id: p.customerId || null,
          business_unit_id: p.businessUnitId || null,
          branch_id: p.branchId || null,
          payment_mode: p.paymentMode || 'Bank',
          amount: p.amount,
          currency: p.currency || 'AED',
          account_id: p.accountId || null,
          account_name: p.accountName || null,
          reference_no: p.reference || null,
          customer_trn: p.customerTRN || null,
          customer_contact_no: p.customerContactNo || null,
          notes: p.notes || null,
          allocations: p.allocations?.map(a => ({
            customer_ledger_id: (a as any).customer_ledger_id,
            invoice_no: a.invoiceNo,
            invoice_date: a.invoiceDate,
            balance_amount: a.balance,
            allocated_amount: a.applyAmount
          })) || [],
          cheque_date: p.chequeDate || null,
          is_advance_payment: p.isAdvancePayment || false,
          advance_amount: p.advanceAmount || 0,
          fiscal_year_id: selectedFiscalYearId || null,
          status: p.status || 'Draft'
        }

        console.log('[PaymentsReceivedPage] Sending to API:', basePayload)
        
        // Check if this is an existing payment (UUID format with hyphens) or new payment (temp ID)
        const isExistingPayment = p.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id)
        
        const orgId = organization?.id ? String(organization.id) : ''
        const userId = user?.id ? String(user.id) : 'system'
        
        if (isExistingPayment) {
          // Update existing
          console.log('[PaymentsReceivedPage] Calling updatePayment for ID:', p.id)
          const response = await CustomerPaymentsApi.updatePayment(p.id, basePayload, orgId, userId)
          if (!response?.success) {
            throw new Error(response?.message || 'Failed to save payment')
          }
        } else {
          // Create new
          console.log('[PaymentsReceivedPage] Calling createPayment (new payment)')
          const response = await CustomerPaymentsApi.createPayment(basePayload, orgId, userId)
          if (!response?.success) {
            throw new Error(response?.message || 'Failed to save payment')
          }
          // Update payment object with real UUID and receipt_no from backend response
          if (response?.data?.id) {
            p.id = response.data.id
            console.log('[PaymentsReceivedPage] Updated payment ID to real UUID:', p.id)
          }
          if (response?.data?.paymentNo) {
            p.receiptNo = response.data.paymentNo
            console.log('[PaymentsReceivedPage] Receipt number assigned by backend:', p.receiptNo)
          }
          // ✅ Backend handles numbering atomically - no manual sequence increment needed
        }

        // Update local state
        setItems(prev => {
          const exists = prev.find(x => x.id === p.id)
          if (exists) {
            return prev.map(x => (x.id === p.id ? p : x))
          }
          return [p, ...prev]
        })
        
        console.log('[PaymentsReceivedPage] ✅ Payment saved successfully')
        toast.success('Payment saved successfully')
        return true
    } catch (error: any) {
        console.error('[PaymentsReceivedPage] ========== ERROR SAVING PAYMENT ==========')
        console.error('[PaymentsReceivedPage] Error object:', error)
        console.error('[PaymentsReceivedPage] Error message:', error.message)
        console.error('[PaymentsReceivedPage] Error response:', error.response?.data)
        
        const errorBody = error.responseBody
        const errorMessage = errorBody?.message || errorBody?.error || error.response?.data?.message || error.response?.data?.error || error.message || 'Failed to save payment'
        console.error('[PaymentsReceivedPage] Displaying error:', errorMessage)
        toast.error(errorMessage)
        return false
    }
  }

  /**
   * handlePost
   * Purpose: Called when a payment is posted; calls backend API to create journal entries
   */
  async function handlePost(p: PaymentReceived): Promise<boolean> {
    try {
        console.log('[PaymentsReceivedPage] Posting payment:', p.id)
        
        const orgId = organization?.id ? String(organization.id) : ''
        const userId = user?.id ? String(user.id) : 'system'
        
        // Call backend to post payment and create journal entries
        const response = await CustomerPaymentsApi.postPayment(p.id, orgId, userId)
        if (!response?.success) {
          throw new Error(response?.message || 'Failed to post payment')
        }
        
        console.log('[PaymentsReceivedPage] Payment posted successfully')
        
        // Update local state
        setItems(prev => prev.map(x => (x.id === p.id ? { ...x, status: 'Posted' } : x)))
        
        toast.success('Payment posted successfully with journal entries created')
        return true
    } catch (error: any) {
        console.error('[PaymentsReceivedPage] Error posting payment:', error)
        const errorMessage = error.responseBody?.message || error.response?.data?.message || error.message || 'Failed to post payment'
        toast.error(errorMessage)
        return false
    }
  }

  function handleExport(p: PaymentReceived) {
    const payload = {
      receiptNo: p.receiptNo || `RCP-${new Date().toISOString().slice(0, 10)}`,
      date: p.date,
      customer: { name: p.customerName, trn: p.customerTRN || null },
      currency: p.currency || 'AED',
      amount: p.amount,
      paymentMode: p.paymentMode,
      accountName: p.accountName,
      reference: p.reference,
      allocations: p.allocations
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${payload.receiptNo}-receipt.json`
    a.click()
    URL.revokeObjectURL(url)
    setItems(prev => prev.map(x => (x.id === p.id ? { ...x, receiptNo: x.receiptNo || payload.receiptNo } : x)))
    alert('Receipt exported (mock).')
  }

  const filtered = items.filter(n => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return (n.receiptNo || '').toLowerCase().includes(q) || n.customerName.toLowerCase().includes(q) || (n.customerTRN || '').toLowerCase().includes(q) || (n.reference || '').toLowerCase().includes(q)
  })

  useEffect(() => {
    setCurrentPage(1)
  }, [selectedBusinessUnitId, selectedBranchId, query, items])

  const totalItems = filtered.length
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  )

  const handleGoToPage = () => {
    const pageNum = parseInt(goToPageInput, 10)
    if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
      setCurrentPage(pageNum)
      setGoToPageInput('')
    } else {
      setGoToPageInput('')
      toast.error(getResource('pagination.invalidPage', `Please enter a page between 1 and ${totalPages}`))
    }
  }

  return (
    <div className={SI_PAGE}>
      <div className="flex items-center gap-3">
        <CreditCard className={SI_ICON} />
        <div>
          <div className={SI_PAGE_TITLE}>{getResource('pageTitle', 'Receipt Voucher')}</div>
          <div className={SI_PAGE_DESC}>
            {getResource('pageDescription', 'Record and manage customer payments. Allocate to invoices and post to finance.')}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex items-center">
          <select
            value={selectedBusinessUnitId}
            onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
            disabled={isLoadingBU || businessUnits.length === 0 || scopeType === 'businessUnit' || scopeType === 'branch'}
            className={SI_TOOLBAR_SELECT}
            aria-label="Select Business Unit"
            title={scopeType === 'businessUnit' || scopeType === 'branch' ? 'Access limited to assigned business unit' : ''}
          >
            <option value="">{getResource('filters.selectBusinessUnit', '-- Select Business Unit --')}</option>
            {businessUnits.map((bu) => (
              <option key={bu.id} value={bu.id}>
                {bu.name}
              </option>
            ))}
          </select>
          {(scopeType === 'businessUnit' || scopeType === 'branch') && (
            <Lock className="absolute right-2 w-4 h-4 text-yellow-500 pointer-events-none" />
          )}
        </div>

        {selectedBusinessUnitId && branches.length > 0 && (
          <div className="relative flex items-center">
            <select
              value={selectedBranchId || ''}
              onChange={(e) => setSelectedBranchId(e.target.value || '')}
              disabled={isLoadingBranches || scopeType === 'branch'}
              className={SI_TOOLBAR_SELECT}
              aria-label="Select Branch"
              title={scopeType === 'branch' ? 'Access limited to assigned branch' : ''}
            >
              <option value="">{getResource('filters.allBranches', 'All Branches')}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
            {scopeType === 'branch' && (
              <Lock className="absolute right-2 w-4 h-4 text-yellow-500 pointer-events-none" />
            )}
          </div>
        )}

        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={getResource('searchPlaceholder', 'Search by Payment / Customer / TRN / Reference')}
            className={`${SI_SEARCH} w-full pl-10`}
          />
        </div>

        {canCreate && (
          <button type="button" onClick={handleNew} className={SI_BTN_PRIMARY}>
            <Plus className="w-4 h-4" /> {getResource('buttons.newReceipt', 'New Receipt')}
          </button>
        )}
      </div>

      <div className={SI_TABLE_WRAP}>
        <table className={SI_TABLE}>
          <thead className={SI_TABLE_HEAD}>
            <tr>
              <th className={SI_TH}>{getResource('grid.paymentNo', 'Payment No')}</th>
              <th className={SI_TH}>{getResource('grid.date', 'Date')}</th>
              <th className={SI_TH}>{getResource('grid.customer', 'Customer')}</th>
              <th className={SI_TH}>{getResource('grid.trn', 'TRN')}</th>
              <th className={SI_TH}>{getResource('grid.currency', 'Currency')}</th>
              <th className={SI_TH_RIGHT}>{getResource('grid.amount', 'Amount')}</th>
              <th className={SI_TH}>{getResource('grid.status', 'Status')}</th>
              <th className={SI_TH}>{getResource('columnActions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                  {getResource('placeholders.noPaymentsFound', 'No payments found.')}
                </td>
              </tr>
            ) : (
              paginated.map((n) => (
                <PaymentRow
                  key={n.id}
                  p={n}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onPost={handlePost}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  getResource={getResource}
                  getStatusLabel={getStatusLabel}
                  formatDate={formatDate}
                  decimalPlaces={decimalPlaces}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > 0 && (
        <div className="flex items-center justify-between px-2 pt-4 pb-2">
          <span className="text-sm text-slate-500">
            {getResource('pagination.showing', 'Showing')} {(safeCurrentPage - 1) * itemsPerPage + 1}–{Math.min(safeCurrentPage * itemsPerPage, filtered.length)} {getResource('pagination.of', 'of')} {filtered.length} {getResource('pagination.paymentsReceived', 'Payments Received')}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 text-sm border rounded hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ← {getResource('pagination.previous', 'Previous')}
            </button>
            <span className="text-sm text-slate-600 font-medium">
              {getResource('pagination.page', 'Page')} {safeCurrentPage} {getResource('pagination.of', 'of')} {totalPages}
            </span>
            <button
              type="button"
              disabled={safeCurrentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 text-sm border rounded hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {getResource('pagination.next', 'Next')} →
            </button>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={goToPageInput}
              onChange={(e) => setGoToPageInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleGoToPage() }}
              className="w-24 px-2 py-1 text-sm border rounded"
              placeholder="Go to page."
            />
            <button
              type="button"
              onClick={handleGoToPage}
              className="px-3 py-1 text-sm border border-blue-600 rounded bg-blue-600 text-white hover:bg-blue-700 hover:border-blue-700 transition-colors"
            >
              {getResource('pagination.go', 'Go')}
            </button>
          </div>
        </div>
      )}

      {/* Modal */}
      <PaymentsReceivedModal 
        open={openModal} 
        onClose={() => setOpenModal(false)} 
        initial={editing} 
        onSave={handleSave}
        onPost={handlePost}
        businessUnitId={selectedBusinessUnitId}
        branchId={selectedBranchId}
        scopeType={scopeType}
        scopeValue={scopeValue ? String(scopeValue) : undefined}
        userBusinessUnitId={userBusinessUnitId ? String(userBusinessUnitId) : undefined}
        resources={resources}
      />
    </div>
  )
}