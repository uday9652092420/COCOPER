/**
 * File: src/components/Finance/JournalEntryForm.tsx
 * Purpose: Reusable form component to create or edit a journal entry with multiple lines.
 */

import DateInput from '@/components/common/DateInput'
import React, { useMemo, useState, useEffect, useRef  } from 'react'
import { Plus, Trash2, Printer, X, AlertCircle, RotateCcw, Save } from 'lucide-react'
import {
  SI_ADD_LINE_BTN,
  SI_CELL_INPUT,
  SI_FORM_TH,
} from '../../styles/salesInvoiceUiStyles'
import html2pdf from 'html2pdf.js'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'
import { useBranchesStore } from '../../stores/branchesStore'
import { useAuth } from '../../context/AuthContext'
import { type BusinessUnitData } from '../../services/businessUnitsApi'
import { type BranchData } from '../../services/branchesApi'
import { loadBranchesForUser, loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import {
  getCostCenters,
  getCostCentersByBusinessUnitAndAccount,
  type CostCenterPayload,
} from '../../services/costCentersApi'
import { getOrgSettings } from '../../services/orgSettingsApi'
import { normalizeCostCenterDisplayLevel } from '../../types/costCenterDisplayLevel'
import JournalEntryCostCenterAmountsModal, {
  type CostCenterAllocationRow,
  isCostCenterAllocationWithinLimit,
} from './JournalEntryCostCenterAmountsModal'
import { resolveJournalAccountParties, postJournalEntry } from '../../services/journalEntriesApi'
import { useLocalizationStore } from '../../stores/localizationStore'
import { formatLocalizedAmount, parseLocalizedAmount } from '../../utils/amountFormat'
import { canEditCostCenterFeatures } from '../../utils/workflowPlan'
import JournalEntryPrintPreview from './JournalEntryPrintPreview'

const JOURNAL_FIELD_CLASS = 'aq-input mt-1 !h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px]'
const JOURNAL_SELECT_CLASS = `${JOURNAL_FIELD_CLASS} [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]`
const JOURNAL_READONLY_CLASS = `${JOURNAL_FIELD_CLASS} disabled:!cursor-not-allowed`

/**
 * JournalLine - represents a single journal line in the form.
 */
export interface JournalLine {
  id: string
  accountId?: string
  accountName?: string
  branchId?: string
  costCenterId?: string
  costCenterAllocations?: Array<{
    hierarchyNodeId: string
    amount: number
    name?: string
  }>
  debit?: number
  credit?: number
  narration?: string
  accountSearch?: string  // Search term for account dropdown
  /** Carried through save/load; backend also resolves from account_id */
  customerId?: string
  supplierId?: number
}

/**
 * JournalEntryPayload - payload returned by the form when saving.
 */
export interface JournalEntryPayload {
  id?: string
  date: string
  reference?: string
  voucher_type_id: number
  entry_type: string
  businessUnitId?: string
  businessUnitName?: string
  branchId?: string  // ✅ Branch ID from form selection
  orgId?: string // Organization ID from business unit
  fiscalYearId?: string
  lines: JournalLine[]
  description?: string
  createdAt?: string
}

/**
 * JournalEntryFormProps - props for JournalEntryForm component.
 */
interface JournalEntryFormProps {
  initial?: JournalEntryPayload | null
  status?: string  // ✅ Current status of the entry (Draft or Posted)
  workflowReadOnly?: boolean  // ✅ Runtime workflow status makes the entry view-only
  rejectionReason?: string | null
  resources?: Record<string, string>  // Localized resources from database
  onSave: (payload: JournalEntryPayload) => void
  onPost?: (payload: JournalEntryPayload) => void  // ✅ Handler for posting the entry
  onSuccess?: () => void  // ✅ Callback after successful posting in workflow mode
  onClose: () => void
  onShowError?: (message: string) => void  // ✅ Callback to show error dialog from parent
  onShowAlert?: (message: string) => void // <-- Added this
  workflowAction?: 'update' | 'post' | null  // ✅ Workflow role: 'update' (maker), 'post' (approver), null (no workflow)
  workflowReady?: boolean  // ✅ Whether workflow determination is complete
  approverCanPost?: boolean  // ✅ Whether approver can post (workflow approved)
  selectedBusinessUnitId?: string  // ✅ Selected BU from page (for new entries)
  onApproverAction?: (action: 'Approve' | 'Reject' | 'Send Back', rejectionReason?: string) => void | Promise<void>  // ✅ Approver workflow actions
}

/**
 * JournalEntryForm - renders a controlled form for creating/editing a journal entry.
 * - Allows adding/removing lines
 * - Select account from chart of accounts (uses store)
 * - Validates that total debit equals total credit before allowing save
 * - Allows posting Draft entries to lock them from further edits
 */
const JournalEntryForm: React.FC<JournalEntryFormProps> = ({ initial = null, status = 'Draft', workflowReadOnly = false, rejectionReason: initialRejectionReason = '', resources = {}, onSave, onPost, onSuccess, onClose, onShowError, onShowAlert, workflowAction = null, workflowReady = true, approverCanPost = false, selectedBusinessUnitId = '', onApproverAction }) => {
  const { user, organization } = useAuth()
  const costCenterColumnEnabled = useMemo(
    () => canEditCostCenterFeatures(user),
    [user?.id, user?.plan_type, user?.role_name, user?.trial_end_date],
  )
  const scopeType = user?.scope_type || 'organization'
  const accounts = useChartOfAccountsStore((s) => s.accounts) || []
  const isReadOnly = status === 'Posted' || workflowReadOnly
  const [rejectionReason, setRejectionReason] = useState(initialRejectionReason ?? '')
  const showRejectionReason = workflowAction === 'post' || workflowReadOnly || Boolean(initialRejectionReason)

  useEffect(() => {
    setRejectionReason(initialRejectionReason ?? '')
  }, [initialRejectionReason])

  const handleReject = () => {
    const trimmedReason = rejectionReason.trim()
    if (!trimmedReason) {
      onShowError?.(getResource('validationRejectionReasonRequired', 'Rejection reason is required.'))
      return
    }
    onApproverAction?.('Reject', trimmedReason)
  }

  const handleSendBack = () => {
    const trimmedReason = rejectionReason.trim()
    if (!trimmedReason) {
      onShowError?.(getResource('validationRejectionReasonRequired', 'Rejection reason is required.'))
      return
    }
    onApproverAction?.('Send Back', trimmedReason)
  }


  // Cost Center state
  const [allCostCenters, setAllCostCenters] = useState<CostCenterPayload[]>([])
  const [costCenters, setCostCenters] = useState<CostCenterPayload[]>([])
  const [lineCostCentersMap, setLineCostCentersMap] = useState<Record<string, CostCenterPayload[]>>({})
  const [costCenterType, setCostCenterType] = useState<
    ReturnType<typeof normalizeCostCenterDisplayLevel>
  >('first_level')
  const [amountsModalLineId, setAmountsModalLineId] = useState<string | null>(null)
  const [amountsModalTxn, setAmountsModalTxn] = useState<{
    lineId: string
    debit: number
    credit: number
  } | null>(null)

  // Scoped business units / branches (same pattern as EInvoiceDetails.tsx / OpeningBalancePage)
  const [businessUnitsData, setBusinessUnitsData] = useState<BusinessUnitData[]>([])
  const [branchesForBu, setBranchesForBu] = useState<Array<{ id: string; name: string; code?: string }>>([])
  const [loadingBusinessUnits, setLoadingBusinessUnits] = useState(true)
  const [loadingBranches, setLoadingBranches] = useState(false)

  const [highlightedAccountIndex, setHighlightedAccountIndex] =  useState<Record<string, number>>({})
  const accountItemRefs = useRef<Record<string, HTMLDivElement | null>>({})

  /** Read-only party name per GL account id (from customers / supplier master) */
  const [partyByAccount, setPartyByAccount] = useState<Record<string, string>>({})

  const decimalPlaces = useLocalizationStore((s) => s.decimalPlaces)
  const decimalSeparator = useLocalizationStore((s) => s.decimalSeparator)
  const thousandSeparator = useLocalizationStore((s) => s.thousandSeparator)
  const locInitialized = useLocalizationStore((s) => s.initialized)
  const initializeLocalization = useLocalizationStore((s) => s.initialize)

  const amountFormatSettings = useMemo(
    () => ({ decimalPlaces, decimalSeparator, thousandSeparator }),
    [decimalPlaces, decimalSeparator, thousandSeparator]
  )

  const [editingAmount, setEditingAmount] = useState<{ lineId: string; field: 'debit' | 'credit' } | null>(null)
  const [amountDraft, setAmountDraft] = useState('')
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [isPosting, setIsPosting] = useState(false)
  const [postError, setPostError] = useState<string | null>(null)

  useEffect(() => {
    if (!locInitialized) {
      initializeLocalization().catch(() => {})
    }
  }, [locInitialized, initializeLocalization])

  // Account search dropdown state: track which line's dropdown is open and search term
  const [openAccountDropdown, setOpenAccountDropdown] = useState<string | null>(null)
  const [accountSearchTerms, setAccountSearchTerms] = useState<Record<string, string>>(() => {
    // Initialize search terms with existing account names if editing
    if (initial?.lines) {
      const initialTerms: Record<string, string> = {}
      initial.lines.forEach((line) => {
        if (line.accountId && line.accountName) {
          const account = accounts.find((a: any) => a.id === line.accountId)
          if (account) {
            initialTerms[line.id] = `${account.code} — ${account.name}`
          }
        }
      })
      return initialTerms
    }
    return {}
  })

  const fetchAccounts = useChartOfAccountsStore((s) => s.fetchAccounts)

  /**
   * convertDDMMYYtoYYYYMMDD - Convert DD-MM-YY format to YYYY-MM-DD for input type="date"
   * e.g., "27-03-26" → "2026-03-27"
   */
  const convertDDMMYYtoYYYYMMDD = (dateStr?: string): string => {
    if (!dateStr) return new Date().toISOString().slice(0, 10)
    
    // If it's DD-MM-YY format (backend format)
    if (/^\d{2}-\d{2}-\d{2}$/.test(dateStr)) {
      const [day, month, year] = dateStr.split('-')
      // Assume 20xx for years (adjust if needed: e.g., > 50 = 19xx, <= 50 = 20xx)
      const fullYear = parseInt(year) <= 50 ? `20${year}` : `19${year}`
      return `${fullYear}-${month}-${day}`
    }
    
    // If it's already YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return dateStr
    }
    
    // If it's ISO timestamp, extract the date part
    if (dateStr.includes('T')) {
      return dateStr.slice(0, 10)
    }
    
    // Fallback
    return new Date().toISOString().slice(0, 10)
  }

  /**
   * getResource - retrieve a resource value with fallback
   */
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  const [date, setDate] = useState<string>(convertDDMMYYtoYYYYMMDD(initial?.date))
  const [reference, setReference] = useState<string>(initial?.reference ?? '')
  const [businessUnitId, setBusinessUnitId] = useState<string | undefined>(initial?.businessUnitId || selectedBusinessUnitId || undefined)
  const [branchId, setBranchId] = useState<string | undefined>(initial?.branchId ?? '')  // ✅ Load branchId from initial
  const [description, setDescription] = useState<string>(initial?.description ?? '')
  const [lines, setLines] = useState<JournalLine[]>(
    initial?.lines?.length
      ? initial.lines
      : [
          { id: `${Date.now()}_l1`, accountId: undefined, accountName: '', debit: 0, credit: 0, narration: '' },
          { id: `${Date.now()}_l2`, accountId: undefined, accountName: '', debit: 0, credit: 0, narration: '' }
        ]
  )

  /** Load business units visible to logged-in user (session scope). */
  useEffect(() => {
    const loadBusinessUnits = async () => {
      setLoadingBusinessUnits(true)
      try {
        const buData = await loadBusinessUnitsForUser()
        setBusinessUnitsData(buData)
        if (initial?.businessUnitId) {
          const stillValid = buData.some((bu) => String(bu.id) === String(initial.businessUnitId))
          if (!stillValid) {
            setBusinessUnitId(undefined)
            setBranchId('')
          }
          return
        }
        // For new entries, use selectedBusinessUnitId from page
        if (selectedBusinessUnitId && buData.some((bu) => String(bu.id) === String(selectedBusinessUnitId))) {
          setBusinessUnitId(selectedBusinessUnitId)
          return
        }
        if (scopeType === 'organization' || scopeType === 'branch') {
          setBusinessUnitId(buData[0]?.id ? String(buData[0].id) : undefined)
        } else {
          setBusinessUnitId((prev) =>
            buData.some((bu) => String(bu.id) === prev) ? prev : buData[0]?.id ? String(buData[0].id) : undefined
          )
        }
      } catch (err) {
        console.error('[JournalEntryForm] Error loading scoped business units:', err)
        setBusinessUnitsData([])
      } finally {
        setLoadingBusinessUnits(false)
      }
    }
    loadBusinessUnits()
  }, [scopeType, initial?.businessUnitId, selectedBusinessUnitId])

  useEffect(() => {
    const fetchAllCostCenters = async () => {
      try {
        const response = await getCostCenters()
        const centersList = Array.isArray(response) ? response : ((response as any)?.data || [])
        setAllCostCenters(centersList)
      } catch (error) {
        console.error('[JournalEntry CostCenters] Error fetching:', error)
        setAllCostCenters([])
      }
    }
    fetchAllCostCenters()
  }, [])

  useEffect(() => {
    const loadCostCenterType = async () => {
      const orgId = organization?.id?.toString()
      if (!orgId) return
      try {
        const settings = await getOrgSettings(orgId)
        if (settings?.costCenterType) {
          setCostCenterType(normalizeCostCenterDisplayLevel(settings.costCenterType))
        }
      } catch (err) {
        console.error('[JournalEntryForm] Failed to load org cost center type:', err)
      }
    }
    void loadCostCenterType()
  }, [organization?.id])

  const syncCostCentersForLine = async (lineId: string, accountId: string) => {
    if (!businessUnitId || !accountId) {
      setLineCostCentersMap((prev) => ({ ...prev, [lineId]: [] }))
      setLines((currentLines) =>
        currentLines.map((line) =>
          line.id === lineId
            ? { ...line, costCenterId: undefined, costCenterAllocations: [] }
            : line,
        ),
      )
      return
    }
    try {
      const centers = await getCostCentersByBusinessUnitAndAccount(businessUnitId, accountId)
      setLineCostCentersMap((prev) => ({ ...prev, [lineId]: centers }))
      setLines((currentLines) =>
        currentLines.map((line) => {
          if (line.id !== lineId) return line

          if (centers.length === 0) {
            return { ...line, costCenterId: undefined, costCenterAllocations: [] }
          }

          if (centers.length === 1) {
            const ccId = String(centers[0].id)
            if (line.costCenterId && String(line.costCenterId) === ccId) {
              return line
            }
            if (!line.costCenterId) {
              return { ...line, costCenterId: ccId, costCenterAllocations: [] }
            }
          }

          if (line.costCenterId) {
            const stillValid = centers.some((cc: CostCenterPayload) => String(cc.id) === String(line.costCenterId))
            if (stillValid) return line
          }

          return line
        }),
      )
    } catch (err) {
      console.error('[JournalEntryForm] Failed to load cost centers for account:', err)
      setLineCostCentersMap((prev) => ({ ...prev, [lineId]: [] }))
    }
  }

  const getLineCostCenters = (line: JournalLine): CostCenterPayload[] => {
    if (line.accountId && lineCostCentersMap[line.id]?.length) {
      return lineCostCentersMap[line.id]
    }
    if (line.accountId && businessUnitId) {
      return costCenters.filter(
        (cc) =>
          cc.business_unit_id === businessUnitId ||
          (cc as { businessUnitId?: string }).businessUnitId === businessUnitId ||
          !cc.business_unit_id,
      )
    }
    return costCenters
  }

  const getLineTxnAmounts = (
    line: JournalLine,
  ): { debit: number; credit: number } => {
    let debit = line.debit || 0
    let credit = line.credit || 0
    if (editingAmount?.lineId === line.id) {
      const parsed = parseLocalizedAmount(amountDraft, amountFormatSettings)
      if (editingAmount.field === 'debit') {
        debit = parsed
        credit = 0
      } else {
        credit = parsed
        debit = 0
      }
    }
    return { debit, credit }
  }

  const lineHasTransactionAmount = (line: JournalLine): boolean => {
    const { debit, credit } = getLineTxnAmounts(line)
    return debit > 0 || credit > 0
  }

  const openAmountsModal = (lineId: string, debit: number, credit: number) => {
    setAmountsModalTxn({ lineId, debit, credit })
    setAmountsModalLineId(lineId)
  }

  const closeAmountsModal = () => {
    setAmountsModalLineId(null)
    setAmountsModalTxn(null)
  }

  const tryOpenCostCenterModal = (lineId: string) => {
    if (!costCenterColumnEnabled) return
    const line = lines.find((l) => l.id === lineId)
    if (!line?.costCenterId) return
    const isPostedView = isReadOnly
    if (!isPostedView && !lineHasTransactionAmount(line)) return
    const { debit, credit } = getLineTxnAmounts(line)
    openAmountsModal(lineId, debit, credit)
  }

  const getCostCenterLabel = (line: JournalLine): string => {
    const options = getLineCostCenters(line)
    const selected = options.find((cc) => String(cc.id) === String(line.costCenterId))
    if (selected?.name) return selected.name
    const fromAll = allCostCenters.find((cc) => String(cc.id) === String(line.costCenterId))
    if (fromAll?.name) return fromAll.name
    return ''
  }

  const handleCostCenterAllocationsSave = (rows: CostCenterAllocationRow[]) => {
    if (!amountsModalLineId) return
    const patch: Partial<JournalLine> = {
      costCenterAllocations: rows
        .filter((row) => row.amount > 0)
        .map((row) => ({
          hierarchyNodeId: row.hierarchyNodeId,
          amount: row.amount,
          name: row.name,
        })),
    }
    if (amountsModalTxn?.lineId === amountsModalLineId) {
      if (amountsModalTxn.debit > 0) {
        patch.debit = amountsModalTxn.debit
        patch.credit = 0
      } else if (amountsModalTxn.credit > 0) {
        patch.credit = amountsModalTxn.credit
        patch.debit = 0
      }
    }
    updateLine(amountsModalLineId, patch)
    closeAmountsModal()
  }

  function validateCostCenterAllocations(): string | null {
    if (!costCenterColumnEnabled) return null
    for (const line of lines) {
      if (!line.costCenterId) continue
      const debit = line.debit || 0
      const credit = line.credit || 0
      const allocatedTotal = (line.costCenterAllocations || []).reduce((sum, row) => sum + (row.amount || 0), 0)
      if (!isCostCenterAllocationWithinLimit(allocatedTotal, debit, credit, decimalPlaces)) {
        const accountLabel = line.accountName || line.accountSearch || 'Unknown account'
        return getResource(
          'validationCostCenterAllocationMismatch',
          `Cost center allocation total cannot exceed the debit or credit amount for "${accountLabel}".`,
        )
      }
    }
    return null
  }

  /** Load branches for selected BU (scoped), same approach as EInvoiceDetails. */
  useEffect(() => {
    let cancelled = false

    const loadBranchesByBU = async () => {
      if (!businessUnitId) {
        setBranchesForBu([])
        setBranchId('')
        setLoadingBranches(false)
        return
      }
      setLoadingBranches(true)
      try {
        const branchData = await loadBranchesForUser(businessUnitId)
        if (cancelled) return

        const formatted = branchData.map((br: BranchData) => ({
          id: br.id || '',
          name: br.name,
          code: br.code,
        }))
        setBranchesForBu(formatted)

        const savedBranchBelongsToCurrentBusinessUnit =
          initial?.id &&
          String(initial.businessUnitId) === String(businessUnitId) &&
          initial.branchId &&
          formatted.some((b) => String(b.id) === String(initial.branchId))

        if (savedBranchBelongsToCurrentBusinessUnit) {
          setBranchId(String(initial.branchId))
        } else if (
          scopeType === 'branch' ||
          !initial?.id ||
          String(initial?.businessUnitId || '') !== String(businessUnitId)
        ) {
          setBranchId(formatted[0]?.id ? String(formatted[0].id) : '')
        } else {
          setBranchId((prev) => (formatted.some((br) => String(br.id) === prev) ? prev : ''))
        }
      } catch (err) {
        if (cancelled) return
        console.error('[JournalEntryForm] Error loading scoped branches:', err)
        setBranchesForBu([])
        setBranchId('')
      } finally {
        if (!cancelled) setLoadingBranches(false)
      }
    }
    loadBranchesByBU()
    return () => {
      cancelled = true
    }
  }, [businessUnitId, scopeType, initial?.id, initial?.businessUnitId, initial?.branchId])


  /**
   * Handle clicking outside the account dropdown to close it
   */
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest('.account-dropdown-container')) {
        setOpenAccountDropdown(null)
      }
    }

    if (openAccountDropdown) {
      document.addEventListener('click', handleClickOutside)
      return () => document.removeEventListener('click', handleClickOutside)
    }
  }, [openAccountDropdown])

  /**
   * Fetch accounts when business unit changes
   */
  useEffect(() => {
    if (businessUnitId) {
      console.log('[JournalEntryForm] Fetching accounts for BU:', businessUnitId)
      fetchAccounts(businessUnitId)
    }
  }, [businessUnitId, fetchAccounts])

  const accountIdsKey = useMemo(
    () =>
      [...new Set(lines.map((l) => l.accountId).filter(Boolean) as string[])]
        .sort()
        .join('|'),
    [lines]
  )

  useEffect(() => {
    const ids = [...new Set(lines.map((l) => l.accountId).filter(Boolean) as string[])]
    if (!ids.length || !businessUnitId) {
      setPartyByAccount({})
      return
    }
    const selectedBU = businessUnitsData.find((bu: any) => bu.id === businessUnitId)
    const orgId = selectedBU?.org_id as string | undefined
    let cancelled = false
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const map = await resolveJournalAccountParties(ids, orgId, businessUnitId)
          if (cancelled) return
          const next: Record<string, string> = {}
          for (const id of ids) {
            next[id] = map[id]?.name ?? ''
          }
          setPartyByAccount(next)
        } catch {
          if (!cancelled) setPartyByAccount({})
        }
      })()
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [accountIdsKey, businessUnitId, businessUnitsData])

  /**
   * Update accountSearchTerms when accounts are loaded or when initial data is available
   * This ensures that when editing an entry, the account names display in the search field
   */
  useEffect(() => {
    if (!initial?.lines || !accountSearchTerms) return
    
    const updatedTerms: Record<string, string> = { ...accountSearchTerms }
    let hasUpdates = false
    
    initial.lines.forEach((line) => {
      // If line has accountId but no search term, try to populate it
      if (line.accountId && !accountSearchTerms[line.id]) {
        const account = accounts.find((a: any) => a.id === line.accountId)
        if (account) {
          updatedTerms[line.id] = `${account.code} — ${account.name}`
          hasUpdates = true
          console.log('[JournalEntryForm] Populated search term for account', line.accountId, 'as', updatedTerms[line.id])
        } else if (line.accountName) {
          // Fallback: if account not found in list, use the accountName from initial data
          updatedTerms[line.id] = line.accountName
          hasUpdates = true
          console.log('[JournalEntryForm] Fallback: using accountName for line', line.id, ':', line.accountName)
        }
      }
    })
    
    if (hasUpdates) {
      setAccountSearchTerms(updatedTerms)
    }
  }, [accounts, initial?.lines, accountSearchTerms])


  //Add auto-scroll effect
  useEffect(() => {
  if (!openAccountDropdown) return

  const index = highlightedAccountIndex[openAccountDropdown]

  if (index === undefined) return

  const element =
    accountItemRefs.current[`${openAccountDropdown}-${index}`]

  element?.scrollIntoView({
    block: 'nearest',
    behavior: 'smooth'
  })
}, [highlightedAccountIndex, openAccountDropdown])

  /**
   * Filter cost centers based on selected business unit - like PurchaseRequisitionModal
   */
  useEffect(() => {
    if (allCostCenters.length > 0) {
      if (businessUnitId) {
        // Filter cost centers for the selected business unit
        const filteredCenters = allCostCenters.filter((cc: CostCenterPayload) =>
          (cc.business_unit_id === businessUnitId || !cc.business_unit_id)
        )
        setCostCenters(filteredCenters)
        console.log('[JournalEntry CostCenters] Filtered for BU:', businessUnitId, 'Count:', filteredCenters.length)
      } else {
        // If no business unit selected, show all cost centers
        setCostCenters(allCostCenters)
        console.log('[JournalEntry CostCenters] No BU selected, showing all centers. Count:', allCostCenters.length)
      }
    } else {
      console.log('[JournalEntry CostCenters] allCostCenters is empty, cannot filter')
      setCostCenters([])
    }
  }, [businessUnitId, allCostCenters])

  useEffect(() => {
    if (!businessUnitId || !costCenterColumnEnabled) return
    for (const line of lines) {
      if (line.accountId) {
        void syncCostCentersForLine(line.id, line.accountId)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessUnitId, costCenterColumnEnabled])

  /**
   * totals - compute total debit and credit
   */
  const totals = useMemo(() => {
    console.log('LINES', lines)
    console.log(
  'LINE1 DEBIT',
  lines.find(l => l.id.includes('_l1'))?.debit
)
    const d = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
    const c = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0)
    return { debit: d, credit: c }
  }, [lines])

  const displayTotals = useMemo(() => {
    if (!editingAmount) return totals

    const editingLine = lines.find((line) => line.id === editingAmount.lineId)
    if (!editingLine) return totals

    const originalAmount = Number(editingLine[editingAmount.field]) || 0
    const draftAmount = parseLocalizedAmount(amountDraft, amountFormatSettings)
    return editingAmount.field === 'debit'
      ? { ...totals, debit: totals.debit - originalAmount + draftAmount }
      : { ...totals, credit: totals.credit - originalAmount + draftAmount }
  }, [totals, editingAmount, lines, amountDraft, amountFormatSettings])

  const rawDifference = displayTotals.credit - displayTotals.debit
  const difference = Number(rawDifference.toFixed(decimalPlaces)) === 0 ? 0 : rawDifference

  const branchDisplayName = useMemo(() => {
    const br = branchesForBu.find((b) => String(b.id) === String(branchId))
    return br ? `${br.name}${br.code ? ` (${br.code})` : ''}` : ''
  }, [branchesForBu, branchId])

  const getAmountDisplayValue = (lineId: string, field: 'debit' | 'credit', value?: number) => {
    if (editingAmount?.lineId === lineId && editingAmount.field === field) {
      return amountDraft
    }
    const num = Number(value) || 0
    if (num === 0) return ''
    return formatLocalizedAmount(num, amountFormatSettings)
  }

  const startAmountEdit = (lineId: string, field: 'debit' | 'credit', value?: number) => {
    const num = Number(value) || 0
    setEditingAmount({ lineId, field })
    setAmountDraft(num === 0 ? '' : String(num))
  }

  const commitAmountEdit = (lineId: string, field: 'debit' | 'credit') => {
    console.log('COMMIT', lineId, field, amountDraft)

  //   if (!amountDraft.trim()) {
  //   setEditingAmount(null)
  //   setAmountDraft('')
  //   return
  // }
  if (!amountDraft.trim()) {
    console.log('CLEARING', lineId, field)
  updateLine(
    lineId,
    field === 'debit'
      ? { debit: 0 }
      : { credit: 0 }
  )

  setEditingAmount(null)
  setAmountDraft('')
  return
}

    const parsed = parseLocalizedAmount(amountDraft, amountFormatSettings)

    const line = lines.find((l) => l.id === lineId)
    if (!line) return

    const patch: Partial<JournalLine> =
      field === 'debit' ? { debit: parsed, credit: 0 } : { credit: parsed, debit: 0 }

    if (costCenterColumnEnabled) {
      const centers = getLineCostCenters(line)
      const autoCcId =
        !line.costCenterId && centers.length === 1 ? String(centers[0].id || centers[0].code || '') : undefined
      if (autoCcId) {
        patch.costCenterId = autoCcId
        patch.costCenterAllocations = []
      }
    }

    updateLine(lineId, patch)
    setEditingAmount(null)
    setAmountDraft('')

    const effectiveCcId = costCenterColumnEnabled
      ? line.costCenterId || (patch.costCenterId as string | undefined)
      : undefined
    if (parsed > 0 && effectiveCcId) {
      openAmountsModal(
        lineId,
        field === 'debit' ? parsed : 0,
        field === 'credit' ? parsed : 0,
      )
    }
  }

  const buildPrintPayload = (): JournalEntryPayload => {
    const bu = businessUnitsData.find((b) => String(b.id) === String(businessUnitId))
    return {
      id: initial?.id,
      date,
      reference,
      voucher_type_id: 2,
      entry_type: 'Journal Entry',
      businessUnitId,
      businessUnitName: bu?.name ?? initial?.businessUnitName ?? '',
      branchId: branchId || undefined,
      lines,
      description,
      createdAt: initial?.createdAt,
    }
  }

  const handleDownloadPdf = () => {
    const element = document.querySelector('.journal-entry-print-container') as HTMLElement
    if (!element) return
    const opt = {
      margin: 10,
      filename: `journal-entry-${reference || 'draft'}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const },
    }
    html2pdf().set(opt).from(element).save()
  }

  const handleBrowserPrint = () => {
    const element = document.querySelector('.journal-entry-print-container') as HTMLElement
    if (!element) return
    const printWindow = window.open('', '_blank', 'width=900,height=700')
    if (!printWindow) return
    printWindow.document.write(`
      <!DOCTYPE html><html><head><title>Journal Entry</title>
      <style>body{font-family:Arial,sans-serif;margin:24px;} table{width:100%;border-collapse:collapse;} th,td{border:1px solid #ccc;padding:8px;font-size:12px;} th{background:#f5f5f5;}</style>
      </head><body>${element.outerHTML}</body></html>`)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }

  const validateLineAccounts = (): boolean => {
    const hasMissingAccount = lines.some((line) => {
      const { debit, credit } = getLineTxnAmounts(line)
      return ((Number(debit) || 0) !== 0 || (Number(credit) || 0) !== 0) && !String(line.accountId ?? '').trim()
    })

    if (!hasMissingAccount) return true

    onShowError?.(
      getResource(
        'validationAccountRequiredForAmount',
        'Select an account for every journal line with a debit or credit amount.',
      ),
    )
    return false
  }

  /**
   * filteredAccounts - filter accounts by selected business unit
   * ✅ ONLY include leaf accounts (not group/header accounts)
   */
  const filteredAccounts = useMemo(() => {
    if (!businessUnitId) return []
    return accounts.filter((a: any) => 
      a.businessUnitId === businessUnitId && !a.isGroup
    )
  }, [accounts, businessUnitId])

  /**
   * getFilteredAccountsBySearch - filter accounts by business unit and search term
   * Searches in account code and name
   */
  const getFilteredAccountsBySearch = (lineId: string): typeof accounts => {
    const searchTerm = accountSearchTerms[lineId] || ''
    const searchLower = searchTerm.toLowerCase().trim()
    
    return filteredAccounts.filter((a: any) => {
      if (!searchLower) return true
      return (
        a.code?.toLowerCase().includes(searchLower) ||
        a.name?.toLowerCase().includes(searchLower)
      )
    })
  }

  /**
   * addLine - append a new empty line to the entry
   */
  function addLine() {
    setLines((s) => [...s, { id: `${Date.now()}_${s.length + 1}`, debit: 0, credit: 0, narration: '' }])
  }

  /**
   * removeLine - remove a line by id
   * @param id - line id to remove
   */
  function removeLine(id: string) {
    setLines((s) => s.filter((l) => l.id !== id))
  }

  /**
   * updateLine - update a line partially by id
   * @param id - line id
   * @param patch - partial properties to merge
   */
  function updateLine(id: string, patch: Partial<JournalLine>) {
    setLines((s) => s.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }

  /**
   * handleSave - validate and send payload to parent
   */
  function handleSave() {
    console.log('LINES BEFORE SAVE', lines)
    if (!validateLineAccounts()) return
    // if (totals.debit !== totals.credit) {
    //   const msg = getResource('validationEntryNotBalanced', 'Entry not balanced. Total Debit must equal Total Credit.')
    //   onShowError?.(msg)
    //   return
    // }
    if (totals.debit !== totals.credit) {
      const msg = getResource('validationEntryNotBalanced', 'Entry not balanced. Total Debit must equal Total Credit.')
      onShowAlert ? onShowAlert(msg) : onShowError?.(msg)
      return
    }
    if (!lines.length) {
      const msg = getResource('validationAddAtLeastOneLine', 'Add at least one line.')
      onShowError?.(msg)
      return
    }
    if (!businessUnitId) {
      const msg = getResource('validationPleaseSelectBusinessUnit', 'Please select a business unit.')
      onShowError?.(msg)
      return
    }

    const costCenterValidationError = validateCostCenterAllocations()
    if (costCenterValidationError) {
      onShowError?.(costCenterValidationError)
      return
    }

    // Get full business unit data with org_id (like OpeningBalancePage does)
    const selectedBU = businessUnitsData.find((bu) => String(bu.id) === String(businessUnitId))
    if (!selectedBU) {
      const msg = getResource('validationBusinessUnitNotFound', 'Selected business unit not found')
      onShowError?.(msg)
      return
    }

    const bu = businessUnitsData.find((b) => String(b.id) === String(businessUnitId))
    const payload: JournalEntryPayload = {
      id: initial?.id ?? `je_${Date.now()}`,
      date,
      reference,
      voucher_type_id: 2,  // ✅ Default: Journal Entry type
      entry_type: 'Journal Entry',  // ✅ Default: Journal Entry
      businessUnitId,
      businessUnitName: bu?.name ?? '',
      branchId: branchId || undefined,  // ✅ Include selected branch
      lines: lines.map(line => ({
        ...line,
        // Include cost center ID in lines (unlike OpeningBalancePage which uses different payload structure)
        costCenterId: line.costCenterId
      })),
      description,
      createdAt: initial?.createdAt ?? new Date().toISOString(),
      // Store org_id for backend validation (will be used by JournalEntryPage.buildApiPayload)
      orgId: selectedBU.org_id
    }
    onSave(payload)
  }

  /**
   * handlePost - validate and send payload for posting
   */
  function handlePost() {
    if (!validateLineAccounts()) return
    if (totals.debit !== totals.credit) {
      const msg = getResource('validationEntryNotBalanced', 'Entry not balanced. Total Debit must equal Total Credit.')
      // onShowError?.(msg)
      onShowAlert ? onShowAlert(msg) : onShowError?.(msg)
      return
    }
    if (!lines.length) {
      const msg = getResource('validationAddAtLeastOneLine', 'Add at least one line.')
      onShowError?.(msg)
      return
    }
    if (!businessUnitId) {
      const msg = getResource('validationPleaseSelectBusinessUnit', 'Please select a business unit.')
      onShowError?.(msg)
      return
    }

    const costCenterValidationError = validateCostCenterAllocations()
    if (costCenterValidationError) {
      onShowError?.(costCenterValidationError)
      return
    }

    // Get full business unit data with org_id (like OpeningBalancePage does)
    const selectedBU = businessUnitsData.find((bu) => String(bu.id) === String(businessUnitId))
    if (!selectedBU) {

      const msg = getResource('validationBusinessUnitNotFound', 'Selected business unit not found')
      onShowError?.(msg)
      return
    }

    const bu = businessUnitsData.find((b) => String(b.id) === String(businessUnitId))
    const payload: JournalEntryPayload = {
      id: initial?.id ?? `je_${Date.now()}`,
      date,
      reference,
      voucher_type_id: 2,  // ✅ Default: Journal Entry type
      entry_type: 'Journal Entry',  // ✅ Default: Journal Entry
      businessUnitId,
      businessUnitName: bu?.name ?? '',
      branchId: branchId || undefined,  // ✅ Include selected branch
      lines: lines.map(line => ({
        ...line,
        costCenterId: line.costCenterId
      })),
      description,
      createdAt: initial?.createdAt ?? new Date().toISOString(),
      orgId: selectedBU.org_id
    }
    onPost?.(payload)
  }

  /**
   * handleWorkflowPost - Post a journal entry in workflow mode (approver only)
   * This is called when approver clicks Post button after approving
   */
  async function handleWorkflowPost() {
    if (!validateLineAccounts()) return
    if (!initial?.id) {
      setPostError(getResource('errorNoEntryIdPost', 'No entry ID to post.'))
      return
    }

    setIsPosting(true)
    setPostError(null)
    
    try {
      console.log('[JournalEntryForm] Posting entry in workflow mode:', initial.id)
      await postJournalEntry(String(initial.id))
      console.log('[JournalEntryForm] Entry posted successfully')
      
      // Show success message via parent callback
      onShowError?.(getResource('successEntryPosted', 'Journal entry posted successfully.'))
      
      // Close form and trigger parent refresh after a short delay
      setTimeout(() => {
        onClose?.()
        onSuccess?.()
      }, 800)
    } catch (err) {
      const msg = err instanceof Error ? err.message : getResource('errorPostingFailed', 'Failed to post entry.')
      setPostError(msg)
      onShowError?.(msg)
      console.error('[JournalEntryForm] Post error:', err)
    } finally {
      setIsPosting(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={getResource('modalTitleNew', 'New Journal Entry')} className="aq-surface relative flex h-[calc(100vh-2rem)] max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)] font-[var(--aq-font-sans)] text-[var(--aq-color-text)] [&_label]:!text-[var(--aq-color-muted)] [&_input]:!font-[var(--aq-font-sans)] [&_input]:!text-[13px] [&_select]:!font-[var(--aq-font-sans)] [&_select]:!text-[13px] [&_select>option]:!font-[var(--aq-font-sans)] [&_select>option]:!text-[13px] [&_textarea]:!font-[var(--aq-font-sans)] [&_textarea]:!text-[13px]">
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--aq-color-border)] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <div className="aq-heading !m-0 !text-[18px] !leading-[27px]">
              {isReadOnly
                ? getResource('modalTitleView', 'View Journal Entry')
                : (initial?.id ? getResource('modalTitleEdit', 'Edit Journal Entry') : getResource('modalTitleNew', 'New Journal Entry'))}
            </div>
            <div className="aq-muted mt-1 text-xs">
              {isReadOnly ? getResource('messageViewMode', 'View mode - cannot edit') : getResource('messageBalancedEntriesOnly', 'Balanced entries only')}
            </div>
          </div>
          {status === 'Posted' && (
            <span className="inline-flex shrink-0 rounded-[var(--aq-radius-control)] bg-[var(--aq-color-success-soft)] px-2 py-1 text-xs text-[var(--aq-color-success)]">
              {getResource('statusPosted', 'Posted')}
            </span>
          )}
        </div>
        <button type="button" onClick={onClose} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label={getResource('buttonClose', 'Close')}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="aq-muted !text-xs !font-normal !leading-[18px]">{getResource('formLabelDate', 'Date')}</label>
            <DateInput className={JOURNAL_FIELD_CLASS} value={date} onChange={(e) => setDate(e.target.value)} disabled={isReadOnly} />
          </div>
          <div>
            <label className="aq-muted !text-xs !font-normal !leading-[18px]">{getResource('formLabelReference', 'Reference')}</label>
            <input
              className={JOURNAL_READONLY_CLASS + ' !bg-[var(--aq-color-disabled-bg)] !text-[var(--aq-color-disabled-text)]'}
              placeholder={getResource('placeholderReference', 'Ref / Document')}
              value={initial?.id ? reference : ''}
              disabled={true}
              title={getResource('tooltipAutoGenerated', 'Auto-generated from Document Sequencing')}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="aq-muted !text-xs !font-normal !leading-[18px]">{getResource('formLabelBusinessUnit', 'Business Unit')}</label>
            <select
              value={businessUnitId ?? ''}
              onChange={(e) => {
                setBusinessUnitId(e.target.value || undefined)
                setBranchId('')
              }}
              className={JOURNAL_SELECT_CLASS + ' disabled:!cursor-not-allowed'}
              disabled={loadingBusinessUnits || isReadOnly}
            >
              <option value="">{getResource('placeholderBusinessUnit', '-- Select BU --')}</option>
              {businessUnitsData.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} 
                  {/* ({b.code ?? ''}) */}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="aq-muted !text-xs !font-normal !leading-[18px]">{getResource('formLabelBranch', 'Branch')}</label>
            <select
              value={branchId ?? ''}
              onChange={(e) => setBranchId(e.target.value || '')}
              className={JOURNAL_SELECT_CLASS + ' disabled:!cursor-not-allowed'}
              disabled={!businessUnitId || loadingBranches || isReadOnly}
            >
              <option value="">{getResource('placeholderBranch', '-- Select Branch --')}</option>
              {branchesForBu.map((br) => (
                <option key={br.id} value={String(br.id)}>
                  {br.name} 
                  {/* ({br.code ?? ''}) */}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="aq-muted !text-xs !font-normal !leading-[18px]">{getResource('formLabelDescription', 'Description')}</label>
          <input className={JOURNAL_FIELD_CLASS} placeholder={getResource('placeholderDescription', 'Entry description')} value={description} onChange={(e) => setDescription(e.target.value)} disabled={isReadOnly} />
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={addLine} className={SI_ADD_LINE_BTN} disabled={isReadOnly}>
            <Plus className="w-4 h-4" /> {getResource('buttonAddLine', 'Add Line')}
          </button>
        </div>

        <div className="border rounded">
          <div className={'grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1 px-3 py-2 ' + SI_FORM_TH}>
            <div className="col-span-3">{getResource('tableColumnAccount', 'Account')}</div>
            <div className="col-span-2">{getResource('tableColumnCustomerSupplier', 'Customer / Supplier')}</div>
            <div className="col-span-2">{getResource('tableColumnCostCenter', 'Cost Center')}</div>
            <div className="col-span-2">{getResource('tableColumnNarration', 'Narration')}</div>
            <div className="col-span-2 text-right">{getResource('tableColumnDebit', 'Debit')}</div>
            <div className="col-span-2 text-right">{getResource('tableColumnCredit', 'Credit')}</div>
            <div className="col-span-1 text-center">{getResource('tableColumnAction', 'Action')}</div>
          </div>

          <div>
            {lines.map((l) => (
              <div key={l.id} className="grid grid-cols-[repeat(14,minmax(0,1fr))] items-start gap-1 px-3 py-2 border-t">
              <div className="col-span-3 relative account-dropdown-container">
                {/* <div className="flex items-center gap-1"> */}
                  <input
                    type="text"
                    placeholder={getResource('placeholderSearchAccount', 'Search account...')}
                    value={accountSearchTerms[l.id] || ''}
                    onChange={(e) => {
                      setAccountSearchTerms((prev) => ({
                        ...prev,
                        [l.id]: e.target.value
                      }))

                       setHighlightedAccountIndex((prev) => ({
                        ...prev,
                        [l.id]: 0
                      }))

                      setOpenAccountDropdown(l.id)
                    }}
                    onFocus={() => {setOpenAccountDropdown(l.id)
                      setHighlightedAccountIndex((prev) => ({
                        ...prev,
                        [l.id]: 0
                      }))
                    }}
                    onKeyDown={(e) => {
                    const filtered = getFilteredAccountsBySearch(l.id)
                    const currentIndex = highlightedAccountIndex[l.id] ?? 0
                
                    switch (e.key) {
                      case 'ArrowDown':
                        e.preventDefault()
                        setHighlightedAccountIndex((prev) => ({
                          ...prev,
                          [l.id]: Math.min(currentIndex + 1, filtered.length - 1)
                        }))
                        break
                
                      case 'ArrowUp':
                        e.preventDefault()
                        setHighlightedAccountIndex((prev) => ({
                          ...prev,
                          [l.id]: Math.max(currentIndex - 1, 0)
                        }))
                        break
                
                      case 'Enter':
                        e.preventDefault()
                
                        const selected = filtered[currentIndex]
                
                        if (selected) {
                          updateLine(l.id, {
                            accountId: selected.id,
                            accountName: selected.name,
                            costCenterId: undefined,
                            costCenterAllocations: []
                          })
                
                          setAccountSearchTerms((prev) => ({
                            ...prev,
                            [l.id]: `${selected.code} — ${selected.name}`
                          }))
                
                          setOpenAccountDropdown(null)
                
                          if (costCenterColumnEnabled) {
                            void syncCostCentersForLine(l.id, selected.id)
                          }
                        }
                        break
                
                      case 'Escape':
                        setOpenAccountDropdown(null)
                        break
                    }
                  }}
                    // className={SI_CELL_INPUT}
                    className={`${SI_CELL_INPUT} h-8 pr-8`}
                    disabled={isReadOnly}
                  />
                  {/* {l.accountId && (
                    <button
                      type="button"
                      onClick={() => {
                        updateLine(l.id, {
                          accountId: undefined,
                          accountName: ''
                        })
                        setAccountSearchTerms((prev) => ({
                          ...prev,
                          [l.id]: ''
                        }))
                      }}
                      className="px-2 py-2 text-slate-500 hover:text-slate-700 text-sm"
                      title="Clear selection"
                      disabled={status === 'Posted'}
                    >
                      ✕
                    </button>
                  )} */}

                  {l.accountId && (
  <button
    type="button"
    onClick={() => {
      updateLine(l.id, {
        accountId: undefined,
        accountName: ''
      })

      setAccountSearchTerms((prev) => ({
        ...prev,
        [l.id]: ''
      }))
    }}
    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
    title="Clear selection"
    disabled={isReadOnly}
  >
    ✕
  </button>
)}
                {/* </div> */}
                
                {/* Dropdown List */}
                {openAccountDropdown === l.id && !isReadOnly && (
                  <div className="absolute top-full left-0 right-0 mt-1 border rounded bg-white shadow-lg z-50 max-h-64 overflow-y-auto">
                    {getFilteredAccountsBySearch(l.id).length > 0 ? (
                      getFilteredAccountsBySearch(l.id).map((a: any, index: number) => (
                        <div
                          key={a.id}
                          ref={(el) => {accountItemRefs.current[`${l.id}-${index}`] = el  }}
                          onClick={() => {
                            updateLine(l.id, {
                              accountId: a.id,
                              accountName: a.name,
                              costCenterId: undefined,
                              costCenterAllocations: [],
                            })
                            setAccountSearchTerms((prev) => ({
                              ...prev,
                              [l.id]: `${a.code} — ${a.name}`
                            }))
                            setOpenAccountDropdown(null)
                            if (costCenterColumnEnabled) {
                              void syncCostCentersForLine(l.id, a.id)
                            }
                          }}
                          // className={`px-3 py-2 hover:bg-sky-100 cursor-pointer text-sm border-b last:border-b-0 ${
                          //   l.accountId === a.id ? 'bg-sky-50' : ''
                          // }`}
                          className={`px-3 py-2 cursor-pointer text-sm border-b last:border-b-0 ${
                            highlightedAccountIndex[l.id] === index
                              ? 'bg-sky-200'
                              : 'hover:bg-sky-100'
                          }`}
                        >
                          <div className="font-medium text-slate-700">{a.code}</div>
                          <div className="text-xs text-slate-500">{a.name}</div>
                        </div>
                      ))
                    ) : (
                      <div className="px-3 py-3 text-sm text-slate-500 text-center">
                        {getResource('messageNoAccountsFound', 'No accounts found')}
                      </div>
                    )}
                  </div>
                )}
              </div>

                <div className="col-span-2">
                  <input
                    type="text"
                    readOnly
                    title={l.accountId ? partyByAccount[l.accountId] ?? '' : ''}
                    value={l.accountId ? partyByAccount[l.accountId] ?? '' : ''}
                    placeholder="—"
                    className="h-8 w-full px-2 border rounded text-sm bg-slate-50 text-slate-700 cursor-default truncate"
                  />
                </div>

                <div className="col-span-2">
                  <div className="relative w-full min-w-0">
                    {!costCenterColumnEnabled ? (
                      <select
                        disabled
                        value={l.costCenterId ? String(l.costCenterId) : ''}
                        className="h-8 w-full min-w-0 px-2 border rounded text-sm bg-slate-100 text-slate-500 cursor-not-allowed truncate"
                        title={getResource(
                          'costCenterAdvancedPlanOnly',
                          'Cost center is available for Advanced plan and Administrator users only',
                        )}
                      >
                        <option value="">
                          {l.costCenterId
                            ? getCostCenterLabel(l)
                            : getResource('placeholderCostCenter', '-- Select CC --')}
                        </option>
                        {l.costCenterId ? (
                          <option value={String(l.costCenterId)}>{getCostCenterLabel(l)}</option>
                        ) : null}
                      </select>
                    ) : l.costCenterId ? (
                      <div className="relative h-8 w-full min-w-0">
                        <input
                          type="text"
                          readOnly
                          value={getCostCenterLabel(l)}
                          onClick={() => tryOpenCostCenterModal(l.id)}
                          className={`absolute inset-0 w-full min-w-0 px-2 border rounded text-sm truncate bg-slate-50 text-slate-700 cursor-pointer hover:bg-white ${
                            isReadOnly ? 'pr-2' : 'pr-7'
                          }`}
                          disabled={!l.accountId}
                          title={
                            isReadOnly
                              ? 'Click to view amounts by level'
                              : lineHasTransactionAmount(l)
                                ? 'Click to enter amounts by level'
                                : 'Enter debit or credit amount first'
                          }
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              updateLine(l.id, {
                                costCenterId: undefined,
                                costCenterAllocations: [],
                              })
                            }
                            className="absolute right-1 top-1/2 z-10 -translate-y-1/2 px-1 text-xs text-slate-500 hover:text-slate-700"
                            title={getResource('placeholderCostCenter', 'Change cost center')}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ) : (
                      <select
                        value=""
                        onChange={(e) => {
                          const ccId = e.target.value || undefined
                          updateLine(l.id, {
                            costCenterId: ccId,
                            costCenterAllocations: [],
                          })
                        }}
                        className="h-8 w-full min-w-0 px-2 border rounded text-sm disabled:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-500"
                        disabled={isReadOnly || !l.accountId}
                        title={getResource('placeholderCostCenter', '-- Select CC --')}
                      >
                        <option value="">
                          {!l.accountId
                            ? getResource('placeholderSelectAccountFirst', 'Select account first')
                            : getLineCostCenters(l).length === 0
                              ? getResource('placeholderNoCostCenter', 'No cost center for this account')
                              : getResource('placeholderCostCenter', '-- Select CC --')}
                        </option>
                        {getLineCostCenters(l).map((cc: CostCenterPayload) => (
                          <option key={cc.id || cc.code} value={cc.id || cc.code || ''}>
                            {cc.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {costCenterColumnEnabled && l.costCenterId && (l.costCenterAllocations?.length ?? 0) > 0 && (
                      <p
                        className="pointer-events-none absolute left-0 top-full mt-0.5 truncate text-[11px] leading-4 text-slate-500"
                        title={getCostCenterLabel(l)}
                      >
                        {l.costCenterAllocations!.length} level amount(s) entered
                      </p>
                    )}
                  </div>
                </div>

                <div className="col-span-2">
                  <input className="h-8 w-full px-2 border rounded text-sm" placeholder={getResource('placeholderNarration', 'Narration')} value={l.narration ?? ''} onChange={(e) => updateLine(l.id, { narration: e.target.value })} disabled={isReadOnly} />
                </div>

                <div className="col-span-2 px-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={getAmountDisplayValue(l.id, 'debit', l.debit)}
                    onFocus={() => startAmountEdit(l.id, 'debit', l.debit)}
                    onChange={(e) => setAmountDraft(e.target.value)}
                    onBlur={() => {
                      if (editingAmount?.lineId === l.id && editingAmount.field === 'debit') {
                        commitAmountEdit(l.id, 'debit')
                      }
                    }}
                    className="h-8 w-full px-2 border rounded text-sm text-right font-mono"
                    disabled={isReadOnly}
                    placeholder="0"
                  />
                </div>

                {/* <div className="col-span-1 flex items-center justify-end gap-2 px-1"> */}
                <div className="col-span-2 px-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={getAmountDisplayValue(l.id, 'credit', l.credit)}
                    onFocus={() => startAmountEdit(l.id, 'credit', l.credit)}
                    onChange={(e) => setAmountDraft(e.target.value)}
                    onBlur={() => {
                      if (editingAmount?.lineId === l.id && editingAmount.field === 'credit') {
                        commitAmountEdit(l.id, 'credit')
                      }
                    }}
                    className="h-8 w-full px-2 border rounded text-sm text-right font-mono"
                    disabled={isReadOnly}
                    placeholder="0"
                  />
                  {/* {status !== 'Posted' ? (
                  <button title="Remove line" onClick={() => removeLine(l.id)} className="p-1 rounded hover:bg-slate-100" disabled={status === 'Posted'}>
                    <Trash2 className="w-4 h-4 text-rose-500" />
                  </button>
                                    ) : (
                    <div className="w-6" />
                  )} */}
                </div>

                <div className="col-span-1 flex justify-center px-0">                  
                  {!isReadOnly && (
                  <button title="Remove line" onClick={() => removeLine(l.id)} className="p-0.5 rounded hover:bg-slate-100" disabled={isReadOnly}>
                    <Trash2 className="w-4 h-4 text-rose-500" />
                  </button>
                  )}
                </div>

              </div>
            ))}
          </div>

          <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] items-center gap-1 px-3 py-2 bg-white">
            <div className="col-span-9 text-sm text-slate-600">{getResource('labelTotals', 'Totals')}</div>
            <div className="col-span-2 text-right text-sm">
              {getResource('labelDebit', 'Debit:')} <span className="font-medium font-mono">{formatLocalizedAmount(displayTotals.debit, amountFormatSettings)}</span>
            </div>
            <div className="col-span-2 text-right text-sm">
              {getResource('labelCredit', 'Credit:')} <span className="font-medium font-mono">{formatLocalizedAmount(displayTotals.credit, amountFormatSettings)}</span>
            </div>
            <div className={`col-span-1 min-w-0 text-center text-sm font-medium whitespace-nowrap ${difference === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {/* {getResource('labelDifference', 'Diff:')}  */}
              <span className="font-medium font-mono">{formatLocalizedAmount(difference, amountFormatSettings)}</span>
            </div>
          </div>
        </div>

        {showRejectionReason && (
        <div className="px-4 pb-4">
          <label className="aq-muted !text-xs !font-normal !leading-[18px]" htmlFor="journal-entry-rejection-reason">
            Reason *
          </label>
          <textarea
            id="journal-entry-rejection-reason"
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            disabled={workflowReadOnly}
            readOnly={workflowReadOnly}
            rows={2}
            className="aq-input mt-1 min-h-[4rem] w-full resize-y !px-[10px] !py-2 !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] disabled:!cursor-not-allowed"
          />
        </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-5 py-4">
        <button type="button" onClick={onClose} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs !font-medium !leading-[18px]">
          {isReadOnly ? getResource('buttonClose', 'Close') : getResource('buttonCancel', 'Cancel')}
        </button>
        {/* ✅ Show Print button only for Posted entries or non-workflow users */}
        {(status === 'Posted' || (workflowAction === null && initial?.id)) && (
          <button type="button" onClick={() => setShowPrintPreview(true)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
            <Printer className="w-4 h-4" />
            {getResource('buttonPrint', 'Print')}
          </button>
        )}
        {isReadOnly ? (
          status === 'Posted' ? (
            <span className="px-2 py-1 bg-emerald-100 text-emerald-800 rounded text-xs font-medium">
              {getResource('statusPosted', '✓ Posted')}
            </span>
          ) : null
        ) : (
          <>
            {/* ✅ Approver (workflow 'post'): Show 4 workflow buttons only */}
            {workflowAction === 'post' && workflowReady && initial?.id && onApproverAction && (
              <>
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={approverCanPost}
                  className="px-3 py-2 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm border border-rose-200 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-rose-50"
                  title={approverCanPost ? 'Entry already approved - cannot reject' : 'Reject this entry'}
                >
                  {getResource('buttonReject', 'Reject')}
                </button>
                <button
                  type="button"
                  onClick={() => onApproverAction('Approve')}
                  disabled={approverCanPost}
                  className="px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-emerald-600"
                  title={approverCanPost ? 'Entry already approved' : 'Approve this entry'}
                >
                  {getResource('buttonApproved', 'Approved')}
                </button>
                <button
                  type="button"
                  onClick={handleSendBack}
                  disabled={approverCanPost}
                  className="px-3 py-2 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 text-sm border border-amber-200 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-amber-50"
                  title={approverCanPost ? 'Entry already approved - cannot send back' : 'Send back for revision'}
                >
                  {getResource('buttonSendBack', 'Send Back')}
                </button>
                <button
                  type="button"
                  onClick={handleWorkflowPost}
                  disabled={!approverCanPost || isPosting}
                  className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px] disabled:opacity-50 disabled:cursor-not-allowed"
                  title={
                    !approverCanPost
                      ? getResource('workflowApproveBeforePost', 'Please click Approved before posting.')
                      : getResource('buttonPostTitle', 'Post to Journal')
                  }
                >
                  <Save size={16} />
                  <span>{isPosting ? getResource('buttonPosting', 'Posting...') : getResource('buttonPost', 'Post')}</span>
                </button>
              </>
            )}

            {/* ✅ Maker (workflow 'update'): Show Update button only */}
            {workflowAction === 'update' && workflowReady && (
              <button type="button" onClick={handleSave} className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
                <Save size={16} />
                <span>{getResource('buttonUpdateEntry', 'Update Entry')}</span>
              </button>
            )}

            {/* ✅ Non-workflow users: Show Update and Post buttons */}
            {workflowAction === null && workflowReady && (
              <>
                <button type="button" onClick={handleSave} className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
                  <Save size={16} />
                  <span>{initial?.id ? getResource('buttonUpdateEntry', 'Update Entry') : getResource('buttonSave', 'Save Entry')}</span>
                </button>
                {initial?.id && status === 'Draft' && onPost && (
                  <button type="button" onClick={handlePost} className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
                    <Save size={16} />
                    <span>{getResource('buttonPost', 'Post')}</span>
                  </button>
                )}
              </>
            )}
          </>
        )}
      </div>

      {costCenterColumnEnabled && amountsModalLineId && (() => {
        const modalLine = lines.find((line) => line.id === amountsModalLineId)
        if (!modalLine?.costCenterId) return null
        return (
          <JournalEntryCostCenterAmountsModal
            key={`${modalLine.id}-${modalLine.costCenterId}`}
            open
            costCenterId={modalLine.costCenterId}
            costCenterLabel={getCostCenterLabel(modalLine)}
            costCenterType={costCenterType}
            debitAmount={
              amountsModalTxn?.lineId === modalLine.id
                ? amountsModalTxn.debit
                : modalLine.debit || 0
            }
            creditAmount={
              amountsModalTxn?.lineId === modalLine.id
                ? amountsModalTxn.credit
                : modalLine.credit || 0
            }
            initialAllocations={modalLine.costCenterAllocations?.map((row) => ({
              hierarchyNodeId: row.hierarchyNodeId,
              amount: row.amount,
            }))}
            readOnly={isReadOnly}
            onClose={closeAmountsModal}
            onSave={handleCostCenterAllocationsSave}
          />
        )
      })()}

      {showPrintPreview && (
        <div className="fixed inset-0 bg-black/75 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-slate-50 border-b p-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">{getResource('printJournalEntryPreview', 'Journal Entry Preview')}</h3>
              <button type="button" onClick={() => setShowPrintPreview(false)} className="text-slate-500 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <JournalEntryPrintPreview
                entry={buildPrintPayload()}
                status={status}
                branchName={branchDisplayName}
                amountSettings={amountFormatSettings}
              />
            </div>
            <div className="bg-slate-50 border-t p-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPrintPreview(false)}
                className="px-4 py-2 border border-slate-300 rounded hover:bg-slate-100 font-medium text-sm"
              >
                {getResource('buttonClose', 'Close')}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium text-sm"
              >
                {getResource('buttonDownloadPDF', 'Download PDF')}
              </button>
              <button
                type="button"
                onClick={handleBrowserPrint}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded font-medium text-sm flex items-center gap-2"
              >
                <Printer className="w-4 h-4" />
                {getResource('printButton', 'Print')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default JournalEntryForm