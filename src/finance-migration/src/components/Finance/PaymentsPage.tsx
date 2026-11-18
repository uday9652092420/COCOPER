/**
 * File: src/components/Finance/PaymentsPage.tsx
 * Purpose: Lists vendor payments and provides UI to record new payments or view existing ones.
 *
 * Notes:
 * - Adds business unit and branch selection at the top-level filter.
 * - Business Unit dropdown is populated from the Business Unit master data.
 * - Branch dropdown is dynamically filtered based on selected Business Unit.
 * - Prepares supplier bills mock data and passes it to the PaymentModal so bills can be selected and outstanding can be nullified.
 */

import React, { useState, useEffect, useRef } from 'react'
import { Plus, Edit3, Trash2, ChevronRight, Search } from 'lucide-react'
import { SI_PAGE } from '../../styles/salesInvoiceUiStyles'
import { AqPagination } from '../ui/AqPagination'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
} from '../ui/alert-dialog'
import { usePaymentsStore, Payment } from '../../stores/paymentsStore'
import PaymentModal from './PaymentModal'
import { BusinessUnitData } from '../../services/businessUnitsApi'
import { BranchData } from '../../services/branchesApi'
import { loadBusinessUnitsForUser, loadBranchesForUser } from '../../services/userScopedUnitsLoader'
import { useUserPermissions } from '../../hooks/useUserPermissions'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import { supplierPaymentApi, mapSupplierPaymentToPayment } from '../../services/supplierPaymentApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYearListScope } from '@/hooks/useFiscalYearListScope'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { getDocumentSequencing, saveDocumentSequencing, DocumentSequencingRow } from '../../services/documentSequencingApi'
import { toast } from 'sonner'

import { getOrgSettings } from '../../services/orgSettingsApi'
import { useLocalizationStore } from '../../stores/localizationStore'
import dayjs from 'dayjs'

const PAYMENT_CREATE_REQUEST_KEY = 'erp:payment-create-request'

/**
 * Interface: Bill
 * Purpose: Represents a supplier invoice/bill with an outstanding amount.
 */
interface Bill {
  id: string
  invoiceNo: string
  date: string
  outstanding: number
}

/**
 * PaymentsPage - Component for listing payments and launching the Payment modal.
 *
 * Features:
 * - Branch selector (filters results visually; passed into modal for recording context)
 * - Supplier bills are mocked per supplier and passed to PaymentModal where they can be selected and nullified.
 */
export default function PaymentsPage() {
  const { organization, user, language } = useAuth()
  const { fiscalDateRange, excludeClosedDateRanges, selectedFiscalYearId, applyListFilter } =
    useFiscalYearListScope()
  const orgId = (organization?.id || '') as string
  const userId = (user?.id || '') as string
  const scopeType = user?.scope_type || 'organization'
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } = useGlobalSearchTarget('ap-payments')
  const { canCreate, canEdit, canDelete, isLoading: isLoadingPermissions, lastChecked: permissionsLastChecked } = useUserPermissions('Payments')
  const { payments, setPayments, removePayment } = usePaymentsStore()
  const [searchTerm, setSearchTerm] = useState('')

  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
  const [baseCurrency, setBaseCurrency] = useState('INR')
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
    

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null)
  const [isEditMode, setIsEditMode] = useState(false)
  const [isLoadingPayments, setIsLoadingPayments] = useState(false)
  const [isDeleting, setIsDeleting] = useState<string | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; payment?: Payment }>({ isOpen: false })
  const [resources, setResources] = useState<Record<string, string>>({})

  // Business Unit and Branch states
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [businessUnitsLoaded, setBusinessUnitsLoaded] = useState(false)
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [branches, setBranches] = useState<BranchData[]>([])
  const [branchesLoadedForBusinessUnit, setBranchesLoadedForBusinessUnit] = useState('')
  const branchesRequestId = useRef(0)
  const [selectedBranchId, setSelectedBranchId] = useState<string>('')
  const [selectedBranch, setSelectedBranch] = useState<string | null>(null)
  const [isLoadingBU, setIsLoadingBU] = useState(false)
  const [isLoadingBranches, setIsLoadingBranches] = useState(false)
  const [modalBills, setModalBills] = useState<Bill[]>([])
  // Document sequencing for payments (page-level)
  const [paymentSeqCode, setPaymentSeqCode] = useState<string>('')
  const [seqPrefix, setSeqPrefix] = useState<string>('')
  const [seqSeed, setSeqSeed] = useState<number>(0)
  const [seqIncrement, setSeqIncrement] = useState<number>(1)
  const [seqSeedWidth, setSeqSeedWidth] = useState<number>(1)
  const [seqRow, setSeqRow] = useState<DocumentSequencingRow | null>(null)
  const [pendingCreateRequestId, setPendingCreateRequestId] = useState<string | null>(null)
  const handledCreateRequestId = useRef<string | null>(null)

  /**
   * Helper function to get resource value by key with fallback
   */
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  /**
   * Load translations from database for Payments screen
   */
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = 702 // Payments menu ID
      
      if (!orgId) {
        console.warn('[PaymentsPage] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[PaymentsPage] Error loading resources:', err)
    }
  }

  /**
   * Load resources when organization or language changes
   */
  useEffect(() => {
    loadResources()
  }, [language, organization])

  // Load organization settings (date format, etc.)
  useEffect(() => {
    const loadOrganizationSettings = async () => {
      try {
        if (!organization?.id) return
        const settings = await getOrgSettings(organization.id.toString())
        if (settings?.dateFormat) {
          setDateFormat('DD-MM-YYYY')
        }
        setBaseCurrency('INR')
      } catch (err) {
        console.error('[PaymentsPage] Failed loading org settings', err)
      }
    }
    loadOrganizationSettings()
  }, [organization])

  const formatDate = (dateValue: any) => {
    if (!dateValue) return ''
    return dayjs(dateValue).format(dateFormat)
  }

  /**
   * Load Business Units on component mount
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        setIsLoadingBU(true)
        setBusinessUnitsLoaded(false)

        const buData = await loadBusinessUnitsForUser()
        setBusinessUnits(buData)

        if (scopeType === 'organization' || scopeType === 'branch') {
          setSelectedBusinessUnitId(buData[0]?.id ? String(buData[0].id) : '')
        } else {
          setSelectedBusinessUnitId((prev) =>
            buData.some((bu) => String(bu.id) === prev)
              ? prev
              : buData[0]?.id
                ? String(buData[0].id)
                : ''
          )
        }
      } catch (err) {
        console.error('[PaymentsPage] Failed to load business units:', err)
        toast.error('Failed to load business units')
        setBusinessUnits([])
      } finally {
        setIsLoadingBU(false)
        setBusinessUnitsLoaded(true)
      }
    }

    void fetchBusinessUnits()
  }, [scopeType])

  useEffect(() => {
    if (!globalSearchTarget || !businessUnitsLoaded) return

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
    setSearchTerm(globalSearchTarget.sequenceCode || globalSearchTarget.recordName || '')
    clearGlobalSearchTarget()
  }, [globalSearchTarget, businessUnitsLoaded, businessUnits, selectedBusinessUnitId, clearGlobalSearchTarget])

  /**
   * Load Branches based on selected Business Unit
   */
  useEffect(() => {
    const fetchBranches = async () => {
      const requestId = ++branchesRequestId.current
      if (!selectedBusinessUnitId) {
        setBranches([])
        setSelectedBranchId('')
        setSelectedBranch(null)
        setBranchesLoadedForBusinessUnit('')
        setIsLoadingBranches(false)
        return
      }

      setBranchesLoadedForBusinessUnit('')
      setIsLoadingBranches(true)
      try {
        const branchData = await loadBranchesForUser(selectedBusinessUnitId)
        setBranches(branchData)

        if (scopeType === 'branch') {
          setSelectedBranchId(branchData[0]?.id ? String(branchData[0].id) : '')
          setSelectedBranch(branchData[0]?.name || null)
        } else if (branchData.length > 0) {
          setSelectedBranchId(branchData[0].id || '')
          setSelectedBranch(branchData[0].name)
        } else {
          setSelectedBranchId('')
          setSelectedBranch(null)
        }
      } catch (err) {
        console.error('[PaymentsPage] Failed to load branches:', err)
        toast.error('Failed to load branches for selected business unit')
        setBranches([])
        setSelectedBranchId('')
        setSelectedBranch(null)
      } finally {
        if (branchesRequestId.current === requestId) {
          setBranchesLoadedForBusinessUnit(selectedBusinessUnitId)
          setIsLoadingBranches(false)
        }
      }
    }

    void fetchBranches()
  }, [selectedBusinessUnitId, scopeType])

  // Load Document Sequencing for Payments to auto-populate payment number when creating new payments
  useEffect(() => {
    if (!orgId || !selectedBusinessUnitId) {
      setPaymentSeqCode('')
      setSeqPrefix('')
      setSeqSeed(0)
      setSeqIncrement(1)
      setSeqSeedWidth(1)
      setSeqRow(null)
      return
    }

    const loadSeq = async () => {
      try {
        // Load BU-level sequencing rows first
        const buRows = await getDocumentSequencing(orgId, selectedBusinessUnitId || undefined, undefined, selectedFiscalYearId || undefined)
        console.log('[PaymentsPage] Document sequencing rows (BU-level) for payments:', buRows.map(r => ({ id: r.id, document_type: r.document_type, prefix: r.prefix, seed_value: r.seed_value, menu_id: r.menu_id, branch_id: r.branch_id, branch_wise: !!r.branch_wise })))

        // Find the canonical Payments row at BU-level (menu_id == 702)
        const buPayRow = buRows.find(r => Number(r.menu_id) === 702) || null

        if (!buPayRow) {
          console.warn('[PaymentsPage] No BU-level Payments numbering found for BU:', selectedBusinessUnitId)
          setPaymentSeqCode('')
          setSeqRow(null)
          return
        }

        // Determine whether this document is branch-wise (flag stored on BU-level row)
        const isBranchWise = !!buPayRow.branch_wise

        // If branch-wise, attempt to load branch-level row for the selected branch
        let effectiveRow = buPayRow
        if (isBranchWise && selectedBranchId) {
          const branchRows = await getDocumentSequencing(orgId, selectedBusinessUnitId || undefined, selectedBranchId || undefined, selectedFiscalYearId || undefined)
          console.log('[PaymentsPage] Document sequencing rows (branch-level) for payments:', branchRows.map(r => ({ id: r.id, prefix: r.prefix, seed_value: r.seed_value, menu_id: r.menu_id, branch_id: r.branch_id })))
          const branchPayRow = branchRows.find(r => Number(r.menu_id) === 702) || null
          if (branchPayRow) {
            effectiveRow = branchPayRow
          } else {
            // No branch row yet — start fresh seed for this branch using BU width
            const width = (buPayRow.seed_value || '').trim().length || 2
            const freshSeed = String(1).padStart(width, '0')
            effectiveRow = { ...buPayRow, seed_value: freshSeed, branch_id: selectedBranchId }
            console.log('[PaymentsPage] No branch-level Payments numbering found — starting fresh for branch with seed:', freshSeed)
          }
        }

        // Compute formatted code strictly from the numberings row (prefix + seed padded to original width)
        const prefix = (effectiveRow.prefix || '').trim()
        const seedStr = (effectiveRow.seed_value || '').trim() || '0'
        const seedNum = parseInt(seedStr, 10) || 0
        const increment = parseInt(String(effectiveRow.increment_value || '1'), 10) || 1
        const width = seedStr.length || 2
        const seedPadded = String(seedNum).padStart(width, '0')
        const finalCode = prefix && seedStr ? `${prefix}-${seedPadded}` : prefix || seedPadded || ''

        // Persist into state exactly the row we will reference for next-seed persistence
        setSeqPrefix(prefix)
        setSeqSeed(seedNum)
        setSeqIncrement(increment)
        setSeqSeedWidth(width)
        setSeqRow(effectiveRow)
        setPaymentSeqCode(finalCode)
        console.log('[PaymentsPage] Set paymentSeqCode from numberings table:', finalCode, { effectiveRowId: effectiveRow.id, branch_wise: isBranchWise })
      } catch (err) {
        console.error('[PaymentsPage] Error loading payment sequencing:', err)
        setPaymentSeqCode('')
        setSeqRow(null)
      }
    }

    void loadSeq()
  }, [orgId, selectedBusinessUnitId, selectedFiscalYearId])

  /**
   * Fetch payments from API when business unit/branch selection changes
   */
  
  const fetchPaymentsFromAPI = async (buId?: string, brId?: string) => {
    const effectiveOrgId = orgId
    const effectiveBuId = buId || selectedBusinessUnitId
    const effectiveBrId = brId || selectedBranchId

    console.log('[PaymentsPage] 🔍 fetchPaymentsFromAPI called with:', {
      orgId: { value: effectiveOrgId, type: typeof effectiveOrgId },
      selectedBusinessUnitId: { value: effectiveBuId, type: typeof effectiveBuId },
      selectedBranchId: { value: effectiveBrId, type: typeof effectiveBrId }
    })

    if (!effectiveOrgId || !effectiveBuId) {
      console.log('[PaymentsPage] ⚠️ Missing required parameters:', { orgId: !!effectiveOrgId, selectedBusinessUnitId: !!effectiveBuId })
      setPayments([])
      return
    }

    try {
      setIsLoadingPayments(true)
      console.log('[PaymentsPage] 📤 Calling supplierPaymentApi.getPayments with:', {
        orgId: effectiveOrgId,
        filters: {
          business_unit_id: effectiveBuId
        }
      })

      const response = await supplierPaymentApi.getPayments(effectiveOrgId, {
        business_unit_id: effectiveBuId,
        fiscalRange: fiscalDateRange,
        excludeClosedRanges: excludeClosedDateRanges,
        fiscalYearId: selectedFiscalYearId || null,
      })

      // DIAGNOSTIC: Log the exact values
      console.log('[PaymentsPage] ✅ RAW RESPONSE:', JSON.stringify({
        success: response.success,
        dataIsArray: Array.isArray(response.data),
        dataLength: response.data?.length,
        message: response.message
      }))

      // Accept success response with any data (including empty array)
      if (response.success === true && Array.isArray(response.data)) {
        // Map SupplierPayment[] to Payment[] using the mapper function
        // NOTE: Remove client-side fiscal exclusion here — server already accepts
        // `exclude_closed_ranges` and `fiscal_year_id` and should return the
        // correctly scoped rows. Display whatever the API returns so UI and
        // backend remain consistent.
        const mappedPayments = response.data.map((sp) => mapSupplierPaymentToPayment(sp))
        console.log('[PaymentsPage] ✅ Successfully loaded', mappedPayments.length, 'payment(s) (server-scoped)')
        setPayments(mappedPayments)
        setCurrentPage(1)
      } else {
        console.error('[PaymentsPage] ❌ FAILED CONDITION - Response was:', JSON.stringify({ success: response.success, isArray: Array.isArray(response.data), message: response.message }))
        // Don't show error toast for empty data - it's valid!
        // Only show error if success was actually false
        if (response.success === false) {
          toast.error('Failed to load payments')
        }
        setPayments([])
        setCurrentPage(1)
      }
    } catch (error) {
      console.error('[PaymentsPage] ❌ Error fetching payments:', error)
      toast.error('Error loading payments')
      setPayments([])
    } finally {
      setIsLoadingPayments(false)
    }
  }

  useEffect(() => {
    fetchPaymentsFromAPI()
  }, [selectedBusinessUnitId, orgId, setPayments, selectedFiscalYearId])

  /**
   * availableBranches - Removed: Branches are now dynamically loaded from the database
   */

  /**
   * mockBillsForSupplier - Creates mock bills for a supplier name.
   * @param supplierName - supplier to generate bills for
   * @returns Bill[]
   */
  function mockBillsForSupplier(supplierName: string): Bill[] {
    // Simple deterministic mock based on supplier name
    const base = supplierName.length % 3
    return new Array(3).fill(0).map((_, i) => ({
      id: `${supplierName.replace(/\s+/g, '-').toUpperCase()}-INV-${i + 1}`,
      invoiceNo: `INV-${1000 + base * 10 + i}`,
      date: `2023-12-${10 + i}`,
      outstanding: (i + 1) * (base + 1) * 250 // some mock outstanding amount
    }))
  }

  /**
   * handleDeletePayment - Deletes a payment record via API
   * @param payment - Payment to delete
   */
  const handleDeletePayment = (payment: Payment) => {
    if (!canDelete) {
      toast.error(getResource('permissionDeniedDelete', 'You do not have permission to delete payments'))
      return
    }
    setDeleteConfirm({ isOpen: true, payment })
  }

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.payment) return

    try {
      setIsDeleting(deleteConfirm.payment.id)
      const response = await supplierPaymentApi.deletePayment(deleteConfirm.payment.id, orgId, userId)

      if (response.success) {
        toast.success(getResource('paymentDeletedSuccess', 'Payment deleted successfully'))
        // Remove from local state
        removePayment(deleteConfirm.payment.id)
      } else {
        toast.error(response.message || getResource('paymentDeleteError', 'Failed to delete payment'))
      }
    } catch (error) {
      console.error('[PaymentsPage] Delete payment error:', error)
      toast.error(getResource('paymentDeleteError', 'Error deleting payment'))
    } finally {
      setIsDeleting(null)
      setDeleteConfirm({ isOpen: false })
    }
  }

  /**
   * filtered - Filter payments by search term.
   */
  const filtered = payments.filter(
    (p) =>
      (p.paymentNo || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(p.supplierName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      String(p.reference || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.memo || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  /**
   * handlePaymentSaved - Callback when a payment is successfully created or updated
   * Refetches the payments list to show the newly created/updated record in the grid
   * @param updatedPayment - The newly created/updated payment data
   * @param isNewPayment - True if this is a newly created payment, false if updated
   */
  const handlePaymentSaved = async (updatedPayment: Payment, isNewPayment: boolean, nextSeed?: { seedValue: string; branchId?: string | undefined }) => {
    console.log('[PaymentsPage] 🔄 handlePaymentSaved called:', {
      isNewPayment,
      paymentId: updatedPayment.id,
      supplierName: updatedPayment.supplierName,
      nextSeed
    })

    // If nextSeed provided, persist it to DB (follow PurchaseOrderPage pattern)
    if (nextSeed) {
      try {
        let row = seqRow

        // If we don't have a cached seqRow, try to reload the canonical Payments row (menu_id == 702)
        if (!row) {
          try {
            const seqRows = await getDocumentSequencing(orgId, selectedBusinessUnitId || undefined, undefined, selectedFiscalYearId || undefined)
            const paymentsRow = seqRows.find((r) => Number(r.menu_id) === 702 || (r.document_type || '').trim().toLowerCase().includes('payment'))
            if (!paymentsRow) {
              console.warn('[PaymentsPage] handlePaymentSaved: no Payments sequencing row — cannot persist seed')
            } else {
              row = paymentsRow
              setSeqRow(paymentsRow)
              const prefix = (paymentsRow.prefix || '').trim()
              const seedStr = (paymentsRow.seed_value || '').trim()
              const width = seedStr.length || seqSeedWidth || 1
              setSeqPrefix(prefix)
              setSeqSeed(parseInt(seedStr, 10) || 0)
              setSeqSeedWidth(width)
              setSeqIncrement(parseInt(String(paymentsRow.increment_value || '1'), 10) || 1)
            }
          } catch (e) {
            console.error('[PaymentsPage] handlePaymentSaved: failed to load sequencing row', e)
          }
        }

        if (row) {
          const padWidth = Math.max(seqSeedWidth || 1, (row.seed_value || '').length || 1)
          const nextSeedPadded = String(nextSeed.seedValue).padStart(padWidth, '0')
          const pref = seqPrefix || (row.prefix || '').trim()

          setSeqSeed(parseInt(nextSeedPadded, 10) || 0)
          setPaymentSeqCode(pref && nextSeedPadded ? `${pref}-${nextSeedPadded}` : pref || nextSeedPadded || '')
          setSeqRow((prev) => {
            const base = prev || row!
            return base ? { ...base, seed_value: nextSeedPadded } : null
          })

          // Persist updated seed to DB so page refresh shows correct next code
          try {
            await saveDocumentSequencing({
              orgId,
              businessUnitId: selectedBusinessUnitId,
              fiscalYearId: selectedFiscalYearId || undefined,
              branchId: nextSeed.branchId,
              rows: [{ ...row, seed_value: nextSeedPadded, branch_wise: !!row.branch_wise, fiscal_year_id: selectedFiscalYearId || null }],
            })
            console.log('[PaymentsPage] ✅ Persisted next seed for payments:', nextSeedPadded)
          } catch (err) {
            console.error('[PaymentsPage] ❌ Failed to persist next seed:', err)
          }
        }
      } catch (err) {
        console.error('[PaymentsPage] ❌ Error in handlePaymentSaved persistence flow:', err)
      }
    }

    // Refetch the payments list to reflect the newly created/updated payment
    // Use a small delay to ensure the database has fully processed the insert/update
    setTimeout(() => {
      console.log('[PaymentsPage] 🔃 Refetching payments after save...')
      fetchPaymentsFromAPI()
    }, 500)
  }

  /**
   * handleRecordNew - Opens the modal in create mode and initializes bills for the selected branch (if any).
   */
  const handleRecordNew = () => {
    setSelectedPayment(null)
    // Reset modal bills to an empty set so user can pick supplier and bills inside modal
    setModalBills([])
    setIsModalOpen(true)
  }

  useEffect(() => {
    const acceptCreateRequest = (requestId: unknown) => {
      const normalizedRequestId = String(requestId || '').trim()
      if (normalizedRequestId) setPendingCreateRequestId(normalizedRequestId)
    }

    const handleCreateRequest = (event: Event) => {
      acceptCreateRequest((event as CustomEvent<string>).detail)
    }

    const handleModuleSelection = (event: Event) => {
      const moduleId = String((event as CustomEvent<string>).detail || '')
      if (moduleId === 'ap-payments') return

      sessionStorage.removeItem(PAYMENT_CREATE_REQUEST_KEY)
      setPendingCreateRequestId(null)
    }

    window.addEventListener('erp:open-payment-create', handleCreateRequest)
    window.addEventListener('erp:select-module', handleModuleSelection)
    acceptCreateRequest(sessionStorage.getItem(PAYMENT_CREATE_REQUEST_KEY))

    return () => {
      window.removeEventListener('erp:open-payment-create', handleCreateRequest)
      window.removeEventListener('erp:select-module', handleModuleSelection)
    }
  }, [])

  useEffect(() => {
    if (!pendingCreateRequestId || handledCreateRequestId.current === pendingCreateRequestId) return
    if (isLoadingPermissions || permissionsLastChecked === null || isLoadingBU || !businessUnitsLoaded) return

    const consumeRequest = () => {
      handledCreateRequestId.current = pendingCreateRequestId
      if (sessionStorage.getItem(PAYMENT_CREATE_REQUEST_KEY) === pendingCreateRequestId) {
        sessionStorage.removeItem(PAYMENT_CREATE_REQUEST_KEY)
      }
      setPendingCreateRequestId(null)
    }

    if (!canCreate) {
      consumeRequest()
      return
    }

    if (selectedBusinessUnitId && (isLoadingBranches || branchesLoadedForBusinessUnit !== selectedBusinessUnitId)) return

    consumeRequest()
    handleRecordNew()
  }, [
    pendingCreateRequestId,
    isLoadingPermissions,
    permissionsLastChecked,
    isLoadingBU,
    businessUnitsLoaded,
    canCreate,
    selectedBusinessUnitId,
    isLoadingBranches,
    branchesLoadedForBusinessUnit,
  ])

  /**
   * handleViewDetails - Opens the modal in readonly view mode and sets bills for the selected payment's supplier.
   * @param payment - Payment to view
   */
  const handleViewDetails = (payment: Payment) => {
    setSelectedPayment(payment)
    setModalBills(mockBillsForSupplier(payment.supplierName))
    setIsEditMode(false)
    setIsModalOpen(true)
  }

  /**
   * handleEditPayment - Fetches complete payment data and opens modal in edit mode
   * @param payment - Payment to edit (from grid)
   */
  const handleEditPayment = async (payment: Payment) => {
    if (!canEdit) {
      toast.error(getResource('permissionDeniedEdit', 'You do not have permission to edit payments'))
      return
    }

    try {
      // Fetch the COMPLETE payment record from API (not just grid data)
      const response = await supplierPaymentApi.getPaymentById(payment.id, orgId)
      
      if (!response.success || !response.data) {
        toast.error(getResource('paymentUpdateError', 'Failed to fetch payment details'))
        return
      }

      console.log('[PaymentsPage] 📥 API Response for payment:', {
        paymentNo: response.data.payment_no,
        bankAccountId: response.data.bank_account_id,
        bankAccountName: response.data.bank_account_name,
        paymentMode: response.data.payment_mode,
        rawPaymentDate: response.data.payment_date,
        rawChequedate: response.data.chequedate,
        is_advance: response.data.is_advance,
        remaining_balance: response.data.remaining_balance,
        original_advance_id: response.data.original_advance_id,
        allBankFields: {





























































































          



















          







          




          




          





          




          





          











          







          






          




          




          





          



          





          



          





          




          




          




          




          





          


          




          




          










          







          









          




          




          




          





          















          








          



          


































          






















          






          bank_account_id: response.data.bank_account_id,
          bank_account_name: response.data.bank_account_name
        },
        advanceFields: {
          is_advance: response.data.is_advance,
          remaining_balance: response.data.remaining_balance,
          original_advance_id: response.data.original_advance_id
        }
      })

      // Convert API response to Payment type using the mapping function
      const completePayment = mapSupplierPaymentToPayment(response.data)
      
      console.log('[PaymentsPage] 📤 After Mapping:', {
        accountId: completePayment.accountId,
        accountName: completePayment.accountName,
        paymentNo: completePayment.paymentNo,
        date: completePayment.date,
        chequeDate: completePayment.chequeDate,
        isAdvancePayment: completePayment.isAdvancePayment,
        remainingBalance: completePayment.remainingBalance,
        originalAdvanceId: completePayment.originalAdvanceId
      })

      // Now set the COMPLETE payment data and open modal
      setSelectedPayment(completePayment)
      setModalBills(mockBillsForSupplier(completePayment.supplierName))
      setIsEditMode(true)
      setIsModalOpen(true)
    } catch (error) {
      console.error('[PaymentsPage] Error fetching payment for edit:', error)
      toast.error(getResource('paymentUpdateError', 'Error loading payment details'))
    }
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / itemsPerPage))

const safeCurrentPage = Math.min(currentPage, totalPages)

const paginatedItems = filtered.slice(
  (safeCurrentPage - 1) * itemsPerPage,
  safeCurrentPage * itemsPerPage
)

useEffect(() => {
  if (currentPage > totalPages) {
    setCurrentPage(totalPages)
  }
}, [currentPage, totalPages])

  return (
    <div className={SI_PAGE}>
      <div className="mb-[7px]">
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-[7px] !text-[11px] !font-normal !leading-[16.5px] !text-[#64748B]" style={{ fontFamily: '"Segoe UI", Tahoma, Arial, sans-serif' }}>
          <span>Workspace</span><ChevronRight size={12} strokeWidth={1.65} aria-hidden="true" />
          <span>Finance</span><ChevronRight size={12} strokeWidth={1.65} aria-hidden="true" />
          <strong aria-current="page" className="!font-normal">{getResource('pageTitle', 'Vendor Payments')}</strong>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="aq-heading !text-2xl">{getResource('pageTitle', 'Vendor Payments')}</h2>
            <p className="aq-muted mt-[5px] !text-xs !leading-[18px]">
              {getResource('pageDescription', 'Track settlements, bank transfers, and cheque issuances.')}
            </p>
          </div>
          {canCreate && (
            <button type="button" onClick={handleRecordNew} className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !rounded-[var(--aq-radius-control)] border !px-[13px] !text-xs !font-medium !leading-[18px]">
              <Plus size={15} strokeWidth={1.65} /> {getResource('newPaymentButton', 'New Payment')}
            </button>
          )}
        </div>
      </div>

      <section className="aq-surface flex min-h-[320px] min-w-0 flex-col gap-4 rounded-[var(--aq-radius-card)] border border-[var(--aq-color-border)] p-4">
        <div className="grid min-w-0 grid-cols-1 gap-[9px] sm:grid-cols-2">
          <div className="flex h-[38px] min-w-0 items-center rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
            <select
            value={selectedBusinessUnitId}
            onChange={(e) => {
              setSelectedBusinessUnitId(e.target.value)
              setCurrentPage(1)
            }}
            className="aq-input h-full !min-h-0 min-w-0 w-full flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] !font-[var(--aq-font-sans)] !text-[var(--aq-color-text)] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)] focus:!outline-none focus-visible:!outline-none disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Select Business Unit"
            disabled={
              isLoadingBU ||
              businessUnits.length === 0 ||
              scopeType === 'organization' ||
              scopeType === 'branch'
            }
          >
            <option value="">{getResource('selectBusinessUnit', '-- Select Business Unit --')}</option>
            {businessUnits.map((bu) => (
              <option key={bu.id} value={bu.id}>
                {bu.name}
              </option>
            ))}
            </select>
          </div>
          <div className="flex h-[38px] min-w-0 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
            <Search size={15} strokeWidth={1.65} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
            <input
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setCurrentPage(1)
              }}
              placeholder={getResource('searchPlaceholder', 'Search by supplier, reference, or payment number...')}
              className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-xs !text-[var(--aq-color-text)] placeholder:!text-[var(--aq-color-muted)] focus:!outline-none focus-visible:!outline-none"
            />
          </div>
        </div>

      <div className="min-w-0 overflow-x-auto">
        {isLoadingPayments ? (
          <div className="px-4 py-6 text-center aq-muted">{getResource('loadingPayments', 'Loading payments...')}</div>
        ) : (
        <table className="aq-table w-full min-w-[760px] border-collapse whitespace-nowrap !text-xs">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="h-9 px-[17px] py-[9px] text-left !text-[11px] !font-normal !leading-[16.5px]">{getResource('gridPaymentNo', 'Payment No')}</th>
              <th className="h-9 px-[17px] py-[9px] text-left !text-[11px] !font-normal !leading-[16.5px]">{getResource('gridSupplier', 'Supplier')}</th>
              <th className="h-9 px-[17px] py-[9px] text-left !text-[11px] !font-normal !leading-[16.5px]">{getResource('gridAccountName', 'Account / Mode')}</th>
              <th className="h-9 px-[17px] py-[9px] text-right !text-[11px] !font-normal !leading-[16.5px]">{getResource('gridAmount', 'Amount')}</th>
              <th className="h-9 px-[17px] py-[9px] text-left !text-[11px] !font-normal !leading-[16.5px]">{getResource('gridStatus', 'Status')}</th>
              <th className="h-9 px-[17px] py-[9px] text-left !text-[11px] !font-normal !leading-[16.5px]">{getResource('gridActions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-[17px] py-6 text-center aq-muted">
                  {getResource('noPaymentsMessage', 'No payments found.')}
                </td>
              </tr>
            ) : (
              paginatedItems.map((p) => (
                <tr key={p.id} data-global-search-record={p.id} className="cursor-pointer border-t border-[var(--aq-color-border)] transition-colors hover:bg-[var(--aq-color-surface-subtle)]" onClick={() => handleViewDetails(p)}>
                  <td className="px-[17px] py-2">
                    <div className="font-medium">{p.paymentNo}</div>
                    <div className="aq-muted">{formatDate(p.date)}</div>
                  </td>
                  <td className="px-[17px] py-2">{p.supplierName}</td>
                  <td className="px-[17px] py-2">
                    <div>{p.accountName}</div>
                    <div className="aq-muted uppercase">{p.paymentMode}</div>
                  </td>
                  <td className="px-[17px] py-2 text-right font-medium">
                    <span className="aq-muted mr-1">{p.currency}</span>
                    {(Number(p.amount) || 0).toFixed(decimalPlaces || 2)}
                  </td>
                  <td className="px-[17px] py-2">{p.status}</td>
                  <td className="px-[17px] py-2" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleEditPayment(p)}
                          className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
                          title={getResource('buttonEditPayment', 'Edit Payment')}
                          aria-label={getResource('buttonEditPayment', 'Edit Payment')}
                        >
                          <Edit3 size={18} strokeWidth={1.65} />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePayment(p)}
                          disabled={isDeleting === p.id || p.status === 'Posted'}
                          className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)] disabled:cursor-not-allowed disabled:opacity-50"
                          title={p.status === 'Posted' ? getResource('cannotDeletePosted', 'Cannot delete posted payments') : getResource('buttonDeletePayment', 'Delete Payment')}
                          aria-label={p.status === 'Posted' ? getResource('cannotDeletePosted', 'Cannot delete posted payments') : getResource('buttonDeletePayment', 'Delete Payment')}
                        >
                          <Trash2 size={18} strokeWidth={1.65} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        )}
      </div>

      {filtered.length > 0 && (
        <AqPagination
          currentPage={safeCurrentPage}
          pageSize={itemsPerPage}
          totalItems={filtered.length}
          onPageChange={setCurrentPage}
          onInvalidPage={(message) => toast.error(message)}
          labels={{
            showing: getResource('pagination.showing', 'Showing'),
            of: getResource('pagination.of', 'of'),
            itemLabel: getResource('pagination.payments', 'Payments'),
            previous: getResource('pagination.previous', 'Previous'),
            next: getResource('pagination.next', 'Next'),
            page: getResource('pagination.page', 'Page'),
            goToPage: getResource('pagination.goToPage', 'Go to page'),
            goToPagePlaceholder: getResource('pagination.goToPage', 'Go to page.'),
            go: getResource('pagination.go', 'Go'),
            invalidPage: (pageCount) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${pageCount}`),
          }}
        />
      )}
      </section>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirm.isOpen}>
        <AlertDialogContent className="aq-surface !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)]">
          <AlertDialogHeader>
            <AlertDialogDescription className="aq-muted">
              {getResource('deleteConfirmMessage', 'Are you sure you want to delete this payment? This action cannot be undone.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteConfirm({ isOpen: false })}>
              {getResource('buttonCancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="aq-button aq-button--danger h-[38px] !min-h-[38px] !px-[13px] !text-xs !font-medium" disabled={!!isDeleting}>
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PaymentModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
          setIsEditMode(false)
        }}
        viewData={selectedPayment}
        isEditMode={isEditMode}
        orgId={orgId}
        baseCurrency={baseCurrency}
        businessUnitId={selectedBusinessUnitId}
        businessUnits={businessUnits}
        branches={branches}
        branch={selectedBranch ?? undefined}
        branchId={selectedBranchId}
        bills={modalBills}
        onNullifyBills={(billIds: string[]) => {
          // Nullify outstanding in local modalBills state (visual demonstration only)
          setModalBills((prev) => prev.map((b) => (billIds.includes(b.id) ? { ...b, outstanding: 0 } : b)))
        }}
        onPrepareSupplier={(supplierName: string) => {
          // pre-load bills for supplier when they choose supplier inside modal
          setModalBills(mockBillsForSupplier(supplierName))
        }}
        onPaymentSaved={handlePaymentSaved}
        paymentSeqCode={paymentSeqCode}
        seqPrefix={seqPrefix}
        seqSeed={seqSeed}
        seqIncrement={seqIncrement}
        seqSeedWidth={seqSeedWidth}
        seqRow={seqRow}
      />
    </div>
  )
}
