/**
 * File: src/components/Finance/PaymentModal.tsx
 * Purpose: Modal for recording new vendor payments or viewing existing ones.
 *
 * Enhancements:
 * - Accepts branch context and bills list.
 * - Allows selecting supplier bills and nullifying their outstanding amounts via a callback (onNullifyBills).
 * - Supports both "Record Payment" (create mode) and "View Transaction" (read-only) modes.
 */

import DateInput from '@/components/common/DateInput'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useForm, Controller } from 'react-hook-form'
import { Calendar, ChevronDown, Hash, FileText, Landmark, Search, Zap, X } from 'lucide-react'
import { usePaymentsStore, Payment } from '../../stores/paymentsStore'
import { BusinessUnitData } from '../../services/businessUnitsApi'
import { BranchData } from '../../services/branchesApi'
import { loadBranchesForUser } from '../../services/userScopedUnitsLoader'
import { procurementApi, Supplier } from '../../services/procurementApi'
import { getCurrencies, Currency } from '../../services/currenciesApi'
import { getChartOfAccounts, ChartOfAccountPayload } from '../../services/chartOfAccountsApi'
import { supplierPaymentApi, mapSupplierPaymentToPayment } from '../../services/supplierPaymentApi'
import { getSupplierLedger, getBankAccounts, getSupplierLedgerByIds } from '../../services/financeApi'
import { supplierAdvanceApi } from '../../services/supplierAdvanceApi'
import { invoiceReturnApi } from '../../services/invoiceReturnApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '@/context/FiscalYearContext'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { getDocumentSequencing, saveDocumentSequencing, getNumber, DocumentSequencingRow } from '../../services/documentSequencingApi'
import { toast } from 'sonner'
import { SalesStyleModal } from '../Common/SalesStyleModal'
import { useLocalizationStore } from '../../stores/localizationStore'

const PAYMENT_LABEL = 'aq-muted !text-xs !font-normal !leading-[18px]'
const PAYMENT_FIELD =
  'aq-input w-full !h-[38px] !min-h-[38px] !px-[10px] !py-[8px] !text-[13px] !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)] disabled:cursor-not-allowed disabled:opacity-60'
const PAYMENT_READONLY = `${PAYMENT_FIELD} !bg-[var(--aq-color-surface-subtle)]`
const PAYMENT_COMBO_TRIGGER =
  'aq-input flex h-[38px] w-full min-w-0 items-center justify-between gap-2 !rounded-[var(--aq-radius-control)] !border-[var(--aq-color-control-border)] !bg-[var(--aq-color-surface)] !px-[10px] !py-0 text-left !text-[13px] !text-[var(--aq-color-text)] hover:!border-[var(--aq-color-primary)] focus:!outline-none focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-[var(--aq-color-focus)] disabled:cursor-not-allowed disabled:opacity-60'
const PAYMENT_COMBO_PANEL =
  'fixed z-[100000] flex min-w-0 flex-col overflow-hidden rounded-[var(--aq-radius-dialog)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] shadow-[var(--aq-shadow-popover)]'
const PAYMENT_TABLE_INPUT =
  'aq-input w-full !h-8 !min-h-0 !px-2 !py-1 !text-xs disabled:cursor-not-allowed disabled:opacity-100'
const PAYMENT_TABLE_INPUT_RIGHT = `${PAYMENT_TABLE_INPUT} text-right`
const PAYMENT_BUTTON_SECONDARY =
  'aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium disabled:cursor-not-allowed disabled:opacity-50'
const PAYMENT_BUTTON_SUCCESS =
  'aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[13px] !text-xs !font-medium disabled:cursor-not-allowed disabled:opacity-50'

function usePaymentDropdownPosition<T extends HTMLElement>(
  anchorRef: React.RefObject<T | null>,
  isOpen: boolean
): React.CSSProperties | null {
  const [position, setPosition] = useState<React.CSSProperties | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setPosition(null)
      return
    }

    const updatePosition = () => {
      const anchor = anchorRef.current
      if (!anchor) return

      const rect = anchor.getBoundingClientRect()
      const viewportPadding = 8
      const width = Math.min(rect.width, window.innerWidth - viewportPadding * 2)
      const left = Math.max(
        viewportPadding,
        Math.min(rect.left, window.innerWidth - width - viewportPadding)
      )
      const belowSpace = window.innerHeight - rect.bottom - viewportPadding
      const aboveSpace = rect.top - viewportPadding
      const openAbove = belowSpace < 180 && aboveSpace > belowSpace
      const maxHeight = Math.max(
        0,
        Math.min(288, openAbove ? aboveSpace - 4 : belowSpace - 4)
      )
      const nextPosition: React.CSSProperties = {
        left,
        width,
        maxHeight,
        ...(openAbove
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
      }

      setPosition((previous) =>
        previous &&
        previous.top === nextPosition.top &&
        previous.bottom === nextPosition.bottom &&
        previous.left === nextPosition.left &&
        previous.width === nextPosition.width &&
        previous.maxHeight === nextPosition.maxHeight
          ? previous
          : nextPosition
      )
    }

    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [anchorRef, isOpen])

  return position
}

/**
 * Interface: Bill
 * Purpose: Represents a supplier invoice/bill with an outstanding amount (re-declared for file-level typing).
 */
interface Bill {
  id: string
  invoiceNo: string
  date: string
  outstanding: number
}

interface BranchDataForModal {
  id?: string
  name: string
}

interface PaymentModalProps {
  isOpen: boolean
  onClose: () => void
  viewData: Payment | null
  isEditMode?: boolean
  orgId?: string
  baseCurrency?: string
  businessUnitId?: string
  businessUnits?: BusinessUnitData[]
  branches?: BranchDataForModal[]
  branchId?: string
  branch?: string
  bills?: Bill[]
  /**
   * onNullifyBills - Callback to notify parent to nullify outstanding amounts for selected bills.
   * @param billIds - array of bill ids to nullify
   */
  onNullifyBills?: (billIds: string[]) => void
  /**
   * onPrepareSupplier - When the user types/selects supplier name, parent can prepare bills for that supplier.
   */
  onPrepareSupplier?: (supplierName: string) => void
  /**
   * onPaymentSaved - Callback when a payment is successfully created or updated
   * Allows parent to refresh the grid immediately without manual reload
   * @param updatedPayment - The newly created/updated payment data
   * @param isNewPayment - True if this is a newly created payment, false if updated
   */
  onPaymentSaved?: (updatedPayment: Payment, isNewPayment: boolean, nextSeed?: { seedValue: string; branchId?: string | undefined }) => void
  // Optional sequencing props supplied by parent page to enforce document sequencing
  paymentSeqCode?: string
  seqPrefix?: string
  seqSeed?: number
  seqIncrement?: number
  seqSeedWidth?: number
  seqRow?: DocumentSequencingRow | null
}

/**
 * PaymentModal - Dual-mode modal to record, view, or edit payments.
 */
export default function PaymentModal({
  isOpen,
  onClose,
  viewData,
  isEditMode = false,
  baseCurrency = '',
  businessUnitId,
  businessUnits = [],
  branches = [],
  branchId,
  branch,
  bills = [],
  onNullifyBills,
  onPrepareSupplier,
  onPaymentSaved,
  paymentSeqCode: parentPaymentSeqCode,
  seqPrefix: parentSeqPrefix,
  seqSeed: parentSeqSeed,
  seqIncrement: parentSeqIncrement,
  seqSeedWidth: parentSeqSeedWidth,
  seqRow: parentSeqRow
}: PaymentModalProps) {
  const { organization, user, language } = useAuth()
  const { fiscalYears, selectedFiscalYearId } = useFiscalYear()
  const orgId = (organization?.id || '') as string
  const userId = (user?.id || '') as string
  const scopeType = user?.scope_type || 'organization'
  const isViewMode = !!viewData && !isEditMode
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [resources, setResources] = useState<Record<string, string>>({})

  type PaymentFormFields = {
    businessUnitId: string;
    branchId: string;
    supplierId: string;
    paymentNo: string;
    date: string;
    paymentMode: string;
    status: string;
    supplierName: string;
    supplierContactNo: string;
    currency: string;
    amount: number;
    accountName: string;
    accountId: string;
    reference: string;
    chequeDate: string;
    memo: string;
    isAdvancePayment: boolean;
    originalAdvanceId: string;
  };

  const { register, handleSubmit, reset, setValue, watch, control, formState } = useForm<PaymentFormFields>({
    defaultValues: {
      businessUnitId: '',
      branchId: '',
      supplierId: '',
      paymentNo: '',
      date: new Date().toISOString().split('T')[0],
      paymentMode: 'Bank Transfer',
      status: 'Draft',
      supplierName: '',
      supplierContactNo: '',
      currency: baseCurrency,
      amount: 0,
      accountName: '', 
      accountId: '', 
      reference: '',
      chequeDate: '',
      memo: '',
      isAdvancePayment: false,
      originalAdvanceId: ''
    }
  })

  const [selectedBillIds, setSelectedBillIds] = useState<string[]>([])
  const [modalBranches, setModalBranches] = useState<BranchData[]>([])
  const [isLoadingBranches, setIsLoadingBranches] = useState(false)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [filteredSuppliers, setFilteredSuppliers] = useState<Supplier[]>([])
  const [isLoadingSuppliers, setIsLoadingSuppliers] = useState(false)
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false)
  const [supplierSearchInput, setSupplierSearchInput] = useState('')
  const [selectedSupplierIndex, setSelectedSupplierIndex] = useState(-1)
  const [currencies, setCurrencies] = useState<Currency[]>([])
  const [isLoadingCurrencies, setIsLoadingCurrencies] = useState(false)
  const [bankAccounts, setBankAccounts] = useState<ChartOfAccountPayload[]>([])
  const [isLoadingBankAccounts, setIsLoadingBankAccounts] = useState(false)

  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  
  // Currency smart search state
  const [showCurrencyDropdown, setShowCurrencyDropdown] = useState(false)
  const [currencySearchInput, setCurrencySearchInput] = useState('')
  const [selectedCurrencyIndex, setSelectedCurrencyIndex] = useState(-1)

  // Bank Account smart search state
  const [showBankDropdown, setShowBankDropdown] = useState(false)
  const [bankSearchInput, setBankSearchInput] = useState('')
  const [selectedBankIndex, setSelectedBankIndex] = useState(-1)
  const supplierDropdownAnchorRef = useRef<HTMLDivElement>(null)
  const currencyDropdownAnchorRef = useRef<HTMLDivElement>(null)
  const bankDropdownAnchorRef = useRef<HTMLDivElement>(null)
  const supplierDropdownPosition = usePaymentDropdownPosition(supplierDropdownAnchorRef, showSupplierDropdown)
  const currencyDropdownPosition = usePaymentDropdownPosition(currencyDropdownAnchorRef, showCurrencyDropdown)
  const bankDropdownPosition = usePaymentDropdownPosition(bankDropdownAnchorRef, showBankDropdown)
  
  // Map of Chart of Account IDs to bank_accounts Ids
  
  // Supplier Ledger for Allocate to Invoices
  const [supplierLedger, setSupplierLedger] = useState<any[]>([])
  const [isLoadingSupplierLedger, setIsLoadingSupplierLedger] = useState(false)
  const [allocatedInvoices, setAllocatedInvoices] = useState<Record<string, number>>({})
  
  // Advance Payment Tracking
  const [advanceAmount, setAdvanceAmount] = useState<number>(0)
  const [advancePaymentId, setAdvancePaymentId] = useState<string | null>(null)
  const [remainingAdvance, setRemainingAdvance] = useState<number>(0)
  const [isLoadingAdvance, setIsLoadingAdvance] = useState(false)
  
  // Purchase Return Tracking
  const [invoiceReturns, setInvoiceReturns] = useState<Record<string, number>>({})
  const [isLoadingReturns, setIsLoadingReturns] = useState(false)
  
  // NEW: Track previous allocations from database for running balance calculation
  const [previousAllocations, setPreviousAllocations] = useState<Record<string, number>>({})
  
  // Track saved allocations for this payment (used for balance calc in edit mode)
  const [savedAllocations, setSavedAllocations] = useState<Record<string, number>>({})
  
  // Track original payment amount in edit mode to detect changes
  const [originalPaymentAmount, setOriginalPaymentAmount] = useState<number | null>(null)


  // Document Sequencing State - Branch-wise payment number generation
  const [paymentSeqCode, setPaymentSeqCode] = useState<string>('')
  const [seqRow, setSeqRow] = useState<DocumentSequencingRow | null>(null)
  const [seqSeed, setSeqSeed] = useState<number>(0)
  const [seqPrefix, setSeqPrefix] = useState<string>('')
  const [seqBranchId, setSeqBranchId] = useState<string | undefined>()
  /**
   * Branch-wise flag read from the BU-level row only (same pattern as POS Terminal Setup).
   * Branch-level rows fetched by getDocumentSequencing(…,branchId) often return branch_wise=false
   * (they are leaf rows). Using seqRow.branch_wise to decide whether to pass branchId would flip
   * the flag to false on every seed save, breaking all future branch counters.
   */
  const [seqBuBranchWise, setSeqBuBranchWise] = useState<boolean>(false)
  const [businessUnitsForSequencing, setBusinessUnitsForSequencing] = useState<BusinessUnitData[]>([])
  const [isLoadingBusinessUnits, setIsLoadingBusinessUnits] = useState(false)
  
  const supplierName = watch('supplierName')
  const supplierId = watch('supplierId')
  const selectedBusinessUnitId = watch('businessUnitId')
  const selectedBranchId = watch('branchId')
  const paymentDate = watch('date')
  const paymentMode = watch('paymentMode')

  // Fetch advance amount when supplier or business unit changes
  useEffect(() => {
    const fetchAdvance = async () => {
      try {
        // Don't reset if we're editing an advance payment - it has a set remaining_balance
        if (!(viewData && viewData.isAdvancePayment)) {
          setIsLoadingAdvance(true)
          setAdvanceAmount(0)
          setAdvancePaymentId(null)
          setRemainingAdvance(0)
        }
        
        // If editing an advance payment, use the remaining_balance from viewData
        if (viewData && viewData.isAdvancePayment) {
          console.log('[PaymentModal] 💰 Editing advance payment - using remaining_balance:', viewData.remainingBalance)
          setAdvanceAmount(viewData.remainingBalance || 0)
          setAdvancePaymentId(viewData.id)
          setRemainingAdvance(viewData.remainingBalance || 0)
          setIsLoadingAdvance(false)
        } else if (supplierId && selectedBusinessUnitId) {
          // For new payments or non-advance payments, fetch latest advance for the supplier
          const advData = await supplierAdvanceApi.getSupplierAdvanceAmount(Number(supplierId), selectedBusinessUnitId)
          setAdvanceAmount(advData.amount)
          setAdvancePaymentId(advData.paymentId)
          setRemainingAdvance(advData.amount)
          setIsLoadingAdvance(false)
        } else {
          setIsLoadingAdvance(false)
        }
      } catch (err) {
        console.error('[PaymentModal] Error fetching advance:', err)
        if (!(viewData && viewData.isAdvancePayment)) {
          setAdvanceAmount(0)
          setAdvancePaymentId(null)
          setRemainingAdvance(0)
        }
        setIsLoadingAdvance(false)
      }
    }
    fetchAdvance()
  }, [supplierId, selectedBusinessUnitId, viewData])

  /**
   * Helper function to check if a date is in the future
   */
  const isFutureDate = (dateString: string): boolean => {
    if (!dateString) return false
    const selectedDate = new Date(dateString)
    const today = new Date()
    // Set time to midnight for fair comparison (both dates)
    selectedDate.setHours(0, 0, 0, 0)
    today.setHours(0, 0, 0, 0)
    return selectedDate > today
  }

  /**
   * Helper function to get resource value by key with fallback
   */
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  /**
   * Load sequencing for the selected Business Unit + Branch combination.
   * When branch_wise=true on the Payment row, the seed is looked up at branch level
   * so each branch maintains its own independent counter.
   * Called when BU or Branch changes in the form.
   *
   * @param businessUnitId Business Unit ID
   * @param branchId Branch ID (required when branch_wise=true)
   */
  const handleLoadSequence = async (businessUnitId?: string, branchId?: string) => {
    if (!businessUnitId || isViewMode || isEditMode) {
      setPaymentSeqCode('')
      setSeqRow(null)
      setSeqBranchId(undefined)
      return
    }

    try {
      const selectedBU = businessUnitsForSequencing?.find(bu => bu.id === businessUnitId)
      if (!selectedBU) return

      const buOrgId = (selectedBU as any)?.org_id || orgId
      if (!buOrgId) return

      console.log('[PaymentModal] Loading payment sequence:', { buOrgId, businessUnitId, branchId })

      // First fetch BU-level to check if branch_wise is enabled for this document type
      const buRows = await getDocumentSequencing(buOrgId, businessUnitId, undefined, selectedFiscalYearId || undefined)

      console.log('[PaymentModal] Fetched BU sequences:', buRows)

      if (!buRows || buRows.length === 0) {
        console.warn('[PaymentModal] No sequences found at all')
        setPaymentSeqCode('')
        setSeqRow(null)
        setSeqBranchId(undefined)
        return
      }

      // Find the Payment row by EXACT PREFIX MATCH first (most reliable)
      // PRIMARY: Look for payment prefixes "PA" or "PAY"
      let buRow = buRows.find(r => {
        const prefix = (r.prefix || '').trim().toUpperCase()
        return prefix === 'PAY' || prefix === 'PA'
      })

      // SECONDARY: Look for any payment by document type if exact prefix didn't match
      if (!buRow) {
        buRow = buRows.find(r => {
          const docType = (r.document_type || '').trim().toLowerCase()
          const prefix = (r.prefix || '').trim().toUpperCase()
          if (docType.includes('vendor') && docType.includes('payment')) return true
          if (docType === 'vendor payment' || docType === 'vendor payments') return true
          if (docType === 'payments' || docType === 'payment') return true  // Handle "Payments" doc type
          return false
        })
      }

      // TERTIARY: Look for menu_id = 702 (Payments menu) as fallback
      if (!buRow) {
        buRow = buRows.find(r => r.menu_id == 702 || String(r.menu_id) === '702')
      }

      // QUATERNARY: Look for any payment-related prefix as last resort
      if (!buRow) {
        buRow = buRows.find(r => {
          const prefix = (r.prefix || '').trim().toUpperCase()
          return prefix === 'PAY' || prefix.startsWith('PAYMENT') || prefix === 'PA'
        })
      }

      console.log('[PaymentModal] Found BU sequencing row:', buRow)

      if (!buRow) {
        console.warn('[PaymentModal] No Payment sequencing found, available rows:', buRows.map(r => ({ docType: r.document_type, prefix: r.prefix })))
        setPaymentSeqCode('')
        setSeqRow(null)
        setSeqBranchId(undefined)
        setSeqBuBranchWise(false)
        return
      }

      // Read branch_wise ONLY from the BU-level row (same pattern as POS Terminal Setup).
      // Branch-level rows fetched with branchId often return branch_wise=false (they are leaf rows),
      // so we must never overwrite this flag from them.
      const buLevelBranchWise = !!(buRow.branch_wise)
      setSeqBuBranchWise(buLevelBranchWise)

      // If branch_wise=true AND a branch is selected, fetch the branch-level seed
      let row = buRow
      let effectiveBranchId: string | undefined = undefined

      if (buLevelBranchWise && branchId) {
        console.log('[PaymentModal] branch_wise=true, loading branch-level seed for branch:', branchId)
        const branchRows = await getDocumentSequencing(buOrgId, businessUnitId, branchId, selectedFiscalYearId || undefined)
        const branchRow = branchRows.find(r => r.menu_id === buRow!.menu_id || r.documentid === buRow!.documentid)
        if (branchRow) {
          row = branchRow
          effectiveBranchId = branchId
          console.log('[PaymentModal] Using branch-level row (branch_wise preserved from BU row):', branchRow)
        } else {
          // Branch has no record yet — start FRESH counter for this branch
          const prefixLength = (buRow.seed_value || '').trim().length || 2
          const freshSeed = String(1).padStart(prefixLength, '0')
          row = { ...buRow, seed_value: freshSeed }
          effectiveBranchId = branchId
          console.log('[PaymentModal] No branch row yet, starting FRESH for this branch with seed:', freshSeed)
        }
      } else if (buLevelBranchWise && !branchId) {
        // branch_wise is on but no branch selected yet — wait for branch selection
        console.log('[PaymentModal] branch_wise=true but no branch selected yet, clearing code')
        setPaymentSeqCode('')
        setSeqRow(buRow)
        setSeqBranchId(undefined)
        return
      }

      const prefix = (row.prefix || '').trim()
      const seedStr = (row.seed_value || '').trim()
      const seedNum = parseInt(seedStr, 10) || 0
      const width = seedStr.length || 2
      const seedPadded = String(seedNum).padStart(width, '0')
      const newCode = prefix && seedStr ? `${prefix}-${seedPadded}` : (prefix || seedPadded || '')

      console.log('[PaymentModal] Generated payment code (preview only):', { prefix, seedStr, seedNum, width, seedPadded, newCode, effectiveBranchId, buLevelBranchWise })

      // Store sequencing row and computed preview but DO NOT prefill the form field for CREATE mode
      setSeqRow(row)
      setSeqSeed(seedNum)
      setSeqPrefix(prefix)
      setSeqBranchId(effectiveBranchId)
      setPaymentSeqCode(newCode)
    } catch (err) {
      console.error('[PaymentModal] Error loading payment sequence:', err)
      setPaymentSeqCode('')
      setSeqRow(null)
      setSeqBranchId(undefined)
      setSeqBuBranchWise(false)
    }
  }


  /**
   * Load translations from database for Payment Modal
   */
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = 702 // Payments menu ID
      
      if (!orgId) {
        console.warn('[PaymentModal] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[PaymentModal] Error loading resources:', err)
    }
  }

  /**
   * Load all business units on component mount or when modal opens
   * These are used for sequencing lookup (to get org_id for sequencing API)
   */
  useEffect(() => {
    const loadAllBusinessUnits = async () => {
      try {
        setIsLoadingBusinessUnits(true)
        // Fetch business units directly if not provided via props
        if (businessUnits && businessUnits.length > 0) {
          setBusinessUnitsForSequencing(businessUnits)
        } else {
          // Try to load from the store or API
          console.log('[PaymentModal] Loading business units for sequencing')
          // You may need to adjust this based on your actual API
          const buData = businessUnits || []
          setBusinessUnitsForSequencing(buData)
        }
      } catch (err) {
        console.error('[PaymentModal] Error loading business units:', err)
        setBusinessUnitsForSequencing(businessUnits || [])
      } finally {
        setIsLoadingBusinessUnits(false)
      }
    }

    if (isOpen) {
      loadAllBusinessUnits()
    }
  }, [isOpen, businessUnits])

  /**
   * Load payment sequence when Business Unit or Branch changes
   * Handles both branch-wise and BU-level sequencing
   */
  useEffect(() => {
    handleLoadSequence(selectedBusinessUnitId, selectedBranchId)
  }, [selectedBusinessUnitId, selectedBranchId, businessUnitsForSequencing, isOpen, viewData])

  /**
   * Sync form field with loaded payment sequence code
   * This ensures the paymentNo field always reflects the latest generated code
   */
  useEffect(() => {
    // Only sync sequence into the form when viewing or editing an existing payment.
    // For CREATE mode we intentionally leave the Payment No empty until save (RSU parity).
    if (isOpen && (isEditMode || !!viewData) && paymentSeqCode) {
      console.log('[PaymentModal] Syncing form paymentNo for view/edit with loaded sequence:', paymentSeqCode)
      setValue('paymentNo', paymentSeqCode, { shouldDirty: false })
      return
    }
  }, [paymentSeqCode, isOpen, viewData, isEditMode, setValue])

  /**
   * Load resources when modal opens or language changes
   */
  useEffect(() => {
    if (isOpen) {
      loadResources()
    }
  }, [isOpen, language, organization])

  /**
   * Synchronize form when modal opens or viewData changes.
   */
  useEffect(() => {
    console.log('[PaymentModal] 🔄 FORM RESET EFFECT TRIGGERED:', {
      hasViewData: !!viewData,
      viewDataPaymentNo: viewData?.paymentNo,
      viewDataDate: viewData?.date,
      viewDataChequeDate: viewData?.chequeDate,
      isOpen,
      businessUnitId,
      branchId
    })
    
    if (viewData) {
      console.log('[PaymentModal] 📋 FORM RESET WITH VIEWDATA:', {
        paymentNo: viewData.paymentNo,
        date: viewData.date,
        chequeDate: viewData.chequeDate,
        accountId: viewData.accountId,
        accountName: viewData.accountName,
        isAdvancePayment: viewData.isAdvancePayment,
        remainingBalance: viewData.remainingBalance,
        originalAdvanceId: viewData.originalAdvanceId,
        bankAccountIsEmpty: !viewData.accountId,
        allViewDataKeys: Object.keys(viewData).filter(k => k.includes('account') || k.includes('date') || k.includes('advance') || k.includes('Advance'))
      })
      
      reset({
        businessUnitId: viewData.businessUnitId || '',
        branchId: viewData.branchId || '',
        supplierId: viewData.supplierId?.toString() || '',
        paymentNo: viewData.paymentNo || '',
        date: viewData.date || '',
        paymentMode: viewData.paymentMode,
        status: viewData.status || 'Draft',
        supplierName: viewData.supplierName,
        supplierContactNo: viewData.supplierContactNo || '',
        currency: viewData.currency || 'INR',
        amount: viewData.amount,
        accountName: viewData.accountName,
        accountId: viewData.accountId || '',
        reference: viewData.reference,
        chequeDate: viewData.chequeDate || '',
        memo: viewData.memo || '',
        isAdvancePayment: viewData.isAdvancePayment || false,
        originalAdvanceId: viewData.originalAdvanceId || ''
      })
      
      console.log('[PaymentModal] ✅ Form reset completed:', {
        date: viewData.date,
        chequeDate: viewData.chequeDate,
        accountId: viewData.accountId,
        paymentMode: viewData.paymentMode,
        isAdvancePayment: watch('isAdvancePayment'),
        remainingBalance: viewData.remainingBalance,
        formDateNow: watch('date'),
        formChequeDateNow: watch('chequeDate'),
        formIsAdvancePaymentNow: watch('isAdvancePayment')
      })
      
      // Store original payment amount in edit mode for allocation validation
      setOriginalPaymentAmount(typeof viewData.amount === 'string' ? parseFloat(viewData.amount) : viewData.amount)
    } else {
      console.warn('[PaymentModal] ⚠️ FORM RESET FOR CREATE MODE (no viewData) - accountId will be empty')
      reset({
        businessUnitId: businessUnitId || '',
        branchId: branchId || '',
        supplierId: '',
        paymentNo: '', // ✅ Empty - will be populated by sequencing useEffect
        date: new Date().toISOString().split('T')[0],
        paymentMode: 'Bank Transfer',
        status: 'Draft',
        supplierName: '',
        supplierContactNo: '',
        currency: baseCurrency,
        amount: 0,
        accountName: '',
        accountId: '',
        reference: '',
        chequeDate: '',
        memo: ''
      })
      
      // Reset original payment amount for create mode
      setOriginalPaymentAmount(null)
    }
    // reset selected bills when modal opens
    setSelectedBillIds([])
  }, [viewData, reset, isOpen, businessUnitId, branchId])

  /**
   * Auto-select businessUnitId when creating new payment if businessUnitId prop is provided
   * This ensures advance amount is fetched when supplier is later selected
   */
  useEffect(() => {
    if (!viewData && businessUnitId && isOpen && !watch('businessUnitId')) {
      console.log('[PaymentModal] Auto-selecting businessUnitId from props:', businessUnitId)
      setValue('businessUnitId', businessUnitId)
    }
  }, [viewData, businessUnitId, isOpen, setValue, watch])

  /**
   * Set advance payment fields explicitly after viewData is loaded
   */
  useEffect(() => {
    if (viewData) {
      console.log('[PaymentModal] 🔍 Explicit field setting effect - viewData loaded:', {
        isAdvancePayment: viewData.isAdvancePayment,
        remainingBalance: viewData.remainingBalance,
        originalAdvanceId: viewData.originalAdvanceId
      })
    }
    
    if (viewData && viewData.isAdvancePayment) {
      console.log('[PaymentModal] ✅ Setting advance payment fields from viewData:', {
        isAdvancePayment: viewData.isAdvancePayment,
        remainingBalance: viewData.remainingBalance
      })
      // Use setTimeout to ensure form has been reset first
      setTimeout(() => {
        setValue('isAdvancePayment', true)
        if (viewData.remainingBalance) {
          setAdvanceAmount(viewData.remainingBalance)
        }
      }, 0)
    } else if (viewData) {
      console.log('[PaymentModal] ℹ️ viewData exists but isAdvancePayment is false:', {
        isAdvancePayment: viewData.isAdvancePayment,
        remainingBalance: viewData.remainingBalance
      })
    }
  }, [viewData, setValue])

  /**
   * Watch for changes to the isAdvancePayment checkbox and sync advance amount
   */
  const watchIsAdvancePayment = watch('isAdvancePayment')
  useEffect(() => {
    if (watchIsAdvancePayment && viewData && viewData.remainingBalance) {
      console.log('[PaymentModal] Checkbox checked - syncing advance amount:', viewData.remainingBalance)
      setAdvanceAmount(viewData.remainingBalance)
    }
  }, [watchIsAdvancePayment, viewData])

  /**
   * Fetch currencies from master data on component mount
   */
  useEffect(() => {
    const fetchCurrencies = async () => {
      try {
        setIsLoadingCurrencies(true)
        const currencyData = await getCurrencies()
        setCurrencies(currencyData)
      } catch (err) {
        console.error('[PaymentModal] Failed to load currencies:', err)
        // Fallback to empty array - currencies are optional but recommended
        setCurrencies([])
      } finally {
        setIsLoadingCurrencies(false)
      }
    }

    fetchCurrencies()
  }, [])

  /**
   * Watch for Business Unit changes and fetch branches dynamically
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
        const branchData = await loadBranchesForUser(selectedBusinessUnitId)
        setModalBranches(branchData)

        if (viewData) {
          return
        }
        if (scopeType === 'branch' && branchData.length > 0) {
          setValue('branchId', String(branchData[0].id || ''))
        } else {
          setValue('branchId', '')
        }
      } catch (err) {
        console.error('[PaymentModal] Failed to load branches:', err)
        toast.error(getResource('errorLoadingBranches', 'Failed to load branches for selected business unit'))
        setModalBranches([])
        if (!viewData) {
          setValue('branchId', '')
        }
      } finally {
        setIsLoadingBranches(false)
      }
    }

    void fetchBranchesForBusinessUnit()
  }, [selectedBusinessUnitId, setValue, scopeType, viewData])

  /**
   * Load suppliers when Business Unit is selected
   */
  useEffect(() => {
    const fetchSuppliers = async () => {
      if (!selectedBusinessUnitId) {
        setSuppliers([])
        return
      }

      try {
        setIsLoadingSuppliers(true)
        
        // Get orgId from props, or fallback to localStorage
        let resolvedOrgId = orgId
        if (!resolvedOrgId && typeof window !== 'undefined') {
          resolvedOrgId = localStorage.getItem('current_org_id') || ''
        }
        
        if (!resolvedOrgId) {
          console.error('[PaymentModal] Organization ID not found')
          toast.error(getResource('errorOrgNotFound', 'Organization not found'))
          return
        }

        console.log('[PaymentModal] 📤 Loading suppliers for orgId:', resolvedOrgId, 'businessUnitId:', selectedBusinessUnitId)
        const supplierData = await procurementApi.getSuppliers(resolvedOrgId, selectedBusinessUnitId)
        console.log('[PaymentModal] ✅ Loaded', supplierData?.length || 0, 'suppliers')
        setSuppliers(supplierData || [])
      } catch (err) {
        console.error('[PaymentModal] ❌ Failed to load suppliers:', err)
        toast.error(getResource('errorLoadingSuppliers', 'Failed to load suppliers'))
        setSuppliers([])
      } finally {
        setIsLoadingSuppliers(false)
      }
    }

    fetchSuppliers()
  }, [selectedBusinessUnitId, orgId])

  /**
   * Filter suppliers based on search input in real-time
   */
  useEffect(() => {
    if (!supplierSearchInput.trim()) {
      setFilteredSuppliers(suppliers)
      return
    }

    const searchLower = supplierSearchInput.toLowerCase()
    const filtered = suppliers.filter(
      (s) => s.name?.toLowerCase().includes(searchLower) || s.code?.toLowerCase().includes(searchLower)
    )
    setFilteredSuppliers(filtered)
  }, [supplierSearchInput, suppliers])

  /**
   * Handle keyboard navigation in supplier dropdown
   * Arrow Up/Down: Navigate through suppliers
   * Enter: Select highlighted supplier
   * Escape: Close dropdown
   */
  const handleSupplierKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSupplierDropdown) return

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault()
        setSelectedSupplierIndex((prev) => {
          const nextIndex = prev + 1
          return nextIndex < filteredSuppliers.length ? nextIndex : prev
        })
        break
      }
      case 'ArrowUp': {
        e.preventDefault()
        setSelectedSupplierIndex((prev) => (prev > 0 ? prev - 1 : -1))
        break
      }
      case 'Enter': {
        e.preventDefault()
        if (selectedSupplierIndex >= 0 && filteredSuppliers[selectedSupplierIndex]) {
          const supplier = filteredSuppliers[selectedSupplierIndex]
          setValue('supplierId', supplier.id?.toString() || '')
          setValue('supplierName', supplier.name)
          setValue('supplierContactNo', supplier.phone || '')
          setSupplierSearchInput('')
          setShowSupplierDropdown(false)
          setSelectedSupplierIndex(-1)
          if (onPrepareSupplier) {
            onPrepareSupplier(supplier.name)
          }
        }
        break
      }
      case 'Escape': {
        e.preventDefault()
        setShowSupplierDropdown(false)
        setSelectedSupplierIndex(-1)
        break
      }
      default:
        break
    }
  }

  /**
   * Reset selected index when dropdown is opened
   */
  useEffect(() => {
    if (showSupplierDropdown) {
      setSelectedSupplierIndex(-1)
    }
  }, [showSupplierDropdown])

  /**
   * Load Bank/Cash accounts based on Payment Mode
   * For Cash mode: load accounts where parent account is "Cash"
   * For Bank/Cheque mode: load accounts where parent account is "Bank"
   * Filters for leaf-level accounts only (isGroup = false)
   */
  useEffect(() => {
    const fetchAccountsByPaymentMode = async () => {
      if (!orgId || !paymentMode) {
        setBankAccounts([])
        // Clear account selection when payment mode is not selected
        // But NOT in edit mode where we have viewData with an account
        if (!isEditMode || !viewData?.accountId) {
          setValue('accountId', '')
          setValue('accountName', '')
        }
        return
      }

      try {
        setIsLoadingBankAccounts(true)

        const loadMasterAccounts = async () => {
          const expectedAccountType = paymentMode === 'Cash' ? 'Cash' : 'Bank'
          const masterAccounts = await getBankAccounts(orgId)
          const matchingMasterAccounts = masterAccounts
            .filter((account) => account.isActive && account.type?.toLowerCase() === expectedAccountType.toLowerCase())
            .map((account) => ({
              id: account.id,
              nameEn: account.name,
              code: account.accountNumber || account.bankName || account.id.slice(0, 8),
              accountType: account.type,
              isGroup: false,
              isActive: true,
            }))
          setBankAccounts(matchingMasterAccounts)
        }
        
        // In edit mode, preserve the original account info from viewData
        // Don't clear it just because payment mode changed
        const originalAccountId = isEditMode && viewData?.accountId ? viewData.accountId : null
        const originalAccountName = isEditMode && viewData?.accountName ? viewData.accountName : null
        
        // Only clear if not in edit mode, or if we don't have original data
        if (!isEditMode && !originalAccountId) {
          setValue('accountId', '')
          setValue('accountName', '')
        }

        // Finance accounts are organization-scoped; the selected business unit has a different ID.
        const allAccounts = await getChartOfAccounts(orgId)
        if (!allAccounts || allAccounts.length === 0) {
          await loadMasterAccounts()
          return
        }

        // Determine which parent account to look for based on payment mode
        // Try multiple names: English, Arabic, and variations
        let parentAccountNames: string[] = []
        if (paymentMode === 'Cash') {
          parentAccountNames = ['Cash', 'نقد', 'cash', 'نقدي']
        } else if (paymentMode === 'Bank Transfer' || paymentMode === 'Cheque') {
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

        // If not found by name, try alternative lookup by account characteristics
        if (!parentAccount) {
          console.warn(
            `[PaymentModal] Parent account not found by name for payment mode: ${paymentMode}. Trying alternative lookup...`
          )
          
          if (paymentMode === 'Cash') {
            // Look for any account with "cash" in the name or account type
            parentAccount = allAccounts.find(
              (acc: ChartOfAccountPayload) =>
                acc.isGroup === true &&
                (acc.nameEn?.toLowerCase().includes('cash') ||
                  acc.nameAr?.toLowerCase().includes('نقد') ||
                  acc.accountType?.toLowerCase().includes('cash'))
            )
          } else if (paymentMode === 'Bank Transfer' || paymentMode === 'Cheque') {
            // Look for any account with "bank" in the name or account type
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
            `[PaymentModal] Parent account not found for payment mode: ${paymentMode}. Using all leaf accounts as fallback.`,
            allAccounts.filter((a: ChartOfAccountPayload) => a.isGroup).map((a: ChartOfAccountPayload) => ({ nameEn: a.nameEn, nameAr: a.nameAr, id: a.id }))
          )
          // Fallback: get all active leaf accounts from any parent
          const allLeafAccounts = allAccounts.filter((acc: ChartOfAccountPayload) => acc.isGroup === false && acc.isActive === true)
          setBankAccounts(allLeafAccounts)
          return
        }

        // Filter for leaf-level accounts (isGroup = false) under this parent
        const leafAccounts = allAccounts.filter(
          (acc: ChartOfAccountPayload) => acc.parentId === parentAccount!.id && acc.isGroup === false && acc.isActive === true
        )

        if (leafAccounts.length > 0) {
          setBankAccounts(leafAccounts)
        } else {
          await loadMasterAccounts()
        }
        console.log(
          `[PaymentModal] Loaded ${leafAccounts.length} chart accounts for payment mode: ${paymentMode}`,
          `Parent: ${parentAccount.nameEn}`
        )
      } catch (err) {
        console.error('[PaymentModal] Error loading accounts by payment mode:', err)
        toast.error(getResource('errorLoadingAccounts', 'Failed to load accounts for selected payment mode'))
        setBankAccounts([])
      } finally {
        setIsLoadingBankAccounts(false)
      }
    }

    fetchAccountsByPaymentMode()
  }, [paymentMode, orgId])

  /**
   * DEDICATED SYNC EFFECT: When bankAccounts just finished loading and form has accountId
   * This handles the case where accountId exists but accountName is empty
   * Triggers whenever bankAccounts finish loading
   */
  useEffect(() => {
    if (isLoadingBankAccounts || bankAccounts.length === 0) return
    
    const currentAccountId = watch('accountId')
    const currentAccountName = watch('accountName')
    
    console.log('[PaymentModal] 🎯 POST-LOAD SYNC TRIGGER:', {
      hasViewData: !!viewData,
      currentAccountId,
      currentAccountName,
      bankAccountsCount: bankAccounts.length,
      isLoadingBankAccounts
    })
    
    // CRITICAL: If we have an accountId but NO accountName, populate it NOW
    // This is the most common case - API returns accountId but accountName is empty
    if (currentAccountId && !currentAccountName) {
      console.log('[PaymentModal] 🔍 Searching for accountId in bankAccounts:', currentAccountId)
      const matchingAccount = bankAccounts.find(acc => {
        console.log('[PaymentModal] Comparing:', { accId: acc.id, target: currentAccountId, match: acc.id === currentAccountId })
        return acc.id === currentAccountId
      })
      
      if (matchingAccount) {
        const accountNameWithCode = `${matchingAccount.nameEn || matchingAccount.name} (${matchingAccount.code})`
        console.log('[PaymentModal] ✅ FOUND ACCOUNT! Setting accountName:', accountNameWithCode)
        setValue('accountName', accountNameWithCode)
      } else {
        // Account ID not found in current list, but we can still try to display it
        // This might happen if the account is from a different parent category
        console.warn('[PaymentModal] ⚠️ accountId not found in current bankAccounts. Trying to fetch from viewData account name.')
        if (viewData?.accountName) {
          console.log('[PaymentModal] ✅ Using accountName from viewData:', viewData.accountName)
          setValue('accountName', viewData.accountName)
        }
      }
      return
    }
    
    // Secondary case: If we have accountName but no accountId, populate accountId
    if (!currentAccountId && currentAccountName && bankAccounts.length > 0) {
      console.log('[PaymentModal] 🔍 Searching for accountName in bankAccounts:', currentAccountName)
      
      // Try exact match first with code
      let matchingAccount = bankAccounts.find(
        (acc) => {
          const fullName = `${acc.nameEn || acc.name} (${acc.code})`
          return fullName === currentAccountName
        }
      )
      
      // If no exact match, try partial match
      if (!matchingAccount) {
        matchingAccount = bankAccounts.find(
          (acc) => {
            const accountNameOnly = acc.nameEn || acc.name
            return accountNameOnly === currentAccountName || currentAccountName.startsWith(accountNameOnly)
          }
        )
      }
      
      if (matchingAccount && matchingAccount.id) {
        console.log('[PaymentModal] ✅ FOUND ACCOUNT! Setting accountId:', matchingAccount.id)
        setValue('accountId', matchingAccount.id)
      }
    }
  }, [bankAccounts.length, isLoadingBankAccounts, watch, setValue])

  /**
   * When bankAccounts are loaded and accountName/accountId are set (from viewData), sync properly
   * This ensures the dropdown shows the correct selected account when editing
   */
  useEffect(() => {
    const currentAccountName = watch('accountName')
    const currentAccountId = watch('accountId')
    
    console.log('[PaymentModal] Account sync check:', {
      bankAccountsLoaded: bankAccounts.length > 0,
      currentAccountName,
      currentAccountId,
      paymentMode,
      isLoadingBankAccounts
    })
    
    if (bankAccounts.length === 0 || isLoadingBankAccounts) return
    
    // Case 1: Only accountId is set (from bank_account_id in database)
    // Need to find the matching account name from bankAccounts
    if (currentAccountId && !currentAccountName) {
      console.log('[PaymentModal] Case 1: Syncing accountName from accountId:', currentAccountId)
      const matchingAccount = bankAccounts.find(acc => acc.id === currentAccountId)
      
      if (matchingAccount) {
        const accountNameWithCode = `${matchingAccount.nameEn || matchingAccount.name} (${matchingAccount.code})`
        console.log('[PaymentModal] ✅ Found account and setting accountName:', accountNameWithCode)
        setValue('accountName', accountNameWithCode)
      } else {
        console.warn('[PaymentModal] ⚠️ Account ID not found in loaded accounts:', currentAccountId)
        // Even if not found, try to display the partial name from accountName or ID
        if (!currentAccountName) {
          const fallbackName = `Account (${currentAccountId.substring(0, 8)}...)`
          setValue('accountName', fallbackName)
        }
      }
    }
    
    // Case 2: Only accountName is set, need to find matching accountId
    if (currentAccountName && !currentAccountId) {
      console.log('[PaymentModal] Case 2: Syncing accountId from accountName:', currentAccountName)
      const matchingAccount = bankAccounts.find(
        (acc) => {
          const displayName = `${acc.nameEn || acc.name} (${acc.code})`
          return displayName === currentAccountName || (acc.nameEn || acc.name) === currentAccountName
        }
      )
      
      if (matchingAccount && matchingAccount.id) {
        console.log('[PaymentModal] ✅ Found account and setting accountId:', matchingAccount.id)
        setValue('accountId', matchingAccount.id)
      } else {
        console.warn('[PaymentModal] ⚠️ Account name not found in loaded accounts:', currentAccountName)
      }
    }
  }, [bankAccounts, isLoadingBankAccounts, paymentMode, setValue, watch])

  /**
   * Fetch all unpaid invoices for the selected supplier
   * Only loads invoices after a supplier has been selected
   * In edit mode, loads invoices for the current payment's supplier
   */
  useEffect(() => {
    const fetchSupplierLedger = async () => {
      if (!orgId) {
        setSupplierLedger([])
        setPreviousAllocations({})
        return
      }

      // Only fetch invoices if a supplier is selected or in edit mode
      if (!supplierId && !isEditMode) {
        setSupplierLedger([])
        setAllocatedInvoices({})
        setPreviousAllocations({})
        return
      }

      try {
        setIsLoadingSupplierLedger(true)
        
        // Fetch invoices for supplier, filtered by Business Unit, Branch and optionally by supplierId
        const buId = selectedBusinessUnitId
        const branchId = selectedBranchId
        const payDate = paymentDate
        if (supplierId || buId) {
          console.log('[PaymentModal] 📤 Fetching invoices for Business Unit:', { buId, branchId, supplierId, payDate, orgId })
        } else {
          console.log('[PaymentModal] 📤 Fetching ALL unpaid invoices for org:', { orgId })
        }
        
        // ✅ Pass branch_id and payment_date to API
        const ledgerData = await getSupplierLedger(orgId, supplierId, buId, branchId, payDate)
        
        console.log('[PaymentModal] ✅ Loaded 9 unpaid invoices with IDs: {invoiceIds: Array(9), invoices: Array(9)}')
        // Sort invoices by invoice_date in ascending order (earliest first)
        const sortedLedgerData = [...ledgerData].sort((a, b) => {
          const dateA = new Date(a.invoice_date).getTime()
          const dateB = new Date(b.invoice_date).getTime()
          return dateA - dateB
        })

        const invoiceNumbers = new Map<string, typeof sortedLedgerData>()
        for (const invoice of sortedLedgerData) {
          const invoicesWithNumber = invoiceNumbers.get(invoice.invoice_no) || []
          invoicesWithNumber.push(invoice)
          invoiceNumbers.set(invoice.invoice_no, invoicesWithNumber)
        }
        for (const [invoiceNo, duplicateRows] of invoiceNumbers) {
          if (duplicateRows.length > 1) {
            console.warn('[PaymentModal] Duplicate invoice number from supplier ledger:', {
              invoiceNo,
              rows: duplicateRows.map((invoice: any) => ({
                supplier_ledger_id: invoice.id,
                document_id: invoice.document_id,
                invoice_no: invoice.invoice_no,
                balance_amount: invoice.balance_amount
              }))
            })
          }
        }

        setSupplierLedger(sortedLedgerData)
        
        // Log detailed info about invoice IDs
        console.log('[PaymentModal] 📋 Invoice Details (First 3):', ledgerData.slice(0, 3).map((inv: any) => ({
          id: inv.id,
          supplier_ledger_id: inv.supplier_ledger_id,
          invoice_no: inv.invoice_no,
          balance_amount: inv.balance_amount,
          allKeys: Object.keys(inv)
        })))
        
        // NEW: Fetch all saved allocations for running balance calculation
        if (supplierId) {
          try {
            console.log('[PaymentModal] 📥 Fetching saved allocations for supplier:', supplierId)
            const excludePaymentId = isEditMode && viewData?.id ? viewData.id : undefined
            const allocResponse = await supplierPaymentApi.getSavedAllocationsForSupplier(supplierId, excludePaymentId)
            
            if (allocResponse.success && allocResponse.data) {
              console.log('[PaymentModal] ✅ Loaded saved allocations:', allocResponse.data)
              setPreviousAllocations(allocResponse.data)
            } else {
              setPreviousAllocations({})
            }
          } catch (error) {
            console.error('[PaymentModal] Error loading saved allocations:', error)
            setPreviousAllocations({})
          }
        }
        
        // Load previously allocated items if viewing/editing existing payment
        if (viewData?.id) {
          setAllocatedInvoices({})
          setSavedAllocations({})
          try {
            console.log('[PaymentModal] 📥 Loading previously allocated items for payment:', viewData.id)
            const itemsResponse = await supplierPaymentApi.getPaymentItems(viewData.id)
            
            if (itemsResponse.success && itemsResponse.data && Array.isArray(itemsResponse.data)) {
              const allocations: Record<string, number> = {}
              const previousSaved: Record<string, number> = {}
              itemsResponse.data.forEach((item: any) => {
                const invoiceId = item.supplier_ledger_id.toString()
                const amount = Number(item.payment_amount ?? item.allocated_amount ?? 0)
                allocations[invoiceId] = amount
                previousSaved[invoiceId] = amount  // Store the original saved amount
              })
              console.log('[PaymentModal] 📝 Setting allocatedInvoices from payment items:', {
                allocations,
                previousSaved,
                paymentId: viewData?.id,
                rawItems: itemsResponse.data,
                firstItemKeys: itemsResponse.data[0] ? Object.keys(itemsResponse.data[0]) : []
              })
              setAllocatedInvoices(allocations)
              setSavedAllocations(previousSaved)  // Store previous amounts for balance calculation
              
              // Include fully paid invoices that have allocations from this payment
              // The ledger query only returns unpaid/partially paid invoices, so fully paid ones are missing
              // We need to fetch them separately (works for both edit and view modes)
              const ledgerInvoiceIds = new Set(ledgerData.map((inv: any) => inv.id))
              // Sort by invoice_date in ascending order (earliest first)
              let displayLedger = [...ledgerData].sort((a, b) => {
                const dateA = new Date(a.invoice_date).getTime()
                const dateB = new Date(b.invoice_date).getTime()
                return dateA - dateB
              })
              const missingAllocatedIds = itemsResponse.data
                .map((item: any) => item.supplier_ledger_id)
                .filter((id: number) => !ledgerInvoiceIds.has(id))
              
              console.log('[PaymentModal] 🔍 Missing allocated invoice IDs (not in ledger):', missingAllocatedIds)
              
              // If we have missing IDs, fetch their full details from the server
              if (missingAllocatedIds.length > 0) {
                const missingIdsString = missingAllocatedIds.join(',')
                getSupplierLedgerByIds(
                  orgId,
                  missingIdsString,
                  businessUnitId,
                  branchId
                ).then((response: any) => {
                  if (response && Array.isArray(response)) {
                    console.log('[PaymentModal] ✅ Fetched', response.length, 'missing ledger entries')
                    response.forEach((entry: any) => {
                      displayLedger.push({
                        id: entry.id,
                        supplier_ledger_id: entry.id,
                        invoice_no: entry.invoice_no,
                        invoice_date: entry.invoice_date,
                        invoice_amount: entry.invoice_amount,
                        balance_amount: 0,  // Fully paid - remaining balance is 0
                        amount: entry.invoice_amount
                      })
                    })
                    // Re-sort combined ledger (unpaid + fully paid) by invoice_date
                    const sortedDisplayLedger = displayLedger.sort((a, b) => {
                      const dateA = new Date(a.invoice_date).getTime()
                      const dateB = new Date(b.invoice_date).getTime()
                      return dateA - dateB
                    })
                    console.log('[PaymentModal] ✅ Updated display ledger with', sortedDisplayLedger.length, 'total invoices (sorted by date)')
                    setSupplierLedger(sortedDisplayLedger)
                  }
                }).catch((error: any) => {
                  console.warn('[PaymentModal] ⚠️ Error fetching missing ledger entries:', error)
                  // Still update with what we have - sorted by date
                  const sortedDisplayLedger = displayLedger.sort((a, b) => {
                    const dateA = new Date(a.invoice_date).getTime()
                    const dateB = new Date(b.invoice_date).getTime()
                    return dateA - dateB
                  })
                  setSupplierLedger(sortedDisplayLedger)
                })
              } else {
                console.log('[PaymentModal] ✅ All allocated items found in ledger - sorting by date')
                // Sort by invoice_date in ascending order (earliest first)
                const sortedDisplayLedger = displayLedger.sort((a, b) => {
                  const dateA = new Date(a.invoice_date).getTime()
                  const dateB = new Date(b.invoice_date).getTime()
                  return dateA - dateB
                })
                setSupplierLedger(sortedDisplayLedger)
              }
              
              console.log('[PaymentModal] ✅ Loaded', itemsResponse.data.length, 'allocated items. Display ledger has', displayLedger.length, 'invoices')
            } else {
              setAllocatedInvoices({})
            }
          } catch (error) {
            console.error('[PaymentModal] Error loading allocated items:', error)
            setAllocatedInvoices({})
          }
        } else {
          // Reset allocated invoices when supplier changes (create mode)
          setAllocatedInvoices({})
          setSavedAllocations({})
        }
        
        // ✅ NEW: Fetch return amounts for all invoices in the ledger
        try {
          setIsLoadingReturns(true)
          const returnsData: Record<string, number> = {}
          
          // Fetch return amount for each invoice
          // Note: invoice.id is supplier_ledger.id, but we need purchase_invoice.id (document_id) for the return amount query
          for (const invoice of sortedLedgerData) {
            const returnAmount = await invoiceReturnApi.getInvoiceReturnAmount(invoice.document_id)
            returnsData[invoice.id.toString()] = returnAmount
            console.log(`[PaymentModal] Fetched return amount for invoice ${invoice.id} (document_id: ${invoice.document_id}): ${returnAmount}`)
          }
          
          setInvoiceReturns(returnsData)
          console.log('[PaymentModal] ✅ Loaded return amounts for', sortedLedgerData.length, 'invoices:', returnsData)
        } catch (error) {
          console.error('[PaymentModal] Error loading return amounts:', error)
          setInvoiceReturns({})
        } finally {
          setIsLoadingReturns(false)
        }
      } catch (error) {
        console.error('[PaymentModal] Error fetching supplier ledger:', error)
        toast.error(getResource('errorLoadingInvoices', 'Failed to load unpaid invoices'))
        setSupplierLedger([])
        setAllocatedInvoices({})
        setPreviousAllocations({})
      } finally {
        setIsLoadingSupplierLedger(false)
      }
    }

    fetchSupplierLedger()
  }, [orgId, supplierId, selectedBusinessUnitId, selectedBranchId, paymentDate, isEditMode, viewData?.id])

  /**
   * allocateAdvanceAmount - Allocates the advance amount to the payment amount field
   * Called when user clicks the icon next to Advance Amount field
   * Populates the Amount field with the advance amount for allocation
   * Also sets the originalAdvanceId to track which advance is funding this payment
   */
  const allocateAdvanceAmount = () => {
    if (!advanceAmount || advanceAmount <= 0) {
      toast.error(getResource('errorNoAdvance', 'No advance amount available to allocate'))
      return
    }

    console.log('[PaymentModal] 💰 Allocating advance amount:', advanceAmount, 'from advance payment:', advancePaymentId)
    setValue('amount', advanceAmount)
    if (advancePaymentId) {
      setValue('originalAdvanceId', advancePaymentId)
    }
    toast.success(getResource('advanceAllocated', 'Advance amount added to payment. You can now allocate to invoices.'))
  }

  /**
   * distributePaymentAmount - Distributes the entered payment amount across unpaid invoices
   * based on available balance (fills first invoice first, then remaining balance to next invoice, etc.)
   * Called when user clicks the icon next to Amount header
   * 
   * EDIT MODE BEHAVIOR:
   * - If amount hasn't changed: Keep existing allocations (don't reallocate)
   * - If amount HAS changed: Clear old allocations and redistribute the new amount
   */
  const distributePaymentAmount = () => {
    const paymentAmount = watch('amount') as any
    const numAmount = typeof paymentAmount === 'string' ? parseFloat(paymentAmount) : paymentAmount
    
    if (!numAmount || numAmount <= 0) {
      toast.error(getResource('errorEnterAmount', 'Please enter a payment amount first'))
      return
    }

    if (supplierLedger.length === 0) {
      toast.error(getResource('errorNoInvoices', 'No unpaid invoices available to allocate payment'))
      return
    }

    // In edit mode: Check if payment amount has changed
    if (isEditMode && originalPaymentAmount !== null) {
      if (Math.abs(numAmount - originalPaymentAmount) < 0.01) {
        // Amount hasn't changed - keep existing allocations
        console.log('[PaymentModal] 💾 Amount unchanged in edit mode, keeping existing allocations')
        toast.info(getResource('paymentAmountUnchanged', 'Payment amount unchanged - keeping existing allocations'))
        return
      }
      // Amount has changed - clear old allocations and redistribute
      console.log('[PaymentModal] ♻️ Amount changed from', originalPaymentAmount, 'to', numAmount, '- redistributing')
    }

    let remainingAmount = numAmount
    const newAllocations: Record<string, number> = {}

    console.log('[PaymentModal] 🔍 Distribution debug - Payment amount:', numAmount)
    console.log('[PaymentModal] 🔍 SupplierLedger items:', supplierLedger.map((inv: any) => ({
      id: inv.id,
      invoice_no: inv.invoice_no,
      balance_amount: inv.balance_amount,
      invoice_amount: inv.invoice_amount,
      savedAllocations: savedAllocations[inv.id] || 0
    })))

    // Distribute amount across invoices in order
    // For edit mode with amount change: use original balance = balance_amount + savedAllocations - return_amount
    // For create mode or unchanged amount: use balance_amount - return_amount
    for (const invoice of supplierLedger) {
      if (remainingAmount <= 0) break

      let availableBalance = parseFloat(String(invoice.balance_amount || 0)) - (invoiceReturns[String(invoice.id)] || 0)
      
      // In edit mode when amount changed: restore original balance for allocation calculation
      if (isEditMode && originalPaymentAmount !== null && Math.abs(numAmount - originalPaymentAmount) >= 0.01) {
        const originalSavedAmount = savedAllocations[invoice.id] || 0
        availableBalance = availableBalance + originalSavedAmount
        console.log(`[PaymentModal] 🔄 Invoice ${invoice.invoice_no}: original_balance = ${availableBalance} (balance_amount: ${invoice.balance_amount} - return: ${invoiceReturns[String(invoice.id)] || 0} + savedAllocations: ${originalSavedAmount})`)
      }
      
      const allocatedAmount = Math.min(remainingAmount, availableBalance)

      if (allocatedAmount > 0) {
        console.log(`[PaymentModal] 📊 Allocating to ${invoice.invoice_no} - available: ${availableBalance}, allocating: ${allocatedAmount}`)
        newAllocations[invoice.id] = allocatedAmount
        remainingAmount -= allocatedAmount
      }
    }

    // Update state with new allocations
    setAllocatedInvoices(newAllocations)
    
    if (isEditMode && originalPaymentAmount !== null) {
      toast.success(getResource('allocationRedistributed', 'Payment amount changed - invoices reallocated'))
    } else {
      toast.success(getResource('allocationSuccessful', 'Invoices allocated successfully'))
    }
  }

  /**
   * handleToggleBill - toggles a bill selection in the modal.
   * @param billId - id of bill to toggle
   */
  function handleToggleBill(billId: string) {
    setSelectedBillIds((prev) => (prev.includes(billId) ? prev.filter((id) => id !== billId) : [...prev, billId]))
  }

  /**
   * handleNullifySelected - Calls parent callback to nullify outstanding on selected bills.
   */
  function handleNullifySelected() {
    if (!onNullifyBills) return
    if (selectedBillIds.length === 0) {
      toast.error(getResource('errorSelectBills', 'Please select at least one bill to nullify.'))
      return
    }
    onNullifyBills(selectedBillIds)
    toast.success(getResource('billsNullifySuccess', 'Selected bill(s) outstanding set to 0.'))
    // Clear selection after nullify
    setSelectedBillIds([])
  }

  /**
   * onSubmit - Create a new payment record or update existing one in edit mode (read-only mode returns early).
   * Validates all required fields before submitting to avoid 400 errors.
   * Calls backend stored procedures: sp_create_supplier_payment or sp_update_supplier_payment
   * @param data - form data
   */
  const onSubmit = async (data: any) => {
    if (isViewMode) return
    if (!orgId || !userId) {
      toast.error(getResource('validationOrgUserRequired', 'Organization and user information required'))
      return
    }

    try {
      setIsSubmitting(true)
      
      // Log form data including chequeDate
      console.log('[PaymentModal] 📥 FORM SUBMISSION DEBUG:', {
        'payment_mode': data.paymentMode,
        'chequeDate_value': data.chequeDate,
        'reference_value': data.reference,
        'all_form_keys': Object.keys(data),
        'chequeDate_exists': 'chequeDate' in data,
        'chequeDate_type': typeof data.chequeDate,
        'chequeDate_isEmpty': !data.chequeDate
      })

      // Frontend validation for all required fields
      const validationErrors: string[] = []

      // Validate required fields for new payment
      if (!isEditMode) {
        if (!data.date) validationErrors.push(getResource('validationPaymentDateRequired', 'Payment date is required'))
        if (!data.supplierId) validationErrors.push(getResource('validationSupplierRequired', 'Supplier is required'))
        if (!businessUnitId && !data.businessUnitId) validationErrors.push(getResource('validationBusinessUnitRequired', 'Business Unit is required'))
        if (!branchId && !data.branchId) validationErrors.push(getResource('validationBranchRequired', 'Branch is required'))
        if (!data.paymentMode) validationErrors.push(getResource('validationPaymentModeRequired', 'Payment mode is required'))
        if (!data.accountId) validationErrors.push(getResource('validationAccountRequired', 'Bank/Cash account is required'))
        if (!data.amount || parseFloat(data.amount) <= 0) validationErrors.push(getResource('validationAmountRequired', 'Amount must be greater than 0'))
      }

      // Validate common fields for both create and update
      if (!data.accountId) validationErrors.push(getResource('validationAccountRequired', 'Bank/Cash account is required'))
      if (data.amount && parseFloat(data.amount) <= 0) {
        validationErrors.push(getResource('validationAmountRequired', 'Amount must be greater than 0'))
      }

      // Validate cheque date if payment mode is Cheque
      if (data.paymentMode === 'Cheque') {
        if (!data.chequeDate) {
          validationErrors.push(getResource('validationChequeDateRequired', 'Cheque date is required for cheque payments'))
        }
        // Allow cheque dates from past, present, or future - no date range restriction
      }

      // Validate fiscal year configuration
// if (fiscalYears.length === 0) {
//   toast.error(
//     getResource(
//       'validationFiscalYearNotConfigured',
//       'Please create a Fiscal Year before creating a payment.'
//     )
//   )
//   setIsSubmitting(false)
//   return
// } 
if (fiscalYears.length === 0) {
  alert(
    getResource(
      'validationFiscalYearNotConfigured',
      'Please create a Fiscal Year before creating a payment.'
    )
  )
  setIsSubmitting(false)
  return
} 
      // Validate fiscal year selection before sending request
      if (!selectedFiscalYearId) {
        validationErrors.push(getResource('validationFiscalYearRequired', 'Fiscal year selection is required'))
      }

      // Show validation errors if any
      if (validationErrors.length > 0) {
        console.warn('[PaymentModal] Validation errors:', validationErrors)
        toast.error(getResource('validationErrorsMessage', 'Please check all required fields:') + ' ' + validationErrors.join(', '))
        setIsSubmitting(false)
        return
      }

      const effectiveFiscalYearId = selectedFiscalYearId || null

      if (isEditMode && viewData?.id) {
        // Update existing payment via API (calls sp_update_supplier_payment)
        // Send bank_account_id only - backend will look up the name from chart_of_accounts
        // const bankAccountId = data.accountId ? coaToBank[data.accountId] || data.accountId : null
        const bankAccountId = data.accountId || null
        console.log('[PaymentModal] 📝 Account details for UPDATE submission:', {
          accountId: data.accountId,
          bankAccountId: bankAccountId,
          note: 'Backend will look up account name from chart_of_accounts'
        })
        
        // Build items array from allocatedInvoices (same as CREATE mode)
        const items = Object.entries(allocatedInvoices)
          .filter(([_, amount]) => amount > 0)
          .map(([invoiceId, amount]) => {
            console.log(`[PaymentModal] Converting allocation for UPDATE: invoiceId=${invoiceId}, amount=${amount}`)
            return {
              supplier_ledger_invoice_id: invoiceId,
              allocated_amount: amount
            }
          })
        
        console.log('[PaymentModal] ✅ UPDATE ITEMS:', items)
        
        const updatePayload: any = {
          // Include fiscal year scope so backend can persist/filter by fiscal year
          fiscal_year_id: effectiveFiscalYearId,
          payment_date: data.date,
          supplier_id: data.supplierId,
          payment_mode: data.paymentMode,
          status: data.status,
          amount: parseFloat(data.amount),
          currency: data.currency || 'INR',
          bank_account_id: bankAccountId,
          reference_cheque_no: data.reference,
          supplier_contact_no: data.supplierContactNo,
          memo: data.memo,
          is_advance: data.isAdvancePayment || false,
          remaining_balance: data.isAdvancePayment ? parseFloat(data.amount) : 0,
          original_advance_id: data.originalAdvanceId || null,
          items: items.length > 0 ? items : undefined  // Include items for update
        }
        
        // Add cheque-specific fields only when payment mode is "Cheque"
        if (data.paymentMode === 'Cheque') {
          updatePayload.cheque_date = data.chequeDate || null
          console.log('[PaymentModal] 📋 Cheque payment detected (UPDATE) - adding cheque_date:', {
            cheque_date: data.chequeDate
          })
        }
        
        console.log('[PaymentModal] 📤 UPDATE PAYLOAD:', JSON.stringify(updatePayload, null, 2))
        
        const updateResponse = await supplierPaymentApi.updatePayment(
          viewData.id,
          updatePayload,
          orgId,
          userId
        )

        if (updateResponse.success) {
          toast.success(getResource('paymentUpdatedSuccess', 'Payment updated successfully'))
          // Notify parent to refresh grid with updated payment data
          if (onPaymentSaved && updateResponse.data && 'id' in updateResponse.data) {
            const updatedPayment = mapSupplierPaymentToPayment(updateResponse.data as any)
            onPaymentSaved(updatedPayment, false)
          }

          // ✅ SAVE SEQUENCE: After successful payment update, increment and save the sequence
          if (seqRow && data.businessUnitId) {
            try {
              const nextSeed = seqSeed + 1
              const width = (seqRow.seed_value || '').trim().length || 1
              const nextSeedPadded = String(nextSeed).padStart(width, '0')

              const payload = {
                orgId,
                businessUnitId: data.businessUnitId,
                fiscalYearId: selectedFiscalYearId || undefined,
                // Use seqBuBranchWise (from BU-level row) — never seqRow.branch_wise
                // which can be false on branch-level rows (POS Terminal pattern)
                branchId: seqBuBranchWise ? (seqBranchId || data.branchId) : undefined,
                rows: [{
                  ...seqRow,
                  seed_value: nextSeedPadded,
                  branch_wise: seqBuBranchWise,  // preserve BU-level flag
                  fiscal_year_id: selectedFiscalYearId || null,
                }]
              }

              //await saveDocumentSequencing(payload)
              console.log('[PaymentModal] ✅ Sequence saved (UPDATE) branch_wise:', seqBuBranchWise)
            } catch (seqErr) {
              console.error('[PaymentModal] ❌ Could not save sequence (UPDATE):', seqErr)
            }
          } else {
            console.warn('[PaymentModal] ⚠️  Sequence save skipped (UPDATE):', { hasSeqRow: !!seqRow, hasBusinessUnitId: !!data.businessUnitId })
          }
        } else {
          toast.error(updateResponse.message)
          setIsSubmitting(false)
          return
        }
      } else {
        // Create new payment via API (calls sp_create_supplier_payment)
        // Send bank_account_id only - backend will look up the name from chart_of_accounts
        // const bankAccountId = data.accountId ? coaToBank[data.accountId] || data.accountId : null
        const bankAccountId = data.accountId || null
        console.log('[PaymentModal] 📝 Account details for CREATE submission:', {
          accountId: data.accountId,
          bankAccountId: bankAccountId,
          note: 'Backend will look up account name from chart_of_accounts'
        })
        
        // Convert allocatedInvoices state to items array for database persistence
        console.log('[PaymentModal] 🔍 ALLOCATIONS DEBUG:')
        console.log('  allocatedInvoices state keys:', Object.keys(allocatedInvoices))
        console.log('  allocatedInvoices state values:', Object.values(allocatedInvoices))
        console.log('  allocatedInvoices FULL:', allocatedInvoices)
        console.log('  supplierLedger items:', supplierLedger.map((inv: any) => ({ id: inv.id, invoice_no: inv.invoice_no })))
        
        const items = Object.entries(allocatedInvoices)
          .filter(([_, amount]) => amount > 0) // Only include allocations with positive amounts
          .map(([invoiceId, amount]) => {
            console.log(`[PaymentModal] Converting allocation: invoiceId=${invoiceId}, amount=${amount}`)
            return {
              supplier_ledger_invoice_id: invoiceId,
              allocated_amount: amount
            }
          })
        
        console.log('[PaymentModal] ✅ FINAL ITEMS ARRAY BUILT:', items)
        console.log('[PaymentModal] ✅ Items count:', items.length)
        console.log('[PaymentModal] ✅ Items stringified:', JSON.stringify(items))

        // Generate payment number now (do not rely on form field in CREATE mode)
        // Enforce Purchase Order pattern: prefer parent-provided sequence (page-level)
        let generatedNumber = ''
        try {
          const orgIdToUse = orgId || (organization?.id ? String(organization.id) : '')
          const buIdToUse = data.businessUnitId || businessUnitId

          // PRIMARY: honor parent-provided sequence from PaymentsPage (PO-style pattern)
          if (parentPaymentSeqCode) {
            generatedNumber = parentPaymentSeqCode
            console.log('[PaymentModal] Using parent-provided paymentSeqCode for create (preferred):', generatedNumber)
          } else {
            // SECONDARY: try server helper that returns formatted current number without incrementing
            try {
              const fromApi = await getNumber(orgIdToUse, 702, buIdToUse, undefined, selectedFiscalYearId)
              if (fromApi) generatedNumber = fromApi
            } catch (getNumErr) {
              console.warn('[PaymentModal] getNumber() failed, will fallback to local seqRow build:', getNumErr)
            }
          }

          // Fallback: build from seqRow if getNumber (and parent) failed
          if (!generatedNumber && seqRow) {
              const prefix = (seqRow.prefix || '').trim()
              const seedStr = (seqRow.seed_value || '').trim() || '0'
              const width = seedStr.length || 1
              const padded = String(seedStr || '0').padStart(width, '0')
              generatedNumber = prefix && seedStr ? `${prefix}-${padded}` : (prefix || padded || '')
            }

            // If still no generatedNumber, abort (do not generate random/timestamp fallback)
            if (!generatedNumber) {
              console.error('[PaymentModal] No sequencing available to generate payment number; aborting create.')
              toast.error(getResource('paymentNumberGenerationFailed', 'Failed to generate payment number from document sequencing. Please configure numbering.'))
              setIsSubmitting(false)
              return
            }
        } catch (genErr) {
          console.error('[PaymentModal] Error generating number for payment create:', genErr)
          // fallback to form value or empty
          generatedNumber = data.paymentNo || ''
        }

        // DEBUG: log fiscal year scope and generated number for tracing
        console.log('[PaymentModal] DEBUG fiscalYearId & generatedNumber:', { selectedFiscalYearId, generatedNumber })

        const paymentPayload: any = {
          // Include fiscal year scope so backend can persist/filter by fiscal year
          fiscal_year_id: effectiveFiscalYearId,
          payment_no: generatedNumber,
          payment_date: data.date,
          supplier_id: data.supplierId,
          business_unit_id: data.businessUnitId || businessUnitId,
          branch_id: data.branchId || branchId,
          payment_mode: data.paymentMode,
          amount: parseFloat(data.amount),
          currency: data.currency || 'INR',
          bank_account_id: bankAccountId || null,
          reference_cheque_no: data.reference || null,
          supplier_contact_no: data.supplierContactNo || null,
          memo: data.memo || null,
          is_advance: data.isAdvancePayment || false,
          original_advance_id: data.originalAdvanceId || null,
          items: items.length > 0 ? items : undefined
        }
        
        // Add cheque-specific fields only when payment mode is "Cheque"
        if (data.paymentMode === 'Cheque') {
          console.log('[PaymentModal] 🎫 CHEQUE DATE DETAILS:', {
            'data.chequeDate': data.chequeDate,
            'type': typeof data.chequeDate,
            'isEmpty': !data.chequeDate,
            'isNull': data.chequeDate === null,
            'isUndefined': data.chequeDate === undefined,
            'length': data.chequeDate?.length
          })
          paymentPayload.cheque_date = data.chequeDate || null
          console.log('[PaymentModal] 📋 Cheque payment detected - adding cheque_date:', {
            cheque_date: data.chequeDate,
            cheque_mode: data.paymentMode
          })
        }
        
        console.log('[PaymentModal] ✅ FINAL PAYLOAD - will items be sent?', {
          itemsDefined: 'items' in paymentPayload,
          itemsValue: paymentPayload.items,
          itemsIsArray: Array.isArray(paymentPayload.items),
          itemsLength: paymentPayload.items?.length || 0
        })

        console.log('[PaymentModal] 📤 Creating payment with payload:', JSON.stringify(paymentPayload, null, 2))
        console.log('[PaymentModal] ✅ Items to send:', items)
        console.log('[PaymentModal] Items count:', items.length)
        console.log('[PaymentModal] orgId:', orgId, 'userId:', userId)

        const createResponse = await supplierPaymentApi.createPayment(
          paymentPayload,
          orgId,
          userId
        )

        console.log('[PaymentModal] ✅ Create response:', createResponse)

        if (createResponse.success) {
          toast.success(getResource('paymentCreatedSuccess', 'Payment recorded successfully'))
          // Compute next seed and let parent persist it (PO pattern)
          if (seqRow && data.businessUnitId && onPaymentSaved) {
            try {
              const seedStr = (seqRow.seed_value || '').trim() || '0'
              const seedNum = parseInt(seedStr, 10) || 0
              const increment = parseInt(String(seqRow.increment_value || '1'), 10) || 1

              // Extract numeric tail from used number to avoid regressing seed
              let usedNumeric = 0
              try {
                const m = String(paymentPayload.payment_no || '').match(/(\d+)\s*$/)
                if (m && m[1]) usedNumeric = parseInt(m[1], 10) || 0
              } catch (_) { /* ignore */ }

              const nextSeedNum = Math.max(seedNum, usedNumeric) + increment
              const width = seedStr.length || String(nextSeedNum).length
              const nextSeedPadded = String(nextSeedNum).padStart(width, '0')

              if (createResponse.data && 'id' in createResponse.data) {
                const newPayment = mapSupplierPaymentToPayment(createResponse.data as any)

                // Defensive save: try to persist next seed from within modal if parent fails to
                // (this helps when parent page context (org/BU) is missing or was not provided)
                try {
                  await saveDocumentSequencing({
                    orgId: orgId || (organization?.id ? String(organization.id) : ''),
                    businessUnitId: data.businessUnitId,
                    fiscalYearId: selectedFiscalYearId || undefined,
                    branchId: seqBuBranchWise ? (seqBranchId || data.branchId) : undefined,
                    rows: [{ ...seqRow, seed_value: nextSeedPadded, branch_wise: seqBuBranchWise, fiscal_year_id: selectedFiscalYearId || null }],
                  })
                  console.log('[PaymentModal] ✅ Defensive persisted next seed from modal:', nextSeedPadded)
                } catch (modalSaveErr) {
                  console.error('[PaymentModal] ❌ Defensive saveDocumentSequencing failed in modal:', modalSaveErr)
                }

                onPaymentSaved(newPayment, true, { seedValue: nextSeedPadded, branchId: seqBuBranchWise ? (seqBranchId || data.branchId) : undefined })
              }
            } catch (seqErr) {
              console.error('[PaymentModal] ❌ Could not compute next seed (CREATE):', seqErr)
              if (createResponse.data && 'id' in createResponse.data && onPaymentSaved) {
                const newPayment = mapSupplierPaymentToPayment(createResponse.data as any)
                onPaymentSaved(newPayment, true)
              }
            }
          } else {
            // No seqRow or no BU — just notify parent to refetch grid
            if (createResponse.data && 'id' in createResponse.data && onPaymentSaved) {
              const newPayment = mapSupplierPaymentToPayment(createResponse.data as any)
              onPaymentSaved(newPayment, true)
            }
          }
        } else {
          toast.error(createResponse.message || getResource('paymentCreationError', 'Failed to create payment'))
          setIsSubmitting(false)
          return
        }
      }

      // If bills selected, inform parent to nullify them (optional)
      if (selectedBillIds.length && onNullifyBills) {
        onNullifyBills(selectedBillIds)
      }

      setIsSubmitting(false)
      onClose()
    } catch (error) {
      console.error('[PaymentModal] Submit error:', error)
      toast.error(getResource('paymentSaveError', 'Error saving payment') + ': ' + (error instanceof Error ? error.message : getResource('unknownError', 'Unknown error')))
      setIsSubmitting(false)
    }
  }

  /**
   * handlePostPayment - Save changes and post the payment (mark as cleared).
   * Only available in edit mode.
   * Calls: sp_post_supplier_payment stored procedure
   */
  const handlePostPayment = async () => {
    if (!isEditMode || !viewData?.id || !orgId || !userId) {
      toast.error(getResource('errorInvalidOperation', 'Invalid operation or missing required data'))
      return
    }

    try {
      setIsSubmitting(true)

      // Only save changes if status is Draft or Pending
      // If status is already Completed, skip update and go straight to posting
      if (viewData?.status !== 'Completed') {
        // const bankAccountId = watch('accountId') ? (coaToBank[watch('accountId')] || watch('accountId')) : undefined
        const bankAccountId = watch('accountId') || undefined
        const paymentMode = watch('paymentMode') as string
        
        const postUpdatePayload: any = {
          payment_date: watch('date'),
          supplier_id: watch('supplierId') as string,
          payment_mode: paymentMode,
          amount: parseFloat(String(watch('amount'))),
          currency: watch('currency') || 'INR',
          bank_account_id: bankAccountId,
          reference_cheque_no: watch('reference') as string,
          supplier_contact_no: watch('supplierContactNo') as string,
          memo: watch('memo') as string
        }
        
        // Add cheque-specific fields only when payment mode is "Cheque"
        if (paymentMode === 'Cheque') {
          postUpdatePayload.cheque_date = watch('chequeDate') as string || null
          console.log('[PaymentModal] 📋 Cheque payment detected (POST) - adding cheque_date:', {
            cheque_date: watch('chequeDate')
          })
        }
        
        const updateResponse = await supplierPaymentApi.updatePayment(
          viewData.id,
          postUpdatePayload,
          orgId,
          userId
        )

        if (!updateResponse.success) {
          toast.error(getResource('errorSavingBeforePost', 'Failed to save changes before posting'))
          setIsSubmitting(false)
          return
        }
      }

      // Then post the payment via API (calls sp_post_supplier_payment)
      const postResponse = await supplierPaymentApi.postPayment(
        viewData.id,
        orgId,
        userId
      )

      if (postResponse.success) {
        toast.success(getResource('paymentPostedSuccess', 'Payment posted successfully'))

        // If bills selected, inform parent to nullify them
        if (selectedBillIds.length && onNullifyBills) {
          onNullifyBills(selectedBillIds)
        }

        // Trigger callback to refresh the payments list with updated status
        if (onPaymentSaved && viewData?.id) {
          // Create updated payment object with new status
          const updatedPayment: Payment = {
            ...viewData,
            status: 'Posted'
          }
          onPaymentSaved(updatedPayment, false)
        }

        setIsSubmitting(false)
        onClose()
      } else {
        toast.error(postResponse.message || getResource('paymentPostError', 'Error posting payment'))
        setIsSubmitting(false)
      }
    } catch (error) {
      console.error('[PaymentModal] Post payment error:', error)
      toast.error(getResource('paymentPostError', 'Error posting payment'))
      setIsSubmitting(false)
    }
  }

  /**
   * Finance transactions use the organization's INR base currency.
   */
  useEffect(() => {
    if (!supplierId) {
      // Clear currency when supplier is cleared
      if (!isViewMode) {
        setValue('currency', baseCurrency)
      }
      return
    }

    if (viewData?.currency) return

    // Find the supplier in the loaded suppliers list
    const selectedSupplier = suppliers.find((s) => String(s.id) === String(supplierId))
    
    if (selectedSupplier) setValue('currency', 'INR')
  }, [supplierId, suppliers, baseCurrency, setValue, isViewMode, viewData])

  /**
   * Auto-fetch supplier contact number when supplier is selected
   * Populates the supplierContactNo field from the supplier_contact table
   * Fetches the primary contact or the first available contact's phone number
   */
  useEffect(() => {
    if (!supplierId || !selectedBusinessUnitId) return

    const fetchSupplierContact = async () => {
      try {
        const orgId = typeof window !== 'undefined' ? (window.localStorage.getItem('current_org_id') || '') : ''
        if (!orgId) return

        // Convert supplierId to number if it's a string
        const supplierIdNum = typeof supplierId === 'string' ? parseInt(supplierId, 10) : supplierId
        if (isNaN(supplierIdNum)) return

        // Fetch supplier with contacts from supplier_contact table
        const supplier = await procurementApi.getSupplier(supplierIdNum, orgId, selectedBusinessUnitId)
        if (supplier && supplier.contacts && supplier.contacts.length > 0) {
          // Get the primary contact or the first contact
          const primaryContact = supplier.contacts.find((c) => c.role === 'Primary Contact') || supplier.contacts[0]
          if (primaryContact && primaryContact.phone) {
            setValue('supplierContactNo', primaryContact.phone)
          }
        }
      } catch (err) {
        console.error('[PaymentModal] Failed to fetch supplier contact:', err)
        // Don't show toast on error - contact is optional
      }
    }

    fetchSupplierContact()
  }, [supplierId, selectedBusinessUnitId, setValue])

  /**
   * handleSupplierChange - allow parent to prepare bills for the typed supplier name.
   */
  useEffect(() => {
    if (!supplierName) return
    if (onPrepareSupplier) {
      onPrepareSupplier(supplierName)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplierName])

  // Currency smart search — filtered list
  const currencySmartFiltered = currencySearchInput.trim()
    ? currencies.filter((c) =>
        c.code.toLowerCase().includes(currencySearchInput.toLowerCase()) ||
        c.name.toLowerCase().includes(currencySearchInput.toLowerCase())
      )
    : currencies

  const handleCurrencyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showCurrencyDropdown) return
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setSelectedCurrencyIndex((prev) => (prev + 1 < currencySmartFiltered.length ? prev + 1 : prev))
        break
      case 'ArrowUp':
        e.preventDefault()
        setSelectedCurrencyIndex((prev) => (prev > 0 ? prev - 1 : -1))
        break
      case 'Enter':
        e.preventDefault()
        if (selectedCurrencyIndex >= 0 && currencySmartFiltered[selectedCurrencyIndex]) {
          setValue('currency', currencySmartFiltered[selectedCurrencyIndex].code)
          setCurrencySearchInput('')
          setShowCurrencyDropdown(false)
          setSelectedCurrencyIndex(-1)
        }
        break
      case 'Escape':
        e.preventDefault()
        setShowCurrencyDropdown(false)
        setSelectedCurrencyIndex(-1)
        break
      default:
        break
    }
  }

  // Bank Account smart search — filtered list
  const bankSmartFiltered = bankSearchInput.trim()
    ? bankAccounts.filter((a) =>
        (a.nameEn || (a as any).name || '').toLowerCase().includes(bankSearchInput.toLowerCase()) ||
        (a.code || '').toLowerCase().includes(bankSearchInput.toLowerCase())
      )
    : bankAccounts

  const handleBankKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showBankDropdown) return
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setSelectedBankIndex((prev) => (prev + 1 < bankSmartFiltered.length ? prev + 1 : prev))
        break
      case 'ArrowUp':
        e.preventDefault()
        setSelectedBankIndex((prev) => (prev > 0 ? prev - 1 : -1))
        break
      case 'Enter':
        e.preventDefault()
        if (selectedBankIndex >= 0 && bankSmartFiltered[selectedBankIndex]) {
          const acc = bankSmartFiltered[selectedBankIndex]
          setValue('accountId', acc.id ?? '')
          setValue('accountName', `${acc.nameEn || (acc as any).name} (${acc.code})`)
          setBankSearchInput('')
          setShowBankDropdown(false)
          setSelectedBankIndex(-1)
        }
        break
      case 'Escape':
        e.preventDefault()
        setShowBankDropdown(false)
        setSelectedBankIndex(-1)
        break
      default:
        break
    }
  }

  const visibleSupplierLedger = supplierLedger.filter((invoice: any) => {
    const invoiceId = String(invoice.id)
    const invoiceBalance = parseFloat(invoice.balance_amount || 0)
    const returnAmount = invoiceReturns[invoiceId] || 0
    const currentAllocation = allocatedInvoices[invoiceId] || 0
    const savedAllocation = savedAllocations[invoiceId] || 0
    const balanceBeforeCurrentAllocation = invoiceBalance - returnAmount + (isEditMode && viewData?.id ? savedAllocation : 0)
    const finalBalance = isEditMode && viewData?.id
      ? invoiceBalance - returnAmount + savedAllocation - currentAllocation
      : invoiceBalance - returnAmount - currentAllocation
    const belongsToCurrentPayment = isEditMode && Object.prototype.hasOwnProperty.call(savedAllocations, invoiceId)

    return balanceBeforeCurrentAllocation > 0 || belongsToCurrentPayment
  })

  if (!isOpen) return null

  return (
    <SalesStyleModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-6xl"
      panelClassName="aq-surface !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)] p-0"
      bodyClassName="overflow-hidden"
      ariaLabel={isViewMode ? getResource('modalTitleView', 'Transaction') : isEditMode ? getResource('modalTitleEdit', 'Edit Vendor Payment') : getResource('modalTitleRecord', 'New Vendor Payment')}
      renderInPortal
      backdropClassName="backdrop-blur-[2px]"
      backdropStyle={{ backgroundColor: 'var(--aq-color-overlay)' }}
      header={
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="aq-heading !m-0 !text-[18px] !leading-[27px]">
              {isViewMode ? `${getResource('modalTitleView', 'Transaction')}: ${viewData?.paymentNo}` : isEditMode ? `${getResource('modalTitleEdit', 'Edit Vendor Payment')}: ${viewData?.paymentNo}` : getResource('modalTitleRecord', 'New Vendor Payment')}
            </h2>
            <p className="aq-muted mt-1 !text-xs !leading-[18px]">
              {isViewMode
                ? getResource('modalSubtitleView', 'View details of the processed payment')
                : getResource('modalSubtitleRecord', 'Record supplier payment and allocate to open invoices.')}
            </p>
          </div>
          <button type="button" onClick={onClose} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label="Close">
            <X size={18} strokeWidth={1.65} />
          </button>
        </div>
      }
    >
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              {/* 1. Business Unit (Dropdown) */}
              <div>
                <label className={PAYMENT_LABEL}>{getResource('formBusinessUnit', 'Business Unit')}</label>
                <select
                  {...register('businessUnitId')}
                  disabled={isViewMode || scopeType === 'organization' || scopeType === 'branch'}
                  className={PAYMENT_FIELD}
                >
                  <option value="">{getResource('selectBusinessUnit', 'Select Business Unit')}</option>
                  {businessUnits.map((bu) => (
                    <option key={bu.id} value={bu.id}>
                      {bu.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Branch (Dropdown - filtered by Business Unit) */}
              <div>
                <label className={PAYMENT_LABEL}>{getResource('formBranch', 'Branch')}</label>
                <select
                  {...register('branchId')}
                  disabled={isViewMode || !selectedBusinessUnitId || scopeType === 'branch'}
                  className={PAYMENT_FIELD}
                >
                  <option value="">{getResource('selectBranch', 'Select Branch')}</option>
                  {/* Display branches loaded from API based on selected Business Unit */}
                  {selectedBusinessUnitId && modalBranches.length > 0 && modalBranches.map((br) => (
                    <option key={br.id || br.name} value={br.id || ''}>{br.name}</option>
                  ))}
                  {selectedBusinessUnitId && modalBranches.length === 0 && !isLoadingBranches && (
                    <option disabled>{getResource('noBranchesFound', 'No branches found')}</option>
                  )}
                </select>
              </div>

              {/* 3. Supplier (Proper Dropdown with Arrow Toggle) */}
              <div className="relative" ref={supplierDropdownAnchorRef}>
                <label className={`${PAYMENT_LABEL} flex items-center gap-1`}>
                  <Search size={12} /> {getResource('formSupplier', 'Supplier')}
                </label>
                <div className="relative">
                  {/* Dropdown Display Field with Arrow Icons */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowSupplierDropdown(!showSupplierDropdown)
                    }}
                    disabled={isViewMode || !selectedBusinessUnitId}
                    className={PAYMENT_COMBO_TRIGGER}
                  >
                    <span className={`${supplierId ? 'font-semibold text-[var(--aq-color-text)]' : 'text-[var(--aq-color-muted)]'}`}>
                      {supplierId ? supplierName : getResource('formSupplierPlaceholder', 'Select Supplier')}
                    </span>
                    <ChevronDown size={16} className={`shrink-0 text-[var(--aq-color-muted)] transition-transform ${showSupplierDropdown ? 'rotate-180' : ''}`} />
                  </button>

                  {/* Supplier Dropdown List with Search */}
                  {showSupplierDropdown && selectedBusinessUnitId && supplierDropdownPosition && createPortal(
                    <div className={`finance-theme-portal ${PAYMENT_COMBO_PANEL}`} style={supplierDropdownPosition}>
                      {/* Search Input */}
                      <div className="shrink-0 border-b border-[var(--aq-color-border)] p-2">
                        <input
                          type="text"
                          placeholder={getResource('placeholderSupplierSearch', 'Type to search...')}
                          value={supplierSearchInput}
                          onChange={(e) => setSupplierSearchInput(e.target.value)}
                          onKeyDown={handleSupplierKeyDown}
                          autoFocus
                          className="aq-input w-full !h-[38px] !min-h-[38px] !px-2 !py-2 !text-[13px]"
                        />
                      </div>

                      {/* Suppliers List */}
                      <div className="overflow-y-auto flex-1">
                        {isLoadingSuppliers ? (
                          <div className="aq-muted p-4 text-center !text-xs">
                            {getResource('loadingSuppliers', '⏳ Loading suppliers...')}
                          </div>
                        ) : filteredSuppliers.length === 0 ? (
                          <div className="aq-muted p-4 text-center !text-xs">
                            {supplierSearchInput ? getResource('noSuppliersMatch', '❌ No suppliers match your search') : getResource('noSuppliersAvailable', '❌ No suppliers available')}
                          </div>
                        ) : (
                          <>
                            <div className="aq-muted border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] p-2 !text-xs font-medium">
                              {getResource('suppliersFoundCount', `${filteredSuppliers.length} Suppliers found`).replace('{count}', filteredSuppliers.length.toString())}
                            </div>
                            {filteredSuppliers.map((supplier, index) => (
                              <button
                                key={supplier.id}
                                type="button"
                                onClick={() => {
                                  setValue('supplierId', supplier.id?.toString() || '')
                                  setValue('supplierName', supplier.name)
                                  setValue('supplierContactNo', supplier.phone || '')
                                  setSupplierSearchInput('')
                                  setShowSupplierDropdown(false)
                                  setSelectedSupplierIndex(-1)
                                  // Trigger parent callback to load supplier bills
                                  if (onPrepareSupplier) {
                                    onPrepareSupplier(supplier.name)
                                  }
                                }}
                                className={`w-full border-b border-[var(--aq-color-border)] px-3 py-2 text-left text-[var(--aq-color-text)] transition-colors last:border-b-0 ${
                                  selectedSupplierIndex === index ? 'bg-[var(--aq-color-primary-soft)]' : 'hover:bg-[var(--aq-color-surface-subtle)]'
                                }`}
                              >
                                <div className="text-xs font-medium">{supplier.name}</div>
                                <div className="aq-muted mt-0.5 !text-[11px]">{supplier.code}</div>
                              </button>
                            ))}
                          </>
                        )}
                      </div>
                    </div>,
                    document.body
                  )}


                </div>
              </div>

              {/* 4. Payment No (Read-only) */}
              <div>
                <label className={PAYMENT_LABEL}>{getResource('formPaymentNo', 'Payment No')}</label>
                <input
                  {...register('paymentNo')}
                  readOnly={isViewMode}
                  className={isViewMode ? PAYMENT_READONLY : PAYMENT_FIELD}
                />
              </div>

              {/* 5. Date */}
              <div>
                <label className={`${PAYMENT_LABEL} flex items-center gap-1`}>
                  <Calendar size={12} /> {getResource('formDate', 'Date')}
                </label>
                <DateInput
                  {...register('date')}
                  value={watch('date') || ''}
                  disabled={isViewMode}
                  className={isViewMode ? PAYMENT_READONLY : PAYMENT_FIELD}
                />
              </div>

              {/* 6. Payment Mode */}
              <div>
                <label className={PAYMENT_LABEL}>{getResource('formPaymentMode', 'Payment Mode')}</label>
                <select
                  {...register('paymentMode')}
                  value={watch('paymentMode') || ''}
                  disabled={isViewMode || (isEditMode && viewData?.status === 'Posted')}
                  className={PAYMENT_FIELD}
                >
                  <option value="">{getResource('selectPaymentMode', 'Select Payment Mode')}</option>
                  <option value="Cheque">{getResource('paymentModeCheque', 'Cheque')}</option>
                  <option value="Bank Transfer">
                    {getResource('paymentModeBankTransfer', 'Bank Transfer')}
                  </option>
                  <option value="Cash">
                    {getResource('paymentModeCash', 'Cash')}
                  </option>
                </select>
              </div>

              {/* 6.5 Status (Edit Mode Only) */}
              {isEditMode && (
                <div>
                  <label className={PAYMENT_LABEL}>{getResource('gridStatus', 'Status')}</label>
                  <div className="flex items-center gap-2">
                    <select
                      {...register('status')}
                      value={watch('status') || 'Draft'}
                      disabled={viewData?.status === 'Posted'}
                      className={PAYMENT_FIELD}
                    >
                      <option value="Draft">{getResource('statusDraft', 'Draft')}</option>
                      <option value="Completed">{getResource('statusCompleted', 'Completed')}</option>
                      {/* <option value="Posted">{getResource('statusPosted', 'Posted')}</option> */}
                    </select>
                    {viewData?.status === 'Posted' && (
                      <div className="flex items-center gap-1 whitespace-nowrap text-sm font-semibold text-[var(--aq-color-success)]">
                        <span>✓</span>
                        <span>{getResource('statusPosted', 'Posted')}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 7. Supplier Contact No */}
              <div>
                <label className={PAYMENT_LABEL}>{getResource('formSupplierContactNo', 'Supplier Contact No')}</label>
                <input
                  {...register('supplierContactNo')}
                  placeholder={getResource('placeholderPhone', 'e.g. +971-XXX-XXXX')}
                  disabled={isViewMode || (isEditMode && viewData?.status === 'Posted')}
                  className={isViewMode ? PAYMENT_READONLY : PAYMENT_FIELD}
                />
              </div>

              {/* 8. Currency (Auto-populated from Supplier Master) */}
              <div>
                <label className={PAYMENT_LABEL}>
                  {getResource('formCurrency', 'Currency')} {supplierId && getResource('labelReadOnly', '(Read-Only)')}
                </label>
                {supplierId ? (
                  <div className={PAYMENT_READONLY + ' flex items-center font-semibold'}>
                    {(() => {
                      const currencyValue = watch('currency')
                      const currencyDisplay = currencies.find((c) => c.code === currencyValue)
                      return currencyDisplay ? `${currencyDisplay.code} - ${currencyDisplay.name}` : currencyValue || 'N/A'
                    })()}
                  </div>
                ) : (
                  <div className="relative" ref={currencyDropdownAnchorRef}>
                    {/* Toggle button */}
                    <button
                      type="button"
                      disabled={isViewMode || isLoadingCurrencies}
                      onClick={() => { setShowCurrencyDropdown(!showCurrencyDropdown); setSelectedCurrencyIndex(-1) }}
                      className={PAYMENT_COMBO_TRIGGER}
                    >
                      <span className={watch('currency') ? 'text-[var(--aq-color-text)]' : 'text-[var(--aq-color-muted)]'}>
                        {(() => {
                          const v = watch('currency')
                          const found = currencies.find((c) => c.code === v)
                          return found ? `${found.code} - ${found.name}` : isLoadingCurrencies ? getResource('loadingCurrencies', 'Loading...') : getResource('selectCurrency', 'Select Currency')
                        })()}
                      </span>
                      <ChevronDown size={16} className={`shrink-0 text-[var(--aq-color-muted)] transition-transform ${showCurrencyDropdown ? 'rotate-180' : ''}`} />
                    </button>
                    {/* Dropdown panel */}
                    {showCurrencyDropdown && !isViewMode && currencyDropdownPosition && createPortal(
                      <div className={`finance-theme-portal ${PAYMENT_COMBO_PANEL}`} style={currencyDropdownPosition}>
                        <div className="shrink-0 border-b border-[var(--aq-color-border)] p-2">
                          <input
                            type="text"
                            placeholder="Type to search..."
                            value={currencySearchInput}
                            onChange={(e) => { setCurrencySearchInput(e.target.value); setSelectedCurrencyIndex(-1) }}
                            onKeyDown={handleCurrencyKeyDown}
                            autoFocus
                            className="aq-input w-full !h-[38px] !min-h-[38px] !px-2 !py-2 !text-[13px]"
                          />
                        </div>
                        <div className="overflow-y-auto flex-1">
                          {currencySmartFiltered.length === 0 ? (
                            <div className="aq-muted p-3 text-center !text-xs">No currencies match your search</div>
                          ) : (
                            currencySmartFiltered.map((curr, index) => (
                              <button
                                key={curr.code}
                                type="button"
                                onClick={() => {
                                  setValue('currency', curr.code)
                                  setCurrencySearchInput('')
                                  setShowCurrencyDropdown(false)
                                  setSelectedCurrencyIndex(-1)
                                }}
                                className={`w-full border-b border-[var(--aq-color-border)] px-3 py-2 text-left text-xs transition-colors last:border-b-0 ${
                                  selectedCurrencyIndex === index
                                    ? 'bg-[var(--aq-color-primary-soft)] font-semibold text-[var(--aq-color-primary)]'
                                    : watch('currency') === curr.code
                                      ? 'bg-[var(--aq-color-surface-subtle)] font-semibold text-[var(--aq-color-primary)]'
                                      : 'text-[var(--aq-color-text)] hover:bg-[var(--aq-color-surface-subtle)]'
                                }`}
                              >
                                {curr.code} - {curr.name}
                              </button>
                            ))
                          )}
                        </div>
                      </div>,
                      document.body
                    )}
                  </div>
                )}
              </div>


              {/* 8.5 Advance Amount (Readonly) with Allocate Icon */}
              <div>
                <label className={`${PAYMENT_LABEL} flex items-center gap-2`}>
                  {getResource('advanceAmount', 'Advance Amount')}
                  {isLoadingAdvance && <span className="ml-2 text-xs text-slate-400">Loading...</span>}
                </label>
                <input
                  type="text"
                  value={advanceAmount?.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  readOnly
                  className={PAYMENT_READONLY}
                  tabIndex={-1}
                />
              </div>

              {/* 8.6 Mark as Advance Payment (Checkbox) */}
              <div className="flex items-end">
                <div className="flex min-h-[38px] items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] px-[10px] py-2">
                  <input
                    type="checkbox"
                    {...register('isAdvancePayment')}
                    disabled={isViewMode || (isEditMode && viewData?.status === 'Posted')}
                    className="h-4 w-4 cursor-pointer rounded border-[var(--aq-color-control-border)] accent-[var(--aq-color-primary)]"
                  />
                  <label className="aq-muted cursor-pointer !text-xs">
                    {getResource('markAsAdvancePayment', 'Mark as Advance Payment')}
                  </label>
                </div>
              </div>

              {/* 9. Amount */}
              <div>
                <label className={`${PAYMENT_LABEL} flex items-center gap-2`}>
                  {getResource('formAmount', 'Amount')}
                  <button
                    type="button"
                    onClick={distributePaymentAmount}
                    disabled={isViewMode || visibleSupplierLedger.length === 0 || (isEditMode && viewData?.status === 'Posted')}
                    className="aq-button--quiet ml-auto grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)] disabled:cursor-not-allowed disabled:opacity-30"
                    title="Auto-distribute payment amount to invoices based on available balance"
                  >
                    <Zap size={16} className="text-[var(--aq-color-primary)]" />
                  </button>
                </label>
                <input
                  type="number"
                  step="any"
                  {...register('amount')}
                  disabled={isViewMode || (isEditMode && viewData?.status === 'Posted')}
                  className={PAYMENT_FIELD}
                />
              </div>

              {/* 10. Bank Account */}
              <div>
                <label className={`${PAYMENT_LABEL} flex items-center gap-1`}>
                  <Landmark size={12} /> {paymentMode === 'Cash' ? getResource('labelCashAccount', 'Cash Account') : getResource('formBankAccount', 'Bank Account')}
                </label>
                {/* Display selected account name in view mode only */}
                {isViewMode && (watch('accountName') || watch('accountId')) && (
                  <div className={PAYMENT_READONLY + ' mb-2 font-semibold'}>
                    {watch('accountName') || `Account (${watch('accountId')?.substring(0, 8)}...)`}
                  </div>
                )}
                <Controller
                  name="accountId"
                  control={control}
                  render={({ field }) => {
                    const isDisabled = isLoadingBankAccounts || !paymentMode || bankAccounts.length === 0 || isViewMode || (isEditMode && viewData?.status === 'Posted')
                    const selectedAcc = bankAccounts.find((a) => a.id === field.value)
                    const placeholder = isLoadingBankAccounts
                      ? getResource('loadingAccounts', 'Loading accounts...')
                      : !paymentMode
                        ? getResource('selectPaymentModeFirst', 'Select Payment Mode first')
                        : bankAccounts.length === 0
                          ? getResource('formNoAccountsAvailable', 'No accounts available')
                          : `${getResource('selectAccount', 'Select')} ${paymentMode === 'Cash' ? getResource('labelCashAccount', 'Cash') : getResource('labelBankAccount', 'Bank')} ${getResource('labelAccount', 'Account')}`
                    return (
                      <div className="relative" ref={bankDropdownAnchorRef}>
                        {/* Toggle button */}
                        <button
                          type="button"
                          disabled={isDisabled}
                          onClick={() => { setShowBankDropdown(!showBankDropdown); setSelectedBankIndex(-1) }}
                          className={PAYMENT_COMBO_TRIGGER}
                        >
                          <span className={selectedAcc ? 'text-[var(--aq-color-text)]' : 'text-[var(--aq-color-muted)]'}>
                            {selectedAcc ? `${selectedAcc.nameEn || (selectedAcc as any).name} (${selectedAcc.code})` : placeholder}
                          </span>
                          <ChevronDown size={16} className={`shrink-0 text-[var(--aq-color-muted)] transition-transform ${showBankDropdown ? 'rotate-180' : ''}`} />
                        </button>
                        {/* Dropdown panel */}
                        {showBankDropdown && !isDisabled && bankDropdownPosition && createPortal(
                          <div className={`finance-theme-portal ${PAYMENT_COMBO_PANEL}`} style={bankDropdownPosition}>
                            <div className="shrink-0 border-b border-[var(--aq-color-border)] p-2">
                              <input
                                type="text"
                                placeholder="Type to search..."
                                value={bankSearchInput}
                                onChange={(e) => { setBankSearchInput(e.target.value); setSelectedBankIndex(-1) }}
                                onKeyDown={handleBankKeyDown}
                                autoFocus
                                className="aq-input w-full !h-[38px] !min-h-[38px] !px-2 !py-2 !text-[13px]"
                              />
                            </div>
                            <div className="overflow-y-auto flex-1">
                              {bankSmartFiltered.length === 0 ? (
                                <div className="aq-muted p-3 text-center !text-xs">
                                  {bankSearchInput ? 'No accounts match your search' : 'No accounts available'}
                                </div>
                              ) : (
                                bankSmartFiltered.map((acc, index) => (
                                  <button
                                    key={acc.id}
                                    type="button"
                                    onClick={() => {
                                      field.onChange(acc.id ?? '')
                                      setValue('accountName', `${acc.nameEn || (acc as any).name} (${acc.code})`)
                                      setValue('accountId', acc.id ?? '')
                                      setBankSearchInput('')
                                      setShowBankDropdown(false)
                                      setSelectedBankIndex(-1)
                                    }}
                                    className={`w-full border-b border-[var(--aq-color-border)] px-3 py-2 text-left text-xs transition-colors last:border-b-0 ${
                                      selectedBankIndex === index
                                        ? 'bg-[var(--aq-color-primary-soft)] font-semibold text-[var(--aq-color-primary)]'
                                        : field.value === acc.id
                                          ? 'bg-[var(--aq-color-surface-subtle)] font-semibold text-[var(--aq-color-primary)]'
                                          : 'text-[var(--aq-color-text)] hover:bg-[var(--aq-color-surface-subtle)]'
                                    }`}
                                  >
                                    {acc.nameEn || (acc as any).name} ({acc.code})
                                  </button>
                                ))
                              )}
                            </div>
                          </div>,
                          document.body
                        )}
                      </div>
                    )
                  }}
                />
              </div>

              {/* 11. Reference / Cheque No */}
              <div>
                <label className={`${PAYMENT_LABEL} flex items-center gap-1`}>
                  <Hash size={12} /> {getResource('formReference', 'Reference / Cheque No')}
                </label>
                <input
                  {...register('reference')}
                  placeholder={getResource('formReferencePlaceholder', 'e.g. FT88291')}
                  disabled={isViewMode || paymentMode === 'Bank Transfer' || paymentMode === 'Cash'}
                  className={isViewMode ? PAYMENT_READONLY : PAYMENT_FIELD}
                />
              </div>

              {/* Cheque Date below Amount, only for Cheque mode */}
              {paymentMode === 'Cheque' && (
                <div className="col-span-1">
                  <label className={`${PAYMENT_LABEL} flex items-center gap-1`}>
                    <Calendar size={12} /> {getResource('chequeDateFieldLabel', 'Cheque Date')}
                  </label>
                  <DateInput
                    {...register('chequeDate')}
                    value={watch('chequeDate') || ''}
                    disabled={isViewMode}
                    className={isViewMode ? PAYMENT_READONLY : PAYMENT_FIELD}
                  />
                </div>
              )}
            </div>

            {/* Allocate to Invoices Section - Always Visible */}
            <div className="mb-4">
              <div className="aq-heading mb-2 flex items-center gap-2 !text-sm">
                <FileText size={16} className="text-[var(--aq-color-primary)]" /> {getResource('allocateToInvoicesLabel', 'Allocate to Invoices')}
              </div>

              {isLoadingSupplierLedger ? (
                <div className="aq-muted py-8 text-center !text-xs">{getResource('loadingInvoices', 'Loading unpaid invoices...')}</div>
              ) : (
                <div className="overflow-x-auto rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)]">
                  <div className="min-w-[1050px] overflow-hidden">
                  {/* Table Header */}
                  <div className="border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)]">
                    <div className="grid h-12 gap-px px-4" style={{ gridTemplateColumns: '1.5fr 1fr 1.2fr 1fr 1.2fr 1.2fr 1fr' }}>
                      <div className="aq-muted flex items-center !text-[11px] font-medium uppercase tracking-wide">
                        {getResource('invoiceNoColumn', 'Invoice No')}
                      </div>
                      <div className="aq-muted flex items-center !text-[11px] font-medium uppercase tracking-wide">
                        {getResource('invoiceDateColumn', 'Date')}
                      </div>
                      <div className="aq-muted flex items-center justify-end !text-[11px] font-medium uppercase tracking-wide">
                        {getResource('invoiceAmountColumn', 'Amount')}
                      </div>
                      <div className="aq-muted flex items-center justify-end !text-[11px] font-medium uppercase tracking-wide">
                        {getResource('returnAmountColumn', 'Return Amount')}
                      </div>
                      <div className="aq-muted flex items-center justify-end !text-[11px] font-medium uppercase tracking-wide">
                        {getResource('allocatedAmountColumn', 'Allocated Amount')}
                      </div>
                      <div className="aq-muted flex items-center justify-end !text-[11px] font-medium uppercase tracking-wide">
                        {getResource('colBalance', 'Balance')}
                      </div>
                      <div className="aq-muted flex items-center justify-end !text-[11px] font-medium uppercase tracking-wide">
                        {getResource('colAllocate', 'Allocate')}
                      </div>
                    </div>
                  </div>

                  {/* Table Rows or Empty State */}
                  {visibleSupplierLedger.length === 0 ? (
                    <div className="aq-muted py-8 text-center !text-xs">
                      <div>{getResource('noUnpaidInvoicesFound', 'No unpaid invoices found')}</div>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--aq-color-border)]">
                      {visibleSupplierLedger.map((invoice: any, idx: number) => (
                        <div
                          key={invoice.id}
                          className="grid min-h-14 gap-px border-t border-[var(--aq-color-border)] px-4 transition-colors hover:bg-[var(--aq-color-surface-subtle)]"
                          style={{ gridTemplateColumns: '1.5fr 1fr 1.2fr 1fr 1.2fr 1.2fr 1fr' }}
                        >

                          {/* Invoice No - Read-only Textbox */}
                          <div className="flex items-center">
                            <input
                              type="text"
                              value={invoice.invoice_no || 'N/A'}
                              disabled
                              className={`${PAYMENT_TABLE_INPUT} font-semibold`}
                            />
                          </div>

                          {/* Date - Read-only Textbox */}
                          <div className="flex items-center">
                            <input
                              type="text"
                              value={formatDateDDMMYYYY(invoice.invoice_date) || 'N/A'}
                              disabled
                              className={`${PAYMENT_TABLE_INPUT} aq-muted`}
                            />
                          </div>

                          {/* Invoice Amount - Read-only Textbox */}
                          <div className="flex items-center">
                            <input
                              type="text"
                              value={Number(invoice.invoice_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              disabled
                              className={`${PAYMENT_TABLE_INPUT_RIGHT} font-medium`}
                            />
                          </div>

                          {/* Return Amount - Read-only Textbox (NEW) */}
                          <div className="flex items-center">
                            <input
                              type="text"
                              value={isLoadingReturns 
                                ? '...' 
                                : (invoiceReturns[String(invoice.id)] || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              disabled
                              className={`${PAYMENT_TABLE_INPUT_RIGHT} !bg-[var(--aq-color-warning-soft)] font-medium`}
                              title={`Purchase returns total for invoice ${invoice.invoice_no}`}
                            />
                          </div>

                          {/* Allocated Amount - Amount already allocated in the ledger */}
                          <div className="flex items-center">
                            <input
                              type="text"
                              value={Math.max(
                                parseFloat(invoice.invoice_amount || 0) -
                                  (invoiceReturns[String(invoice.id)] || 0) -
                                  parseFloat(invoice.balance_amount || 0),
                                0
                              ).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              disabled
                              className={`${PAYMENT_TABLE_INPUT_RIGHT} font-medium`}
                            />
                          </div>

                          {/* Balance - Running Balance After Allocation & Returns Deduction */}
                          <div className="flex items-center">
                            <input
                              type="text"
                              value={isEditMode && viewData?.id
                                ? ((parseFloat(invoice.balance_amount || 0) - (invoiceReturns[String(invoice.id)] || 0) + (savedAllocations[String(invoice.id)] || 0) - (allocatedInvoices[String(invoice.id)] || 0))).toLocaleString(undefined, { minimumFractionDigits: 2 })
                                : ((parseFloat(invoice.balance_amount || 0) - (invoiceReturns[String(invoice.id)] || 0) - (allocatedInvoices[String(invoice.id)] || 0))).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              disabled
                              className={`${PAYMENT_TABLE_INPUT_RIGHT} font-semibold ${
                                (isEditMode && viewData?.id
                                  ? (parseFloat(invoice.balance_amount || 0) - (invoiceReturns[String(invoice.id)] || 0) + (savedAllocations[String(invoice.id)] || 0) - (allocatedInvoices[String(invoice.id)] || 0))
                                  : (parseFloat(invoice.balance_amount || 0) - (invoiceReturns[String(invoice.id)] || 0) - (allocatedInvoices[String(invoice.id)] || 0))) === 0
                                  ? 'text-[var(--aq-color-success)]'
                                  : 'text-[var(--aq-color-text)]'
                              }`}
                              title={`id=${invoice.id}, bal=${invoice.balance_amount}, return=${invoiceReturns[String(invoice.id)] || 0}, prev=${savedAllocations[String(invoice.id)]}, alloc=${allocatedInvoices[String(invoice.id)]}`}
                            />
                          </div>

                          {/* Allocate Input */}
                          <div className="flex items-center justify-end">
                            <input
                              type="number"
                              step="any"
                              value={allocatedInvoices[String(invoice.id)] !== undefined ? allocatedInvoices[String(invoice.id)] : ''}
                              onChange={(e) => {
                                const value = e.target.value
                                if (value === '' || value === '-') {
                                  setAllocatedInvoices((prev) => {
                                    const updated = { ...prev }
                                    delete updated[String(invoice.id)]
                                    return updated
                                  })
                                } else {
                                  const numValue = parseFloat(value)
                                  if (!isNaN(numValue) && numValue >= 0) {
                                    // maxAllocatable = (balance_amount - return_amount) + saved allocation (edit mode only)
                                    const maxAllocatable = (parseFloat(invoice.balance_amount || 0) - (invoiceReturns[String(invoice.id)] || 0)) + (savedAllocations[String(invoice.id)] || 0)
                                    if (numValue <= maxAllocatable) {
                                      setAllocatedInvoices((prev) => ({
                                        ...prev,
                                        [String(invoice.id)]: numValue
                                      }))
                                    }
                                  }
                                }
                              }}
                              disabled={isViewMode || (isEditMode && viewData?.status === 'Posted')}
                              className={`${PAYMENT_TABLE_INPUT_RIGHT} !w-24 font-medium`}
                              placeholder="0"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Summary Footer - Only show when there are invoices */}
                  {visibleSupplierLedger.length > 0 && (
                    <div className="border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] font-semibold">
                      <div className="grid gap-px h-12 px-4" style={{ gridTemplateColumns: '1.5fr 1fr 1.2fr 1fr 1.2fr 1.2fr 1fr' }}>
                        <div></div>
                        <div></div>
                        <div className="flex items-center justify-end pr-3">
                          <span className="aq-muted text-xs font-medium uppercase tracking-wide">{getResource('labelTotal', 'Total:')}</span>
                        </div>
                        <div></div>
                        <div className="flex items-center">
                          <input
                            type="text"
                            value={visibleSupplierLedger
                              .reduce((sum: number, inv: any) => sum + Math.max(
                                parseFloat(inv.invoice_amount || 0) -
                                  (invoiceReturns[String(inv.id)] || 0) -
                                  parseFloat(inv.balance_amount || 0),
                                0
                              ), 0)
                              .toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            disabled
                            className={`${PAYMENT_TABLE_INPUT_RIGHT} font-bold`}
                          />
                        </div>
                        <div className="flex items-center">
                          <input
                            type="text"
                            value={visibleSupplierLedger
                              .reduce((sum: number, inv: any) => {
                                const allocated = allocatedInvoices[String(inv.id)] || 0
                                const returnAmount = invoiceReturns[String(inv.id)] || 0
                                const balAmount = parseFloat(inv.balance_amount || 0)
                                // Calculate: balance_amount - return_amount - allocation
                                // In edit mode: add back the saved allocation before subtracting the new one
                                // In create mode: just subtract the new allocation
                                const balance = isEditMode && viewData?.id
                                  ? balAmount - returnAmount + (savedAllocations[String(inv.id)] || 0) - allocated
                                  : balAmount - returnAmount - allocated
                                return sum + balance
                              }, 0)
                              .toLocaleString(undefined, {
                                minimumFractionDigits: 2
                              })}
                            disabled
                            // className="w-full text-right px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-semibold focus:outline-none disabled:cursor-not-allowed"
                            className={`${PAYMENT_TABLE_INPUT_RIGHT} font-bold`}
                          />
                        </div>
                        <div className="flex items-center">
                          <input
                            type="text"
                            value={Object.values(allocatedInvoices)
                              .reduce((sum: number, amt: number) => sum + (amt || 0), 0)
                              .toLocaleString(undefined, {
                                minimumFractionDigits: 2
                              })}
                            disabled
                            className={`${PAYMENT_TABLE_INPUT_RIGHT} font-bold text-[var(--aq-color-primary)]`}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                </div>
              )}
            </div>

            {/* Bills selection - HIDDEN */}
            {false && (
            <div className="space-y-3 mt-6">
              <label className="aq-heading flex items-center gap-2 !text-sm">
                <FileText size={16} /> {getResource('labelSupplierBills', 'Supplier Bills (Select to apply payment / nullify outstanding)')}
              </label>

              <div className="bg-slate-50 p-3 border rounded max-h-40 overflow-auto">
                {bills.length === 0 && (
                  <div className="text-slate-400 text-sm italic">{getResource('noBillsLoaded', 'No bills loaded. Type supplier name to load bills.')}</div>
                )}
                {bills.map((b) => (
                  <label
                    key={b.id}
                    className="flex items-center justify-between gap-4 p-2 rounded-md hover:bg-slate-100 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={selectedBillIds.includes(b.id)}
                        onChange={() => handleToggleBill(b.id)}
                        disabled={isViewMode || b.outstanding === 0}
                        className="h-4 w-4"
                      />
                      <div>
                        <div className="font-semibold text-slate-800">{b.invoiceNo}</div>
                        <div className="text-[11px] text-slate-400">{b.date}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`font-semibold ${b.outstanding === 0 ? 'text-emerald-600' : 'text-slate-800'}`}>
                        {b.outstanding.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-slate-400">{b.outstanding === 0 ? getResource('statusCleared', 'Cleared') : getResource('statusOutstanding', 'Outstanding')}</div>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex gap-2">
                <button type="button" onClick={handleNullifySelected} className={PAYMENT_BUTTON_SECONDARY}>
                  Nullify Outstanding
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const sum = bills
                      .filter((b) => selectedBillIds.includes(b.id))
                      .reduce((acc, cur) => acc + cur.outstanding, 0)
                    setValue('amount', sum)
                  }}
                  className={PAYMENT_BUTTON_SUCCESS}
                >
                  Apply Selected to Amount
                </button>
              </div>
            </div>
            )}

            <div>
              <label className={PAYMENT_LABEL}>{getResource('formMemo', 'Notes')}</label>
              <textarea
                {...register('memo')}
                disabled={isViewMode}
                placeholder={getResource('formMemoPlaceholder', 'Add any additional details or notes about this payment...')}
                className="aq-input min-h-[96px] w-full resize-y !px-[10px] !py-[8px] !text-[13px]"
              />
            </div>
          </div>

        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-4 py-3 sm:px-6">
          <button type="button" onClick={onClose} className={PAYMENT_BUTTON_SECONDARY}>
            {isViewMode ? getResource('buttonClose', 'Close') : getResource('buttonCancel', 'Cancel')}
          </button>
          {!isViewMode && (
            <>
              <button
                type="submit"
                disabled={isSubmitting || (isEditMode && (viewData?.status === 'Posted' || viewData?.status === 'Completed'))}
                className={PAYMENT_BUTTON_SUCCESS}
              >
                {isSubmitting ? getResource('buttonSaving', 'Saving...') : isEditMode ? getResource('btnSaveChanges', 'Save Changes') : getResource('buttonSavePayment', 'Save Payment')}
              </button>
              {isEditMode && (
                <button
                  type="button"
                  onClick={handlePostPayment}
                  disabled={viewData?.status !== 'Completed' || isSubmitting}
                  className={`${PAYMENT_BUTTON_SUCCESS} ${
                    viewData?.status === 'Completed' && !isSubmitting ? '' : '!border-[var(--aq-color-control-border)] !bg-[var(--aq-color-surface-subtle)] !text-[var(--aq-color-muted)] hover:!bg-[var(--aq-color-surface-subtle)]'
                  }`}
                >
                  {viewData?.status === 'Posted' ? getResource('statusPosted', 'Posted') : isSubmitting ? getResource('msgProcessing', 'Processing...') : getResource('buttonPostPayment', 'Post Payment')}
                </button>
              )}
            </>
          )}
        </footer>
      </form>
    </SalesStyleModal>
  )
}
