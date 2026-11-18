/**
 * File: src/components/AccountsReceivable/PaymentsReceivedModal.tsx
 * Purpose: Modal for creating/editing Receipt Vouchers (Accounts Receivable payments).
 *
 * Enhancements:
 * - Redesigned to match Vendor Payment modal pattern
 * - Advanced multi-section layout with Business Unit, Branch, Customer dropdowns
 * - Complex allocations grid with invoice ledger and balance calculations
 * - Supports advance payments, allocations to invoices, and payment posting
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from '../ui/dialog'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select'
import { Textarea } from '../ui/textarea'
import { CreditCard, Calendar, Hash, FileText, Landmark, Search, Zap, Lock } from 'lucide-react'
import {
  SI_MODAL_TITLE,
  SI_MODAL_SUBTITLE,
  SI_MODAL_FOOTER,
  SI_BTN_CANCEL,
  SI_BTN_SAVE,
  SI_BTN_POST,
  SI_LABEL_BLOCK,
  SI_ICON,
  SI_TEXTAREA,
  SI_SECTION_TITLE,
} from '../../styles/salesInvoiceUiStyles'
import { toast } from 'sonner'
import BranchesApi, { BranchData } from '../../services/branchesApi'
import { BusinessUnitData } from '../../services/businessUnitsApi'
import { loadBusinessUnitsForUser, loadBranchesForUser } from '../../services/userScopedUnitsLoader'
import { getCustomers, Customer } from '../../services/customerApi'
import { getChartOfAccounts, ChartOfAccountPayload } from '../../services/chartOfAccountsApi'
import { CustomerLedgerApi, CustomerInvoice } from '../../services/customerLedgerApi'
import { customerAdvanceApi } from '../../services/customerAdvanceApi'
import { useAuth } from '../../context/AuthContext'

import { useLocalizationStore } from '../../stores/localizationStore'
import { getOrgSettings, getResourcesAsArray } from '../../services/orgSettingsApi'

/**
 * Interface: PaymentAllocation
 * Purpose: Represents applying a payment to a specific invoice.
 */
export interface PaymentAllocation {
  id: string
  invoiceNo: string
  invoiceDate: string
  invoiceAmount?: number
  returnAmount: number
  balance: number
  applyAmount: number
  document_id?: string // ✅ NEW: Invoice document_id for updating customer_ledger
}

/**
 * Interface: PaymentReceived
 * Purpose: Data structure for an AR payment received document.
 */
export interface PaymentReceived {
  id: string
  receiptNo: string
  date: string
  businessUnitId?: string
  branchId?: string
  customerId?: string
  customerName: string
  customerTRN?: string
  customerContactNo?: string
  currency?: string
  amount: number
  paymentMode?: 'Cash' | 'Bank' | 'Card' | 'Cheque' | 'Other'
  accountId?: string
  accountName?: string
  reference?: string
  chequeDate?: string
  status?: 'Draft' | 'Posted' | 'Completed'
  allocations: PaymentAllocation[]
  notes?: string
  isAdvancePayment?: boolean
  advanceAmount?: number
}

/**
 * Props for PaymentsReceivedModal
 */
interface PaymentsReceivedModalProps {
  open: boolean
  initial?: PaymentReceived | null
  onClose: () => void
  onSave: (p: PaymentReceived) => Promise<boolean>
  onPost?: (p: PaymentReceived) => Promise<boolean>
  businessUnitId?: string
  branchId?: string
  scopeType?: 'organization' | 'businessUnit' | 'branch'
  scopeValue?: string
  userBusinessUnitId?: string
  /** i18n map from parent (Receipt Voucher menu_id 902) */
  resources?: Record<string, string>
}

/**
 * PaymentsReceivedModal
 * Purpose: Modal to create or edit a Receipt Voucher with advanced features matching Vendor Payment design.
 */
export default function PaymentsReceivedModal({ 
  open, 
  initial = null, 
  onClose, 
  onSave, 
  onPost,
  businessUnitId,
  branchId,
  scopeType,
  scopeValue,
  userBusinessUnitId,
  resources = {},
}: PaymentsReceivedModalProps) {
  const getResource = (key: string, fallback: string): string => resources[key] ?? fallback
  const { organization } = useAuth()
  const orgId = (organization?.id || '') as string
  
  // ✅ Determine mode: NEW if temp ID (starts with 'temp-'), EDIT if real UUID
  const isEditMode = !!(initial && initial.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(initial.id))
  

  const isViewMode = false // Can add if needed
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isSubmittingRef = React.useRef(false)
  const [allocationsDirty, setAllocationsDirty] = useState(false)
  
  // Business Units and Branches
  const [businessUnits, setBusinessUnits] = useState<BusinessUnitData[]>([])
  const [isLoadingBusinessUnits, setIsLoadingBusinessUnits] = useState(false)
  const [modalBranches, setModalBranches] = useState<BranchData[]>([])
  const [isLoadingBranches, setIsLoadingBranches] = useState(false)
  
  const [baseCurrency, setBaseCurrency] = useState('')
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)

  // Customers
  const [customers, setCustomers] = useState<Customer[]>([])
  const [filteredCustomers, setFilteredCustomers] = useState<Customer[]>([])
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false)
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false)
  const [customerSearchInput, setCustomerSearchInput] = useState('')
  const [selectedCustomerIndex, setSelectedCustomerIndex] = useState(-1)

  // Bank/Cash Accounts
  const [bankAccounts, setBankAccounts] = useState<ChartOfAccountPayload[]>([])
  const [isLoadingBankAccounts, setIsLoadingBankAccounts] = useState(false)

  type ReceiptFormFields = {
    businessUnitId: string
    branchId: string
    customerId: string
    receiptNo: string
    date: string
    paymentMode: string
    status: string
    customerName: string
    customerTRN: string
    customerContactNo: string
    currency: string
    amount: number
    accountName: string
    accountId: string
    reference: string
    chequeDate: string
    memo: string
    isAdvancePayment: boolean
    advanceAmount: number
  }

  const { register, handleSubmit, reset, setValue, watch, getValues, control, formState } = useForm<ReceiptFormFields>({
    defaultValues: {
      businessUnitId: '',
      branchId: '',
      customerId: '',
      receiptNo: '',
      date: new Date().toISOString().split('T')[0],
      paymentMode: 'Bank',
      status: 'Draft',
      customerName: '',
      customerTRN: '',
      customerContactNo: '',
      currency: '',
      amount: 0,
      accountName: '',
      accountId: '',
      reference: '',
      chequeDate: '',
      memo: '',
      isAdvancePayment: false,
      advanceAmount: 0
    }
  })

  const currentStatus = watch('status')

  const isDraftStatus = currentStatus === 'Draft'
  const isPostedStatus = currentStatus === 'Posted'

  // Track saved status (from database) separately from form status
  const [savedStatus, setSavedStatus] = useState<string>(initial?.status || 'Draft')
  const isSubmittedStatus = savedStatus === 'Submitted' // Use saved status for Post button

  // Advance Payment Tracking
  const [advanceAmount, setAdvanceAmount] = useState<number>(0)
  const [isLoadingAdvance, setIsLoadingAdvance] = useState(false)
  const [customerAvailableAdvance, setCustomerAvailableAdvance] = useState<number>(0)

  // Track previous business unit for change detection
  const prevBusinessUnitIdRef = React.useRef<string | null>(null)

  const paymentMode = watch('paymentMode')
  const selectedBusinessUnitId = watch('businessUnitId')
  const selectedBranchId = watch('branchId')
  const customerId = watch('customerId')

  const isAdvancePaymentChecked = watch('isAdvancePayment')
  const formAmount = watch('amount')
  const customerName = watch('customerName')
  const [allocations, setAllocations] = useState<PaymentAllocation[]>([
    {
      id: Math.random().toString(36).slice(2, 9),
      invoiceNo: '',
      invoiceDate: new Date().toISOString().slice(0, 10),
      invoiceAmount: 0,
      returnAmount: 0,
      balance: 0,
      applyAmount: 0
    }
  ])

  // Customer Ledger Invoices
  const [customerInvoices, setCustomerInvoices] = useState<CustomerInvoice[]>([])
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(false)

  /**
   * Effect: sync incoming initial data when modal opens
   */
  useEffect(() => {
    if (open && initial) {
      setAllocationsDirty(false)
      console.log('[PaymentsReceivedModal] Modal opened with initial data:', initial)
      console.log('[PaymentsReceivedModal] Initial allocations:', initial.allocations)
      
      reset({
        businessUnitId: initial.businessUnitId || '',
        branchId: initial.branchId || '',
        customerId: initial.customerId || '',
        receiptNo: initial.receiptNo,
        date: initial.date,
        paymentMode: initial.paymentMode || 'Bank',
        status: initial.status || 'Draft',
        customerName: initial.customerName,
        customerTRN: initial.customerTRN || '',
        customerContactNo: initial.customerContactNo || '',
        currency: initial.currency || '',
        amount: initial.amount,
        accountName: initial.accountName || '',
        accountId: initial.accountId || '',
        reference: initial.reference || '',
        chequeDate: initial.chequeDate || '',
        memo: initial.notes || '',
        isAdvancePayment: initial.isAdvancePayment || false,
        advanceAmount: initial.advanceAmount || 0
      })
      setAdvanceAmount(initial.advanceAmount || 0)
      setSavedStatus(initial.status || 'Draft')
      // Initialize the ref so we don't treat initial BU as a "change"
      prevBusinessUnitIdRef.current = initial.businessUnitId || null
    } else if (open && !initial) {
      setAllocationsDirty(false)
      reset({
        businessUnitId: '',
        branchId: '',
        customerId: '',
        receiptNo: `RV-${new Date().getFullYear()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`,
        date: new Date().toISOString().split('T')[0],
        paymentMode: 'Bank',
        status: 'Draft',
        customerName: '',
        customerTRN: '',
        customerContactNo: '',
        currency: '',
        amount: 0,
        accountName: '',
        accountId: '',
        reference: '',
        chequeDate: '',
        memo: '',
        isAdvancePayment: false,
        advanceAmount: 0
      })
      setAdvanceAmount(0)
      setSavedStatus('Draft')
      prevBusinessUnitIdRef.current = null
    }
  }, [open, initial, reset])

  /**
   * New receipt: if marked as Advance Payment, mirror Amount into advanceAmount.
   * Otherwise, keep it 0. (Existing receipts keep DB value via initial.)
   */
  useEffect(() => {
    if (!open) return
    if (isEditMode) return

    const amt = Math.max(0, Number(formAmount || 0))
    const next = isAdvancePaymentChecked ? amt : 0
    setAdvanceAmount(next)
  }, [open, isEditMode, isAdvancePaymentChecked, formAmount])

  /**
   * Load customer's available advance balance for selected customer & BU.
   * This is the balance you want to see in the receipt voucher screen.
   */
  useEffect(() => {
    const run = async () => {
      if (!open) return
      if (!customerId || !selectedBusinessUnitId) {
        setCustomerAvailableAdvance(0)
        return
      }
      try {
        setIsLoadingAdvance(true)
        const r = await customerAdvanceApi.getCustomerAdvanceAmount(customerId, selectedBusinessUnitId, orgId)
        setCustomerAvailableAdvance(Number(r.amount || 0))
      } finally {
        setIsLoadingAdvance(false)
      }
    }
    run()
  }, [open, customerId, selectedBusinessUnitId, orgId])

  /**
   * Effect: Sync allocations when initial data changes
   */
  useEffect(() => {
    if (open) {
      setAllocationsDirty(false)
      if (initial?.allocations && initial.allocations.length > 0) {
        console.log('[PaymentsReceivedModal] Updating allocations from initial:', initial.allocations)
        setAllocations(initial.allocations)
      } else if (!initial) {
        // New payment - reset to default empty allocation
        console.log('[PaymentsReceivedModal] Resetting allocations for new payment')
        setAllocations([
          {
            id: Math.random().toString(36).slice(2, 9),
            invoiceNo: '',
            invoiceDate: new Date().toISOString().slice(0, 10),
            invoiceAmount: 0,
            returnAmount: 0,
            balance: 0,
            applyAmount: 0
          }
        ])
      }
    }
  }, [open, initial?.allocations, initial])

  /**
   * Effect: Fetch business units using scope-aware loader
   */
  useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        setIsLoadingBusinessUnits(true)
        const buData = await loadBusinessUnitsForUser()  // ✅ Uses scope-aware loader
        setBusinessUnits(buData || [])
        
        // Auto-select first BU for scoped users when editing
        if ((scopeType === 'businessUnit' || scopeType === 'branch') && buData.length > 0) {
          setValue('businessUnitId', String(buData[0].id))
        } else if (!isEditMode && businessUnitId) {
          const matchingBusinessUnit = (buData || []).find(
            (bu) => String(bu.id) === String(businessUnitId)
          )
          if (matchingBusinessUnit) {
            setValue('businessUnitId', String(matchingBusinessUnit.id))
          }
        }
      } catch (err) {
        console.error('[PaymentsReceivedModal] Failed to load business units:', err)
        toast.error(getResource('notifications.loadBusinessUnitsFailed', 'Failed to load business units'))
        setBusinessUnits([])
      } finally {
        setIsLoadingBusinessUnits(false)
      }
    }

    if (open) {
      fetchBusinessUnits()
    }
  }, [open, scopeType, businessUnitId, isEditMode, setValue])

  /**
   * Effect: Fetch branches using scope-aware loader
   */
  useEffect(() => {
    const fetchBranchesForBusinessUnit = async () => {
      if (!selectedBusinessUnitId) {
        setModalBranches([])
        setValue('branchId', '')
        return
      }

      try {
        setIsLoadingBranches(true)
        const branchData = await loadBranchesForUser(selectedBusinessUnitId)  // ✅ Uses scope-aware loader
        setModalBranches(branchData || [])

        const businessUnitChanged =
          !!prevBusinessUnitIdRef.current && prevBusinessUnitIdRef.current !== selectedBusinessUnitId
        const currentBranchId = getValues('branchId')
        if (branchData?.length > 0 && (businessUnitChanged || !currentBranchId)) {
          setValue('branchId', String(branchData[0].id || ''))
        }
      } catch (err) {
        console.error('[PaymentsReceivedModal] Failed to load branches:', err)
        toast.error(getResource('notifications.loadBranchesFailed', 'Failed to load branches for selected business unit'))
        setModalBranches([])
      } finally {
        setIsLoadingBranches(false)
        prevBusinessUnitIdRef.current = selectedBusinessUnitId
      }
    }

    fetchBranchesForBusinessUnit()
  }, [open, selectedBusinessUnitId, getValues, setValue])

  //
    useEffect(() => {
    let mounted = true
  
    async function loadBaseCurrency() {
      try {
        if (!selectedBusinessUnitId || businessUnits.length === 0) {
          if (mounted) setBaseCurrency('AED')
          return
        }
  
        const selectedBU = businessUnits.find(
          bu => String(bu.id) === String(selectedBusinessUnitId)
        )
  
        if (!selectedBU?.org_id) {
          if (mounted) setBaseCurrency('AED')
          return
        }
  
        const settings = await getOrgSettings(selectedBU.org_id)
        console.log('[PaymentsReceivedModal] Org Settings:', settings)
console.log('[PaymentsReceivedModal] Base Currency:', settings?.baseCurrency)
  
        if (mounted && settings?.baseCurrency) {
          setBaseCurrency(settings.baseCurrency)
        } else if (mounted) {
          setBaseCurrency('AED')
        }
      } catch {
        if (mounted) setBaseCurrency('AED')
      }
    }
  
    loadBaseCurrency()
  
    return () => {
      mounted = false
    }
  }, [selectedBusinessUnitId, businessUnits])
  
  useEffect(() => {
    console.log('[PaymentsReceivedModal] baseCurrency changed:', baseCurrency)
    console.log('initial', initial)
  console.log('baseCurrency', baseCurrency)
    // if (!initial && baseCurrency) {
      if (!isEditMode && baseCurrency) {
      setValue('currency', baseCurrency)
    }
  }, [baseCurrency, initial])
  //

  /**
   * Effect: Fetch customers when business unit changes
   * Filter for is_direct_sales=false (indirect sales customers)
   */
  useEffect(() => {
    const fetchCustomersForBusinessUnit = async () => {
      if (!selectedBusinessUnitId) {
        setCustomers([])
        setFilteredCustomers([])
        setValue('customerId', '')
        setCustomerSearchInput('')
        return
      }

      try {
        setIsLoadingCustomers(true)
        // Fetch customers where is_direct_sales=false
        const customerData = await getCustomers(selectedBusinessUnitId, false)
        setCustomers(customerData || [])
        setFilteredCustomers(customerData || [])
        
        // Don't reset customer ID on initial load - only reset if BU actually changed to different value
        if (prevBusinessUnitIdRef.current && prevBusinessUnitIdRef.current !== selectedBusinessUnitId) {
          setValue('customerId', '')
          setCustomerSearchInput('')
          setSelectedCustomerIndex(-1)
        }
      } catch (err) {
        console.error('[PaymentsReceivedModal] Failed to load customers:', err)
        toast.error(getResource('notifications.loadCustomersFailed', 'Failed to load customers for selected business unit'))
        setCustomers([])
        setFilteredCustomers([])
        // Only reset on actual BU change
        if (prevBusinessUnitIdRef.current && prevBusinessUnitIdRef.current !== selectedBusinessUnitId) {
          setValue('customerId', '')
        }
      } finally {
        setIsLoadingCustomers(false)
      }
    }

    fetchCustomersForBusinessUnit()
  }, [selectedBusinessUnitId, setValue])

  /**
   * Effect: Filter customers based on search input
   */
  useEffect(() => {
    if (!customerSearchInput.trim()) {
      setFilteredCustomers(customers)
      setSelectedCustomerIndex(-1)
      return
    }

    const searchTerm = customerSearchInput.toLowerCase()
    const filtered = customers.filter(c =>
      (c.name?.toLowerCase() || '').includes(searchTerm) ||
      (c.code?.toLowerCase() || '').includes(searchTerm) ||
      (c.contact?.toLowerCase() || '').includes(searchTerm)
    )
    setFilteredCustomers(filtered)
    setSelectedCustomerIndex(-1)
  }, [customerSearchInput, customers])

  /**
   * Effect: Load Bank/Cash accounts based on Payment Mode
   * For Cash mode: load accounts where parent account is "Cash"
   * For Bank mode: load accounts where parent account is "Bank"
   * Filters for leaf-level accounts only (isGroup = false)
   */
  useEffect(() => {
    const fetchAccountsByPaymentMode = async () => {
      if (!selectedBusinessUnitId || !paymentMode) {
        setBankAccounts([])
        if (!isEditMode || !watch('accountId')) {
          setValue('accountId', '')
          setValue('accountName', '')
        }
        return
      }

      try {
        setIsLoadingBankAccounts(true)

        // Fetch all COA accounts for this business unit
        const allAccounts = await getChartOfAccounts(selectedBusinessUnitId)
        if (!allAccounts || allAccounts.length === 0) {
          setBankAccounts([])
          return
        }

        // Determine which parent account to look for based on payment mode
        let parentAccountNames: string[] = []
        if (paymentMode === 'Cash') {
          parentAccountNames = ['Cash', 'نقد', 'cash', 'نقدي']
        } else if (paymentMode === 'Bank' || paymentMode === 'Cheque') {
          parentAccountNames = ['Bank', 'البنك', 'bank', 'بنكي']
        }

        // Find the parent account that matches the payment mode
        let parentAccount = allAccounts.find(
          (acc: ChartOfAccountPayload) =>
            parentAccountNames.some(
              (name: string) =>
                (acc.nameEn?.toLowerCase().trim() === name.toLowerCase() ||
                  acc.nameAr?.toLowerCase().trim() === name.toLowerCase()) &&
                acc.isGroup === true
            )
        )

        // If not found by name, try alternative lookup
        if (!parentAccount) {
          console.warn(
            `[PaymentsReceivedModal] Parent account not found by name for payment mode: ${paymentMode}. Trying alternative lookup...`
          )

          if (paymentMode === 'Cash') {
            parentAccount = allAccounts.find(
              (acc: ChartOfAccountPayload) =>
                acc.isGroup === true &&
                (acc.nameEn?.toLowerCase().includes('cash') ||
                  acc.nameAr?.toLowerCase().includes('نقد') ||
                  acc.accountType?.toLowerCase().includes('cash'))
            )
          } else if (paymentMode === 'Bank' || paymentMode === 'Cheque') {
            parentAccount = allAccounts.find(
              (acc: ChartOfAccountPayload) =>
                acc.isGroup === true &&
                (acc.nameEn?.toLowerCase().includes('bank') ||
                  acc.nameAr?.toLowerCase().includes('بنك') ||
                  acc.accountType?.toLowerCase().includes('bank'))
            )
          }
        }

        if (!parentAccount) {
          console.warn(
            `[PaymentsReceivedModal] Parent account not found for payment mode: ${paymentMode}. Using all leaf accounts as fallback.`
          )
          // Fallback: get all active leaf accounts
          const allLeafAccounts = allAccounts.filter((acc: ChartOfAccountPayload) => acc.isGroup === false && acc.isActive === true)
          setBankAccounts(allLeafAccounts)
          return
        }

        // Filter for leaf-level accounts (isGroup = false) under this parent
        const leafAccounts = allAccounts.filter(
          (acc: ChartOfAccountPayload) => acc.parentId === parentAccount!.id && acc.isGroup === false && acc.isActive === true
        )

        setBankAccounts(leafAccounts)
        console.log(
          `[PaymentsReceivedModal] Loaded ${leafAccounts.length} leaf accounts for payment mode: ${paymentMode}`,
          `Parent: ${parentAccount.nameEn}`
        )
      } catch (err) {
        console.error('[PaymentsReceivedModal] Error loading accounts by payment mode:', err)
        toast.error(getResource('notifications.loadAccountsFailed', 'Failed to load accounts for selected payment mode'))
        setBankAccounts([])
      } finally {
        setIsLoadingBankAccounts(false)
      }
    }

    fetchAccountsByPaymentMode()
  }, [paymentMode, selectedBusinessUnitId, isEditMode, watch, setValue])

  /**
   * Effect: Fetch customer invoices from customer ledger when customer is selected
   * Purpose: Populate allocations with outstanding invoices for the selected customer
   */
  useEffect(() => {
    let isCurrentRequest = true

    const fetchCustomerInvoices = async () => {
      if (!open) return

      if (!customerId || !selectedBusinessUnitId) {
        setCustomerInvoices([])
        setIsLoadingInvoices(false)
        // Only reset allocations if we're not in edit mode
        if (!initial || !initial.allocations || initial.allocations.length === 0) {
          setAllocations([
            {
              id: Math.random().toString(36).slice(2, 9),
              invoiceNo: '',
              invoiceDate: new Date().toISOString().slice(0, 10),
              invoiceAmount: 0,
              returnAmount: 0,
              balance: 0,
              applyAmount: 0,
              document_id: ''
            }
          ])
        }
        return
      }

      try {
        setIsLoadingInvoices(true)
        const response = await CustomerLedgerApi.getCustomerInvoices(
          orgId,
          customerId,
          selectedBusinessUnitId,
          selectedBranchId || undefined
        )
        if (!isCurrentRequest) return

        const invoices = Array.isArray(response.data) ? response.data : []
        setCustomerInvoices(invoices)

        // Convert fetched invoices to allocations format
        const allInvoiceAllocations: PaymentAllocation[] = invoices.map(inv => ({
          id: Math.random().toString(36).slice(2, 9),
          invoiceNo: inv.invoice_no,
          invoiceDate: inv.invoice_date,
          invoiceAmount: inv.invoice_amount,
          returnAmount: inv.return_amount || 0,
          balance: inv.balance_amount,
          applyAmount: 0,
          document_id: inv.document_id // ✅ NEW: Include document_id for backend to update customer_ledger
        }))

        // New mode shows only invoices with a strictly positive calculated balance.
        // Edit mode additionally keeps invoices allocated to this receipt, even when fully paid.
        const currentReceiptAllocations = initial?.allocations || []
        const invoiceAllocations = allInvoiceAllocations.filter((invoice) => {
          const hasOutstandingBalance = Number(invoice.balance || 0) > 0
          const belongsToCurrentReceipt = currentReceiptAllocations.some((allocation) => {
            if (invoice.document_id && allocation.document_id) {
              return String(invoice.document_id) === String(allocation.document_id)
            }
            return Boolean(invoice.invoiceNo) && invoice.invoiceNo === allocation.invoiceNo
          })
          return hasOutstandingBalance || belongsToCurrentReceipt
        })

        // Sort invoices by date in ascending order (oldest first)
        invoiceAllocations.sort((a, b) => {
          const dateA = new Date(a.invoiceDate).getTime()
          const dateB = new Date(b.invoiceDate).getTime()
          return dateA - dateB
        })

        // If no invoices found, show one blank row
        if (invoiceAllocations.length === 0) {
          if (currentReceiptAllocations.length > 0) {
            setAllocations(currentReceiptAllocations)
          } else {
            setAllocations([
              {
                id: Math.random().toString(36).slice(2, 9),
                invoiceNo: '',
                invoiceDate: new Date().toISOString().slice(0, 10),
                invoiceAmount: 0,
                returnAmount: 0,
                balance: 0,
                applyAmount: 0,
                document_id: ''
              }
            ])
          }
        } else {
          // Always rebuild allocations from fetched invoices so returnAmount/balance are accurate.
          // In edit/post mode, merge back applyAmount from initial.allocations.
          if (initial?.allocations && initial.allocations.length > 0) {
            const byDocId = new Map<string, any>()
            const byInvoiceNo = new Map<string, any>()
            for (const a of initial.allocations) {
              if ((a as any)?.document_id) byDocId.set(String((a as any).document_id), a)
              if ((a as any)?.invoiceNo) byInvoiceNo.set(String((a as any).invoiceNo), a)
            }

            const merged = invoiceAllocations.map((inv) => {
              const match =
                (inv.document_id ? byDocId.get(String(inv.document_id)) : undefined) ||
                (inv.invoiceNo ? byInvoiceNo.get(String(inv.invoiceNo)) : undefined)
              if (!match) return inv
              return {
                ...inv,
                id: String(match.id || inv.id),
                applyAmount: Number(match.applyAmount || 0),
              }
            })

            // Keep any previously saved allocations that are no longer returned by the API (often because balance=0).
            const mergedKeys = new Set(
              merged.map((m) => String(m.document_id || m.invoiceNo || m.id))
            )
            const missing = initial.allocations
              .filter((a: any) => {
                const key = String(a.document_id || a.invoiceNo || a.id)
                return !!a.invoiceNo && !mergedKeys.has(key)
              })
              .map((a: any) => ({
                id: String(a.id || Math.random().toString(36).slice(2, 9)),
                invoiceNo: String(a.invoiceNo || ''),
                invoiceDate: String(a.invoiceDate || new Date().toISOString().slice(0, 10)),
                invoiceAmount: a.invoiceAmount == null ? undefined : Number(a.invoiceAmount),
                returnAmount: Number(a.returnAmount || 0),
                balance: Number(a.balance || 0),
                applyAmount: Number(a.applyAmount || 0),
                document_id: String(a.document_id || ''),
              }))

            console.log('[PaymentsReceivedModal] Setting allocations (merged) from fetched invoices')
            setAllocations([...merged, ...missing])
          } else {
            console.log('[PaymentsReceivedModal] Setting allocations from fetched invoices')
            setAllocations(invoiceAllocations)
          }
        }

        console.log('[PaymentsReceivedModal] Loaded customer invoices:', invoiceAllocations.length)
      } catch (err) {
        if (!isCurrentRequest) return
        console.error('[PaymentsReceivedModal] Error fetching customer invoices:', err)
        toast.error(getResource('notifications.loadInvoicesFailed', 'Failed to load customer invoices'))
        setCustomerInvoices([])
        if (initial?.allocations && initial.allocations.length > 0) {
          setAllocations(initial.allocations)
        } else {
          setAllocations([
            {
              id: Math.random().toString(36).slice(2, 9),
              invoiceNo: '',
              invoiceDate: new Date().toISOString().slice(0, 10),
              invoiceAmount: 0,
              returnAmount: 0,
              balance: 0,
              applyAmount: 0
            }
          ])
        }
      } finally {
        if (isCurrentRequest) setIsLoadingInvoices(false)
      }
    }

    fetchCustomerInvoices()

    return () => {
      isCurrentRequest = false
    }
  }, [open, customerId, selectedBusinessUnitId, selectedBranchId, initial?.id, initial?.allocations, orgId])

  /**
   * handleAddAllocation
   * Purpose: Add a blank allocation line
   */
  function handleAddAllocation() {
    setAllocationsDirty(true)
    setAllocations(prev => [...prev, {
      id: Math.random().toString(36).slice(2, 9),
      invoiceNo: '',
      invoiceDate: new Date().toISOString().slice(0, 10),
      invoiceAmount: 0,
      returnAmount: 0,
      balance: 0,
      applyAmount: 0
    }])
  }

  /**
   * handleRemoveAllocation
   * Purpose: Remove an allocation by id
   */
  function handleRemoveAllocation(id: string) {
    setAllocationsDirty(true)
    setAllocations(prev => prev.filter(a => a.id !== id))
  }

  /**
   * handleAllocationChange
   * Purpose: Update a specific allocation field
   */
  function handleAllocationChange(id: string, field: keyof PaymentAllocation, value: any) {
    setAllocationsDirty(true)
    setAllocations(prev => prev.map(a => (a.id === id ? { ...a, [field]: value } : a)))
  }

  /**
   * calculateTotals - Calculate applied and remaining amounts
   */
  function calculateTotals() {
    const applied = allocations.reduce((s, a) => s + Number(a.applyAmount || 0), 0)
    const remaining = Number(watch('amount') || 0) - applied
    const allocated = allocations.some(a => a.invoiceAmount == null)
      ? null
      : allocations.reduce(
          (s, a) => s + Math.max(Number(a.invoiceAmount) - Number(a.returnAmount || 0) - Number(a.balance || 0), 0),
          0
        )
    const totalBalance = allocations.reduce(
      (s, a) => s + Math.max(Number(a.balance || 0) - Number(a.applyAmount || 0), 0),
      0
    )
    return { applied, remaining, allocated, totalBalance }
  }

  const totals = calculateTotals()

  /**
   * validateMinimal
   * Purpose: Basic validation before save/post
   */
  function validateMinimal(): boolean {
    if (!watch('customerName')?.trim()) {
      toast.error(getResource('validation.customerNameRequired', 'Customer name is required.'))
      return false
    }
    if (!watch('amount') || Number(watch('amount')) <= 0) {
      toast.error(getResource('validation.amountGreaterThanZero', 'Payment amount must be greater than zero.'))
      return false
    }
    if (!watch('accountId')) {
      toast.error(
        paymentMode === 'Cash'
          ? getResource('validation.cashAccountRequired', 'Cash account is required.')
          : getResource('validation.bankAccountRequired', 'Bank account is required.')
      )
      return false
    }
    if (totals.applied > Number(watch('amount')) + 0.0001) {
      toast.error(getResource('validation.appliedExceedsPayment', 'Applied amount cannot exceed payment amount.'))
      return false
    }
    if (paymentMode === 'Cheque' && !watch('chequeDate')) {
      toast.error(getResource('validation.chequeDateRequired', 'Cheque date is required for cheque payments.'))
      return false
    }
    if (paymentMode === 'Cheque' && !watch('reference')?.trim()) {
      toast.error(getResource('validation.chequeReferenceRequired', 'Reference number is required for cheque payments.'))
      return false
    }
    return true
  }

  /**
   * onSubmit - Save the receipt voucher
   */
  const onSubmit = async (data: ReceiptFormFields) => {
    if (isSubmittingRef.current || !validateMinimal()) return

    isSubmittingRef.current = true
    setIsSubmitting(true)
    try {
      const paymentData: PaymentReceived = {
        id: initial?.id || Math.random().toString(36).slice(2, 9),
        receiptNo: data.receiptNo,
        date: data.date,
        businessUnitId: data.businessUnitId,
        branchId: data.branchId,
        customerId: data.customerId,
        customerName: data.customerName,
        customerTRN: data.customerTRN,
        customerContactNo: data.customerContactNo,
        currency: data.currency,
        amount: Number(data.amount),
        paymentMode: data.paymentMode as any,
        accountId: data.accountId,
        accountName: data.accountName,
        reference: data.reference,
        chequeDate: data.chequeDate,
        status: data.status as any,
        allocations: allocations,
        notes: data.memo,
        isAdvancePayment: data.isAdvancePayment,
        advanceAmount: advanceAmount
      }

      const saved = await onSave(paymentData)
      if (!saved) return

      // Update saved status after successful save
      setSavedStatus(data.status)
      setAllocationsDirty(false)
      onClose()
    } catch (error) {
      console.error('Save error:', error)
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  /**
   * handlePost - Post the receipt voucher
   */
  async function handlePost() {
    if (isSubmittingRef.current || !validateMinimal() || !onPost) return

    isSubmittingRef.current = true
    setIsSubmitting(true)
    try {
    const formData = getValues()
    const postedData: PaymentReceived = {
      id: initial?.id || Math.random().toString(36).slice(2, 9),
      receiptNo: watch('receiptNo'),
      date: watch('date'),
      businessUnitId: watch('businessUnitId'),
      branchId: watch('branchId'),
      customerId: watch('customerId'),
      customerName: watch('customerName'),
      customerTRN: watch('customerTRN'),
      customerContactNo: watch('customerContactNo'),
      currency: watch('currency'),
      amount: Number(watch('amount')),
      paymentMode: watch('paymentMode') as any,
      accountId: watch('accountId'),
      accountName: watch('accountName'),
      reference: watch('reference'),
      chequeDate: watch('chequeDate'),
      status: 'Posted',
      allocations: allocations,
      notes: watch('memo'),
      isAdvancePayment: watch('isAdvancePayment'),
      advanceAmount: advanceAmount
    }

    if (formState.isDirty || allocationsDirty) {
      const saved = await onSave({ ...postedData, status: formData.status as PaymentReceived['status'] })
      if (!saved) return
      reset(formData)
      setAllocationsDirty(false)
      setSavedStatus(formData.status)
    }

    const posted = await onPost(postedData)
    if (!posted) return

    setSavedStatus('Posted')
    onClose()
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  /**
   * distributePaymentAmount - Auto-distribute payment amount to invoices
   */
  function distributePaymentAmount() {
    if (isAdvancePaymentChecked) {
      toast.error(getResource('validation.advancePaymentCannotAllocate', 'Advance payments cannot be allocated to invoices.'))
      return
    }

    const amount = Number(watch('amount'))
    if (!amount || amount <= 0) {
      toast.error(getResource('validation.enterAmountFirst', 'Please enter a payment amount first'))
      return
    }

    if (allocations.length === 0) {
      toast.error(getResource('validation.noInvoicesToAllocate', 'No invoices to allocate'))
      return
    }

    let remaining = amount
    setAllocationsDirty(true)
    const newAllocations = allocations.map(alloc => {
      if (remaining <= 0) return alloc
      
      const allocateAmount = Math.min(remaining, alloc.balance)
      remaining -= allocateAmount
      
      return {
        ...alloc,
        applyAmount: allocateAmount
      }
    })

    setAllocations(newAllocations)
    toast.success(getResource('notifications.invoicesAllocatedSuccess', 'Invoices allocated successfully'))
  }

  if (!open) return null

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-7xl w-[calc(100%-2rem)] max-h-[95vh] p-0 gap-0 flex flex-col overflow-hidden !top-[5%] !translate-y-0">
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col max-h-[calc(95vh-4rem)] min-h-0">
          <DialogHeader className="p-4 pb-2 border-b flex-shrink-0">
            <div className="flex items-center gap-3">
              <CreditCard size={20} className={SI_ICON} />
              <div>
                <DialogTitle className={SI_MODAL_TITLE}>
                  {isEditMode
                    ? getResource('modal.titleEdit', 'Edit Receipt Voucher: {{receiptNo}}').replace('{{receiptNo}}', watch('receiptNo') || '')
                    : getResource('modal.titleNew', 'New Receipt Voucher')}
                </DialogTitle>
                <p className={SI_MODAL_SUBTITLE}>
                  {isEditMode
                    ? getResource('modal.descriptionEdit', 'Edit details of the receipt voucher')
                    : getResource('modal.descriptionNew', 'Record customer payment received')}
                </p>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6 space-y-4 overflow-y-auto max-h-[calc(90vh-200px)]">
            {/* Form Grid - 3 columns */}
            <div className="grid grid-cols-3 gap-4">
              {/* 1. Business Unit */}
              <div className="space-y-2">
                <Label className={SI_LABEL_BLOCK}>{getResource('form.businessUnit', 'Business Unit')}</Label>
                <div className="relative flex items-center">
                  <select
                    {...register('businessUnitId')}
                    value={watch('businessUnitId')}
                    disabled={isViewMode || isLoadingBusinessUnits || scopeType === 'businessUnit' || scopeType === 'branch'}
                    className={`w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 h-10 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed ${
                      scopeType === 'businessUnit' || scopeType === 'branch' ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                    title={scopeType === 'businessUnit' || scopeType === 'branch' ? 'Access limited to assigned business unit' : ''}
                  >
                    <option value="">{isLoadingBusinessUnits ? getResource('filters.loading', 'Loading...') : getResource('placeholders.selectBusinessUnit', 'Select Business Unit')}</option>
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
              </div>

              {/* 2. Branch */}
              <div className="space-y-2">
                <Label className={SI_LABEL_BLOCK}>{getResource('form.branch', 'Branch')}</Label>
                <div className="relative flex items-center">
                  <select
                    {...register('branchId')}
                    value={watch('branchId')}
                    disabled={isViewMode || !selectedBusinessUnitId || isLoadingBranches || scopeType === 'branch'}
                    className={`w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 h-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed ${
                      scopeType === 'branch' ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                    title={scopeType === 'branch' ? 'Access limited to assigned branch' : ''}
                  >
                    <option value="">{isLoadingBranches ? getResource('filters.loading', 'Loading...') : getResource('placeholders.selectBranch', 'Select Branch')}</option>
                    {selectedBusinessUnitId && modalBranches.length > 0 && modalBranches.map((br) => (
                      <option key={br.id || br.name} value={br.id || ''}>{br.name}</option>
                    ))}
                    {selectedBusinessUnitId && modalBranches.length === 0 && !isLoadingBranches && (
                      <option disabled>No branches found</option>
                    )}
                  </select>
                  {scopeType === 'branch' && (
                    <Lock className="absolute right-2 w-4 h-4 text-yellow-500 pointer-events-none" />
                  )}
                </div>
              </div>

              {/* 3. Customer (Searchable Dropdown) */}
              <div className="space-y-2 relative">
                <Label className={`${SI_LABEL_BLOCK} flex items-center gap-1`}>
                  <Search size={12} /> {getResource('form.customer', 'Customer')}
                </Label>
                <div className="relative">
                  {/* Customer Dropdown Display Field */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomerDropdown(!showCustomerDropdown)
                    }}
                    disabled={isViewMode || !selectedBusinessUnitId || isLoadingCustomers}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 h-10 px-3 py-2.5 text-sm font-medium text-left flex items-center justify-between hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <span className={`${customerId ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                      {customerId && customers.find(c => c.id === customerId)?.name
                        ? `${customers.find(c => c.id === customerId)?.code} - ${customers.find(c => c.id === customerId)?.name}`
                        : customerId && customerName ? customerName
                        : isLoadingCustomers ? getResource('filters.loading', 'Loading...') : getResource('placeholders.selectCustomer', 'Select customer')}
                    </span>
                    <span className="text-slate-400">{showCustomerDropdown ? '▲' : '▼'}</span>
                  </button>

                  {/* Dropdown Menu */}
                  {showCustomerDropdown && selectedBusinessUnitId && (
                    <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white rounded-xl border border-slate-300 shadow-lg max-h-64 overflow-y-auto">
                      {/* Search Input */}
                      <div className="p-2 border-b border-slate-200 sticky top-0 bg-white">
                        <input
                          type="text"
                          placeholder="Search customer by name or code..."
                          value={customerSearchInput}
                          onChange={(e) => setCustomerSearchInput(e.target.value)}
                          disabled={isLoadingCustomers}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
                          autoFocus
                        />
                      </div>

                      {/* Customer List */}
                      {filteredCustomers.length > 0 ? (
                        filteredCustomers.map((customer, idx) => (
                          <button
                            key={customer.id}
                            type="button"
                            onMouseEnter={() => setSelectedCustomerIndex(idx)}
                            onClick={() => {
                              setValue('customerId', customer.id || '', { shouldDirty: true })
                              setValue('customerName', customer.name || '')
                              setValue('customerTRN', customer.vatNumber || '')
                              setValue('customerContactNo', customer.contact || customer.phone || '')
                              setValue('currency', customer.currency || 'AED')
                              setShowCustomerDropdown(false)
                              setCustomerSearchInput('')
                              setSelectedCustomerIndex(-1)
                            }}
                            className={`w-full text-left px-4 py-3 border-b border-slate-100 hover:bg-emerald-50 transition-colors flex flex-col ${
                              selectedCustomerIndex === idx ? 'bg-emerald-50' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                            }`}
                          >
                            <div className="font-semibold text-slate-900">{customer.name}</div>
                            <div className="text-xs text-slate-500">Code: {customer.code} | Contact: {customer.contact || customer.phone || 'N/A'}</div>
                          </button>
                        ))
                      ) : (
                        <div className="p-4 text-center text-slate-500 text-sm">
                          {isLoadingCustomers ? 'Loading customers...' : 'No customers found'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {/* Hidden input to register customerId */}
                <input type="hidden" {...register('customerId')} />
              </div>

              {/* 4. Receipt No (Read-only) */}
              <div className="space-y-2">
                <Label className={`${SI_LABEL_BLOCK} flex items-center gap-1`}>
                  <Hash size={12} /> {getResource('form.receiptNo', 'Receipt No')}
                </Label>
                <Input
                  {...register('receiptNo')}
                  readOnly
                  className="rounded-xl border-slate-200 bg-slate-50 h-10 font-semibold text-slate-900"
                />
              </div>

              {/* 5. Date */}
              <div className="space-y-2">
                <Label className={`${SI_LABEL_BLOCK} flex items-center gap-1`}>
                  <Calendar size={12} /> {getResource('form.date', 'Date')}
                </Label>
                <DateInput
                  {...register('date')}
                  value={watch('date') || ''}
                  disabled={isViewMode}
                  className="rounded-xl border-slate-200 bg-slate-50 h-10"
                />
              </div>

              {/* 6. Payment Mode */}
              <div className="space-y-2">
                <Label className={SI_LABEL_BLOCK}>{getResource('form.paymentMode', 'Payment Mode')}</Label>
                <select
                  {...register('paymentMode')}
                  disabled={isViewMode}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 h-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Bank">{getResource('paymentMode.bank', 'Bank')}</option>
                  <option value="Cash">{getResource('paymentMode.cash', 'Cash')}</option>
                  {/* <option value="Card">Card</option> */}
                  <option value="Cheque">{getResource('paymentMode.cheque', 'Cheque')}</option>
                </select>
              </div>

              {/* 7. Customer TRN */}
              <div className="space-y-2">
                <Label className={SI_LABEL_BLOCK}>{getResource('form.customerTRN', 'Customer TRN')}</Label>
                <Input
                  {...register('customerTRN')}
                  placeholder={getResource('placeholders.customerTRN', 'e.g., 100123456789')}
                  disabled={isViewMode}
                  className="rounded-xl border-slate-200 bg-slate-50 h-10"
                />
              </div>

              {/* 8. Customer Contact */}
              <div className="space-y-2">
                <Label className={SI_LABEL_BLOCK}>{getResource('form.customerContact', 'Customer Contact')}</Label>
                <Input
                  {...register('customerContactNo')}
                  placeholder={getResource('placeholders.customerContact', 'Phone number')}
                  disabled={isViewMode}
                  className="rounded-xl border-slate-200 bg-slate-50 h-10"
                />
              </div>

              {/* 9. Currency - Read-only from Customer */}
              <div className="space-y-2">
                <Label className={SI_LABEL_BLOCK}>{getResource('form.currency', 'Currency')}</Label>
                <Input
                  type="text"
                  value={watch('currency') || ''}
                  readOnly
                  className="rounded-xl border-slate-200 bg-slate-50 h-10 font-semibold text-slate-900 opacity-80"
                  tabIndex={-1}
                />
              </div>

              {/* 10. Amount */}
              <div className="space-y-2">
                <Label className={`${SI_LABEL_BLOCK} flex items-center gap-2 text-emerald-700`}>
                  {getResource('form.amount', 'Amount')}
                  <button
                    type="button"
                    onClick={distributePaymentAmount}
                    disabled={isViewMode || allocations.length === 0 || isAdvancePaymentChecked}
                    className="ml-auto p-1.5 hover:bg-emerald-200 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    title={
                      isAdvancePaymentChecked
                        ? getResource('tooltips.advancePaymentAllocationDisabled', 'Advance payments cannot be allocated to invoices')
                        : getResource('tooltips.autoDistribute', 'Auto-distribute payment amount to invoices')
                    }
                  >
                    <Zap size={16} className="text-emerald-700" />
                  </button>
                </Label>
                <Input
                  type="number"
                  step="any"
                  {...register('amount')}
                  disabled={isViewMode}
                  className="rounded-xl border-emerald-200 bg-emerald-50/30 h-10 font-semibold text-emerald-900"
                />
              </div>

              {/* 10.5 Advance Amount */}
              <div className="space-y-2">
                <Label className={`${SI_LABEL_BLOCK} text-emerald-700`}>
                  {getResource('form.advanceAmount', 'Advance Amount')} {isLoadingAdvance ? `(${getResource('filters.loading', 'Loading...')})` : ''}
                </Label>
                <Input
                  type="text"
                  value={(() => {
                    // If user is creating an advance receipt, show the receipt's advance amount (= Amount).
                    // Otherwise show customer's available advance balance.
                    const showReceiptAdvance = isAdvancePaymentChecked && (!isEditMode || initial?.isAdvancePayment)
                    const v = showReceiptAdvance ? advanceAmount : customerAvailableAdvance
                    return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })
                  })()}
                  readOnly
                  className="rounded-xl border-emerald-200 bg-emerald-50/30 h-10 font-semibold text-emerald-900 opacity-80"
                  tabIndex={-1}
                />
              </div>

              {/* 10.6 Mark as Advance Payment (Checkbox) */}
              <div className="space-y-2 flex items-end">
                <div className="flex items-center gap-3 p-3 rounded-xl border border-emerald-300 bg-emerald-50/50 h-10 w-full">
                  <input
                    type="checkbox"
                    {...register('isAdvancePayment')}
                    disabled={isViewMode}
                    className="w-5 h-5 rounded border-emerald-300 text-emerald-600 cursor-pointer"
                  />
                  <Label className="text-sm font-semibold text-emerald-900 cursor-pointer m-0">
                    {getResource('form.markAdvancePayment', 'Mark as Advance Payment')}
                  </Label>
                </div>
              </div>

              {/* 11. Bank/Cash Account */}
              <div className="space-y-2">
                <Label className={`${SI_LABEL_BLOCK} flex items-center gap-1`}>
                  <Landmark size={12} /> {paymentMode === 'Cash' ? getResource('form.cashAccount', 'Cash Account') : getResource('form.bankAccount', 'Bank Account')}
                </Label>
                <select
                  {...register('accountId')}
                  value={watch('accountId')}
                  disabled={isViewMode || !selectedBusinessUnitId || isLoadingBankAccounts}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 h-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  onChange={(e) => {
                    setValue('accountId', e.target.value, { shouldDirty: true })
                    const selectedAccount = bankAccounts.find(acc => acc.id === e.target.value)
                    setValue('accountName', selectedAccount?.nameEn || '')
                  }}
                >
                  <option value="">{isLoadingBankAccounts ? getResource('filters.loading', 'Loading...') : paymentMode === 'Cash' ? getResource('placeholders.selectCashAccount', 'Select Cash Account') : getResource('placeholders.selectBankAccount', 'Select Bank Account')}</option>
                  {bankAccounts.length > 0 && bankAccounts.map((account) => (
                    <option key={account.id} value={account.id || ''}>
                      {account.nameEn} {account.code ? `(${account.code})` : ''}
                    </option>
                  ))}
                  {!isLoadingBankAccounts && bankAccounts.length === 0 && (
                    <option disabled>No {paymentMode === 'Cash' ? 'Cash' : 'Bank'} accounts found</option>
                  )}
                </select>
              </div>

              {/* 12. Reference */}
              <div className="space-y-2">
                <Label className={`${SI_LABEL_BLOCK} flex items-center gap-1`}>
                  <Hash size={12} /> {getResource('form.reference', 'Reference')}
                </Label>
                <Input
                  {...register('reference')}
                  placeholder={getResource('placeholders.reference', 'e.g., Receipt No, Check No')}
                  disabled={isViewMode || paymentMode !== 'Cheque'}
                  className="rounded-xl border-slate-200 bg-slate-50 h-10"
                />
              </div>

              {/* 12.5 Status */}
              <div className="space-y-2">
                <Label className={`${SI_LABEL_BLOCK} flex items-center gap-1`}>
                  {getResource('form.status', 'Status')}
                </Label>
                <select
                  {...register('status')}
                  value={watch('status')}
                  disabled={isViewMode || isPostedStatus} 
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 h-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="Draft">{getResource('status.draft', 'Draft')}</option>
                  <option value="Submitted">{getResource('status.submitted', 'Submitted')}</option>
                </select>
              </div>

              {/* 13. Cheque Date (conditional) */}
              {paymentMode === 'Cheque' && (
                <div className="space-y-2">
                  <Label className={`${SI_LABEL_BLOCK} flex items-center gap-1`}>
                    <Calendar size={12} /> {getResource('form.chequeDate', 'Cheque Date')}
                  </Label>
                  <DateInput
                    {...register('chequeDate')}
                    value={watch('chequeDate') || ''}
                    disabled={isViewMode}
                    className="rounded-xl border-slate-200 bg-slate-50 h-10"
                  />
                </div>
              )}
            </div>

            {/* Allocations Section */}
            <div className="space-y-3 mt-8">
              <Label className="text-sm font-semibold text-slate-900 uppercase flex items-center gap-2">
                <FileText size={16} className="text-blue-600" /> {getResource('allocateToInvoices', 'Allocate to Invoices')}
              </Label>

              <div className="bg-white rounded-lg border border-slate-300 overflow-hidden shadow-sm">
                {/* Table Header */}
                <div className="bg-gradient-to-r from-slate-100 to-slate-100 border-b border-slate-300">
                  <div className="grid gap-px h-12 px-4" style={{ gridTemplateColumns: '1fr 1fr 1.2fr 1.2fr 1.2fr 1.2fr 1.2fr' }}>
                    <div className="flex items-center font-semibold text-xs text-slate-700 uppercase tracking-wider">{getResource('grid.invoiceNo', 'Invoice No')}</div>
                    <div className="flex items-center font-semibold text-xs text-slate-700 uppercase tracking-wider">{getResource('grid.date', 'Date')}</div>
                    <div className="flex items-center justify-end font-semibold text-xs text-slate-700 uppercase tracking-wider">{getResource('grid.amount', 'Amount')}</div>
                    <div className="flex items-center justify-end font-semibold text-xs text-slate-700 uppercase tracking-wider">{getResource('grid.returnAmount', 'Return Amount')}</div>
                    <div className="flex items-center justify-end font-semibold text-xs text-slate-700 uppercase tracking-wider">{getResource('grid.allocatedAmount', 'Allocated Amount')}</div>
                    <div className="flex items-center justify-end font-semibold text-xs text-slate-700 uppercase tracking-wider">{getResource('grid.balance', 'Balance')}</div>
                    <div className="flex items-center justify-end font-semibold text-xs text-slate-700 uppercase tracking-wider">{getResource('grid.applyAmount', 'Apply Amount')}</div>
                  </div>
                </div>

                {/* Table Rows */}
                <div className="divide-y divide-slate-200">
                  {allocations.map((allocation, idx) => {
                    console.log(`[PaymentsReceivedModal] Rendering allocation ${idx}:`, allocation)
                    const allocatedAmount = allocation.invoiceAmount == null
                      ? null
                      : Math.max(
                          Number(allocation.invoiceAmount) - Number(allocation.returnAmount || 0) - Number(allocation.balance || 0),
                          0
                        )
                    const remainingBalance = (allocation.balance || 0) - (allocation.applyAmount || 0)
                    return (
                    <div
                      key={allocation.id}
                      className={`grid gap-px h-14 px-4 hover:bg-emerald-50 transition-colors ${
                        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'
                      }`}
                      style={{ gridTemplateColumns: '1fr 1fr 1.2fr 1.2fr 1.2fr 1.2fr 1.2fr' }}
                    >
                      <div className="flex items-center">
                        <input
                          type="text"
                          value={allocation.invoiceNo}
                          onChange={(e) => handleAllocationChange(allocation.id, 'invoiceNo', e.target.value)}
                          placeholder={getResource('placeholders.invoiceNo', 'Invoice No')}
                          disabled={isViewMode}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-semibold focus:outline-none disabled:cursor-not-allowed"
                        />
                      </div>
                      <div className="flex items-center">
                        <DateInput
                          value={allocation.invoiceDate || ''}
                          onChange={(e) => handleAllocationChange(allocation.id, 'invoiceDate', e.target.value)}
                          disabled={isViewMode}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-600 text-sm focus:outline-none disabled:cursor-not-allowed"
                        />
                      </div>
                      <div className="flex items-center justify-end">
                        {/* <input
                          type="number"
                          step="any"
                          value={allocation.invoiceAmount !== undefined && allocation.invoiceAmount !== null ? allocation.invoiceAmount : ''}
                          disabled
                          placeholder="0.00"
                          className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-600 text-sm font-medium focus:outline-none disabled:cursor-not-allowed"
                        /> */}
                        <input
                          type="text"
                          // value={Number(allocation.invoiceAmount || 0).toFixed(decimalPlaces)}
                          value={allocation.invoiceAmount == null ? '' : Number(allocation.invoiceAmount).toLocaleString(undefined, {minimumFractionDigits: decimalPlaces,maximumFractionDigits: decimalPlaces,})}
                          disabled
                          placeholder="0.00"
                          className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-600 text-sm font-medium focus:outline-none disabled:cursor-not-allowed"
                        />
                      </div>
                      <div className="flex items-center justify-end">
                        {/* <input
                          type="number"
                          step="any"
                          value={allocation.returnAmount !== undefined && allocation.returnAmount !== null ? allocation.returnAmount : ''}
                          disabled
                          placeholder="0.00"
                          className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-600 text-sm font-medium focus:outline-none disabled:cursor-not-allowed"
                        /> */}
                        <input
                          type="text"
                          value={Number(allocation.returnAmount || 0).toLocaleString(undefined, {minimumFractionDigits: decimalPlaces,maximumFractionDigits: decimalPlaces,})}
                          disabled
                          placeholder="0.00"
                          className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-600 text-sm font-medium focus:outline-none disabled:cursor-not-allowed"
                        />
                      </div>
                      <div className="flex items-center justify-end">
                        <input
                          type="text"
                          value={allocatedAmount === null ? '' : allocatedAmount.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })}
                          disabled
                          placeholder="0.00"
                          className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-600 text-sm font-medium focus:outline-none disabled:cursor-not-allowed"
                        />
                      </div>
                      <div className="flex items-center justify-end">
                        <input
                          type="text"
                          step="any"
                          // value={remainingBalance >= 0 ? remainingBalance.toFixed(decimalPlaces || 2) : (0).toFixed(decimalPlaces)}
                          value={Math.max(remainingBalance, 0).toLocaleString(undefined, {minimumFractionDigits: decimalPlaces || 2,maximumFractionDigits: decimalPlaces || 2,})}
                          disabled
                          placeholder="0.00"
                          className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-600 text-sm font-medium focus:outline-none disabled:cursor-not-allowed"
                        />
                      </div>
                      <div className="flex items-center">
                        <input
                          type="number"
                          step="any"
                          value={allocation.applyAmount !== undefined && allocation.applyAmount !== null ? allocation.applyAmount : ''}
                          onChange={(e) => handleAllocationChange(allocation.id, 'applyAmount', Math.min(Number(e.target.value), allocation.balance))}
                          placeholder="0.00"
                          disabled={isViewMode || isPostedStatus}
                          className="w-full text-right px-3 py-2 rounded-lg border border-blue-300 bg-white text-blue-700 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed"
                        />
                      </div>
                    </div>
                    )
                  })}
                </div>

                {/* Summary Footer */}
                <div className="bg-gradient-to-r from-slate-50 to-emerald-50 border-t border-slate-300">
                  <div className="grid gap-px h-12 px-4" style={{ gridTemplateColumns: '1fr 1fr 1.2fr 1.2fr 1.2fr 1.2fr 1.2fr' }}>
                    <div></div>
                    <div></div>
                    <div className="flex items-center">
                      <span className="font-semibold text-sm text-slate-700 uppercase">{getResource('total', 'Totals:')}</span>
                    </div>
                    <div></div>
                    
                    <div className="flex items-center">
                      {/* <span className="font-semibold text-sm text-slate-700 uppercase">{getResource('allocated', 'Allocated:')}</span> */}
                      <input
                        type="text"
                        value={totals.allocated === null ? '' : totals.allocated.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })}
                        disabled
                        className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-700 text-sm font-bold focus:outline-none disabled:cursor-not-allowed"
                      />
                    </div>
                    <div className="flex items-center">
                      {/* <span className="font-semibold text-sm text-slate-700 uppercase">{getResource('total', 'Total:')}</span> */}
                      <input
                        type="text"
                        value={totals.totalBalance.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })}
                        disabled
                        className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-slate-100 text-slate-700 text-sm font-bold focus:outline-none disabled:cursor-not-allowed"
                      />
                    </div>
                    <div className="flex items-center">
                      <input
                        type="text"
                        value={totals.applied.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })}
                        disabled
                        className="w-full text-right px-3 py-2 rounded-lg border border-blue-300 bg-white text-blue-700 text-sm font-bold focus:outline-none disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Memo/Notes Section */}
            <div className="mt-6 p-4 bg-white border rounded-lg">
              <div className={`${SI_SECTION_TITLE} flex items-center gap-2 mb-2`}>
                <FileText size={16} className="text-slate-600" /> {getResource('internalNotesMemo', 'Internal Notes / Memo')}
              </div>
              <Textarea
                {...register('memo')}
                disabled={isViewMode}
                placeholder={getResource('placeholders.memo', 'Add any additional details or notes about this receipt...')}
                className={SI_TEXTAREA}
              />
            </div>
          </div>

          <DialogFooter className={SI_MODAL_FOOTER}>
            {isPostedStatus ? (
              <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                {getResource('postedSuccessfully', 'Posted Successfully')}
              </div>
            ) : (
              <>
                <button type="button" onClick={onClose} className={SI_BTN_CANCEL}>
                  {getResource('buttons.cancel', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    (isEditMode && savedStatus === 'Posted') === true ||
                    (isEditMode && savedStatus === 'Submitted') === true
                  }
                  className={SI_BTN_SAVE}
                >
                  {isSubmitting
                    ? getResource('buttons.saving', 'Saving...')
                    : isEditMode
                      ? getResource('buttons.saveChanges', 'Save Changes')
                      : getResource('buttons.saveReceipt', 'Save Receipt')}
                </button>
                {isEditMode && (
                  <button
                    type="button"
                    onClick={handlePost}
                    disabled={isSubmitting || !isSubmittedStatus}
                    className={SI_BTN_POST}
                  >
                    {isSubmitting ? getResource('buttons.processing', 'Processing...') : getResource('buttons.postReceipt', 'Post Receipt')}
                  </button>
                )}
              </>
            )}
          </DialogFooter>
          {/* <DialogFooter className="p-4 bg-slate-50 border-t flex gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="bg-transparent border-slate-200 text-slate-600 font-semibold px-6 py-2 rounded-xl text-sm"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-8 py-2 rounded-xl shadow-lg shadow-emerald-100 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Saving...' : isEditMode ? 'Save Changes' : 'Save Receipt'}
            </Button>
            {isEditMode && (
              <Button
                type="button"
                onClick={handlePost}
                disabled={isSubmitting}
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-8 py-2 rounded-xl shadow-lg shadow-emerald-100 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? 'Processing...' : 'Post Receipt'}
              </Button>
            )}
          </DialogFooter> */}
        </form>
      </DialogContent>
    </Dialog>
  )
}