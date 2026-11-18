/**
 * File: src/components/Finance/PettyCashForm.tsx
 * Purpose: Form component to create/edit Petty Cash entries and generate a balanced Journal Entry.
 */

import DateInput from '@/components/common/DateInput'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, X, Check, AlertCircle, RotateCcw, Printer } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { useBranchesStore } from '../../stores/branchesStore'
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
import { useLocalizationStore } from '../../stores/localizationStore'
import { canEditCostCenterFeatures } from '../../utils/workflowPlan'
import { procurementApi, type Supplier } from '../../services/procurementApi'
import BranchesApi, { type BranchData } from '../../services/branchesApi'
import { loadBusinessUnitsForUser, loadBranchesForUser } from '../../services/userScopedUnitsLoader'
import PettyCashPreviewModal, { PettyLine } from './PettyCashPreviewModal'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
} from '../ui/alert-dialog'
import {
  savePettyCashEntry,
  updatePettyCashEntry,
  deletePettyCashEntry,
  getPettyCashEntryById,
  postPettyCashEntry,
  type PettyCashEntryPayload,
  type PettyCashLinePayload,
} from '../../services/pettyCashApi'
import html2pdf from 'html2pdf.js'
import { formatLocalizedAmount } from '../../utils/amountFormat'
import PettyCashPrintPreview, { type PettyCashPrintPayload } from './PettyCashPrintPreview'
import { buildBudgetExceededWarningMessage, checkJournalEntryBudgetLimits } from '../../services/budgetsApi'
import { useFiscalYear } from '@/context/FiscalYearContext'

/** Petty Cash Entry menu_id (see 15_PETTY_CASH_RESOURCES_1104.sql). */
const PETTY_CASH_MENU_ID = 1104
const PETTY_CASH_LABEL_CLASS = 'aq-muted !text-xs !font-normal !leading-[18px]'
const PETTY_CASH_FIELD_CLASS = 'aq-input mt-1 !h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)] hover:!border-[var(--aq-color-primary)]'
const PETTY_CASH_SELECT_CLASS = `${PETTY_CASH_FIELD_CLASS} [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]`
const PETTY_CASH_READONLY_CLASS = `${PETTY_CASH_FIELD_CLASS} disabled:!cursor-not-allowed`
const PETTY_CASH_TEXTAREA_CLASS = 'aq-input mt-1 min-h-[64px] w-full resize-y !px-[10px] !py-2 !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)] hover:!border-[var(--aq-color-primary)]'
const PETTY_CASH_CELL_CLASS = 'aq-input h-8 !min-h-0 w-full !px-2 !py-1 !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px] placeholder:!text-[var(--aq-color-muted)]'
const PETTY_CASH_CELL_SELECT_CLASS = `${PETTY_CASH_CELL_CLASS} [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]`

/**
 * PettyLineForm - internal representation of an expense line in the form.
 */
interface PettyLineForm {
  id: string
  accountId?: string
  accountName?: string
  accountCode?: string
  costCenterId?: string
  costCenterName?: string
  costCenterAllocations?: Array<{
    hierarchyNodeId: string
    amount: number
    name?: string
  }>
  supplierId?: string
  supplierName?: string
  debit: number
  credit: number
  narration?: string
}

/**
 * Helper to load existing journal entries (reused pattern).
 * @returns array of entries
 */
function loadJournalEntries() {
  try {
    const raw = window.localStorage.getItem('journal_entries_v1')
    if (!raw) return []
    return JSON.parse(raw)
  } catch {
    return []
  }
}

/**
 * Helper to persist journal entries.
 * @param items - entries array
 */
function saveJournalEntries(items: any[]) {
  try {
    window.localStorage.setItem('journal_entries_v1', JSON.stringify(items))
  } catch {}
}

type BranchOption = { id: string; name: string; code?: string }

/** Ensure saved branch appears in dropdown even when scoped loader omits it. */
function mergeSavedBranchOption(
  options: BranchOption[],
  savedBranchId: string,
  allBranches: Array<{ id?: string; name?: string; code?: string }>,
): BranchOption[] {
  if (!savedBranchId) return options
  if (options.some((br) => String(br.id) === savedBranchId)) return options
  const fallback = allBranches.find((br) => String(br.id) === savedBranchId)
  if (!fallback?.id) return options
  return [
    ...options,
    { id: String(fallback.id), name: fallback.name || 'Branch', code: fallback.code },
  ]
}

interface PettyCashFormProps {
  onClose?: () => void
  onSuccess?: (savedEntryId?: string) => void
  onSaveComplete?: (result: { successMessage: string; budgetWarningMessage: string | null }) => void
  financialYearId?: string
  editingId?: string
  resources?: Record<string, string>
  getResource?: (key: string, fallback: string) => string
  workflowAction?: 'update' | 'post' | null  // ✅ Workflow role: 'update' (maker), 'post' (approver), null (no workflow)
  workflowReadOnly?: boolean
  workflowStatus?: string | null
  workflowReason?: string | null
  workflowReady?: boolean  // ✅ Whether workflow determination is complete
  approverCanPost?: boolean  // ✅ Whether approver can post (workflow approved)
  onApproverAction?: (action: 'Approve' | 'Reject' | 'Send Back', reason?: string) => void | Promise<void>
}

/**
 * PettyCashForm - form component for petty cash flows.
 * Supports Maker/Approver workflow where maker updates and approver posts.
 */
const PettyCashForm: React.FC<PettyCashFormProps> = ({ onClose, onSuccess, onSaveComplete, financialYearId: financialYearIdProp, editingId, resources = {}, getResource, workflowAction = null, workflowReadOnly = false, workflowStatus = null, workflowReason = '', workflowReady = true, approverCanPost = false, onApproverAction }) => {
  const { organization, user } = useAuth()
  const { selectedFiscalYearId, fiscalYears } = useFiscalYear()
  const costCenterColumnEnabled = useMemo(
    () => canEditCostCenterFeatures(user),
    [user?.id, user?.plan_type, user?.role_name, user?.trial_end_date],
  )
  const decimalPlaces = useLocalizationStore((s) => s.decimalPlaces)
  const scopeType = user?.scope_type || 'organization'
  const { accounts, fetchAccounts } = useChartOfAccountsStore()
  const businessUnits = useBusinessUnitsStore((s) => s.businessUnits) || []
  const branches = useBranchesStore((s) => s.branches) || []
  const [scopedBusinessUnitIds, setScopedBusinessUnitIds] = useState<string[]>([])
  const [scopedBranchIds, setScopedBranchIds] = useState<string[]>([])
  const [branchesForBu, setBranchesForBu] = useState<Array<{ id: string; name: string; code?: string }>>([])
  const pendingEditBranchIdRef = useRef<string | undefined>(undefined)
  const pendingEditBusinessUnitIdRef = useRef<string | undefined>(undefined)

  // Helper function for resource lookup (if not passed from parent)
  const lookupResource = (key: string, fallback: string): string => {
    if (getResource) {
      return getResource(key, fallback)
    }
    return resources[key] ?? fallback
  }

  const decimalSeparator = useLocalizationStore((s) => s.decimalSeparator)
  const thousandSeparator = useLocalizationStore((s) => s.thousandSeparator)
  const locInitialized = useLocalizationStore((s) => s.initialized)
  const initializeLocalization = useLocalizationStore((s) => s.initialize)

  const amountFormatSettings = useMemo(
    () => ({ decimalPlaces, decimalSeparator, thousandSeparator }),
    [decimalPlaces, decimalSeparator, thousandSeparator],
  )

  useEffect(() => {
    if (!locInitialized) {
      initializeLocalization().catch(() => undefined)
    }
  }, [locInitialized, initializeLocalization])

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
  const [businessUnitsData, setBusinessUnitsData] = useState<any[]>([])

  // Supplier state
  const [suppliers, setSuppliers] = useState<Supplier[]>([])

  // Fetch data from API on component mount (same as OpeningBalancePage)
  const fetchBusinessUnits = useBusinessUnitsStore((s) => s.fetchAll)
  const loadBranches = useBranchesStore((s) => s.loadFromServer)

  // Edit state
  const [entryId, setEntryId] = useState<string | undefined>(editingId)
  const [isLoading, setIsLoading] = useState(false)

  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10))
  const [reference, setReference] = useState<string>('')
  const [businessUnitId, setBusinessUnitId] = useState<string | undefined>(businessUnits?.[0]?.id)
  const [branchId, setBranchId] = useState<string | undefined>(undefined)
  const [status, setStatus] = useState<'Draft' | 'Submitted' | 'Rejected' | 'Posted'>('Draft')
  const [originalStatus, setOriginalStatus] = useState<'Draft' | 'Submitted' | 'Rejected' | 'Posted'>('Draft')
  const normalizedWorkflowStatus = String(workflowStatus || '').trim().toLowerCase()
  const effectiveStatus =
    normalizedWorkflowStatus === 'rejected' || normalizedWorkflowStatus === 'reject'
      ? 'Rejected'
      : originalStatus
  const isReadOnly = originalStatus === 'Posted' || workflowReadOnly
  const [workflowReasonInput, setWorkflowReasonInput] = useState(workflowReason || '')
  const showWorkflowReason = workflowAction === 'post' || workflowReadOnly || Boolean(workflowReason)

  useEffect(() => {
    setWorkflowReasonInput(workflowReason || '')
  }, [workflowReason])

  const handleReject = () => {
    const reason = workflowReasonInput.trim()
    if (!reason) {
      setErrorAlert({
        isOpen: true,
        message: lookupResource('validationRejectionReasonRequired', 'Rejection reason is required.'),
      })
      return
    }
    onApproverAction?.('Reject', reason)
  }

  const handleSendBack = () => {
    const reason = workflowReasonInput.trim()
    if (!reason) {
      setErrorAlert({
        isOpen: true,
        message: lookupResource('validationRejectionReasonRequired', 'Send-back reason is required.'),
      })
      return
    }
    onApproverAction?.('Send Back', reason)
  }
  const [description, setDescription] = useState<string>('')
  const [lines, setLines] = useState<PettyLineForm[]>([
    { id: `p_${Date.now()}_1`, accountId: undefined, accountName: '', accountCode: '', costCenterId: undefined, costCenterName: '', supplierId: undefined, supplierName: '', debit: 0, credit: 0, narration: '' }
  ])

  const [previewOpen, setPreviewOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  // Print preview state
  const [showPrintPreview, setShowPrintPreview] = useState(false)

  // Alert Dialog States
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean }>({ isOpen: false })
  const [validationAlert, setValidationAlert] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [successAlert, setSuccessAlert] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [errorAlert, setErrorAlert] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })

  /**
   * Load existing entry data when editing
   */
  useEffect(() => {
    const loadExistingEntry = async () => {
      if (!editingId) return
      
      try {
        setIsLoading(true)
        console.log('[PettyCashForm] Loading existing entry:', editingId)
        const existingEntry = await getPettyCashEntryById(editingId)
        
        if (!existingEntry) {
          setErrorAlert({ isOpen: true, message: lookupResource('errorFailedLoad', 'Failed to load petty cash entry.') })
          return
        }

        // Set entry ID
        setEntryId(existingEntry.id)
        
        // Set basic fields - transactionDate from backend is already in YYYY-MM-DD format
        setDate(existingEntry.transactionDate || new Date().toISOString().split('T')[0])
        setReference(
          existingEntry.referenceNo ||
            existingEntry.reference_no ||
            (existingEntry as any).reference ||
            (existingEntry as any).reference_no ||
            (existingEntry as any).reference_no ||
            ''
        )
        const loadedBusinessUnitId = String(
          existingEntry.businessUnitId || existingEntry.business_unit_id || businessUnitId || '',
        ).trim()
        const loadedBranchId = String(
          existingEntry.branchId || existingEntry.branch_id || '',
        ).trim()
        pendingEditBusinessUnitIdRef.current = loadedBusinessUnitId || undefined
        pendingEditBranchIdRef.current = loadedBranchId || undefined
        setBusinessUnitId(loadedBusinessUnitId || undefined)
        if (loadedBranchId) {
          setBranchId(loadedBranchId)
        }
        if (loadedBusinessUnitId) {
          try {
            const branchData = await loadBranchesForUser(loadedBusinessUnitId)
            let formatted: BranchOption[] = branchData.map((br: BranchData) => ({
              id: String(br.id || (br as { branch_id?: string }).branch_id || ''),
              name: br.name,
              code: br.code,
            }))
            formatted = mergeSavedBranchOption(
              formatted,
              loadedBranchId,
              useBranchesStore.getState().branches || [],
            )
            if (loadedBranchId && !formatted.some((br) => String(br.id) === loadedBranchId)) {
              const buBranches = await BranchesApi.getBranchesByBusinessUnit(loadedBusinessUnitId)
              const buBranchList = Array.isArray(buBranches) ? buBranches : []
              formatted = mergeSavedBranchOption(formatted, loadedBranchId, buBranchList)
            }
            setBranchesForBu(formatted)
            setScopedBranchIds(formatted.map((br) => String(br.id)))
            if (loadedBranchId) {
              setBranchId(loadedBranchId)
              pendingEditBranchIdRef.current = undefined
            }
          } catch (branchErr) {
            console.error('[PettyCashForm] Failed loading branches for edit entry:', branchErr)
          }
        }
        // Preserve rejected documents so workflow view mode remains identifiable.
        const normalizedStatus = String(existingEntry.status || '').toLowerCase()
        const validStatus = normalizedStatus === 'posted'
          ? 'Posted'
          : normalizedStatus === 'submitted'
            ? 'Submitted'
            : normalizedStatus === 'rejected' || normalizedStatus === 'reject'
              ? 'Rejected'
              : 'Draft'
        setStatus(validStatus)
        setOriginalStatus(validStatus)  // Track the original loaded status
        setDescription(existingEntry.description || '')

        // Convert API lines to form lines
        if (existingEntry.lines && Array.isArray(existingEntry.lines)) {
          const entryBusinessUnitId = String(
            existingEntry.businessUnitId || existingEntry.business_unit_id || '',
          )
          const formattedLines: PettyLineForm[] = existingEntry.lines.map((line: any, idx: number) => {
            const costCenterId = line.costCenterId || line.cost_center_id || undefined
            const savedCc = costCenterId
              ? allCostCenters.find((cc) => String(cc.id) === String(costCenterId))
              : undefined
            return {
              id: line.id || `p_${existingEntry.id}_${idx}`,
              accountId: line.accountId || line.account_id,
              accountName: line.accountName || line.account_name || '',
              accountCode: line.accountCode || line.account_code || '',
              costCenterId,
              costCenterName: savedCc?.name || '',
              costCenterAllocations: Array.isArray(line.cost_center_allocations)
                ? line.cost_center_allocations.map((r: { hierarchy_node_id: string; amount?: number; node_name?: string }) => ({
                    hierarchyNodeId: r.hierarchy_node_id,
                    amount: Number(r.amount) || 0,
                    name: r.node_name,
                  }))
                : Array.isArray(line.costCenterAllocations)
                  ? line.costCenterAllocations.map((r: { hierarchyNodeId: string; amount?: number; name?: string }) => ({
                      hierarchyNodeId: r.hierarchyNodeId,
                      amount: Number(r.amount) || 0,
                      name: r.name,
                    }))
                  : undefined,
              supplierId: line.supplierId || line.supplier_id || undefined,
              supplierName: line.supplierName || line.supplier_name || '',
              debit: line.debit || 0,
              credit: line.credit || 0,
              narration: line.memo || line.narration || '',
            }
          })
          setLines(formattedLines)
          if (entryBusinessUnitId) {
            formattedLines.forEach((line) => {
              if (line.accountId) void syncCostCentersForLine(line.id, line.accountId, entryBusinessUnitId)
            })
          }
        }

        console.log('[PettyCashForm] Existing entry loaded successfully')
      } catch (err) {
        console.error('[PettyCashForm] Error loading existing entry:', err)
        setErrorAlert({ isOpen: true, message: lookupResource('errorFailedLoad', 'Failed to load petty cash entry.') })
      } finally {
        setIsLoading(false)
      }
    }

    loadExistingEntry()
  }, [editingId])

  // Smart search states for accounts dropdown (same as OpeningBalancePage)
  const [searchInputs, setSearchInputs] = useState<Record<number, string>>({})
  const [openDropdowns, setOpenDropdowns] = useState<Record<number, boolean>>({})
  const [selectedAccountIndex, setSelectedAccountIndex] = useState<Record<number, number>>({})

  // Smart search states for cost centers dropdown (same as OpeningBalancePage)
  const [costCenterSearchInputs, setCostCenterSearchInputs] = useState<Record<number, string>>({})
  const [openCostCenterDropdowns, setOpenCostCenterDropdowns] = useState<Record<number, boolean>>({})
  const [selectedCostCenterIndex, setSelectedCostCenterIndex] = useState<Record<number, number>>({})

  // Smart search states for supplier dropdown
  const [supplierSearchInputs, setSupplierSearchInputs] = useState<Record<number, string>>({})
  const [openSupplierDropdowns, setOpenSupplierDropdowns] = useState<Record<number, boolean>>({})
  const [selectedSupplierIndex, setSelectedSupplierIndex] = useState<Record<number, number>>({})

  /**
   * Fetch and load all initial data on component mount (same as OpeningBalancePage)
   */
  useEffect(() => {
    const fetchInitialBusinessUnits = async () => {
      try {
        const orgId = typeof window !== 'undefined' ? (window.localStorage.getItem('current_org_id') || '') : ''
        
        let buData: any[] = []
        if (orgId) {
          // Fetch business units for current organization
          const { BusinessUnitsApi } = await import('../../services/businessUnitsApi')
          buData = await BusinessUnitsApi.getBusinessUnitsByOrg(orgId)
        } else {
          // Fallback: get all business units
          const { BusinessUnitsApi } = await import('../../services/businessUnitsApi')
          buData = await BusinessUnitsApi.getAllBusinessUnits()
        }
        
        // Store full data for later use (for org_id extraction)
        setBusinessUnitsData(buData)
        console.log('[PettyCashForm] Full business units data cached:', buData.length, 'units')
      } catch (err) {
        console.error('[PettyCashForm] Error fetching business units:', err)
        setBusinessUnitsData([])
      }
    }

    const fetchAllCostCenters = async () => {
      try {
        const response = await getCostCenters()
        if (response) {
          // Handle both array and object responses
          const centersList = Array.isArray(response) ? response : ((response as any)?.data || [])
          setAllCostCenters(centersList)
          console.log('[PettyCash CostCenters] All centers fetched:', centersList.length, 'centers')
        } else {
          console.warn('[PettyCash CostCenters] Empty response from getCostCenters')
          setAllCostCenters([])
        }
      } catch (error) {
        console.error('[PettyCash CostCenters] Error fetching:', error)
        setAllCostCenters([])
      }
    }

    const loadInitialData = async () => {
      try {
        // First, fetch from stores to populate dropdowns
        console.log('[PettyCashForm] Calling fetch functions from stores...')
        await Promise.all([
          fetchBusinessUnits(),
          loadBranches()
        ])
        console.log('[PettyCashForm] Store data loaded')
        
        // Also cache full data and cost centers
        await Promise.all([
          fetchInitialBusinessUnits(),
          fetchAllCostCenters()
        ])
      } catch (err) {
        console.error('[PettyCashForm] Error loading initial data:', err)
      }
    }

    loadInitialData()
  }, [fetchBusinessUnits, loadBranches])

  /**
   * Apply user scope to BU selection (same pattern as EInvoiceDetails).
   */
  useEffect(() => {
    const applyBusinessUnitScope = async () => {
      try {
        const scopedBus = await loadBusinessUnitsForUser()
        const allowedIds = scopedBus.map((bu: any) => String(bu.id))
        setScopedBusinessUnitIds(allowedIds)

        // Do not overwrite BU loaded from an existing entry
        if (editingId || entryId) {
          const pendingBu = pendingEditBusinessUnitIdRef.current
          if (pendingBu) {
            setBusinessUnitId(pendingBu)
            pendingEditBusinessUnitIdRef.current = undefined
          }
          return
        }

        if ((scopeType === 'organization' || scopeType === 'branch') && allowedIds.length > 0) {
          setBusinessUnitId(allowedIds[0])
        } else if (allowedIds.length > 0 && businessUnitId && !allowedIds.includes(String(businessUnitId))) {
          setBusinessUnitId(allowedIds[0])
        }
      } catch (err) {
        console.error('[PettyCashForm] Failed loading scoped business units:', err)
        setScopedBusinessUnitIds([])
      }
    }

    applyBusinessUnitScope()
  }, [scopeType, editingId, entryId])

  /**
   * Load branches for selected BU (scoped) and restore saved branch on edit.
   */
  useEffect(() => {
    const loadBranchesByBU = async () => {
      if (!businessUnitId) {
        setBranchesForBu([])
        setScopedBranchIds([])
        if (!editingId && !entryId) setBranchId(undefined)
        return
      }

      try {
        const branchData = await loadBranchesForUser(String(businessUnitId))
        let formatted: BranchOption[] = branchData.map((br: BranchData) => ({
          id: String(br.id || (br as { branch_id?: string }).branch_id || ''),
          name: br.name,
          code: br.code,
        }))
        const pendingBranch = pendingEditBranchIdRef.current
        if (pendingBranch) {
          formatted = mergeSavedBranchOption(
            formatted,
            pendingBranch,
            useBranchesStore.getState().branches || [],
          )
          if (!formatted.some((br) => String(br.id) === pendingBranch)) {
            const buBranches = await BranchesApi.getBranchesByBusinessUnit(String(businessUnitId))
            const buBranchList = Array.isArray(buBranches) ? buBranches : []
            formatted = mergeSavedBranchOption(formatted, pendingBranch, buBranchList)
          }
        }
        setBranchesForBu(formatted)
        setScopedBranchIds(formatted.map((br) => String(br.id)))

        if (pendingBranch) {
          setBranchId(pendingBranch)
          pendingEditBranchIdRef.current = undefined
        } else if (scopeType === 'branch' && !editingId && !entryId) {
          setBranchId(formatted[0]?.id ? String(formatted[0].id) : undefined)
        } else if (!editingId && !entryId) {
          setBranchId((prev) =>
            prev && formatted.some((br) => String(br.id) === String(prev)) ? prev : undefined,
          )
        }
      } catch (err) {
        console.error('[PettyCashForm] Failed loading branches for BU:', err)
        setBranchesForBu([])
        setScopedBranchIds([])
      }
    }

    void loadBranchesByBU()
  }, [businessUnitId, scopeType, editingId, entryId])

  /**
   * Load petty cash sequence exactly like Payment screen pattern:
   * - BU row first
   * - branch row when branch_wise=true
   * - fallback matching by menu/document/prefix
   */
  /**
   * Fetch accounts based on selected business unit - same as OpeningBalancePage
   */
  useEffect(() => {
    if (businessUnitId) {
      console.log('[PettyCashForm] Fetching accounts for BU:', businessUnitId)
      fetchAccounts(businessUnitId)
    } else {
      console.log('[PettyCashForm] No business unit selected, clearing accounts')
    }
  }, [businessUnitId, fetchAccounts])

  // Filter cost centers based on selected business unit
  useEffect(() => {
    if (allCostCenters.length > 0) {
      if (businessUnitId) {
        const filteredCenters = allCostCenters.filter((cc: CostCenterPayload) =>
          (cc.business_unit_id === businessUnitId || !cc.business_unit_id)
        )
        setCostCenters(filteredCenters)
      } else {
        setCostCenters(allCostCenters)
      }
    }
  }, [businessUnitId, allCostCenters])

  useEffect(() => {
    if (!entryId || allCostCenters.length === 0) return
    setLines((current) =>
      current.map((line) => {
        if (!line.costCenterId || line.costCenterName) return line
        const cc = allCostCenters.find((c) => String(c.id) === String(line.costCenterId))
        return cc?.name ? { ...line, costCenterName: cc.name } : line
      }),
    )
  }, [entryId, allCostCenters])

  /**
   * Load suppliers based on selected business unit
   */
  useEffect(() => {
    if (businessUnitId && organization?.id) {
      const loadSuppliers = async () => {
        try {
          const orgId = String(organization.id)
          console.log('[PettyCashForm] Loading suppliers for BU:', businessUnitId, 'Org:', orgId)
          const suppliersList = await procurementApi.getSuppliers(orgId, businessUnitId)
          setSuppliers(suppliersList || [])
          console.log('[PettyCashForm] Suppliers loaded:', suppliersList?.length || 0)
        } catch (err) {
          console.error('[PettyCashForm] Error loading suppliers:', err)
          setSuppliers([])
        }
      }

      loadSuppliers()
    } else {
      if (!organization?.id) {
        console.warn('[PettyCashForm] No organization available')
      }
      setSuppliers([])
    }
  }, [businessUnitId, organization?.id])

  useEffect(() => {
    const loadCostCenterType = async () => {
      if (!organization?.id) return
      try {
        const settings = await getOrgSettings(String(organization.id))
        if (settings?.costCenterType) {
          setCostCenterType(normalizeCostCenterDisplayLevel(settings.costCenterType))
        }
      } catch (err) {
        console.error('[PettyCashForm] Failed to load org cost center type:', err)
      }
    }
    void loadCostCenterType()
  }, [organization?.id])

  const syncCostCentersForLine = async (
    lineId: string,
    accountId: string,
    businessUnitOverride?: string,
  ) => {
    const effectiveBusinessUnitId = businessUnitOverride || businessUnitId
    if (!effectiveBusinessUnitId || !accountId) {
      setLineCostCentersMap((prev) => ({ ...prev, [lineId]: [] }))
      return
    }
    try {
      const centers = await getCostCentersByBusinessUnitAndAccount(effectiveBusinessUnitId, accountId)
      setLineCostCentersMap((prev) => ({ ...prev, [lineId]: centers }))
      setLines((currentLines) =>
        currentLines.map((line) => {
          if (line.id !== lineId) return line
          if (centers.length === 0) {
            // Preserve saved cost center on edit when account lookup returns empty
            if (line.costCenterId) return line
            return { ...line, costCenterId: undefined, costCenterName: '', costCenterAllocations: [] }
          }
          if (centers.length === 1) {
            const ccId = String(centers[0].id)
            if (line.costCenterId && String(line.costCenterId) === ccId) return line
            if (!line.costCenterId) {
              return { ...line, costCenterId: ccId, costCenterName: centers[0].name || '', costCenterAllocations: [] }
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
      console.error('[PettyCashForm] Failed to load cost centers for account:', err)
      setLineCostCentersMap((prev) => ({ ...prev, [lineId]: [] }))
    }
  }

  const editLineAccountKey = entryId
    ? lines.map((line) => `${line.id}:${line.accountId || ''}`).join('|')
    : ''

  useEffect(() => {
    if (!businessUnitId || !costCenterColumnEnabled) return
    lines.forEach((line) => {
      if (line.accountId) void syncCostCentersForLine(line.id, line.accountId, businessUnitId)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessUnitId, costCenterColumnEnabled, editLineAccountKey])

  const getLineCostCenters = (line: PettyLineForm): CostCenterPayload[] => {
    const mapped = lineCostCentersMap[line.id]
    if (mapped?.length) return mapped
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

  const getCostCenterLabel = (line: PettyLineForm): string => {
    const options = getLineCostCenters(line)
    const selected = options.find((cc) => String(cc.id) === String(line.costCenterId))
    if (selected?.name) return selected.name
    const fromAll = allCostCenters.find((cc) => String(cc.id) === String(line.costCenterId))
    return fromAll?.name || line.costCenterName || ''
  }

  const lineHasTransactionAmount = (line: PettyLineForm): boolean =>
    (line.debit || 0) > 0 || (line.credit || 0) > 0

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
    openAmountsModal(lineId, line.debit || 0, line.credit || 0)
  }

  const handleCostCenterAllocationsSave = (allocationRows: CostCenterAllocationRow[]) => {
    if (!amountsModalLineId) return
    setLines((currentLines) =>
      currentLines.map((line) => {
        if (line.id !== amountsModalLineId) return line
        const patch: PettyLineForm = {
          ...line,
          costCenterAllocations: allocationRows
            .filter((r) => r.amount > 0)
            .map((r) => ({
              hierarchyNodeId: r.hierarchyNodeId,
              amount: r.amount,
              name: r.name,
            })),
        }
        if (amountsModalTxn?.lineId === amountsModalLineId) {
          if (amountsModalTxn.debit > 0) {
            patch.debit = amountsModalTxn.debit
          }
          if (amountsModalTxn.credit > 0) {
            patch.credit = amountsModalTxn.credit
          }
        }
        return patch
      }),
    )
    closeAmountsModal()
  }

  const mapLineAllocationsForApi = (line: PettyLineForm) =>
    (line.costCenterAllocations || []).map((r) => ({
      hierarchy_node_id: r.hierarchyNodeId,
      amount: r.amount ?? 0,
    }))

  const validateCostCenterAllocations = (): string | null => {
    if (!costCenterColumnEnabled) return null
    for (const line of lines) {
      if (!line.costCenterId) continue
      const debit = line.debit || 0
      const credit = line.credit || 0
      const allocatedTotal = (line.costCenterAllocations || []).reduce((sum, r) => sum + (r.amount || 0), 0)
      if (!isCostCenterAllocationWithinLimit(allocatedTotal, debit, credit, decimalPlaces)) {
        const accountLabel = line.accountName || line.accountCode || 'Unknown account'
        return `Cost center allocation for ${accountLabel} cannot exceed the line debit or credit amount.`
      }
    }
    return null
  }

  const selectAccountForLine = (
    lineId: string,
    accountId: string,
    accountName: string,
    accountCode: string,
    idx: number,
  ) => {
    updateLine(lineId, {
      accountId,
      accountName,
      accountCode,
      costCenterId: undefined,
      costCenterName: '',
      costCenterAllocations: [],
    })
    setOpenDropdowns({ ...openDropdowns, [idx]: false })
    setSearchInputs({ ...searchInputs, [idx]: accountName })
    if (costCenterColumnEnabled) {
      void syncCostCentersForLine(lineId, accountId, businessUnitId)
    }
  }

  const handleDebitCreditBlur = (lineId: string, field: 'debit' | 'credit') => {
    if (!costCenterColumnEnabled || isReadOnly) return
    const line = lines.find((l) => l.id === lineId)
    if (!line) return
    const amount = field === 'debit' ? line.debit || 0 : line.credit || 0
    const effectiveCcId =
      line.costCenterId ||
      (getLineCostCenters(line).length === 1
        ? String(getLineCostCenters(line)[0].id || '')
        : undefined)
    if (amount > 0 && effectiveCcId) {
      if (!line.costCenterId) {
        const cc = getLineCostCenters(line)[0]
        updateLine(lineId, {
          costCenterId: effectiveCcId,
          costCenterName: cc?.name || '',
          costCenterAllocations: [],
        })
      }
      openAmountsModal(
        lineId,
        field === 'debit' ? amount : 0,
        field === 'credit' ? amount : 0,
      )
    }
  }

  /**
   * addLine - append a new expense line
   */
  function addLine() {
    setLines((s) => [...s, { id: `p_${Date.now()}_${s.length + 1}`, debit: 0, credit: 0, accountId: undefined, accountName: '', accountCode: '', costCenterId: undefined, costCenterName: '', supplierId: undefined, supplierName: '', narration: '' }])
  }

  /**
   * removeLine - remove an expense line by id
   * @param id - line id
   */
  function removeLine(id: string) {
    setLines((s) => s.filter((l) => l.id !== id))
  }

  /**
   * updateLine - update properties of a line
   * @param id - line id
   * @param patch - partial patch
   */
  function updateLine(id: string, patch: Partial<PettyLineForm>) {
    setLines((s) => s.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }

  const businessUnitOptions = useMemo(() => {
    const scoped =
      businessUnits?.filter(
        (b: any) =>
          scopedBusinessUnitIds.length === 0 || scopedBusinessUnitIds.includes(String(b.id)),
      ) || []
    if (
      businessUnitId &&
      !scoped.some((b: any) => String(b.id) === String(businessUnitId))
    ) {
      const fromStore = businessUnits?.find((b: any) => String(b.id) === String(businessUnitId))
      const fromData = businessUnitsData.find((b: any) => String(b.id) === String(businessUnitId))
      const fallback = fromStore || fromData
      if (fallback) return [...scoped, fallback]
    }
    return scoped
  }, [businessUnits, businessUnitsData, scopedBusinessUnitIds, businessUnitId])

  const branchOptions = useMemo(() => {
    let options =
      scopeType === 'branch' && scopedBranchIds.length > 0
        ? branchesForBu.filter((br) => scopedBranchIds.includes(String(br.id)))
        : [...branchesForBu]
    if (branchId) {
      options = mergeSavedBranchOption(options, String(branchId), branches)
    }
    return options
  }, [branchesForBu, scopeType, scopedBranchIds, branchId, branches])

  /**
   * filteredAccounts - filter accounts by selected business unit and exclude groups (same as OpeningBalancePage)
   */
  const filteredAccounts = useMemo(() => {
    if (!businessUnitId) return []
    return accounts.filter((a: any) => a.businessUnitId === businessUnitId && !a.isGroup)
  }, [accounts, businessUnitId])

  /**
   * totals - compute total debit and credit
   */
  const totals = useMemo(() => {
    const d = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
    const c = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0)
    return { debit: d, credit: c }
  }, [lines])

  /**
   * Populate account and supplier names from lookup data
   */
  useEffect(() => {
    if (lines.length === 0) return

    const updatedLines = lines.map((line) => {
      let updated = { ...line }

      // Find account name from filtered accounts
      if (line.accountId && !line.accountName) {
        const account = filteredAccounts.find((a) => a.id === line.accountId)
        if (account) {
          updated.accountName = account.name
          updated.accountCode = account.code
        }
      }

      // Find cost center name from filtered cost centers
      if (line.costCenterId && !line.costCenterName) {
        const costCenter = costCenters.find((cc) => cc.id === line.costCenterId)
        if (costCenter) {
          updated.costCenterName = costCenter.name || ''
        }
      }

      // Find supplier name from suppliers
      if (line.supplierId && !line.supplierName) {
        const supplier = suppliers.find((s) => s.id === line.supplierId)
        if (supplier) {
          updated.supplierName = supplier.name || ''
        }
      }

      return updated
    })

    // Only update if something changed
    if (JSON.stringify(updatedLines) !== JSON.stringify(lines)) {
      setLines(updatedLines)
    }
  }, [filteredAccounts, costCenters, suppliers])

  /**
   * Populate search inputs from loaded lines data
   */
  useEffect(() => {
    if (lines.length === 0) return

    const newSearchInputs: Record<number, string> = {}
    const newSupplierSearchInputs: Record<number, string> = {}
    const newCostCenterSearchInputs: Record<number, string> = {}

    lines.forEach((line, idx) => {
      if (line.accountName && !searchInputs[idx]) {
        newSearchInputs[idx] = line.accountName
      }
      if (line.supplierName && !supplierSearchInputs[idx]) {
        newSupplierSearchInputs[idx] = line.supplierName
      }
      if (line.costCenterName && !costCenterSearchInputs[idx]) {
        newCostCenterSearchInputs[idx] = line.costCenterName
      }
    })

    if (Object.keys(newSearchInputs).length > 0) {
      setSearchInputs((prev) => ({ ...prev, ...newSearchInputs }))
    }
    if (Object.keys(newSupplierSearchInputs).length > 0) {
      setSupplierSearchInputs((prev) => ({ ...prev, ...newSupplierSearchInputs }))
    }
    if (Object.keys(newCostCenterSearchInputs).length > 0) {
      setCostCenterSearchInputs((prev) => ({ ...prev, ...newCostCenterSearchInputs }))
    }
  }, [lines])

  /**
   * validateBeforePreview - basic validation before opening preview
   */
  function validateBeforePreview(): boolean {
    const nonZero = lines.filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
    if (nonZero.length === 0) {
      setValidationAlert({ isOpen: true, message: lookupResource('validationAddAtLeastOneLine', 'Add at least one expense line with debit or credit amount.') })
      return false
    }
    if (totals.debit <= 0 && totals.credit <= 0) {
      setValidationAlert({ isOpen: true, message: lookupResource('validationTotalGreaterThanZero', 'Total debit or credit amount must be greater than zero.') })
      return false
    }
    return true
  }

  /**
   * handlePreview - open preview modal after validation
   */
  function handlePreview() {
    if (!validateBeforePreview()) return
    setPreviewOpen(true)
  }

  /**
   * generateJE - build JE from lines and persist it
   */
  function generateJE() {
    const expenseLines = lines
      .filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
      .map((l) => ({
        id: `pc_line_${l.accountId}_${Date.now()}`,
        accountId: l.accountId,
        accountName: l.accountName,
        costCenterId: l.costCenterId ?? '',
        supplierId: l.supplierId,
        supplierName: l.supplierName ?? '',
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        narration: l.narration ?? 'Petty cash expense'
      }))

    const totalDebit = expenseLines.reduce((s, l) => s + (Number(l.debit) || 0), 0)
    const totalCredit = expenseLines.reduce((s, l) => s + (Number(l.credit) || 0), 0)

    const bu = businessUnits.find((b: any) => b.id === businessUnitId)
    const entry = {
      id: `pcje_${Date.now()}`,
      date,
      reference,
      journal: 'Petty Cash',
      businessUnitId,
      businessUnitName: bu?.name ?? '',
      branchId,
      lines: expenseLines,
      description: description || `Petty cash entry${bu ? ` • ${bu.name}` : ''}`,
      createdAt: new Date().toISOString()
    }

    const existing = loadJournalEntries()
    existing.unshift(entry)
    saveJournalEntries(existing)

    try {
      window.dispatchEvent(new CustomEvent('erp:petty-cash-generated', { detail: entry }))
    } catch {}

    setPreviewOpen(false)
    setSuccessAlert({ isOpen: true, message: lookupResource('successEntryGenerated', 'Petty Cash Journal Entry generated and saved.') })
    onSuccess?.()
  }

  const resolveFinancialYearId = (): string | null => {
    const fromPropOrHeader = financialYearIdProp || selectedFiscalYearId
    if (fromPropOrHeader) return String(fromPropOrHeader)

    const txDate = String(date || '').slice(0, 10)
    if (!txDate) return null

    const match = fiscalYears.find(
      (fy) =>
        !fy.is_closed &&
        fy.startDate &&
        fy.endDate &&
        txDate >= fy.startDate.slice(0, 10) &&
        txDate <= fy.endDate.slice(0, 10) &&
        (!fy.businessUnitId || !businessUnitId || String(fy.businessUnitId) === String(businessUnitId)),
    )
    return match?.id ? String(match.id) : null
  }

  const getBudgetWarningMessage = async (
    orgId: string,
    validLines: PettyLineForm[],
    currentEntryId?: string,
  ): Promise<string | null> => {
    if (!canEditCostCenterFeatures(user)) return null

    const financialYearId = resolveFinancialYearId()
    if (!financialYearId || !businessUnitId) return null

    try {
      const result = await checkJournalEntryBudgetLimits({
        orgId,
        businessUnitId: String(businessUnitId),
        financialYearId,
        journalEntryId: currentEntryId ? String(currentEntryId) : null,
        lines: validLines
          .filter((line) => line.accountId)
          .map((line) => ({
            accountId: String(line.accountId),
            debit: line.debit ?? 0,
            credit: line.credit ?? 0,
          })),
      })

      if (!result.hasWarnings || result.warnings.length === 0) return null

      return buildBudgetExceededWarningMessage(
        result.warnings,
        lookupResource(
          'warningPettyCashBudgetExceeded',
          'You are exceeding the current budget limit for the account {account}.',
        ),
        lookupResource(
          'warningPettyCashBudgetExceededMultiple',
          'You are exceeding the current budget limit for the following accounts:',
        ),
      )
    } catch (err) {
      console.warn('[PettyCashForm] Budget warning check failed (save continues):', err)
      return null
    }
  }

  /**
   * saveToDB - save the petty cash entry to database (create or update)
   */
  async function saveToDB() {
    if (isReadOnly) return

    if (!businessUnitId) {
      setValidationAlert({ isOpen: true, message: lookupResource('validationSelectBusinessUnit', 'Please select a business unit.') })
      return
    }

    if (!organization?.id) {
      setErrorAlert({ isOpen: true, message: lookupResource('errorOrgInfoNotAvailable', 'Organization information is not available. Please try logging in again.') })
      return
    }

    const hasValidLines = lines.some((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
    if (!hasValidLines) {
      setValidationAlert({ isOpen: true, message: lookupResource('validationAddAtLeastOneLine', 'Add at least one line with debit or credit amount.') })
      return
    }

    const wasCreate = !entryId
    // Strict rule: save exactly what is visible in UI reference field when provided.
    // However, allow create without a client-supplied reference — backend will reserve and persist a voucher/reference (server-side sequencing), matching Sales Order behavior.
    const resolvedVoucher = String(reference || '').trim()

    // Check if debit and credit are balanced
    const totalDebit = lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0)
    const totalCredit = lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0)
    const difference = Math.abs(totalDebit - totalCredit)
    if (difference > 0.01) {  // Allow small floating point differences
      setValidationAlert({ isOpen: true, message: lookupResource('validationEntriesBalanced', `Entries must be balanced. Debit (${totalDebit.toFixed(2)}) must equal Credit (${totalCredit.toFixed(2)}).`) })
      return
    }

    const costCenterValidationError = validateCostCenterAllocations()
    if (costCenterValidationError) {
      setValidationAlert({ isOpen: true, message: costCenterValidationError })
      return
    }

    setSaving(true)
    try {
      const orgId = String(organization.id)
      
      // Validate that we have at least one line with an account and amount
      const validLines = lines.filter((l) => {
        const hasAmount = (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0
        if (hasAmount && !l.accountId) {
          throw new Error('All lines with amounts must have an account selected')
        }
        return hasAmount
      })

      if (validLines.length === 0) {
        setValidationAlert({ isOpen: true, message: lookupResource('validationAddAtLeastOneLine', 'Add at least one line with debit or credit amount.') })
        return
      }

      const payload: PettyCashEntryPayload = {
        id: entryId,
        orgId,
        businessUnitId,
        branchId,
        fiscalYearId: selectedFiscalYearId || undefined,
        ...(wasCreate
          ? {
              // voucherNo: resolvedVoucher,
              referenceNo: resolvedVoucher,
              // voucher_no: resolvedVoucher,
              reference_no: resolvedVoucher,
            }
          : {}),
        voucherTypeId: 4,  // 4 for Petty Cash
        transactionDate: date,
        description,
        status: status,  // Include the selected status
        entryType: 'Petty Cash',
        createdByUserId: user?.id || null,  // Set the logged-in user ID
        lines: validLines.map((l) => {
          // Validate UUID fields - only send valid UUIDs or null (never empty strings)
          const validateUUID = (id: any): string | null => {
            if (!id) return null
            const idStr = String(id).trim()
            // Return null for empty strings, undefined, or 'undefined'
            if (idStr === '' || idStr === 'undefined') return null
            return idStr
          }

          const isPersistedLineId =
            entryId &&
            l.id &&
            !l.id.startsWith('p_') &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(l.id)

          return {
            ...(isPersistedLineId ? { id: l.id } : {}),
            accountId: validateUUID(l.accountId) || l.accountId!,
            costCenterId: validateUUID(l.costCenterId),
            supplierId: validateUUID(l.supplierId),
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
            memo: l.narration || null,
            cost_center_allocations: mapLineAllocationsForApi(l),
          } as PettyCashLinePayload
        }),
      }

      let savedEntry: PettyCashEntryPayload
      if (entryId) {
        console.log('[PettyCashForm] Updating entry:', entryId)
        savedEntry = await updatePettyCashEntry(entryId, payload)
      } else {
        console.log('[PettyCashForm] Creating new entry')
        console.log('[PettyCashForm] Using voucher/reference for create (from UI reference):', resolvedVoucher)
        savedEntry = await savePettyCashEntry(payload)
        setEntryId(savedEntry.id)
        if (resolvedVoucher) {
          setReference(resolvedVoucher)
        } else if (savedEntry.voucherNo || savedEntry.referenceNo) {
          setReference(String(savedEntry.voucherNo || savedEntry.referenceNo || ''))
        }
      }

      const savedEntryId = String(savedEntry.id || entryId || '')
      const budgetWarningMessage = await getBudgetWarningMessage(orgId, validLines, savedEntryId || undefined)
      const successMessage = entryId
        ? lookupResource('successEntryUpdated', 'Petty cash entry updated.')
        : lookupResource('successEntrySaved', 'Petty cash entry saved.')

      onSaveComplete?.({ successMessage, budgetWarningMessage })
      onSuccess?.(savedEntryId || undefined)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save entry'
      setErrorAlert({ isOpen: true, message: msg })
      console.error('[PettyCashForm] Save error:', err)
    } finally {
      setSaving(false)
    }
  }

  /**
   * handleDeleteClick - open delete confirmation dialog
   */
  function handleDeleteClick() {
    if (!entryId) {
      setErrorAlert({ isOpen: true, message: lookupResource('errorNoEntryIdDelete', 'No entry ID to delete.') })
      return
    }
    setDeleteConfirm({ isOpen: true })
  }

  /**
   * handleConfirmDelete - execute delete after user confirms
   */
  async function handleConfirmDelete() {
    if (!entryId) return
    
    setDeleteConfirm({ isOpen: false })
    setSaving(true)
    try {
      console.log('[PettyCashForm] Deleting entry:', entryId)
      await deletePettyCashEntry(entryId)
      setSuccessAlert({ isOpen: true, message: lookupResource('successEntryDeleted', 'Petty cash entry deleted successfully.') })
      onSuccess?.()
    } catch (err) {
      const msg = err instanceof Error ? err.message : lookupResource('errorFailedDeleteEntry', 'Unable to delete petty cash entry.')
      setErrorAlert({ isOpen: true, message: msg })
      console.error('[PettyCashForm] Delete error:', err)
    } finally {
      setSaving(false)
    }
  }

  /**
   * postToDB - post the petty cash entry (finalize it)
   */
  async function postToDB() {
    if (!entryId) {
      setErrorAlert({ isOpen: true, message: lookupResource('errorNoEntryIdPost', 'No entry ID to post.') })
      return
    }

    if (isReadOnly) {
      setErrorAlert({ isOpen: true, message: lookupResource('errorEntryAlreadyPosted', 'Entry is already posted.') })
      return
    }

    setSaving(true)
    try {
      console.log('[PettyCashForm] Posting entry:', entryId)
      const userId = user?.id ? String(user.id) : null
      const postedEntry = await postPettyCashEntry(String(entryId), userId)
      console.log('[PettyCashForm] Entry posted:', postedEntry)
      setOriginalStatus('Posted')
      setStatus('Posted')
      setSuccessAlert({ isOpen: true, message: lookupResource('successEntryPosted', 'Petty cash entry posted successfully.') })
      onSuccess?.()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to post entry'
      setErrorAlert({ isOpen: true, message: msg })
      console.error('[PettyCashForm] Post error:', err)
    } finally {
      setSaving(false)
    }
  }

  const buildPrintPayload = (): PettyCashPrintPayload => {
    const buName =
      (businessUnits as any[])?.find((b: any) => String(b.id) === String(businessUnitId))?.name ||
      businessUnitId ||
      '—'
    const branchName =
      branchesForBu?.find((br) => String(br.id) === String(branchId))?.name ||
      branchId ||
      '—'
    return {
      reference: reference || '—',
      date: date || '—',
      businessUnitName: buName,
      branchName,
      description: description || undefined,
      status: originalStatus,
      lines: lines
        .filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0)
        .map((l) => ({
          accountCode: l.accountCode || '—',
          accountName: l.accountName || l.accountId || '—',
          supplierName: l.supplierName || undefined,
          costCenterName: l.costCenterName || (l.costCenterId ? getCostCenterLabel(l) : undefined),
          debit: Number(l.debit) || 0,
          credit: Number(l.credit) || 0,
          narration: l.narration || undefined,
        })),
    }
  }

  const handleDownloadPdf = () => {
    const element = document.querySelector('.petty-cash-print-container') as HTMLElement
    if (!element) return
    const opt = {
      margin: 10,
      filename: `petty-cash-${reference || 'draft'}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const },
    }
    html2pdf().set(opt).from(element).save()
  }

  const handleBrowserPrint = () => {
    const element = document.querySelector('.petty-cash-print-container') as HTMLElement
    if (!element) return
    const printWindow = window.open('', '_blank', 'width=900,height=700')
    if (!printWindow) return
    printWindow.document.write(`
      <!DOCTYPE html><html><head><title>Petty Cash Entry</title>
      <style>body{font-family:Arial,sans-serif;margin:24px;} table{width:100%;border-collapse:collapse;} th,td{border:1px solid #ccc;padding:8px;font-size:12px;} th{background:#f5f5f5;}</style>
      </head><body>${element.outerHTML}</body></html>`)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }

  return (
    <>
      <div className="aq-surface flex max-h-[calc(100vh-2rem)] w-full max-w-6xl flex-col overflow-y-auto !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)]">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] px-5 py-4">
          <div className="min-w-0">
              <div className="aq-heading !m-0 !text-[18px] !leading-[27px]">{isReadOnly ? lookupResource('formViewTitle', 'View Petty Cash Entry') : entryId ? lookupResource('formEditTitle', 'Edit Petty Cash Entry') : lookupResource('formNewTitle', 'New Petty Cash Entry')}</div>
              <div className="aq-muted mt-1 text-xs">{lookupResource('messageBalancedEntriesOnly', 'Balanced entries only')}</div>
            </div>
          {onClose && (
            <button type="button" onClick={onClose} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label={lookupResource('buttonClose', 'Close')}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="p-4 flex-1 overflow-y-auto">
          {/* First Row: Date & Reference */}
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
            <div>
              <label className={PETTY_CASH_LABEL_CLASS}>{lookupResource('formLabelDate', 'Date')}</label>
              <DateInput disabled={isReadOnly} className={PETTY_CASH_FIELD_CLASS} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className={PETTY_CASH_LABEL_CLASS}>{lookupResource('formLabelReference', 'Reference')}</label>
              <input
                type="text"
                placeholder={lookupResource('placeholderReference', 'Auto-generated')}
                value={reference}
                className={PETTY_CASH_READONLY_CLASS}
                disabled
                readOnly
                title={
                  entryId || editingId
                    ? lookupResource('tooltipReferenceSaved', 'Saved reference / voucher number')
                    : lookupResource('tooltipReferenceSequencing', 'From Document Sequencing (BU or branch based on setup)')
                }
              />
            </div>
          </div>

          {/* Voucher Row */}
          {/* <div className="grid grid-cols-2 gap-6 mb-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Voucher No</label>
              <input
                type="text"
                placeholder="Auto-generated"
                value={reference}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm focus:ring-2 focus:ring-sky-500/20 outline-none"
                disabled
                readOnly
              />
            </div>
            <div />
          </div> */}

          {/* Second Row: Business Unit & Branch */}
          <div className="grid grid-cols-2 gap-6 mb-6">
            <div>
              <label className={PETTY_CASH_LABEL_CLASS}>{lookupResource('formLabelBusinessUnit', 'Business Unit')}</label>
              <select disabled={isReadOnly || scopeType === 'organization' || scopeType === 'branch'} value={businessUnitId ? String(businessUnitId) : ''} onChange={(e) => {
                setBusinessUnitId(e.target.value || undefined)
                setBranchId(undefined)
                pendingEditBranchIdRef.current = undefined
              }} className={PETTY_CASH_SELECT_CLASS}>
                <option value="">{lookupResource('placeholderBusinessUnit', '-- Select Business Unit --')}</option>
                {businessUnitOptions.map((b: any) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={PETTY_CASH_LABEL_CLASS}>{lookupResource('formLabelBranch', 'Branch')}</label>
              <select disabled={!businessUnitId || isReadOnly || scopeType === 'branch'} value={branchId ? String(branchId) : ''} onChange={(e) => setBranchId(e.target.value || undefined)} className={PETTY_CASH_SELECT_CLASS}>
                <option value="">{lookupResource('placeholderBranch', '-- Select Branch --')}</option>
                {branchOptions.map((br) => (
                  <option key={br.id} value={String(br.id)}>
                    {br.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Third Row: Status */}
          <div className="grid grid-cols-2 gap-6 mb-6">
            <div>
              <label className={PETTY_CASH_LABEL_CLASS}>{lookupResource('formLabelStatus', 'Status')}</label>
              <select 
                value={effectiveStatus}
                onChange={(e) => setStatus(e.target.value as 'Draft' | 'Submitted' | 'Posted')} 
                disabled={isReadOnly}
                className={PETTY_CASH_SELECT_CLASS}
              >
                <option value="Draft">{lookupResource('statusDraft', 'Draft')}</option>
                <option value="Submitted">{lookupResource('statusSubmitted', 'Submitted')}</option>
                <option value="Rejected">{lookupResource('statusReject', 'Reject')}</option>
                {originalStatus === 'Posted' && <option value="Posted">{lookupResource('statusPosted', 'Posted')}</option>}
              </select>
            </div>
            <div />
          </div>

          {/* Description */}
          <div className="mb-6">
            <label className={PETTY_CASH_LABEL_CLASS}>{lookupResource('formLabelDescription', 'Description')}</label>
            <textarea disabled={isReadOnly} placeholder={lookupResource('placeholderDescription', 'Entry description')} className={`${PETTY_CASH_TEXTAREA_CLASS} min-h-[4rem]`} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          {/* Expense Lines Table */}
          <div className="mb-6 min-h-[320px] overflow-x-auto rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)]">
            <table className="aq-table w-full min-w-[920px] table-fixed text-xs">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[14%]" />
                <col className="w-[16%]" />
                <col className="w-[18%]" />
                <col className="w-[11%]" />
                <col className="w-[11%]" />
                <col className="w-[6%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)]">
                  <th className="h-9 whitespace-nowrap px-3 py-2 text-start text-[11px] font-normal leading-[16.5px]">{lookupResource('tableColumnAccount', 'Account')}</th>
                  <th className="h-9 whitespace-nowrap px-3 py-2 text-start text-[11px] font-normal leading-[16.5px]">{lookupResource('tableColumnSupplier', 'Supplier')}</th>
                  <th className="h-9 min-w-[7rem] whitespace-nowrap px-3 py-2 text-start text-[11px] font-normal leading-[16.5px]">{lookupResource('tableColumnCostCenter', 'Cost Center')}</th>
                  <th className="h-9 whitespace-nowrap px-3 py-2 text-start text-[11px] font-normal leading-[16.5px]">{lookupResource('tableColumnNarration', 'Narration')}</th>
                  <th className="h-9 whitespace-nowrap px-3 py-2 text-end text-[11px] font-normal leading-[16.5px]">{lookupResource('tableColumnDebit', 'Debit')}</th>
                  <th className="h-9 whitespace-nowrap px-3 py-2 text-end text-[11px] font-normal leading-[16.5px]">{lookupResource('tableColumnCredit', 'Credit')}</th>
                  <th className="h-9 w-10 whitespace-nowrap px-3 py-2 text-center text-[11px] font-normal leading-[16.5px]" />
                </tr>
              </thead>
              <tbody>
                {lines.map((l, idx) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 align-top">
                      <div className="relative w-full">
                        <input
                          type="text"
                          placeholder={lookupResource('placeholderSearchAccount', 'Search Account...')}
                          disabled={isReadOnly}
                          className={PETTY_CASH_CELL_CLASS}
                          value={searchInputs[idx] || ''}
                          onChange={(e) => {
                            setSearchInputs({ ...searchInputs, [idx]: e.target.value })
                            setOpenDropdowns({ ...openDropdowns, [idx]: true })
                            setSelectedAccountIndex({ ...selectedAccountIndex, [idx]: -1 })
                          }}
                          onFocus={() => setOpenDropdowns({ ...openDropdowns, [idx]: true })}
                          onBlur={() => setTimeout(() => setOpenDropdowns({ ...openDropdowns, [idx]: false }), 200)}
                          onKeyDown={(e) => {
                            const filteredAccounts_kb = filteredAccounts
                              .filter(acc => 
                                acc.code.toLowerCase().includes((searchInputs[idx] || '').toLowerCase()) ||
                                acc.name.toLowerCase().includes((searchInputs[idx] || '').toLowerCase())
                              )
                            const currentIndex = selectedAccountIndex[idx] ?? -1

                            switch (e.key) {
                              case 'ArrowDown':
                                e.preventDefault()
                                setOpenDropdowns({ ...openDropdowns, [idx]: true })
                                const nextIndex = Math.min(currentIndex + 1, filteredAccounts_kb.length - 1)
                                setSelectedAccountIndex({ ...selectedAccountIndex, [idx]: nextIndex })
                                break
                              case 'ArrowUp':
                                e.preventDefault()
                                const prevIndex = Math.max(currentIndex - 1, -1)
                                setSelectedAccountIndex({ ...selectedAccountIndex, [idx]: prevIndex })
                                break
                              case 'Enter':
                                e.preventDefault()
                                if (currentIndex >= 0 && currentIndex < filteredAccounts_kb.length) {
                                  const selectedAcc = filteredAccounts_kb[currentIndex]
                                  selectAccountForLine(l.id, selectedAcc.id, selectedAcc.name, selectedAcc.code, idx)
                                }
                                break
                              case 'Escape':
                                e.preventDefault()
                                setOpenDropdowns({ ...openDropdowns, [idx]: false })
                                break
                            }
                          }}
                        />
                        {openDropdowns[idx] && (
                          <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-48 min-w-full overflow-y-auto rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-raised)] shadow-[var(--aq-shadow-popover)]">
                            {filteredAccounts
                              .filter(acc => 
                                acc.code.toLowerCase().includes((searchInputs[idx] || '').toLowerCase()) ||
                                acc.name.toLowerCase().includes((searchInputs[idx] || '').toLowerCase())
                              )
                              .map((acc, accIndex) => (
                                <div
                                  key={acc.id}
                                  className={`cursor-pointer px-3 py-2 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--aq-color-focus)] ${
                                    accIndex === selectedAccountIndex[idx] ? 'bg-[var(--aq-color-primary)] text-[var(--aq-color-on-primary)]' : 'hover:bg-[var(--aq-color-primary-soft)]'
                                  }`}
                                  onClick={() => {
                                    selectAccountForLine(l.id, acc.id, acc.name, acc.code, idx)
                                  }}
                                >
                                  {acc.code} - {acc.name}
                                </div>
                              ))}
                            {filteredAccounts.filter(acc => 
                              acc.code.toLowerCase().includes((searchInputs[idx] || '').toLowerCase()) ||
                              acc.name.toLowerCase().includes((searchInputs[idx] || '').toLowerCase())
                            ).length === 0 && (
                              <div className="aq-muted px-3 py-2 text-[13px]">No accounts found</div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <div className="relative w-full">
                        <input
                          type="text"
                          placeholder={lookupResource('placeholderSearchSupplier', 'Search Supplier...')}
                          disabled={suppliers.length === 0 || isReadOnly}
                          className={PETTY_CASH_CELL_CLASS}
                          value={supplierSearchInputs[idx] || ''}
                          onChange={(e) => {
                            setSupplierSearchInputs({ ...supplierSearchInputs, [idx]: e.target.value })
                            setOpenSupplierDropdowns({ ...openSupplierDropdowns, [idx]: true })
                            setSelectedSupplierIndex({ ...selectedSupplierIndex, [idx]: -1 })
                          }}
                          onFocus={() => {
                            if (suppliers.length > 0) {
                              setOpenSupplierDropdowns({ ...openSupplierDropdowns, [idx]: true })
                            }
                          }}
                          onBlur={() => setTimeout(() => setOpenSupplierDropdowns({ ...openSupplierDropdowns, [idx]: false }), 200)}
                          onKeyDown={(e) => {
                            const filteredSuppliers_kb = suppliers
                              .filter(s => {
                                const searchText = (supplierSearchInputs[idx] || '').toLowerCase()
                                const code = (s.code || '').toLowerCase()
                                const name = (s.name || '').toLowerCase()
                                return code.includes(searchText) || name.includes(searchText)
                              })
                            const currentIndex = selectedSupplierIndex[idx] ?? -1

                            switch (e.key) {
                              case 'ArrowDown':
                                e.preventDefault()
                                setOpenSupplierDropdowns({ ...openSupplierDropdowns, [idx]: true })
                                const nextIndex = Math.min(currentIndex + 1, filteredSuppliers_kb.length - 1)
                                setSelectedSupplierIndex({ ...selectedSupplierIndex, [idx]: nextIndex })
                                break
                              case 'ArrowUp':
                                e.preventDefault()
                                const prevIndex = Math.max(currentIndex - 1, -1)
                                setSelectedSupplierIndex({ ...selectedSupplierIndex, [idx]: prevIndex })
                                break
                              case 'Enter':
                                e.preventDefault()
                                if (currentIndex >= 0 && currentIndex < filteredSuppliers_kb.length) {
                                  const selectedSupplier = filteredSuppliers_kb[currentIndex]
                                  updateLine(l.id, { supplierId: selectedSupplier.id?.toString(), supplierName: selectedSupplier.name })
                                  setOpenSupplierDropdowns({ ...openSupplierDropdowns, [idx]: false })
                                  setSupplierSearchInputs({ ...supplierSearchInputs, [idx]: selectedSupplier.name })
                                }
                                break
                              case 'Escape':
                                e.preventDefault()
                                setOpenSupplierDropdowns({ ...openSupplierDropdowns, [idx]: false })
                                break
                            }
                          }}
                        />
                        {openSupplierDropdowns[idx] && suppliers.length > 0 && (
                          <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-48 min-w-full overflow-y-auto rounded-[var(--aq-radius-control)] border border-[var(--aq-color-border)] bg-[var(--aq-color-surface-raised)] shadow-[var(--aq-shadow-popover)]">
                            {suppliers
                              .filter(s => {
                                const searchText = (supplierSearchInputs[idx] || '').toLowerCase()
                                const code = (s.code || '').toLowerCase()
                                const name = (s.name || '').toLowerCase()
                                return code.includes(searchText) || name.includes(searchText)
                              })
                              .map((s, sIndex) => (
                                <div
                                  key={s.id || s.code}
                                  className={`cursor-pointer px-3 py-2 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--aq-color-focus)] ${
                                    sIndex === selectedSupplierIndex[idx] ? 'bg-[var(--aq-color-primary)] text-[var(--aq-color-on-primary)]' : 'hover:bg-[var(--aq-color-primary-soft)]'
                                  }`}
                                  onClick={() => {
                                    updateLine(l.id, { supplierId: s.id?.toString(), supplierName: s.name })
                                    setOpenSupplierDropdowns({ ...openSupplierDropdowns, [idx]: false })
                                    setSupplierSearchInputs({ ...supplierSearchInputs, [idx]: s.name })
                                  }}
                                >
                                  {s.code} - {s.name}
                                </div>
                              ))}
                            {suppliers.filter(s => {
                              const searchText = (supplierSearchInputs[idx] || '').toLowerCase()
                              const code = (s.code || '').toLowerCase()
                              const name = (s.name || '').toLowerCase()
                              return code.includes(searchText) || name.includes(searchText)
                            }).length === 0 && (
                              <div className="aq-muted px-3 py-2 text-[13px]">No suppliers found</div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <div className="relative w-full min-w-0">
                        {!costCenterColumnEnabled ? (
                          <select
                            disabled
                            value={l.costCenterId ? String(l.costCenterId) : ''}
                            className={PETTY_CASH_CELL_SELECT_CLASS}
                            title={lookupResource(
                              'costCenterAdvancedPlanOnly',
                              'Cost center is available for Advanced plan and Administrator users only',
                            )}
                          >
                            <option value="">
                              {l.costCenterId
                                ? getCostCenterLabel(l)
                                : lookupResource('placeholderCostCenter', '-- Select CC --')}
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
                              className={`aq-input absolute inset-0 h-8 !min-h-0 w-full min-w-0 truncate !px-2 !py-1 text-[13px] ${
                                isReadOnly ? 'pe-2' : 'pe-7'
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
                                    costCenterName: '',
                                    costCenterAllocations: [],
                                  })
                                }
                                className="absolute end-1 top-1/2 z-10 -translate-y-1/2 px-1 text-xs text-[var(--aq-color-muted)] hover:text-[var(--aq-color-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
                                title={lookupResource('placeholderCostCenter', 'Change cost center')}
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
                              const cc = getLineCostCenters(l).find((c) => String(c.id) === ccId)
                              updateLine(l.id, {
                                costCenterId: ccId,
                                costCenterName: cc?.name || '',
                                costCenterAllocations: [],
                              })
                            }}
                            className={PETTY_CASH_CELL_SELECT_CLASS}
                            disabled={isReadOnly || !l.accountId}
                          >
                            <option value="">
                              {!l.accountId
                                ? lookupResource('placeholderSelectAccountFirst', 'Select account first')
                                : getLineCostCenters(l).length === 0
                                  ? lookupResource('placeholderNoCostCenter', 'No cost center for this account')
                                  : lookupResource('placeholderCostCenter', '-- Select CC --')}
                            </option>
                            {getLineCostCenters(l).map((cc: CostCenterPayload) => (
                              <option key={cc.id || cc.code} value={cc.id || cc.code || ''}>
                                {cc.name}
                              </option>
                            ))}
                          </select>
                        )}
                        {costCenterColumnEnabled &&
                          l.costCenterId &&
                          (l.costCenterAllocations?.length ?? 0) > 0 && (
                            <p
                              className="aq-muted pointer-events-none absolute start-0 top-full mt-0.5 truncate text-[11px] leading-4"
                              title={getCostCenterLabel(l)}
                            >
                              {l.costCenterAllocations!.length} level amount(s) entered
                            </p>
                          )}
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top">
                      <input type="text" placeholder={lookupResource('placeholderNarration', 'Narration')} disabled={isReadOnly} className={PETTY_CASH_CELL_CLASS} value={l.narration ?? ''} onChange={(e) => updateLine(l.id, { narration: e.target.value })} />
                    </td>
                    <td className="px-3 py-2 align-top">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={isReadOnly}
                        value={l.debit ?? 0}
                        onChange={(e) => {
                          updateLine(l.id, {
                            debit: e.target.value ? Number(e.target.value) : 0,
                            credit: 0,
                          })
                        }}
                        onBlur={() => handleDebitCreditBlur(l.id, 'debit')}
                        className={`${PETTY_CASH_CELL_CLASS} text-end tabular-nums`}
                      />
                    </td>
                    <td className="px-3 py-2 align-top">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={isReadOnly}
                        value={l.credit ?? 0}
                        onChange={(e) => {
                          updateLine(l.id, {
                            debit: 0,
                            credit: e.target.value ? Number(e.target.value) : 0,
                          })
                        }}
                        onBlur={() => handleDebitCreditBlur(l.id, 'credit')}
                        className={`${PETTY_CASH_CELL_CLASS} text-end tabular-nums`}
                      />
                    </td>
                    <td className="px-3 py-2 text-center align-top">
                      {!isReadOnly && (
                        <button type="button" title="Remove line" onClick={() => removeLine(l.id)} className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)]">
                          <X size={16} aria-hidden="true" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-3 py-3">
              <span className="aq-muted text-[13px] font-medium">{lookupResource('labelTotals', 'Totals')}</span>
              <div className="flex flex-wrap items-center gap-4">
                <div className="text-[13px]">
                  {lookupResource('labelDebit', 'Debit:')} <span className="font-medium tabular-nums">{totals.debit.toFixed(decimalPlaces || 2)}</span>
                </div>
                <div className="text-[13px]">
                  {lookupResource('labelCredit', 'Credit:')} <span className="font-medium tabular-nums">{totals.credit.toFixed(decimalPlaces || 2)}</span>
                </div>
                <button type="button" onClick={addLine} disabled={isReadOnly} className="aq-button aq-button--secondary inline-flex h-8 !min-h-0 items-center justify-center gap-1.5 !px-2.5 !text-xs disabled:cursor-not-allowed disabled:opacity-50">
                  <Plus size={14} aria-hidden="true" /> {lookupResource('buttonAddLine', 'Add Line')}
                </button>
              </div>
            </div>
          </div>

          {showWorkflowReason && (
            <div className="px-4 pb-4">
              <label className={PETTY_CASH_LABEL_CLASS} htmlFor="petty-cash-workflow-reason">
                {lookupResource('workflowReasonLabel', 'Reason *')}
              </label>
              <textarea
                id="petty-cash-workflow-reason"
                value={workflowReasonInput}
                onChange={(e) => setWorkflowReasonInput(e.target.value)}
                disabled={workflowReadOnly}
                readOnly={workflowReadOnly}
                rows={2}
                className={`${PETTY_CASH_TEXTAREA_CLASS} min-h-[4rem] disabled:!cursor-not-allowed`}
              />
            </div>
          )}
        </div>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface)] px-5 py-4">
          {onClose && (
            <button type="button" onClick={onClose} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs">
              {lookupResource('buttonCancel', 'Cancel')}
            </button>
          )}
          {entryId && (
            <button type="button" onClick={() => setShowPrintPreview(true)} className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs">
              <Printer className="w-4 h-4" />
              {lookupResource('buttonPrint', 'Print')}
            </button>
          )}
          {isReadOnly ? (
            <span className="aq-badge aq-badge--info">
              {effectiveStatus === 'Posted'
                ? lookupResource('statusPosted', 'Posted')
                : effectiveStatus === 'Rejected'
                  ? lookupResource('statusReject', 'Reject')
                  : lookupResource('statusSubmitted', 'Submitted')}
            </span>
          ) : (
            <>
              {/* Maker (workflow 'update') or no workflow: Show Save button */}
              {workflowAction !== 'post' && !isReadOnly && (
                <button
                  type="button"
                  onClick={saveToDB}
                  disabled={saving}
                  className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? lookupResource('buttonSave', 'Saving...').replace('Save Entry', 'Saving...') : entryId ? lookupResource('buttonUpdateEntry', 'Update Entry') : lookupResource('buttonSave', 'Save Entry')}
                </button>
              )}
              
              {/* Approver (workflow 'post'): Show Reject, Approve, Send Back (ACTIVE), Post (DISABLED until approved) */}
              {workflowAction === 'post' && workflowReady && !isReadOnly && originalStatus === 'Submitted' && entryId && onApproverAction && (
                <div className="flex items-center gap-2">
                  <button 
                    type="button" 
                    onClick={handleReject}
                    disabled={saving || approverCanPost}
                    className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs !text-[var(--aq-color-danger)] hover:!bg-[var(--aq-color-danger-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                    title={approverCanPost ? 'Entry already approved - cannot reject' : 'Reject this entry'}
                  >
                    {lookupResource('buttonReject', 'Reject')}
                  </button>
                  <button 
                    type="button" 
                    onClick={() => onApproverAction('Approve')}
                    disabled={saving || approverCanPost}
                    className="aq-button aq-button--success h-[38px] !min-h-[38px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50"
                    title={approverCanPost ? 'Entry already approved' : 'Approve this entry'}
                  >
                    {lookupResource('buttonApproved', 'Approved')}
                  </button>
                  <button 
                    type="button" 
                    onClick={handleSendBack}
                    disabled={saving || approverCanPost}
                    className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs !text-[var(--aq-color-warning)] hover:!bg-[var(--aq-color-warning-soft)] disabled:cursor-not-allowed disabled:opacity-50"
                    title={approverCanPost ? 'Entry already approved - cannot send back' : 'Send back for revision'}
                  >
                    {lookupResource('buttonSendBack', 'Send Back')}
                  </button>
                  <button
                    type="button"
                    onClick={postToDB}
                    disabled={saving || !approverCanPost}
                    className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs disabled:cursor-not-allowed disabled:opacity-50"
                    title={approverCanPost ? 'Post entry' : 'Please click Approved before posting'}
                  >
                    <Check className="w-4 h-4" />
                    {saving ? lookupResource('buttonPost', 'Posting...').replace('Post Entry', 'Posting...') : lookupResource('buttonPost', 'Post Entry')}
                  </button>
                </div>
              )}
              
              {/* Non-workflow users: Show Post button if submitted and editing */}
              {workflowAction === null && !isReadOnly && originalStatus === 'Submitted' && entryId && (
                <button
                  type="button"
                  onClick={postToDB}
                  disabled={saving}
                    className="aq-button aq-button--primary h-[38px] !min-h-[38px] !px-[13px] !text-xs"
                >
                  {saving ? lookupResource('buttonPost', 'Posting...').replace('Post Entry', 'Posting...') : lookupResource('buttonPost', 'Post Entry')}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <PettyCashPreviewModal
        open={previewOpen}
        date={date}
        reference={reference}
        businessUnitName={businessUnits.find((b: any) => b.id === businessUnitId)?.name}
        lines={lines.filter((l) => (Number(l.debit) || 0) > 0 || (Number(l.credit) || 0) > 0).map((l) => ({ accountId: l.accountId ?? '', accountCode: l.accountCode, accountName: l.accountName, amount: Number(l.debit) || Number(l.credit) || 0, narration: l.narration } as PettyLine))}
        onClose={() => setPreviewOpen(false)}
        onConfirm={generateJE}
      />

      {/* Validation Alert Dialog */}
      <AlertDialog open={validationAlert.isOpen}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{lookupResource('errorDialogTitle', 'Validation Error')}</h2>
            <AlertDialogDescription className="text-slate-600">
              {validationAlert.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setValidationAlert({ isOpen: false, message: '' })}>
              {lookupResource('buttonOK', 'OK')}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Success Alert Dialog */}
      <AlertDialog open={successAlert.isOpen}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{lookupResource('successDialogTitle', 'Success')}</h2>
            <AlertDialogDescription className="text-slate-600">
              {successAlert.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSuccessAlert({ isOpen: false, message: '' })}>
              {lookupResource('buttonOK', 'OK')}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Error Alert Dialog */}
      <AlertDialog open={errorAlert.isOpen}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{lookupResource('errorDialogTitle', 'Error')}</h2>
            <AlertDialogDescription className="text-slate-600">
              {errorAlert.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setErrorAlert({ isOpen: false, message: '' })}>
              {lookupResource('buttonOK', 'OK')}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
            initialAllocations={modalLine.costCenterAllocations?.map((r) => ({
              hierarchyNodeId: r.hierarchyNodeId,
              amount: r.amount,
              name: r.name,
            }))}
            readOnly={isReadOnly}
            onClose={closeAmountsModal}
            onSave={handleCostCenterAllocationsSave}
          />
        )
      })()}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirm.isOpen}>
        <AlertDialogContent className="!top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{lookupResource('deleteConfirmTitle', 'Delete Petty Cash Entry')}</h2>
            <AlertDialogDescription className="text-slate-600">
              {lookupResource('gridConfirmDelete', 'Are you sure you want to delete this petty cash entry?')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteConfirm({ isOpen: false })}>
              {lookupResource('buttonCancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="bg-blue-600 hover:bg-blue-700 text-white">
              {lookupResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {showPrintPreview && (
        <div className="fixed inset-0 bg-black/75 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="bg-slate-50 border-b p-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">{lookupResource('printPettyCashPreview', 'Petty Cash Entry Preview')}</h3>
              <button type="button" onClick={() => setShowPrintPreview(false)} className="text-slate-500 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <PettyCashPrintPreview
                entry={buildPrintPayload()}
                amountSettings={amountFormatSettings}
              />
            </div>
            <div className="bg-slate-50 border-t p-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPrintPreview(false)}
                className="px-4 py-2 border border-slate-300 rounded hover:bg-slate-100 font-medium text-sm"
              >
                {lookupResource('buttonClose', 'Close')}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium text-sm"
              >
                {lookupResource('buttonDownloadPDF', 'Download PDF')}
              </button>
              <button
                type="button"
                onClick={handleBrowserPrint}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded font-medium text-sm flex items-center gap-2"
              >
                <Printer className="w-4 h-4" />
                {lookupResource('printButton', 'Print')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default PettyCashForm
