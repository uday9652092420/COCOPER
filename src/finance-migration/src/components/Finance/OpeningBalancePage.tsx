
/**
 * File: src/components/Finance/OpeningBalancePage.tsx
 * Purpose: Setup initial account balances for the fiscal period with localization.
 */

import DateInput from '@/components/common/DateInput'
import React, { useState, useMemo, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Save, Plus, Trash2, AlertCircle, ChevronDown, ChevronRight, Search, Pencil, X, MoreVertical, Scale, Printer } from 'lucide-react'
import {
  SI_BTN_POST,
  SI_TABLE_HEAD,
  SI_LABEL_BLOCK,
  SI_FORM_TH,
  SI_ADD_LINE_BTN,
} from '../../styles/salesInvoiceUiStyles'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog'
// import { useTranslation } from '../../i18n/useTranslation' // Commented out - all translations now loaded from database via getResource()
import { useAuth } from '../../context/AuthContext'
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { createOpeningBalance, listOpeningBalances, getOpeningBalanceById, updateOpeningBalance, postOpeningBalance } from '../../services/journalEntriesApi'
import { deleteOpeningBalance } from '../../services/openingBalancesApi'
import { type BusinessUnitData } from '../../services/businessUnitsApi'
import { type BranchData } from '../../services/branchesApi'
import {
  getCostCenters,
  getCostCentersByBusinessUnit,
  getCostCentersByBusinessUnitAndAccount,
  type CostCenterPayload,
} from '../../services/costCentersApi'
import { getOrgSettings } from '../../services/orgSettingsApi'
import { normalizeCostCenterDisplayLevel } from '../../types/costCenterDisplayLevel'
import JournalEntryCostCenterAmountsModal, {
  type CostCenterAllocationRow,
  isCostCenterAllocationWithinLimit,
} from './JournalEntryCostCenterAmountsModal'
import { getDocumentSequencing, saveDocumentSequencing, type DocumentSequencingRow } from '../../services/documentSequencingApi'
import { loadBranchesForUser, loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import CostCenterModal from '../Masters/CostCenterModal'
import { workflowAPI, type WorkflowStep } from '../../services/workflowAPI'
import {
  workflowDocumentAPI,
  type WorkflowDocumentStatusMap,
} from '../../services/workflowDocumentAPI'
import {
  isPlanSelectorUser,
  useOpeningBalancePlanWorkflow,
  hasAdvancedWorkflowEmailPlan,
  canEditCostCenterFeatures,
} from '../../utils/workflowPlan'
import html2pdf from 'html2pdf.js'
import { useLocalizationStore } from '../../stores/localizationStore'
import OpeningBalancePrintPreview, {
  type OpeningBalancePrintPayload,
} from './OpeningBalancePrintPreview'
import { AqPagination } from '../ui/AqPagination'
import { useFiscalYearListScope } from '@/hooks/useFiscalYearListScope'
import { useFiscalYear } from '@/context/FiscalYearContext'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import dayjs from 'dayjs'

const OPENING_FIELD_CLASS = 'aq-input mt-1 !h-[38px] !min-h-[38px] w-full !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px]'
const OPENING_SELECT_CLASS = `${OPENING_FIELD_CLASS} [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]`
const OPENING_READONLY_CLASS = `${OPENING_FIELD_CLASS} disabled:!cursor-not-allowed`
const OPENING_TEXTAREA_CLASS = 'aq-input mt-1 min-h-[64px] w-full resize-y !px-[10px] !py-2 !text-[13px] !font-[var(--aq-font-sans)] !font-normal !leading-[19.5px]'
import { toast } from 'sonner'

interface OpeningBalanceRow {
  accountId: string
  debit: number
  credit: number
  narration?: string
  costCenterId?: string
  costCenterAllocations?: Array<{
    hierarchyNodeId: string
    amount: number
    name?: string
  }>
}

interface SavedOpeningBalance {
  id?: string
  org_id?: string
  business_unit_id: string
  fiscal_year_id?: string
  fiscalYearId?: string
  branch_id?: string
  voucher_number: string
  transaction_number?: string
  voucher_date: string
  posting_date?: string
  reference?: string
  total_debit: number
  total_credit: number
  is_posted: boolean
  is_balanced: boolean
  remarks?: string
  transaction_type: string
  created_by?: string
  created_at: string
  updated_by?: string
  updated_at: string
  posted_by?: string
  posted_at?: string
}

export default function OpeningBalancePage() {
  // const t = useTranslation() // Commented out - no longer needed, all translations loaded from database
  const { rtl, organization, language, user } = useAuth()
  const costCenterColumnEnabled = useMemo(
    () => canEditCostCenterFeatures(user),
    [user?.id, user?.plan_type, user?.role_name, user?.trial_end_date],
  )
  const { fiscalDateRange, excludeClosedDateRanges, selectedFiscalYearId, applyListFilter } =
    useFiscalYearListScope()
  const {
    fiscalYears,
    formatFiscalYearLabel,
    setSelectedFiscalYearId,
    loading: fiscalYearsLoading,
  } = useFiscalYear()
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } =
    useGlobalSearchTarget('finance-opening-balance')
  const scopeType = user?.scope_type || 'organization'

  // Fetch opening balances from server and do NOT apply client-side
  // fiscal date filtering here, because server-side listing returns the
  // appropriate records. This prevents hiding rows like OB-11/OB-12.
  const fetchScopedOpeningBalances = async (businessUnitId?: string) => {
    const balances = await listOpeningBalances(
      businessUnitId,
      50,
      0,
      fiscalDateRange,
      excludeClosedDateRanges,
      selectedFiscalYearId,
    )
    return balances || []
  }
  const OPENING_BALANCE_MENU_ID = 1102
  const { accounts, fetchAccounts } = useChartOfAccountsStore()
  const decimalPlaces = useLocalizationStore((s) => s.decimalPlaces)
  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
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
  const [resources, setResources] = useState<Record<string, string>>({})
  const [selectedBusinessUnit, setSelectedBusinessUnit] = useState<string>('')
  const [notificationBusinessUnit, setNotificationBusinessUnit] = useState<string>(() =>
    sessionStorage.getItem('erp:workflow-business-unit') || '',
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  // Lock background scroll while modal is open
  useLockBodyScroll(isModalOpen)
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [isCostCenterModalOpen, setIsCostCenterModalOpen] = useState(false)
  const [page, setPage] = useState<number>(1)
  // UI page size
  const PAGE_SIZE = 10
  
  // Confirmation Dialog States
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; balance: SavedOpeningBalance | null }>({ isOpen: false, balance: null })
  const [validationConfirm, setValidationConfirm] = useState<{ isOpen: boolean; message: string; onConfirm: () => void }>({ isOpen: false, message: '', onConfirm: () => {} })
  const [isDeletingBalance, setIsDeletingBalance] = useState(false)

  // Helper function to get resource value with fallback
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  // Helper function to show messages in dialog instead of alert
  const showMessage = (message: string, onConfirm?: () => void) => {
    setValidationConfirm({
      isOpen: true,
      message,
      onConfirm: onConfirm || (() => {})
    })
  }

  // Helper function to format numbers properly
  const formatNumber = (value: number, decimals: number = decimalPlaces): string => {
    if (typeof value !== 'number' || isNaN(value)) {
      return (0).toFixed(decimalPlaces || 2)
    }
    return value.toFixed(decimals)
  }

  const formatDate = (dateValue: any) => {
    if (!dateValue) return ''
    const d = dayjs(dateValue)
    if (!d.isValid()) return String(dateValue).slice(0, 10)
    return d.format(dateFormat)
  }

  // Helper function to format date to YYYY-MM-DD format for date input
  const formatDateForInput = (dateString: string | undefined): string => {
    if (!dateString) return new Date().toISOString().split('T')[0]
    
    try {
      // If already in YYYY-MM-DD format, return as is
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        return dateString
      }
      
      // Try to parse the date string
      const date = new Date(dateString)
      
      // Check if date is valid
      if (isNaN(date.getTime())) {
        console.warn('[OpeningBalancePage] Invalid date:', dateString)
        return new Date().toISOString().split('T')[0]
      }
      
      // Get local date components (not UTC) to avoid timezone shifts
      const year = date.getFullYear()
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      
      return `${year}-${month}-${day}`
    } catch (err) {
      console.error('[OpeningBalancePage] Error parsing date:', err)
      return new Date().toISOString().split('T')[0]
    }
  }

  // Form states for modal
  const [rows, setRows] = useState<OpeningBalanceRow[]>([
    { accountId: '', debit: 0, credit: 0 }
  ])
  const [searchInputs, setSearchInputs] = useState<Record<number, string>>({})
  const [openDropdowns, setOpenDropdowns] = useState<Record<number, boolean>>({})
  const [selectedAccountIndex, setSelectedAccountIndex] = useState<Record<number, number>>({})
  const [costCenterSearchInputs, setCostCenterSearchInputs] = useState<Record<number, string>>({})
  const [openCostCenterDropdowns, setOpenCostCenterDropdowns] = useState<Record<number, boolean>>({})
  const [selectedCostCenterIndex, setSelectedCostCenterIndex] = useState<Record<number, number>>({})
  const [lineCostCentersMap, setLineCostCentersMap] = useState<Record<string, CostCenterPayload[]>>({})
  const [costCenterType, setCostCenterType] = useState<
    ReturnType<typeof normalizeCostCenterDisplayLevel>
  >('first_level')
  const [amountsModalRowIndex, setAmountsModalRowIndex] = useState<number | null>(null)
  const [amountsModalTxn, setAmountsModalTxn] = useState<{
    rowIndex: number
    debit: number
    credit: number
  } | null>(null)
  const [voucherDate, setVoucherDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [remarks, setRemarks] = useState<string>('')
  const [isEditMode, setIsEditMode] = useState(false)
  const [editingBalance, setEditingBalance] = useState<SavedOpeningBalance | null>(null)
  const [isLoadingAccountsForEdit, setIsLoadingAccountsForEdit] = useState(false)
  /**
   * Workflow turn for the open voucher:
   *  'update' = maker can edit, 'post' = approver can act,
   *  'none'   = not this user's turn (read-only; e.g. approver after Send Back)
   */
  const [editModalWorkflowAction, setEditModalWorkflowAction] = useState<
    'update' | 'post' | 'none' | null
  >(null)
  /** Avoid button flash while work_flow role is resolved. */
  const [editModalActionsReady, setEditModalActionsReady] = useState(true)
  /** List page: approver (next-step + Approve) must not create new vouchers. */
  const [pageWorkflowAction, setPageWorkflowAction] = useState<
    'update' | 'post' | 'none' | null
  >(null)
  /** Avoid New button flash while work_flow role is resolved on the list page. */
  const [pageWorkflowReady, setPageWorkflowReady] = useState(false)
  /** Runtime workflow BU + module for the open voucher (approver actions). */
  const [editWorkflowCtx, setEditWorkflowCtx] = useState<{
    businessUnitId: string
    moduleId: number
  } | null>(null)
  /** Approver may post only after workflow Approved (or already approved in DB). */
  const [approverCanPost, setApproverCanPost] = useState(false)
  const [workflowActionBusy, setWorkflowActionBusy] = useState(false)
  /** Runtime workflow status for the open voucher (Approved / Rejected / In Progress). */
  const [workflowDocStatus, setWorkflowDocStatus] = useState<string | null>(null)
  /** Runtime workflow reason for Reject or Send Back. */
  const [workflowReason, setWorkflowReason] = useState<string | null>(null)

  const normWorkflowText = (value?: string | null) =>
    String(value || '')
      .trim()
      .toLowerCase()

  const workflowActorMatches = (
    stepUserId?: string | null,
    stepUserName?: string | null,
    actorId?: string,
    actorNames: string[] = [],
  ): boolean => {
    if (actorId && stepUserId && String(stepUserId) === String(actorId)) return true
    const name = normWorkflowText(stepUserName)
    return name.length > 0 && actorNames.includes(name)
  }

  const isAlwaysConditionLabel = (conditionLabel?: string | null) =>
    normWorkflowText(conditionLabel) === 'always'

  const normalizeAllowedActions = (allowed?: string | string[] | null) => {
    if (Array.isArray(allowed)) {
      return allowed.map((a) => normWorkflowText(a)).filter(Boolean).join(',')
    }
    return normWorkflowText(allowed)
  }

  const isApproveAllowedAction = (allowed?: string | string[] | null) => {
    const action = normalizeAllowedActions(allowed)
    return action === 'approve' || action === 'approved' || action.includes('approve')
  }

  const isMakerDraftAction = (allowed?: string | string[] | null) => {
    const action = normalizeAllowedActions(allowed)
    return action.includes('draft') || action.includes('update')
  }

  const resolveWorkflowModalAction = (
    steps: WorkflowStep[],
    actorId: string,
    actorNames: string[],
  ): 'update' | 'post' | null => {
    if (!steps.length) return null

    let showUpdate = false
    let showPost = false
    console.log('[resolveWorkflowModalAction] Resolving for actorId:', actorId, 'actorNames:', actorNames)

    for (const step of steps) {
      const isStepOwner = workflowActorMatches(
        step.userId,
        step.userName,
        actorId,
        actorNames,
      )
      const isNextStepUser = workflowActorMatches(
        step.nextStepUserId,
        step.nextStepUserName,
        actorId,
        actorNames,
      )

      if (isStepOwner || isNextStepUser) {
        console.log(`  [Step ${step.stepNumber}] isStepOwner=${isStepOwner}, isNextStepUser=${isNextStepUser}`)
      }

      // Maker: step owner with Draft / Update / Always (step 1 is usually Draft → Update button)
      if (
        isStepOwner &&
        (isAlwaysConditionLabel(step.conditionLabel) ||
          isMakerDraftAction(step.allowedActions))
      ) {
        showUpdate = true
        console.log(`  [Step ${step.stepNumber}] → MAKER (owner with draft/update/always)`)
      }

      // Approver: named as next-step user — do not require Approve on the maker row (that row is Draft)
      if (isNextStepUser) {
        showPost = true
        console.log(`  [Step ${step.stepNumber}] → APPROVER (next-step user)`)
      }

      // Multi-step: approver owns a later step with Approve action
      if (isStepOwner && isApproveAllowedAction(step.allowedActions)) {
        showPost = true
        console.log(`  [Step ${step.stepNumber}] → APPROVER (owner with approve action)`)
      }
    }

    // Fallback: first-step owner is always the maker for Opening Balance
    const firstStep = [...steps].sort((a, b) => a.stepNumber - b.stepNumber)[0]
    const isFirstStepOwner = Boolean(
      firstStep &&
        workflowActorMatches(
          firstStep.userId,
          firstStep.userName,
          actorId,
          actorNames,
        ),
    )
    if (isFirstStepOwner) {
      showUpdate = true
      console.log(`  [Fallback] User is first step owner → showUpdate=true`)
    }

    // Plan selector: maker (step 1) keeps Update/Create even if also named on a later step
    // ✅ FIXED: For existing documents, approver role takes precedence over maker
    console.log(`[resolveWorkflowModalAction] Final: showPost=${showPost}, showUpdate=${showUpdate}, isFirstStepOwner=${isFirstStepOwner}`)
    if (showPost) {
      console.log(`  → Returning 'post' (approver role takes priority)`)
      return 'post'
    }
    if (isFirstStepOwner && showUpdate) {
      console.log(`  → Returning 'update' (first step owner maker)`)
      return 'update'
    }
    if (showUpdate) {
      console.log(`  → Returning 'update'`)
      return 'update'
    }
    console.log(`  → Returning null`)
    return null
  }

  /** Step 1 owner on Opening Balance work_flow = maker (Cancel + Save/Update only). */
  const resolveOpeningBalanceMakerMatch = async (
    buIds: Set<string>,
    actorId: string,
    actorNames: string[],
  ): Promise<OpeningBalanceWorkflowMatch | null> => {
    for (const buId of buIds) {
      try {
        const defs = await workflowAPI.getByBusinessUnit(buId)
        const obDef = defs.find(
          (d) =>
            Number(d.documentId) === OPENING_BALANCE_MENU_ID &&
            (d.steps?.length ?? 0) > 0,
        )
        if (!obDef?.steps?.length || !obDef.moduleId) continue
        const firstStep = [...obDef.steps].sort(
          (a, b) => a.stepNumber - b.stepNumber,
        )[0]
        if (
          workflowActorMatches(
            firstStep.userId,
            firstStep.userName,
            actorId,
            actorNames,
          )
        ) {
          return {
            action: 'update',
            businessUnitId: buId,
            moduleId: Number(obDef.moduleId),
          }
        }
      } catch {
        /* try next BU */
      }
    }
    return null
  }

  type OpeningBalanceWorkflowMatch = {
    // 'update' = maker can edit, 'post' = approver can act,
    // 'none'   = document is not this user's turn (read-only, no edit buttons)
    action: 'update' | 'post' | 'none'
    businessUnitId: string
    moduleId: number
    workflowStatus?: string // ✅ Captures Send Back / Approved / Rejected status
    workflowReason?: string | null
  }

  const loadOpeningBalanceWorkflowMatch = async (
    extraBuIds: string[] = [],
    documentReferenceId?: string,
  ): Promise<OpeningBalanceWorkflowMatch | null> => {
    if (!user?.id) return null
    const actorId = String(user.id)
    const actorNames = [user?.username, user?.full_name, user?.email]
      .filter(Boolean)
      .map((n) => normWorkflowText(n))

    const buIds = new Set<string>()
    if (selectedBusinessUnit) buIds.add(String(selectedBusinessUnit))
    extraBuIds.forEach((id) => {
      if (id) buIds.add(String(id))
    })

    try {
      const scopedBus = await loadBusinessUnitsForUser()
      ;(scopedBus || []).forEach((bu) => {
        if (bu.id) buIds.add(String(bu.id))
      })

      const assignments = await workflowAPI.getMyAssignments()
      assignments
        .filter((a) => Number(a.document_id) === OPENING_BALANCE_MENU_ID)
        .forEach((a) => {
          if (a.business_unit_id) buIds.add(String(a.business_unit_id))
        })

      let makerMatch: OpeningBalanceWorkflowMatch | null = null
      let approverMatch: OpeningBalanceWorkflowMatch | null = null

      const applyWorkflowRole = (
        action: 'update' | 'post' | null,
        buId: string,
        moduleId: number,
      ) => {
        if (!action || !moduleId) return
        if (action === 'post' && !approverMatch) {
          approverMatch = {
            action: 'post',
            businessUnitId: buId,
            moduleId: Number(moduleId),
          }
          console.log('[loadOpeningBalanceWorkflowMatch] Set approverMatch:', approverMatch)
        }
        if (action === 'update' && !makerMatch) {
          makerMatch = {
            action: 'update',
            businessUnitId: buId,
            moduleId: Number(moduleId),
          }
          console.log('[loadOpeningBalanceWorkflowMatch] Set makerMatch:', makerMatch)
        }
      }

      for (const buId of buIds) {
        const defs = await workflowAPI.getByBusinessUnit(buId)
        const obDef = defs.find(
          (d) =>
            Number(d.documentId) === OPENING_BALANCE_MENU_ID &&
            (d.steps?.length ?? 0) > 0,
        )
        const financeDefs = obDef ? [obDef] : defs.filter((d) => (d.steps?.length ?? 0) > 0)
        for (const def of financeDefs) {
          if (!def.steps?.length || !def.moduleId) continue
          console.log('[loadOpeningBalanceWorkflowMatch] Found workflow for BU:', buId, 'DocId:', def.documentId, 'Steps:', def.steps.length)
          // Log all steps for debugging
          def.steps?.forEach((step, idx) => {
            console.log(`  [Step ${idx}] StepNumber:${step.stepNumber}, UserId:${step.userId}, NextStepUserId:${step.nextStepUserId}, AllowedActions:${step.allowedActions}`)
          })
          const resolvedAction = resolveWorkflowModalAction(def.steps, actorId, actorNames)
          console.log('[loadOpeningBalanceWorkflowMatch] Resolved action:', resolvedAction, 'for actor:', actorId, actorNames)
          applyWorkflowRole(
            resolvedAction,
            buId,
            Number(def.moduleId),
          )
        }
      }

      const explicitMaker = await resolveOpeningBalanceMakerMatch(
        buIds,
        actorId,
        actorNames,
      )
      const makerRole = explicitMaker ?? makerMatch

      console.log('[loadOpeningBalanceWorkflowMatch] Final result - maker:', makerRole, 'approver:', approverMatch)
      
      // For NEW documents (no documentReferenceId): maker takes precedence
      if (!documentReferenceId && makerRole) return makerRole

      // For EXISTING documents (edit mode): check runtime workflow status to see if user is current approver
      if (documentReferenceId) {
        for (const buId of buIds) {
          try {
            const moduleCandidates = [11, 8]
            const { map, moduleId: resolvedModuleId } =
              await workflowDocumentAPI.getStatusMapFlexible({
                businessUnitId: buId,
                moduleIds: moduleCandidates,
                documentId: OPENING_BALANCE_MENU_ID,
                documentReferenceIds: [String(documentReferenceId)],
              })
            const wf = map[String(documentReferenceId)]
            console.log('[loadOpeningBalanceWorkflowMatch] Runtime workflow for docRef:', documentReferenceId, 'wf:', wf)
            if (wf) {
              const st = normWorkflowText(wf.status)
              const action = normWorkflowText(wf.action)
              const workflowReason = action.includes('send back')
                ? wf.actionReason || null
                : wf.rejectionReason || null
              const ctx = {
                businessUnitId: buId,
                moduleId: resolvedModuleId,
                workflowStatus: st, // ✅ Capture workflow status
                workflowReason,
              }
              console.log('[loadOpeningBalanceWorkflowMatch] Status:', st, 'Action:', action, 'CanApprove:', wf.canApprove)
              
              // ✅✅ CHECK SEND BACK FIRST - This is the maker's turn.
              // After Send Back the runtime current assignee is the maker; only the
              // maker may edit/Update. The approver gets 'none' (read-only, no edit).
              const activeUserId = wf.currentUserId != null ? String(wf.currentUserId) : null
              const activeUserIsActor = Boolean(
                (activeUserId && actorId === activeUserId) ||
                  workflowActorMatches(
                    activeUserId,
                    wf.currentUserName != null ? String(wf.currentUserName) : null,
                    actorId,
                    actorNames,
                  ),
              )
              if ((st.includes('send') && st.includes('back')) || 
                  (action.includes('send') && action.includes('back'))) {
                if (activeUserIsActor) {
                  console.log('[loadOpeningBalanceWorkflowMatch] SEND BACK - current maker may Update')
                  return {
                    action: 'update' as const,
                    businessUnitId: buId,
                    moduleId: resolvedModuleId,
                    workflowStatus: 'send back',
                    workflowReason,
                  }
                }
                console.log('[loadOpeningBalanceWorkflowMatch] SEND BACK - not this user\'s turn (read-only)')
                return {
                  action: 'none' as const,
                  businessUnitId: buId,
                  moduleId: resolvedModuleId,
                  workflowStatus: 'send back',
                  workflowReason,
                }
              }
              
              // ✅ If workflow exists and is in progress, and user can approve, treat as approver
              if (st === 'in progress' && wf.canApprove) {
                console.log('[loadOpeningBalanceWorkflowMatch] Returning approver (in progress with canApprove=true)')
                return { action: 'post' as const, ...ctx }
              }
              
              const fullyApproved =
                st === 'approved' ||
                (st === 'completed' && action.includes('approve'))

              if (fullyApproved && approverMatch) {
                console.log('[loadOpeningBalanceWorkflowMatch] Returning approver (fully approved)')
                return {
                  action: 'post' as const,
                  businessUnitId: ctx.businessUnitId,
                  moduleId: ctx.moduleId,
                  workflowStatus: st, // ✅ Include status
                  workflowReason,
                }
              }
              // Runtime ownership is authoritative. A workflow definition may list this user
              // as an approver, but the Post button belongs only to the current runtime approver.
              console.log('[loadOpeningBalanceWorkflowMatch] Entry is not assigned to this approver, returning maker action')
              return {
                action: 'update' as const,
                businessUnitId: buId,
                moduleId: resolvedModuleId,
                workflowStatus: st,
                workflowReason,
              }
            }

            // ✅ Only check pending if we didn't find entry in runtime workflow status map
            // This ensures pending doesn't override send-back status
            const pending = await workflowDocumentAPI.getPendingForUser(
              OPENING_BALANCE_MENU_ID,
              buId,
            )
            const row = pending.find(
              (p) =>
                String(p.document_reference_id) === String(documentReferenceId),
            )
            if (row) {
              // ✅ Check actual status from pending row - might be "send back"
              const pendingStatus = normWorkflowText(row.status ?? '')
              console.log('[loadOpeningBalanceWorkflowMatch] Found in pending, status:', pendingStatus)
              
              // ✅ If pending status is "send back", maker should update, not approve
              if (pendingStatus.includes('send') && pendingStatus.includes('back')) {
                console.log('[loadOpeningBalanceWorkflowMatch] Pending entry is SEND BACK - returning maker action')
                return {
                  action: 'update' as const,
                  businessUnitId: String(row.business_unit_id ?? buId),
                  moduleId: Number(row.module_id ?? 11),
                  workflowStatus: 'send back',
                }
              }
              
              // Otherwise it's pending for approver
              console.log('[loadOpeningBalanceWorkflowMatch] Pending entry - checking if approver or maker')
              // If we're editing this entry and it's pending, default to maker (send back or awaiting approval)
              // Only return 'post' if workflow definition explicitly allows this user to approve
              if (approverMatch) {
                console.log('[loadOpeningBalanceWorkflowMatch] Returning approver from match')
                return {
                  action: 'post',
                  businessUnitId: String(row.business_unit_id ?? buId),
                  moduleId: Number(row.module_id ?? 11),
                }
              }
              
              // No approver match defined - return maker
              console.log('[loadOpeningBalanceWorkflowMatch] No approver match - returning maker for pending entry')
              return {
                action: 'update' as const,
                businessUnitId: String(row.business_unit_id ?? buId),
                moduleId: Number(row.module_id ?? 11),
              }
            }
          } catch (err) {
            console.warn('[loadOpeningBalanceWorkflowMatch] Error checking BU:', buId, err)
          }
        }
      }

      console.log('[loadOpeningBalanceWorkflowMatch] Fallback: returning makerRole or approverMatch')
      
      // For EXISTING documents with NO runtime row (e.g. created before the workflow
      // was configured), fall back to the workflow definition:
      //   - step-1 owner (maker)  -> Update
      //   - configured approver   -> Approve / Reject / Send Back / Post
      // The maker check runs first, so a step-1 owner is never promoted to approver.
      if (documentReferenceId) {
        return makerRole ?? approverMatch
      }
      
      // For NEW documents, approver cannot create (use maker)
      if (makerRole) return makerRole
      return approverMatch ?? makerMatch
    } catch {
      return null
    }
  }

  const [planObWorkflowActive, setPlanObWorkflowActive] = useState(false)
  const [workflowSetupHint, setWorkflowSetupHint] = useState<string | null>(null)

  const detectOpeningBalanceWorkflowForBus = async (
    buIds: string[],
  ): Promise<boolean> => {
    const unique = [...new Set(buIds.filter(Boolean).map(String))]
    for (const buId of unique) {
      try {
        const defs = await workflowAPI.getByBusinessUnit(buId)
        if (
          defs.some(
            (d) =>
              Number(d.documentId) === OPENING_BALANCE_MENU_ID &&
              (d.steps?.length ?? 0) > 0,
          )
        ) {
          return true
        }
      } catch (err) {
        console.warn(
          '[OpeningBalancePage] OB workflow lookup failed for BU',
          buId,
          err,
        )
      }
    }
    return false
  }

  const detectWrongFinanceWorkflowHint = async (
    buIds: string[],
  ): Promise<string | null> => {
    for (const buId of buIds.filter(Boolean)) {
      const defs = await workflowAPI.getByBusinessUnit(String(buId))
      const hasOb = defs.some(
        (d) => Number(d.documentId) === OPENING_BALANCE_MENU_ID && (d.steps?.length ?? 0) > 0,
      )
      if (hasOb) return null
      const other = defs.find((d) => (d.steps?.length ?? 0) > 0)
      if (other) {
        return getResource(
          'workflowObNotConfiguredHint',
          'Work Flow is saved for another Finance screen (document {docId}), not Opening Balance. Open Administration → Work Flow → Finance → Opening Balance → Save.',
        ).replace('{docId}', String(other.documentId))
      }
    }
    return null
  }

  useEffect(() => {
    // Workflow detection must run for EVERY logged-in user (including normal ERP
    // admins whose plan_type is 'none') once an Opening Balance workflow is
    // configured. Gating it on plan_type was causing the legacy Save+Post group
    // to appear for makers and no workflow buttons for approvers.
    if (!user?.id) {
      setPlanObWorkflowActive(false)
      setWorkflowSetupHint(null)
      return
    }
    let cancelled = false
    const run = async () => {
      try {
        const scopedBus = await loadBusinessUnitsForUser()
        const buIds = (scopedBus || [])
          .map((bu) => String(bu.id || ''))
          .filter(Boolean)
        if (selectedBusinessUnit) buIds.push(String(selectedBusinessUnit))

        const hasOb = await detectOpeningBalanceWorkflowForBus(buIds)
        if (cancelled) return
        setPlanObWorkflowActive(hasOb)
        if (!hasOb) {
          const hint = await detectWrongFinanceWorkflowHint(buIds)
          if (!cancelled) setWorkflowSetupHint(hint)
        } else {
          setWorkflowSetupHint(null)
        }
      } catch {
        if (!cancelled) {
          setPlanObWorkflowActive(false)
          setWorkflowSetupHint(null)
        }
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [user?.id, user?.plan_type, selectedBusinessUnit])

  /**
   * Workflow-mode buttons whenever an Opening Balance workflow is actually configured
   * for the selected business unit, or the user's plan enables the workflow UI.
   * Email notifications remain Advanced-only (enforced on the backend).
   * This stops pro/free-trial makers from falling into the legacy Save + Post path.
   */
  const usePlanWorkflowButtons =
    useOpeningBalancePlanWorkflow(user?.plan_type) || planObWorkflowActive
  const workflowEnabled = usePlanWorkflowButtons
  const isAdvancedWorkflowContext = usePlanWorkflowButtons || planObWorkflowActive
  
  // ✅ Log plan_type check for debugging
  useEffect(() => {
    if (user?.id) {
      console.log('[OpeningBalancePage] User plan_type check:', {
        userId: user.id,
        username: user.username,
        plan_type: user.plan_type,
        usePlanWorkflowButtons,
        workflowEnabled,
      })
    }
  }, [user?.id, user?.plan_type, usePlanWorkflowButtons])

  const isRejectedWorkflow = normWorkflowText(workflowDocStatus) === 'rejected'
  const isSentBackWorkflow = normWorkflowText(workflowDocStatus) === 'send back'
  // 'none' = workflow is active but it is NOT this user's turn (e.g. the approver
  // after Send Back). It opens read-only: no Update button and no approval buttons.
  const isNotThisUsersTurn = editModalWorkflowAction === 'none'
  const isViewOnly =
    Boolean(editingBalance?.is_posted) || isRejectedWorkflow || isNotThisUsersTurn
  // Once the approver clicks Approved (or the document is already approved),
  // the action buttons (Reject/Approved/Send Back) are disabled and only Post remains.
  const isWorkflowApprovedForPost =
    approverCanPost || normWorkflowText(workflowDocStatus) === 'approved'

  /** Approver (plan): Post after Approved workflow step. */
  const showPlanPostInModal =
    usePlanWorkflowButtons &&
    editModalActionsReady &&
    isEditMode &&
    !isViewOnly &&
    editModalWorkflowAction === 'post'

  /** Main ERP only — maker and approver both may post directly. */
  const showLegacyPostInModal =
    !isAdvancedWorkflowContext &&
    editModalActionsReady &&
    isEditMode &&
    !isViewOnly &&
    !editingBalance?.is_posted &&
    !isSentBackWorkflow // ✅ Don't show Post if entry is sent back

  const showPostInModal = showPlanPostInModal || showLegacyPostInModal

  const isPlanApproverInModal =
    usePlanWorkflowButtons && editModalWorkflowAction === 'post'

  /**
   * Plan maker: Cancel + Update only (no Post).
   * Plan approver: no Update (workflow action buttons instead).
   * Main ERP: Update + Post as before (unless sent back - then Update only).
   * ✅ Sent Back: Only Update button, no Post button
   */
  const showUpdateInModal =
    editModalActionsReady &&
    !isViewOnly &&
    !isPlanApproverInModal &&
    (!isEditMode ||
      !usePlanWorkflowButtons ||
      editModalWorkflowAction === 'update' ||
      editModalWorkflowAction === null ||
      isSentBackWorkflow) // ✅ Show Update when sent back

  const showNewButton =
    !usePlanWorkflowButtons ||
    (pageWorkflowReady && pageWorkflowAction !== 'post')

  const showApproverWorkflowButtons = showPlanPostInModal

  // Mock saved opening balances - will be populated from API
  const [savedOpeningBalances, setSavedOpeningBalances] = useState<SavedOpeningBalance[]>([])
  
  // Menu state for row actions
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const menuRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const menuOpenTimeRef = useRef<number>(0)
  const menuPositionRef = useRef<{ top: number; left: number }>({ top: 0, left: 0 })

  // Buttons from work_flow: step user + condition Always → Update; next-step user + Approve → Post
  useEffect(() => {
    if (!usePlanWorkflowButtons) {
      setEditModalWorkflowAction(null)
      setEditWorkflowCtx(null)
      setApproverCanPost(false)
      setWorkflowDocStatus(null)
      setWorkflowReason(null)
      setEditModalActionsReady(true)
      return
    }
    if (!isModalOpen || editingBalance?.is_posted) {
      setEditModalWorkflowAction(null)
      setEditWorkflowCtx(null)
      setApproverCanPost(false)
      setWorkflowDocStatus(null)
      setWorkflowReason(null)
      setEditModalActionsReady(true)
      return
    }
    if (!user?.id) {
      setEditModalWorkflowAction(null)
      setEditWorkflowCtx(null)
      setApproverCanPost(false)
      setWorkflowDocStatus(null)
      setWorkflowReason(null)
      setEditModalActionsReady(true)
      return
    }

    setEditModalActionsReady(false)
    setApproverCanPost(false)
    setWorkflowDocStatus(null)
    setWorkflowReason(null)
    let cancelled = false

    const resolve = async () => {
      const extraBuIds = editingBalance?.business_unit_id
        ? [String(editingBalance.business_unit_id)]
        : []
      const match = await loadOpeningBalanceWorkflowMatch(
        extraBuIds,
        editingBalance?.id ? String(editingBalance.id) : undefined,
      )

      let resolvedMatch = match
      if (editingBalance?.id && resolvedMatch?.action !== 'post') {
        const pending = await workflowDocumentAPI.getPendingForUser(
          OPENING_BALANCE_MENU_ID,
          editingBalance.business_unit_id,
        )
        let pendingRow = pending.find(
          (row) => String(row.document_reference_id) === String(editingBalance.id),
        )
        if (!pendingRow) {
          const inbox = await workflowDocumentAPI.getApproverInbox(
            OPENING_BALANCE_MENU_ID,
            editingBalance.business_unit_id,
          )
          pendingRow = inbox.inbox.find(
            (row) => String(row.document_reference_id) === String(editingBalance.id),
          )
        }
        if (pendingRow) {
          resolvedMatch = {
            action: 'post',
            businessUnitId: String(pendingRow.business_unit_id || editingBalance.business_unit_id),
            moduleId: Number(pendingRow.module_id || 11),
          }
        }
      }

      if (!cancelled) {
        setEditModalWorkflowAction(resolvedMatch?.action ?? 'update')
        // ✅ Set workflow status (e.g., "send back")
        setWorkflowDocStatus(resolvedMatch?.workflowStatus ?? null)
        setWorkflowReason(resolvedMatch?.workflowReason ?? null)
        if (resolvedMatch) {
          setEditWorkflowCtx({
            businessUnitId: resolvedMatch.businessUnitId,
            moduleId: resolvedMatch.moduleId,
          })
        } else {
          setEditWorkflowCtx(null)
        }
        setEditModalActionsReady(true)
      }
    }

    resolve()
    return () => {
      cancelled = true
    }
  }, [
    isModalOpen,
    isEditMode,
    editingBalance?.id,
    editingBalance?.is_posted,
    editingBalance?.business_unit_id,
    selectedBusinessUnit,
    user?.id,
    user?.username,
    user?.full_name,
    user?.email,
    usePlanWorkflowButtons,
    planObWorkflowActive,
  ])

  // Hide New for work_flow approver (next-step user with Approve / Approved)
  useEffect(() => {
    if (!usePlanWorkflowButtons) {
      setPageWorkflowAction(null)
      setPageWorkflowReady(true)
      return
    }
    if (!user?.id) {
      setPageWorkflowAction(null)
      setPageWorkflowReady(true)
      return
    }

    setPageWorkflowReady(false)
    let cancelled = false
    const resolve = async () => {
      const match = await loadOpeningBalanceWorkflowMatch()
      if (!cancelled) {
        setPageWorkflowAction(match?.action ?? null)
        setPageWorkflowReady(true)
      }
    }
    resolve()
    return () => {
      cancelled = true
    }
  }, [
    selectedBusinessUnit,
    user?.id,
    user?.username,
    user?.full_name,
    user?.email,
    usePlanWorkflowButtons,
  ])

  // Approver: enable Post when workflow is already Approved / Completed
  useEffect(() => {
    if (!usePlanWorkflowButtons) {
      return
    }
    if (
      !isModalOpen ||
      !isEditMode ||
      editModalWorkflowAction !== 'post' ||
      !editingBalance?.id ||
      !editWorkflowCtx
    ) {
      return
    }

    let cancelled = false
    const ref = String(editingBalance.id)
    const { businessUnitId, moduleId } = editWorkflowCtx

    const loadStatus = async () => {
      try {
        const moduleCandidates = [
          moduleId,
          11,
          8,
        ].filter((id, i, arr) => arr.indexOf(id) === i)

        let { map, moduleId: resolvedModuleId } =
          await workflowDocumentAPI.getStatusMapFlexible({
            businessUnitId,
            moduleIds: moduleCandidates,
            documentId: OPENING_BALANCE_MENU_ID,
            documentReferenceIds: [ref],
          })
        if (!map[ref]) {
          await workflowDocumentAPI
            .start({
              businessUnitId,
              moduleId: resolvedModuleId,
              documentId: OPENING_BALANCE_MENU_ID,
              documentReferenceId: ref,
            })
            .catch(() => undefined)
          const retry = await workflowDocumentAPI.getStatusMapFlexible({
            businessUnitId,
            moduleIds: moduleCandidates,
            documentId: OPENING_BALANCE_MENU_ID,
            documentReferenceIds: [ref],
          })
          map = retry.map
        }
        const wfRow = map[ref]
        const status = wfRow?.status
        const wfAction = normWorkflowText(wfRow?.action)
        const alreadyApproved =
          status === 'Approved' ||
          (status === 'Completed' && wfAction.includes('approve'))
        if (!cancelled) {
          setWorkflowDocStatus(status || null)
          setApproverCanPost(alreadyApproved)
        }
      } catch {
        if (!cancelled) {
          setWorkflowDocStatus(null)
          setApproverCanPost(false)
        }
      }
    }

    loadStatus()
    return () => {
      cancelled = true
    }
  }, [
    isModalOpen,
    isEditMode,
    editModalWorkflowAction,
    editingBalance?.id,
    editWorkflowCtx,
  ])

  // Load translations from database
  const loadResources = async () => {
    if (!organization) return
    try {
      const orgId = organization.id?.toString()
      const menuId = OPENING_BALANCE_MENU_ID // Opening Balances menu ID
      
      if (!orgId) {
        console.warn('[OpeningBalancePage] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.error('[OpeningBalancePage] Error loading resources:', err)
    }
  }

  // Load resources when organization or language changes
  useEffect(() => {
    loadResources()
  }, [language, organization])

  // Fetch accounts based on selected business unit
  React.useEffect(() => {
    if (selectedBusinessUnit) {
      console.log('[OpeningBalancePage] Fetching accounts for BU:', selectedBusinessUnit)
      fetchAccounts(selectedBusinessUnit)
    } else {
      console.log('[OpeningBalancePage] No business unit selected, clearing accounts')
      // Don't fetch accounts without business unit
    }
  }, [selectedBusinessUnit, fetchAccounts])

  // Handle clicking outside menu to close it
  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement
      
      // Don't close menu immediately after opening (debounce for 100ms)
      const timeSinceOpen = Date.now() - menuOpenTimeRef.current
      if (timeSinceOpen < 100) {
        console.log('[OpeningBalancePage] Ignoring click-outside (too soon after opening, only', timeSinceOpen, 'ms passed)')
        return
      }
      
      // Check if click is inside any menu container
      let isClickInsideMenu = false
      
      Object.entries(menuRefs.current).forEach(([id, ref]) => {
        if (ref && ref.contains(target)) {
          console.log('[OpeningBalancePage] Click inside menu container:', id)
          isClickInsideMenu = true
        }
      })
      
      if (!isClickInsideMenu && openMenuId) {
        console.log('[OpeningBalancePage] Click outside menu, closing menu:', openMenuId)
        setOpenMenuId(null)
      }
    }
    
    // Only add listener if a menu is open
    if (openMenuId) {
      // Add slight delay to let the click settle
      const timeoutId = setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside)
      }, 50)
      
      return () => {
        clearTimeout(timeoutId)
        document.removeEventListener('mousedown', handleClickOutside)
      }
    }
  }, [openMenuId])

  // Fetch opening balances when business unit changes
  React.useEffect(() => {
    const fetchOpeningBalances = async () => {
      try {
        console.log('[OpeningBalancePage] Fetching opening balances for BU:', selectedBusinessUnit)
        if (!selectedBusinessUnit) {
          console.log('[OpeningBalancePage] No business unit selected, clearing data')
          setSavedOpeningBalances([])
          return
        }
        const balances = await fetchScopedOpeningBalances(selectedBusinessUnit)
        console.log('[OpeningBalancePage] Fetched opening balances:', balances, 'Count:', balances?.length || 0)
        setSavedOpeningBalances(balances || [])
      } catch (err) {
        console.error('[OpeningBalancePage] Error fetching opening balances:', err)
        setSavedOpeningBalances([])
        // Optionally show error notification here
      }
    }
    fetchOpeningBalances()
  }, [selectedBusinessUnit, selectedFiscalYearId])

  // Get business units from database
  const [businessUnits, setBusinessUnits] = useState<Array<{ id: string; name: string; code?: string }>>([])
  const [isBusyLoadingBU, setIsBusyLoadingBU] = useState(false)
  // Get cost centers from database
  const [costCenters, setCostCenters] = useState<CostCenterPayload[]>([])
  const [isBusyLoadingCC, setIsBusyLoadingCC] = useState(false)
  // Fetch cost centers based on selected business unit
  React.useEffect(() => {
    console.log('[OpeningBalancePage] Cost centers useEffect triggered, selectedBusinessUnit:', selectedBusinessUnit)
    
    if (!selectedBusinessUnit) {
      console.log('[OpeningBalancePage] No business unit selected, clearing cost centers')
      setCostCenters([])
      setCostCenterSearchInputs({})
      setOpenCostCenterDropdowns({})
      return
    }
    
    const fetchCostCenters = async () => {
      try {
        console.log('[OpeningBalancePage] Fetching cost centers for BU:', selectedBusinessUnit)
        setIsBusyLoadingCC(true)
        const ccData = await getCostCentersByBusinessUnit(selectedBusinessUnit)
        console.log('[OpeningBalancePage] Cost centers fetched for BU', selectedBusinessUnit, ':', ccData)
        setCostCenters(ccData || [])
        // Clear cost center selections when business unit changes
        setCostCenterSearchInputs({})
        setOpenCostCenterDropdowns({})
        // Clear cost center IDs from current rows
        setRows(prevRows => prevRows.map(row => ({ ...row, costCenterId: '' })))
      } catch (err) {
        console.error('[OpeningBalancePage] Failed to load cost centers:', err)
        setCostCenters([])
        setCostCenterSearchInputs({})
        setOpenCostCenterDropdowns({})
      } finally {
        setIsBusyLoadingCC(false)
      }
    }
    fetchCostCenters()
  }, [selectedBusinessUnit])

  // Store full business units data with org_id
  const [businessUnitsData, setBusinessUnitsData] = useState<BusinessUnitData[]>([])
  
  // Fetch business units with user scope (organization/businessUnit/branch)
  React.useEffect(() => {
    const handleNotificationBusinessUnit = (event: Event) => {
      const businessUnitId = String(
        (event as CustomEvent<string>).detail || '',
      ).trim()
      if (businessUnitId) setNotificationBusinessUnit(businessUnitId)
    }
    window.addEventListener('erp:select-business-unit', handleNotificationBusinessUnit)
    return () => window.removeEventListener('erp:select-business-unit', handleNotificationBusinessUnit)
  }, [])

  React.useEffect(() => {
    const fetchBusinessUnits = async () => {
      try {
        setIsBusyLoadingBU(true)
        const buData = await loadBusinessUnitsForUser()
        
        // Store full data for later use
        setBusinessUnitsData(buData)
        
        const formattedBU = buData.map(bu => ({
          id: bu.id,
          name: bu.name,
          code: bu.code
        }))
        
        setBusinessUnits(formattedBU)
        const notifiedBusinessUnit = notificationBusinessUnit &&
          buData.some((bu) => String(bu.id) === notificationBusinessUnit)
          ? notificationBusinessUnit
          : ''
        if (scopeType === 'organization' || scopeType === 'branch') {
          // Scoped users are fixed to the first allowed BU from scoped loader.
          setSelectedBusinessUnit(notifiedBusinessUnit || (buData[0]?.id ? String(buData[0].id) : ''))
        } else {
          // Keep previous selection when still valid; otherwise default first.
          setSelectedBusinessUnit((prev) =>
            notifiedBusinessUnit ||
              (buData.some((bu) => String(bu.id) === prev)
                ? prev
                : (buData[0]?.id ? String(buData[0].id) : ''))
          )
        }
        if (notifiedBusinessUnit) {
          setNotificationBusinessUnit('')
          sessionStorage.removeItem('erp:workflow-business-unit')
        }
      } catch (err: any) {
        console.error('[OpeningBalancePage] Error fetching business units:', err)
        setBusinessUnits([])
        setBusinessUnitsData([])
      } finally {
        setIsBusyLoadingBU(false)
      }
    }
    
    fetchBusinessUnits()
  }, [scopeType, notificationBusinessUnit])

  // Set default business unit on first load
  React.useEffect(() => {
    if (businessUnits.length > 0 && !selectedBusinessUnit) {
      setSelectedBusinessUnit(businessUnits[0].id)
    }
  }, [businessUnits, selectedBusinessUnit])

  // Get branches based on selected business unit
  const [branches, setBranches] = useState<Array<{ id: string; name: string; code?: string }>>([])
  const [selectedBranch, setSelectedBranch] = useState<string>('')
  const [isBusyLoadingBranches, setIsBusyLoadingBranches] = useState(false)
  const [openingBalanceSeqCode, setOpeningBalanceSeqCode] = useState<string>('')
  const [seqRow, setSeqRow] = useState<DocumentSequencingRow | null>(null)
  const [seqSeed, setSeqSeed] = useState<number>(0)
  const [seqBranchId, setSeqBranchId] = useState<string | undefined>(undefined)

  // Fetch branches when business unit changes (user-scoped)
  React.useEffect(() => {
    const fetchBranches = async () => {
      if (!selectedBusinessUnit) {
        setBranches([])
        setSelectedBranch('')
        return
      }

      try {
        setIsBusyLoadingBranches(true)
        const branchData = await loadBranchesForUser(selectedBusinessUnit)
        
        const formattedBranches = branchData.map((br: BranchData) => ({
          id: br.id || '',
          name: br.name,
          code: br.code
        }))
        
        setBranches(formattedBranches)
        if (scopeType === 'branch') {
          // Branch-scoped users are fixed to the first allowed branch from scoped loader.
          setSelectedBranch(formattedBranches[0]?.id ? String(formattedBranches[0].id) : '')
        } else {
          // Keep previous branch selection only if still valid for this BU.
          // If there is exactly one branch available, select it automatically.
          setSelectedBranch((prev) => {
            if (formattedBranches.some((br) => String(br.id) === prev)) return prev
            if (formattedBranches.length === 1) return String(formattedBranches[0].id)
            return ''
          })
        }
      } catch (err: any) {
        console.error('[OpeningBalancePage] Error fetching branches:', err)
        setBranches([])
        setSelectedBranch('')
      } finally {
        setIsBusyLoadingBranches(false)
      }
    }

    fetchBranches()
  }, [selectedBusinessUnit, scopeType])

  useEffect(() => {
    if (!globalSearchTarget || isBusyLoadingBU || fiscalYearsLoading) return

    const businessUnit = businessUnitsData.find(
      (item) => String(item.id) === globalSearchTarget.businessUnitId,
    )
    if (!businessUnit) {
      clearGlobalSearchTarget()
      return
    }

    const targetBusinessUnitId = String(businessUnit.id)
    if (selectedBusinessUnit !== targetBusinessUnitId) {
      setSelectedBusinessUnit(targetBusinessUnitId)
      return
    }

    if (globalSearchTarget.fiscalYearId && selectedFiscalYearId !== globalSearchTarget.fiscalYearId) {
      setSelectedFiscalYearId(globalSearchTarget.fiscalYearId)
      return
    }
    if (globalSearchTarget.branchId && isBusyLoadingBranches) return

    if (globalSearchTarget.branchId) setSelectedBranch(globalSearchTarget.branchId)
    setSearchTerm(globalSearchTarget.sequenceCode || globalSearchTarget.recordName || '')
    setPage(1)
    clearGlobalSearchTarget()
  }, [
    globalSearchTarget,
    isBusyLoadingBU,
    fiscalYearsLoading,
    businessUnitsData,
    selectedBusinessUnit,
    selectedFiscalYearId,
    setSelectedFiscalYearId,
    isBusyLoadingBranches,
    clearGlobalSearchTarget,
  ])

  /**
   * Load sequencing for Opening Balance (menu_id=1102) using the same approach as Payments:
   * - Resolve BU-level row first
   * - If branch_wise=true, resolve branch-level row or start fresh branch seed
   */
  const handleLoadSequence = async (businessUnitId?: string, branchId?: string) => {
    if (!businessUnitId || isEditMode) {
      setOpeningBalanceSeqCode('')
      setSeqRow(null)
      setSeqSeed(0)
      setSeqBranchId(undefined)
      return
    }

    try {
      const selectedBU = businessUnitsData.find((bu) => bu.id === businessUnitId)
      const buOrgId = (selectedBU as any)?.org_id || (typeof window !== 'undefined' ? (window.localStorage.getItem('current_org_id') || '') : '')
      if (!buOrgId) {
        setOpeningBalanceSeqCode('')
        setSeqRow(null)
        setSeqSeed(0)
        setSeqBranchId(undefined)
        return
      }

      const buRows = await getDocumentSequencing(buOrgId, businessUnitId)
      if (!buRows || buRows.length === 0) {
        setOpeningBalanceSeqCode('')
        setSeqRow(null)
        setSeqSeed(0)
        setSeqBranchId(undefined)
        return
      }

      // Match by menu_id first, then opening-balance specific prefixes/types.
      let buRow =
        buRows.find((r) => r.menu_id === 1102 || String(r.menu_id) === '1102') ||
        buRows.find((r) => (r.prefix || '').trim().toUpperCase() === 'OB') ||
        buRows.find((r) => (r.document_type || '').trim().toLowerCase().includes('opening') && (r.document_type || '').trim().toLowerCase().includes('balance'))

      if (!buRow) {
        setOpeningBalanceSeqCode('')
        setSeqRow(null)
        setSeqSeed(0)
        setSeqBranchId(undefined)
        return
      }

      let row = buRow
      let effectiveBranchId: string | undefined = undefined

      if (buRow.branch_wise && branchId) {
        const branchRows = await getDocumentSequencing(buOrgId, businessUnitId, branchId)
        const branchRow = branchRows.find((r) => r.menu_id === buRow!.menu_id || r.documentid === buRow!.documentid)
        if (branchRow) {
          row = branchRow
          effectiveBranchId = branchId
        } else {
          const prefixLength = (buRow.seed_value || '').trim().length || 2
          const freshSeed = String(1).padStart(prefixLength, '0')
          row = { ...buRow, seed_value: freshSeed }
          effectiveBranchId = branchId
        }
      } else if (buRow.branch_wise && !branchId) {
        setOpeningBalanceSeqCode('')
        setSeqRow(buRow)
        setSeqSeed(0)
        setSeqBranchId(undefined)
        return
      }

      const prefix = (row.prefix || '').trim()
      const seedStr = (row.seed_value || '').trim()
      const seedNum = parseInt(seedStr, 10) || 0
      const width = seedStr.length || 2
      
      // ✅ Calculate next sequence based on existing voucher numbers
      let nextSeqNum = seedNum
      if (savedOpeningBalances && savedOpeningBalances.length > 0) {
        // Extract max number from existing vouchers with same prefix
        const existingNums = savedOpeningBalances
          .filter(b => b.voucher_number && b.voucher_number.startsWith(prefix))
          .map(b => {
            const match = b.voucher_number?.match(new RegExp(`^${prefix}-?(\\d+)$`))
            return match ? parseInt(match[1], 10) : 0
          })
          .filter(n => !isNaN(n))
        
        if (existingNums.length > 0) {
          nextSeqNum = Math.max(...existingNums) + 1
        } else {
          nextSeqNum = seedNum
        }
      }
      
      const seedPadded = String(nextSeqNum).padStart(width, '0')
      const newCode = prefix && seedStr ? `${prefix}-${seedPadded}` : (prefix || seedPadded || '')

      setSeqRow(row)
      setSeqSeed(nextSeqNum)
      setSeqBranchId(effectiveBranchId)
      // ✅ CHANGED: Don't pre-set openingBalanceSeqCode since backend now generates voucher number at creation time
      // via reserveVoucherNumber() → generateDocumentNumberByMenuId()
      setOpeningBalanceSeqCode('')
    } catch (err) {
      console.error('[OpeningBalancePage] Error loading opening balance sequence:', err)
      setOpeningBalanceSeqCode('')
      setSeqRow(null)
      setSeqSeed(0)
      setSeqBranchId(undefined)
    }
  }

  React.useEffect(() => {
    if (!isModalOpen || isEditMode) return
    handleLoadSequence(selectedBusinessUnit, selectedBranch || undefined)
  }, [isModalOpen, isEditMode, selectedBusinessUnit, selectedBranch, businessUnitsData])

  // Filter accounts based on selected business unit - only show leaf accounts (not groups/subgroups)
  const filteredAccounts = useMemo(() => {
    return accounts.filter(acc => 
      acc.businessUnitId === selectedBusinessUnit && !acc.isGroup
    )
  }, [accounts, selectedBusinessUnit])

  const [listWorkflowStatusMap, setListWorkflowStatusMap] =
    useState<WorkflowDocumentStatusMap>({})

  const loadOpeningBalanceWorkflowStatusMap = async (
    refs: string[],
    extraBuIds: string[] = [],
  ): Promise<WorkflowDocumentStatusMap> => {
    const map: WorkflowDocumentStatusMap = {}
    if (!refs.length || !workflowEnabled) return map

    const buIds = new Set<string>()
    if (selectedBusinessUnit) buIds.add(String(selectedBusinessUnit))
    extraBuIds.forEach((id) => {
      if (id) buIds.add(String(id))
    })

    try {
      const scopedBus = await loadBusinessUnitsForUser()
      ;(scopedBus || []).forEach((bu) => {
        if (bu.id) buIds.add(String(bu.id))
      })

      for (const buId of buIds) {
        const pendingRefs = refs.filter((ref) => !map[ref])
        if (!pendingRefs.length) break

        const { map: chunk } = await workflowDocumentAPI.getStatusMapFlexible({
          businessUnitId: buId,
          moduleIds: [11, 8],
          documentId: OPENING_BALANCE_MENU_ID,
          documentReferenceIds: pendingRefs,
        })
        Object.assign(map, chunk)
      }
    } catch (err) {
      console.warn('[OpeningBalancePage] workflow status load failed:', err)
    }
    return map
  }

  const reloadListWorkflowStatuses = React.useCallback(
    async (refs?: string[], extraBuIds: string[] = []) => {
      const balancesForStatus = refs?.length
        ? savedOpeningBalances.filter((b) => b.id && refs.includes(String(b.id)))
        : savedOpeningBalances.filter(
            (b) => b.id && b.business_unit_id === selectedBusinessUnit,
          )

      const byBu = new Map<string, string[]>()
      for (const b of balancesForStatus) {
        const bu = String(b.business_unit_id || selectedBusinessUnit || '')
        if (!bu || !b.id) continue
        if (!byBu.has(bu)) byBu.set(bu, [])
        byBu.get(bu)!.push(String(b.id))
      }

      if (refs?.length && byBu.size === 0) {
        const fallbackBu = extraBuIds[0] || selectedBusinessUnit || ''
        if (fallbackBu) byBu.set(String(fallbackBu), refs.map(String))
      }

      const merged: WorkflowDocumentStatusMap = {}
      for (const [buId, refList] of byBu) {
        const chunk = await loadOpeningBalanceWorkflowStatusMap(refList, [buId])
        Object.assign(merged, chunk)
      }
      setListWorkflowStatusMap((prev) => ({ ...prev, ...merged }))
    },
    [savedOpeningBalances, selectedBusinessUnit, workflowEnabled, user?.id],
  )

  React.useEffect(() => {
    reloadListWorkflowStatuses()
  }, [reloadListWorkflowStatuses])

  React.useEffect(() => {
    const refreshStatuses = () => {
      void reloadListWorkflowStatuses()
    }
    window.addEventListener('erp:workflow-notifications-changed', refreshStatuses)
    return () => {
      window.removeEventListener('erp:workflow-notifications-changed', refreshStatuses)
    }
  }, [reloadListWorkflowStatuses])

  const getWorkflowStatusDisplay = (balance?: SavedOpeningBalance) => {
    const draft = {
      label: getResource('statusDraft', 'Draft'),
      className: 'bg-slate-100 text-slate-700',
    }
    if (!balance?.id) return draft

    if (balance.is_posted) {
      return {
        label: getResource('statusPosted', 'Posted'),
        className: 'bg-red-100 text-red-800',
      }
    }

    if (!workflowEnabled) return draft

    const wf = listWorkflowStatusMap[String(balance.id)]
    if (!wf) return draft

    const action = String(wf.action || '')
      .trim()
      .toLowerCase()
    const status = String(wf.status || '')
      .trim()
      .toLowerCase()

    if (action.includes('send back') || status.includes('send back')) {
      return {
        label: getResource('statusSendBack', 'Send Back'),
        className: 'bg-orange-100 text-orange-800',
      }
    }
    if (status === 'rejected' || action.includes('reject')) {
      return {
        label: getResource('statusReject', 'Reject'),
        className: 'bg-rose-100 text-rose-700',
      }
    }
    if (
      status === 'approved' ||
      (status === 'completed' && action.includes('approve'))
    ) {
      return {
        label: getResource('statusApproved', 'Approved'),
        className: 'bg-green-100 text-green-800',
      }
    }
    if (
      status === 'in progress' ||
      status === 'pending' ||
      status === 'completed' ||
      action.includes('submit')
    ) {
      return {
        label: getResource('statusPendingApproval', 'Pending Approval'),
        className: 'bg-blue-100 text-blue-800',
      }
    }
    return draft
  }

  // Filter saved balances by search term and business unit
  const filteredBalances = useMemo(() => {
    return savedOpeningBalances.filter(balance =>
      String(balance.business_unit_id ?? '') === String(selectedBusinessUnit) &&
      ((balance.voucher_number?.toLowerCase().includes(searchTerm.toLowerCase())) ||
       (balance.reference?.toLowerCase().includes(searchTerm.toLowerCase())))
    )
  }, [savedOpeningBalances, selectedBusinessUnit, searchTerm])

  // Pagination (Sales Invoice style)
  useEffect(() => {
    setPage(1)
  }, [selectedBusinessUnit, selectedBranch, searchTerm, savedOpeningBalances])

  const totalItems = filteredBalances.length
  const startIndex = (page - 1) * PAGE_SIZE
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalItems)
  const paginatedBalances = filteredBalances.slice(startIndex, endIndex)

  // Calculate totals with proper number conversion
  const totalDebit = useMemo(() => {
    return rows.reduce((sum, r) => {
      const debit = parseFloat(String(r.debit)) || 0
      return sum + debit
    }, 0)
  }, [rows])

  const totalCredit = useMemo(() => {
    return rows.reduce((sum, r) => {
      const credit = parseFloat(String(r.credit)) || 0
      return sum + credit
    }, 0)
  }, [rows])
  const totalDebitUnits = rows.reduce(
    (sum, row) => sum + Math.round((Number(row.debit) || 0) * 10_000),
    0,
  )
  const totalCreditUnits = rows.reduce(
    (sum, row) => sum + Math.round((Number(row.credit) || 0) * 10_000),
    0,
  )
  const difference = Math.abs(totalDebitUnits - totalCreditUnits) / 10_000
  const isBalanced = totalDebitUnits === totalCreditUnits
  const unbalancedEntryMessage = getResource(
    'validationEntryNotBalanced',
    'Entry not balanced. Total Debit must equal Total Credit.',
  )

  useEffect(() => {
    const loadOrgSettings = async () => {
      if (!organization?.id) return
      try {
        const settings = await getOrgSettings(String(organization.id))
        if (settings?.costCenterType) {
          setCostCenterType(normalizeCostCenterDisplayLevel(settings.costCenterType))
        }
        if (settings?.dateFormat) {
          setDateFormat('DD-MM-YYYY')
        }
      } catch (err) {
        console.error('[OpeningBalancePage] Failed to load org settings:', err)
      }
    }
    void loadOrgSettings()
  }, [organization?.id])

  const syncCostCentersForRow = async (rowIndex: number, accountId: string) => {
    const rowKey = String(rowIndex)
    if (!selectedBusinessUnit || !accountId) {
      setLineCostCentersMap((prev) => ({ ...prev, [rowKey]: [] }))
      return
    }
    try {
      const centers = await getCostCentersByBusinessUnitAndAccount(selectedBusinessUnit, accountId)
      setLineCostCentersMap((prev) => ({ ...prev, [rowKey]: centers }))
      setRows((currentRows) =>
        currentRows.map((row, i) => {
          if (i !== rowIndex) return row
          if (centers.length === 0) {
            return { ...row, costCenterId: '', costCenterAllocations: [] }
          }
          if (centers.length === 1) {
            const ccId = String(centers[0].id)
            if (row.costCenterId && String(row.costCenterId) === ccId) return row
            if (!row.costCenterId) {
              return { ...row, costCenterId: ccId, costCenterAllocations: [] }
            }
          }
          if (row.costCenterId) {
            const stillValid = centers.some((cc: CostCenterPayload) => String(cc.id) === String(row.costCenterId))
            if (stillValid) return row
          }
          return row
        }),
      )
    } catch (err) {
      console.error('[OpeningBalancePage] Failed to load cost centers for account:', err)
      setLineCostCentersMap((prev) => ({ ...prev, [rowKey]: [] }))
    }
  }

  useEffect(() => {
    if (!selectedBusinessUnit || !costCenterColumnEnabled) return
    rows.forEach((row, idx) => {
      if (row.accountId) void syncCostCentersForRow(idx, row.accountId)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusinessUnit, costCenterColumnEnabled])

  const getLineCostCenters = (rowIndex: number, row: OpeningBalanceRow): CostCenterPayload[] => {
    const mapped = lineCostCentersMap[String(rowIndex)]
    if (mapped?.length) return mapped
    if (row.accountId && selectedBusinessUnit) {
      return costCenters.filter(
        (cc) =>
          cc.business_unit_id === selectedBusinessUnit ||
          (cc as { businessUnitId?: string }).businessUnitId === selectedBusinessUnit ||
          !cc.business_unit_id,
      )
    }
    return costCenters
  }

  const getCostCenterLabel = (rowIndex: number, row: OpeningBalanceRow): string => {
    const options = getLineCostCenters(rowIndex, row)
    const selected = options.find((cc) => String(cc.id) === String(row.costCenterId))
    if (selected?.name) return selected.name
    const fromAll = costCenters.find((cc) => String(cc.id) === String(row.costCenterId))
    return fromAll?.name || ''
  }

  const rowHasTransactionAmount = (row: OpeningBalanceRow): boolean => {
    return (row.debit || 0) > 0 || (row.credit || 0) > 0
  }

  const openAmountsModal = (rowIndex: number, debit: number, credit: number) => {
    setAmountsModalTxn({ rowIndex, debit, credit })
    setAmountsModalRowIndex(rowIndex)
  }

  const closeAmountsModal = () => {
    setAmountsModalRowIndex(null)
    setAmountsModalTxn(null)
  }

  const tryOpenCostCenterModal = (rowIndex: number) => {
    if (!costCenterColumnEnabled) return
    const row = rows[rowIndex]
    if (!row?.costCenterId) return
    if (!isViewOnly && !rowHasTransactionAmount(row)) return
    openAmountsModal(rowIndex, row.debit || 0, row.credit || 0)
  }

  const handleCostCenterAllocationsSave = (allocationRows: CostCenterAllocationRow[]) => {
    if (amountsModalRowIndex === null) return
    setRows((currentRows) =>
      currentRows.map((row, i) => {
        if (i !== amountsModalRowIndex) return row
        const patch: OpeningBalanceRow = {
          ...row,
          costCenterAllocations: allocationRows
            .filter((r) => r.amount > 0)
            .map((r) => ({
              hierarchyNodeId: r.hierarchyNodeId,
              amount: r.amount,
              name: r.name,
            })),
        }
        if (amountsModalTxn?.rowIndex === amountsModalRowIndex) {
          if (amountsModalTxn.debit > 0) {
            patch.debit = amountsModalTxn.debit
            patch.credit = 0
          } else if (amountsModalTxn.credit > 0) {
            patch.credit = amountsModalTxn.credit
            patch.debit = 0
          }
        }
        return patch
      }),
    )
    closeAmountsModal()
  }

  const mapLineAllocationsForApi = (row: OpeningBalanceRow) =>
    (row.costCenterAllocations || []).map((r) => ({
      hierarchy_node_id: r.hierarchyNodeId,
      amount: r.amount ?? 0,
    }))

  const validateCostCenterAllocations = (): string | null => {
    if (!costCenterColumnEnabled) return null
    for (const row of rows) {
      if (!row.costCenterId) continue
      const debit = row.debit || 0
      const credit = row.credit || 0
      const allocatedTotal = (row.costCenterAllocations || []).reduce((sum, r) => sum + (r.amount || 0), 0)
      if (!isCostCenterAllocationWithinLimit(allocatedTotal, debit, credit, decimalPlaces)) {
        const account = accounts.find((a) => a.id === row.accountId)
        const accountLabel = account ? `${account.code} — ${account.name}` : 'Unknown account'
        return `Cost center allocation for ${accountLabel} cannot exceed the line debit or credit amount.`
      }
    }
    return null
  }

  const selectAccountForRow = (rowIndex: number, accountId: string, accountCode: string) => {
    setRows((prev) =>
      prev.map((row, i) =>
        i === rowIndex
          ? { ...row, accountId, costCenterId: '', costCenterAllocations: [] }
          : row,
      ),
    )
    setSearchInputs((prev) => ({ ...prev, [rowIndex]: accountCode }))
    setOpenDropdowns((prev) => ({ ...prev, [rowIndex]: false }))
    if (costCenterColumnEnabled) {
      void syncCostCentersForRow(rowIndex, accountId)
    }
  }

  const handleDebitCreditBlur = (rowIndex: number, field: 'debit' | 'credit') => {
    if (!costCenterColumnEnabled || isViewOnly) return
    const row = rows[rowIndex]
    if (!row) return
    const amount = field === 'debit' ? row.debit || 0 : row.credit || 0
    const effectiveCcId =
      row.costCenterId ||
      (getLineCostCenters(rowIndex, row).length === 1
        ? String(getLineCostCenters(rowIndex, row)[0].id || '')
        : undefined)
    if (amount > 0 && effectiveCcId) {
      if (!row.costCenterId) {
        setRows((prev) =>
          prev.map((r, i) =>
            i === rowIndex ? { ...r, costCenterId: effectiveCcId, costCenterAllocations: [] } : r,
          ),
        )
      }
      openAmountsModal(
        rowIndex,
        field === 'debit' ? amount : 0,
        field === 'credit' ? amount : 0,
      )
    }
  }

  const addRow = () => setRows([...rows, { accountId: '', debit: 0, credit: 0, narration: '', costCenterId: '' }])
  
  const removeRow = (index: number) => {
    if (rows.length > 1) {
      setRows(rows.filter((_, i) => i !== index))
    }
  }

  const updateRow = (index: number, field: keyof OpeningBalanceRow, value: string | number) => {
    const newRows = [...rows]
    if (field === 'debit' || field === 'credit') {
      const amount = typeof value === 'string' ? parseFloat(value) || 0 : value
      newRows[index] = {
        ...newRows[index],
        [field]: amount,
        [field === 'debit' ? 'credit' : 'debit']: 0,
      }
    } else {
      newRows[index] = { ...newRows[index], [field]: value } as OpeningBalanceRow
    }
    console.log(`[OpeningBalancePage] Updated row ${index}.${field} =`, newRows[index][field], '| Totals: Debit=', newRows.reduce((s, r) => s + (typeof r.debit === 'number' ? r.debit : 0), 0), 'Credit=', newRows.reduce((s, r) => s + (typeof r.credit === 'number' ? r.credit : 0), 0))
    setRows(newRows)
  }

  const handleNewClick = () => {
    // Reset form for new entry
    setRows([{ accountId: '', debit: 0, credit: 0, narration: '', costCenterId: '' }])
    setSearchInputs({})
    setOpenDropdowns({})
    setCostCenterSearchInputs({})
    setOpenCostCenterDropdowns({})
    setVoucherDate(new Date().toISOString().split('T')[0])
    setRemarks('')
    setIsEditMode(false)
    setEditingBalance(null)
    setOpeningBalanceSeqCode('')
    setSeqRow(null)
    setSeqSeed(0)
    setSeqBranchId(undefined)
    setEditModalActionsReady(true)
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    closeAmountsModal()
    setShowPrintPreview(false)
    setIsModalOpen(false)
    setEditModalWorkflowAction(null)
    setEditWorkflowCtx(null)
    setApproverCanPost(false)
    setWorkflowActionBusy(false)
    setWorkflowDocStatus(null)
    setWorkflowReason(null)
    setEditModalActionsReady(true)
    // Reset form after a delay to allow animation
    setTimeout(() => {
      setRows([{ accountId: '', debit: 0, credit: 0, narration: '', costCenterId: '' }])
      setSearchInputs({})
      setOpenDropdowns({})
      setCostCenterSearchInputs({})
      setOpenCostCenterDropdowns({})
      setVoucherDate(new Date().toISOString().split('T')[0])
      setRemarks('')
      setIsEditMode(false)
      setEditingBalance(null)
      setIsLoadingAccountsForEdit(false)
      setOpeningBalanceSeqCode('')
      setSeqRow(null)
      setSeqSeed(0)
      setSeqBranchId(undefined)
    }, 300)
  }

  const buildPrintPayload = (): OpeningBalancePrintPayload => {
    const buName = businessUnitsData.find((b) => b.id === selectedBusinessUnit)?.name || '-'
    const branchName = branches.find((b) => b.id === selectedBranch)?.name || '-'
    return {
      voucherNumber:
        (isEditMode && editingBalance?.voucher_number) || openingBalanceSeqCode || '-',
      voucherDate: voucherDate ? formatDate(voucherDate) : '-',
      businessUnitName: buName,
      branchName,
      remarks: remarks || undefined,
      status: editingBalance?.is_posted ? 'Posted' : 'Draft',
      postedBy: editingBalance?.posted_by,
      postedAt: editingBalance?.posted_at,
      lines: rows.map((row, rowIdx) => {
        const account = accounts.find((a) => a.id === row.accountId)
        const costCenterName =
          costCenters.find(
            (cc) => cc.id === row.costCenterId || cc.code === row.costCenterId,
          )?.name || '-'
        return {
          accountCode: searchInputs[rowIdx] || account?.code || '-',
          accountName: account?.name || '-',
          debit: row.debit,
          credit: row.credit,
          narration: row.narration,
          costCenterName,
        }
      }),
    }
  }

  const handleDownloadPdf = () => {
    const element = document.querySelector('.opening-balance-print-container') as HTMLElement
    if (!element) return
    const voucher = editingBalance?.voucher_number || openingBalanceSeqCode || 'draft'
    const opt = {
      margin: 10,
      filename: `opening-balance-${voucher}.pdf`,
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { orientation: 'portrait' as const, unit: 'mm' as const, format: 'a4' as const },
    }
    html2pdf().set(opt).from(element).save()
  }

  const handleBrowserPrint = () => {
    const element = document.querySelector('.opening-balance-print-container') as HTMLElement
    if (!element) return
    const printWindow = window.open('', '_blank', 'width=900,height=700')
    if (!printWindow) return
    printWindow.document.write(`
      <!DOCTYPE html><html><head><title>Opening Balance</title>
      <style>body{font-family:Arial,sans-serif;margin:24px;} table{width:100%;border-collapse:collapse;} th,td{border:1px solid #ccc;padding:8px;font-size:12px;} th{background:#f5f5f5;}</style>
      </head><body>${element.outerHTML}</body></html>`)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }

  const handlePostToLedger = (balance: SavedOpeningBalance) => {
    console.log('[OpeningBalancePage] Post to Ledger:', balance.id)
    showMessage(`Posting ${balance.voucher_number} to Ledger...`)
    setOpenMenuId(null)
    // TODO: Implement post to ledger API call
  }

  const handleEditBalance = async (balance: SavedOpeningBalance) => {
    console.log('[OpeningBalancePage] Edit Balance:', balance.id)
    setOpenMenuId(null)
    
    try {
      // Fetch the full opening balance with lines
      if (!balance.id) {
        showMessage(getResource('errorInvalidBalanceId', 'Invalid opening balance ID'))
        return
      }

      const fullBalance = await getOpeningBalanceById(balance.id, balance.business_unit_id)
      console.log('[OpeningBalancePage] Fetched full balance:', fullBalance)

      // Set edit mode - set business unit first
      setSelectedBusinessUnit(balance.business_unit_id)
      
      // Fetch accounts for this business unit to ensure they're loaded
      setIsLoadingAccountsForEdit(true)
      try {
        await fetchAccounts(balance.business_unit_id)
        console.log('[OpeningBalancePage] Fetched accounts for business unit:', balance.business_unit_id)
      } finally {
        setIsLoadingAccountsForEdit(false)
      }
      
      setIsEditMode(true)
      setEditingBalance(balance)
      setEditModalWorkflowAction(null)
      setEditWorkflowCtx(null)
      setApproverCanPost(false)
      setWorkflowDocStatus(null)
      setWorkflowReason(null)

      if (isPlanSelectorUser(user?.plan_type)) {
        setEditModalActionsReady(false)
        try {
          const hasObSetup = await detectOpeningBalanceWorkflowForBus([
            String(balance.business_unit_id),
          ])
          setPlanObWorkflowActive(hasObSetup)
          if (!hasObSetup) {
            const hint = await detectWrongFinanceWorkflowHint([
              String(balance.business_unit_id),
            ])
            setWorkflowSetupHint(hint)
          } else {
            setWorkflowSetupHint(null)
          }
          if (useOpeningBalancePlanWorkflow(user?.plan_type)) {
            const match = await loadOpeningBalanceWorkflowMatch(
              [String(balance.business_unit_id)],
              balance.id ? String(balance.id) : undefined,
            )
            if (match) {
              setEditModalWorkflowAction(match.action)
              setWorkflowDocStatus(match.workflowStatus ?? null)
              setWorkflowReason(match.workflowReason ?? null)
              setEditWorkflowCtx({
                businessUnitId: match.businessUnitId,
                moduleId: match.moduleId,
              })
            }
          }
        } catch (workflowErr) {
          console.warn(
            '[OpeningBalancePage] workflow detection failed (non-blocking):',
            workflowErr,
          )
          setPlanObWorkflowActive(false)
          setWorkflowSetupHint(null)
          setEditModalWorkflowAction(null)
          setEditWorkflowCtx(null)
          setWorkflowReason(null)
        } finally {
          setEditModalActionsReady(true)
        }
      } else {
        setEditModalActionsReady(true)
      }

      setSelectedBranch(balance.branch_id || '') // Restore saved branch
      setVoucherDate(formatDateForInput(balance.voucher_date))
      setRemarks(balance.remarks || '')
      
      // Populate rows from fetched lines
      if (fullBalance.lines && Array.isArray(fullBalance.lines) && fullBalance.lines.length > 0) {
        const formattedRows: OpeningBalanceRow[] = fullBalance.lines.map((line: any) => ({
          accountId: line.account_id,
          debit: line.debit || 0,
          credit: line.credit || 0,
          narration: line.narration || '',
          costCenterId: line.cost_center_id || '',
          costCenterAllocations: Array.isArray(line.cost_center_allocations)
            ? line.cost_center_allocations.map((r: { hierarchy_node_id: string; amount?: number; node_name?: string }) => ({
                hierarchyNodeId: r.hierarchy_node_id,
                amount: Number(r.amount) || 0,
                name: r.node_name,
              }))
            : undefined,
        }))
        setRows(formattedRows)
        
        // Populate search inputs with saved account codes and names
        const newSearchInputs: Record<number, string> = {}
        const newCostCenterSearchInputs: Record<number, string> = {}
        fullBalance.lines.forEach((line: any, idx: number) => {
          // Try to get account code and name from line data
          const accountCode = line.account_code || line.code || ''
          const accountName = line.account_name || line.name || ''
          
          if (accountCode && accountName) {
            newSearchInputs[idx] = accountCode
            console.log(`[OpeningBalancePage] Loaded search input ${idx}: ${accountCode}`)
          } else if (line.account_id) {
            // Fallback: look up from accounts list
            const account = accounts.find(a => a.id === line.account_id)
            if (account) {
              newSearchInputs[idx] = account.code
              console.log(`[OpeningBalancePage] Loaded search input ${idx} from accounts list: ${account.code}`)
            }
          }

          // Load cost center code if available
          if (line.cost_center_id) {
            const costCenter = costCenters.find((cc: any) => cc.id === line.cost_center_id || cc.code === line.cost_center_id)
            if (costCenter) {
              newCostCenterSearchInputs[idx] = costCenter.name || ''
              console.log(`[OpeningBalancePage] Loaded cost center ${idx}: ${costCenter.name}`)
            }
          }
        })
        setSearchInputs(newSearchInputs)
        setCostCenterSearchInputs(newCostCenterSearchInputs)
        if (costCenterColumnEnabled) {
          formattedRows.forEach((row, idx) => {
            if (row.accountId) void syncCostCentersForRow(idx, row.accountId)
          })
        }
      } else {
        setRows([{ accountId: '', debit: 0, credit: 0, narration: '', costCenterId: '' }])
        setSearchInputs({})
        setCostCenterSearchInputs({})
      }
      
      setOpenDropdowns({})
      setOpenCostCenterDropdowns({})
      
      setIsModalOpen(true)
    } catch (err) {
      console.error('[OpeningBalancePage] Error fetching opening balance for edit:', err)
      showMessage(getResource('errorFailedLoadBalance', 'Failed to load opening balance for editing'))
    }
  }

  /** Open opening balance from email approval link (?workflowRef=...). */
  const deepLinkOpenedRef = useRef(false)
  React.useEffect(() => {
    if (deepLinkOpenedRef.current) return
    const ref = sessionStorage.getItem('erp:opening-balance-workflow-ref')
    if (!ref?.trim()) return
    deepLinkOpenedRef.current = true
    sessionStorage.removeItem('erp:opening-balance-workflow-ref')

    const openFromWorkflowLink = async () => {
      try {
        const full = await getOpeningBalanceById(ref.trim())
        const balance: SavedOpeningBalance = {
          id: ref.trim(),
          business_unit_id: String(full?.business_unit_id ?? full?.businessUnitId ?? ''),
          branch_id: full?.branch_id ?? full?.branchId,
          voucher_number:
            full?.voucher_number ?? full?.voucher_no ?? full?.voucherNo ?? `OB-${ref.trim()}`,
          voucher_date: full?.voucher_date ?? full?.transaction_date ?? new Date().toISOString(),
          total_debit: Number(full?.total_debit ?? 0),
          total_credit: Number(full?.total_credit ?? 0),
          is_posted: Boolean(full?.is_posted),
          is_balanced: Boolean(full?.is_balanced ?? true),
          remarks: full?.remarks,
          transaction_type: full?.transaction_type ?? 'Opening Balance',
          created_at: full?.created_at ?? new Date().toISOString(),
          updated_at: full?.updated_at ?? new Date().toISOString(),
        }
        if (!balance.business_unit_id) {
          showMessage('Could not open this opening balance from the approval link.')
          return
        }
        await handleEditBalance(balance)
      } catch (err) {
        console.warn('[OpeningBalancePage] workflow deep-link open failed:', err)
        showMessage('Could not open the opening balance from the approval link.')
      }
    }

    void openFromWorkflowLink()
  }, [])

  const handleDeleteBalance = async (balance: SavedOpeningBalance) => {
    console.log('[OpeningBalancePage] Delete Balance:', balance.id)
    // Open confirmation dialog instead of window.confirm
    setDeleteConfirm({ isOpen: true, balance })
  }

  const handleConfirmDelete = async () => {
    const balance = deleteConfirm.balance
    if (!balance) return

    try {
      setIsDeletingBalance(true)
      setOpenMenuId(null)
      
      // Call the delete API using the proper service
      if (!balance.id) {
        throw new Error('Opening balance ID is missing')
      }
      
      await deleteOpeningBalance(balance.id)
      
      // Remove from list after successful deletion
      setSavedOpeningBalances(savedOpeningBalances.filter(b => b.id !== balance.id))
      
      // Show success message using dialog
      setValidationConfirm({
        isOpen: true,
        message: getResource('messageOpeningBalanceDeleted', 'Opening balance deleted successfully'),
        onConfirm: () => {
          setValidationConfirm({ isOpen: false, message: '', onConfirm: () => { } })
        }
      })
      
      setDeleteConfirm({ isOpen: false, balance: null })
    } catch (error) {
      console.error('[OpeningBalancePage] Error deleting opening balance:', error)
      setValidationConfirm({
        isOpen: true,
        message: getResource('errorGeneric', 'Error: {error}').replace('{error}', String(error)),
        onConfirm: () => {
          setValidationConfirm({ isOpen: false, message: '', onConfirm: () => { } })
        }
      })
    } finally {
      setIsDeletingBalance(false)
    }
  }

  const handleSaveCostCenter = async (payload: any) => {
    try {
      console.log('[OpeningBalancePage] Cost Center saved:', payload)
      setIsCostCenterModalOpen(false)
      
      // Refresh cost centers list after saving
      if (selectedBusinessUnit) {
        const updatedCostCenters = await getCostCentersByBusinessUnit(selectedBusinessUnit)
        setCostCenters(updatedCostCenters || [])
      showMessage(getResource('messageCostCenterAdded', 'Cost Center added successfully'))
      }
    } catch (err) {
      console.error('[OpeningBalancePage] Error saving cost center:', err)
      const errorMsg = err instanceof Error ? err.message : 'Failed to save cost center'
      window.alert(`Error: ${errorMsg}`)
    }
  }

  /** Advanced plan maker only: Gmail to approver users.email after create or update. */
  const sendOpeningBalanceApproverEmail = (
    documentReferenceId: string,
    ctx: { businessUnitId: string; moduleId: number },
  ) => {
    if (!hasAdvancedWorkflowEmailPlan(user?.plan_type)) return
    void workflowDocumentAPI
      .notifyApprover({
        businessUnitId: ctx.businessUnitId,
        moduleId: ctx.moduleId,
        documentId: OPENING_BALANCE_MENU_ID,
        documentReferenceId,
      })
      .then((emailRes) => {
        if (emailRes?.sent) {
          console.log('[OpeningBalancePage] approval email sent to', emailRes.to)
        } else if (!emailRes?.skipped) {
          console.warn('[OpeningBalancePage] approval email not sent:', emailRes)
        }
      })
      .catch((emailErr) => {
        console.warn('[OpeningBalancePage] approval email notify failed:', emailErr)
      })
  }

  const submitOpeningBalanceToApprover = async (
    documentReferenceId: string,
    businessUnitId?: string,
  ) => {
    if (!workflowEnabled) return

    const buId =
      businessUnitId ||
      editingBalance?.business_unit_id ||
      selectedBusinessUnit ||
      ''
    const extraBuIds = buId ? [String(buId)] : []
    let ctx = editWorkflowCtx
    if (!ctx) {
      const match = await loadOpeningBalanceWorkflowMatch(
        extraBuIds,
        documentReferenceId,
      )
      ctx = match
        ? { businessUnitId: match.businessUnitId, moduleId: match.moduleId }
        : buId
          ? { businessUnitId: String(buId), moduleId: 11 }
          : null
    }
    if (!ctx?.businessUnitId) {
      console.warn('[OpeningBalancePage] no workflow BU — cannot notify approver')
      return
    }

    try {
      const startRes = await workflowDocumentAPI
        .start({
          businessUnitId: ctx.businessUnitId,
          moduleId: ctx.moduleId,
          documentId: OPENING_BALANCE_MENU_ID,
          documentReferenceId,
          documentAmount: totalDebit,
        })
        .catch(() => ({ started: false, reason: 'start_failed' as const }))

      const workflowStarted =
        startRes?.started === true ||
        (startRes as { reason?: string })?.reason === 'already_started'

      let submittedToApprover = false
      if (workflowStarted) {
        try {
          // Maker submit: advance from step 1 to approver (not final approval).
          const submitRes = await workflowDocumentAPI.approve({
            businessUnitId: ctx.businessUnitId,
            moduleId: ctx.moduleId,
            documentId: OPENING_BALANCE_MENU_ID,
            documentReferenceId,
            action: 'Approve',
          })
          submittedToApprover = submitRes?.success !== false
        } catch (approveErr) {
          console.warn(
            '[OpeningBalancePage] workflow submit to approver failed (sending email anyway):',
            approveErr,
          )
        }
      } else {
        console.warn(
          '[OpeningBalancePage] workflow not started after save (sending email anyway):',
          (startRes as { reason?: string })?.reason,
        )
      }

      // Backend approve already queues Gmail on successful maker submit — avoid duplicate mail.
      if (!submittedToApprover) {
        sendOpeningBalanceApproverEmail(documentReferenceId, ctx)
      }

      void reloadListWorkflowStatuses([documentReferenceId], extraBuIds)
      window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))
    } catch (err) {
      console.warn('[OpeningBalancePage] workflow submit after save failed:', err)
      sendOpeningBalanceApproverEmail(documentReferenceId, ctx)
    }
  }

  const saveOpeningBalance = async () => {
    if (!selectedBusinessUnit) {
      window.alert(getResource('validationSelectBusinessUnit', 'Please select a business unit'))
      return
    }

    const costCenterValidationError = validateCostCenterAllocations()
    if (costCenterValidationError) {
      showMessage(costCenterValidationError)
      return
    }

    // Get full business unit data with org_id
    const selectedBU = businessUnitsData.find(bu => bu.id === selectedBusinessUnit)
    if (!selectedBU) {
      showMessage(getResource('errorBusinessUnitNotFound', 'Selected business unit not found'))
      return
    }

    try {
      // Get organization ID from business unit data
      const orgId = selectedBU.org_id
      const userId = typeof window !== 'undefined' ? (window.localStorage.getItem('current_user_id') || '') : ''

      if (!orgId) {
        window.alert(getResource('errorOrgIdNotFound', 'Organization ID not found in business unit data'))
        return
      }
      
      // Update localStorage with current org_id for consistency
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('current_org_id', orgId)
      }

      // In edit mode, update the opening balance with new lines
      if (isEditMode && editingBalance && editingBalance.id) {
        // Filter rows to exclude empty ones
        const validRows = rows.filter(row => row.accountId)

        if (validRows.length === 0) {
          showMessage(getResource('validationAddAccount', 'Please add at least one account'))
          return
        }

        const updatePayload = {
          lines: validRows.map(row => ({
            accountId: row.accountId,
            debit: row.debit > 0 ? row.debit : 0,
            credit: row.debit > 0 ? 0 : (row.credit || 0),
            narration: row.narration || '',
            costCenterId: row.costCenterId || null,
            cost_center_allocations: mapLineAllocationsForApi(row),
          })),
          remarks: remarks || editingBalance.remarks || '',
          updatedBy: userId || undefined,
          organizationId: orgId,
          transactionDate: voucherDate,
          branchId: selectedBranch || null,
          reference: editingBalance.reference ?? null,
        }

        console.log('[OpeningBalancePage] Updating with payload:', updatePayload)

        // Call API to update opening balance using stored procedure
        const result = await updateOpeningBalance(editingBalance.id, updatePayload)

        if (result.data && result.data.success) {
          window.alert(`Opening balance updated successfully (Voucher: ${editingBalance.voucher_number})`)
          handleCloseModal()
          void fetchScopedOpeningBalances(selectedBusinessUnit).then((balances) => {
            setSavedOpeningBalances(balances || [])
          })
          if (workflowEnabled && editModalWorkflowAction !== 'post') {
            void submitOpeningBalanceToApprover(String(editingBalance.id))
          }
        } else if (result.success) {
          window.alert(`Opening balance updated successfully (Voucher: ${editingBalance.voucher_number})`)
          handleCloseModal()
          void fetchScopedOpeningBalances(selectedBusinessUnit).then((balances) => {
            setSavedOpeningBalances(balances || [])
          })
          if (workflowEnabled && editModalWorkflowAction !== 'post') {
            void submitOpeningBalanceToApprover(String(editingBalance.id))
          }
        } else {
          showMessage(getResource('errorUpdateFailed', `Failed to update: {error}`).replace('{error}', result.message || 'Unknown error'))
        }
        return
      }

      // Filter rows to exclude empty ones
      const validRows = rows.filter(row => row.accountId)

      if (validRows.length === 0) {
        showMessage(getResource('validationAddAccount', 'Please add at least one account'))
        return
      }

      // Create payload for API
      // Note: Backend will now generate voucherNo with proper fiscal year scoping via generateDocumentNumberByMenuId
      // So frontend no longer needs to pass it

      const payload = {
        orgId,
        businessUnitId: selectedBusinessUnit,
        businessUnitName: selectedBU.name,
        transactionDate: voucherDate,
        fiscal_year_id: selectedFiscalYearId || undefined,
        fiscalYearId: selectedFiscalYearId || undefined,
        lines: validRows.map(row => ({
          accountId: row.accountId,
          debit: row.debit > 0 ? row.debit : 0,
          credit: row.debit > 0 ? 0 : (row.credit || 0),
          narration: row.narration || '',
          costCenterId: row.costCenterId || null,
          cost_center_allocations: mapLineAllocationsForApi(row),
        })),
        createdBy: userId || undefined,
        branchId: selectedBranch || null, // null allowed for optional string | null
        remarks: remarks || undefined // undefined for optional string
      }

      // Debug: Log payload to verify all fields are present
      console.log('[OpeningBalancePage] Saving with payload:', {
        orgId: payload.orgId,
        businessUnitId: payload.businessUnitId,
        branchId: payload.branchId,
        linesCount: payload.lines.length,
        firstLineNarration: payload.lines[0]?.narration,
        firstLineCostCenterId: payload.lines[0]?.costCenterId
      })
      console.log('[OpeningBalancePage] Full payload:', JSON.stringify(payload, null, 2))

      // Call API to create opening balance using stored procedure
      const result = await createOpeningBalance(payload)
      const resultData = result?.data || result
      const savedOpeningBalanceId =
        resultData?.opening_balance_id || resultData?.id || resultData?.journal_id || resultData?.journalId
      const saveSucceeded = Boolean(savedOpeningBalanceId) || resultData?.success === true || result?.status === 'success'

      if (saveSucceeded) {
        const voucherNo =
          resultData?.voucher_no || resultData?.voucherNo || resultData?.voucher_number || resultData?.voucherNumber || `OB-${Date.now()}`
        showMessage(getResource('messageOpeningBalanceSaved', `Opening balance saved successfully (Voucher: {code})`).replace('{code}', voucherNo))

        handleCloseModal()
        void fetchScopedOpeningBalances(selectedBusinessUnit).then((balances) => {
          setSavedOpeningBalances(balances || [])
        })

        // ✅ Submit to workflow if enabled and a valid ID is available
        if (workflowEnabled) {
          const idToSubmit = savedOpeningBalanceId || resultData?.reference || voucherNo
          if (idToSubmit) {
            console.log('[OpeningBalancePage] Submitting balance to approver:', idToSubmit)
            void submitOpeningBalanceToApprover(String(idToSubmit))
          } else {
            console.warn('[OpeningBalancePage] No balance ID found, skipping approver submission')
          }
        } else {
          console.log('[OpeningBalancePage] Workflow not enabled, skipping approver submission')
        }

        if (seqRow && selectedBusinessUnit && !isEditMode) {
          try {
            const nextSeed = seqSeed + 1
            const width = (seqRow.seed_value || '').trim().length || 1
            const nextSeedPadded = String(nextSeed).padStart(width, '0')

            await saveDocumentSequencing({
              orgId,
              businessUnitId: selectedBusinessUnit,
              branchId: seqRow.branch_wise ? (seqBranchId || selectedBranch || undefined) : undefined,
              rows: [{
                ...seqRow,
                seed_value: nextSeedPadded
              }]
            })
          } catch (seqErr) {
            console.error('[OpeningBalancePage] Opening balance saved but failed to update sequence:', seqErr)
            showMessage('Opening balance saved, but sequence was not updated. Please contact admin.')
          }
        }
      } else if (resultData?.status === 'Error' || result?.status === 'Error') {
        showMessage(getResource('errorGeneric', `Error: {error}`).replace('{error}', resultData?.message || result?.message || 'Unknown error'))
      } else {
        showMessage('Opening balance saved successfully')
        
        // Refetch before closing modal
        const balances = await fetchScopedOpeningBalances(selectedBusinessUnit)
        setSavedOpeningBalances(balances || [])
        
        handleCloseModal()
      }
    } catch (err) {
      console.error('Error saving opening balance:', err)
      const errorMsg = err instanceof Error ? err.message : 'Failed to save opening balance'
      showMessage(`Error: ${errorMsg}`)
    }
  }

  const handleApproverWorkflowAction = async (
    action: 'Approve' | 'Reject' | 'Send Back',
    reason?: string,
  ) => {
    if (!editingBalance?.id) {
      showMessage('No opening balance selected for workflow action')
      return
    }

    // ✅ For Reject and Send Back: Use selectedBusinessUnit + Module 11 (Finance) if editWorkflowCtx is not set
    // This allows users to reject/send back even if workflow detection didn't fully populate the context
    const workflowCtx: { businessUnitId: string; moduleId: number } = editWorkflowCtx || {
      businessUnitId: String(selectedBusinessUnit),
      moduleId: 11, // Finance module
    }

    if (!workflowCtx.businessUnitId) {
      showMessage('Business unit not selected for workflow action')
      return
    }

    setWorkflowActionBusy(true)
    try {
      await workflowDocumentAPI
        .start({
          businessUnitId: workflowCtx.businessUnitId,
          moduleId: workflowCtx.moduleId,
          documentId: OPENING_BALANCE_MENU_ID,
          documentReferenceId: String(editingBalance.id),
          documentAmount: totalDebit,
        })
        .catch(() => ({ started: false }))

      const res = await workflowDocumentAPI.approve({
        businessUnitId: workflowCtx.businessUnitId,
        moduleId: workflowCtx.moduleId,
        documentId: OPENING_BALANCE_MENU_ID,
        documentReferenceId: String(editingBalance.id),
        action,
        ...(action === 'Reject' && reason
          ? { rejectionReason: reason }
          : action === 'Send Back' && reason
            ? { actionReason: reason }
            : {}),
      })

      // Reflect the completed action immediately. Email delivery is asynchronous and must
      // never delay the status/button update in the UI.
      const responseStatus = String(res?.status || '').trim()
      if (responseStatus) setWorkflowDocStatus(responseStatus)
      if (action === 'Approve' && responseStatus.toLowerCase() === 'approved') {
        setApproverCanPost(true)
      }

      const docId = String(editingBalance.id)
      void fetchScopedOpeningBalances(selectedBusinessUnit)
        .then((balances) => setSavedOpeningBalances(balances || []))
        .catch((refreshErr) => console.warn('[OpeningBalancePage] status refresh failed:', refreshErr))
      void reloadListWorkflowStatuses(
        [docId],
        ([
          editWorkflowCtx?.businessUnitId || '',
          ...(editingBalance.business_unit_id
            ? [String(editingBalance.business_unit_id)]
            : []),
        ].filter(Boolean) as string[]),
      ).catch((refreshErr) => console.warn('[OpeningBalancePage] workflow list refresh failed:', refreshErr))
      window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))

      if (action === 'Approve') {
        setApproverCanPost(true)
        setWorkflowDocStatus('Approved')
        window.alert(
          res?.message ||
            getResource('workflowApprovedSuccess', 'Approved successfully.'),
        )
        return
      }

      window.alert(
        res?.message ||
          getResource('workflowActionSuccess', '{action} completed.').replace(
            '{action}',
            action,
          ),
      )
      handleCloseModal()
    } catch (err) {
      const raw =
        err instanceof Error ? err.message : getResource('workflowActionFailed', 'Workflow action failed')
      const isMissingWorkflow =
        raw.includes('No active workflow') || raw.includes('Workflow not found')
      if (isMissingWorkflow) {
        console.warn('[OpeningBalancePage] workflow action skipped:', raw)
        showMessage(
          getResource(
            'workflowNotConfigured',
            'Workflow is not configured for this opening balance.',
          ),
        )
      } else {
        window.alert(raw)
      }
    } finally {
      setWorkflowActionBusy(false)
    }
  }

  const handleRejectWorkflowAction = () => {
    const reason = workflowReason?.trim() || ''
    if (!reason) {
      showMessage(
        getResource(
          'validationRejectionReasonRequired',
          'Rejection reason is required.',
        ),
      )
      return
    }
    void handleApproverWorkflowAction('Reject', reason)
  }

  const handleSendBackWorkflowAction = () => {
    const reason = workflowReason?.trim() || ''
    if (!reason) {
      showMessage(
        getResource(
          'validationRejectionReasonRequired',
          'Send-back reason is required.',
        ),
      )
      return
    }
    void handleApproverWorkflowAction('Send Back', reason)
  }

  const handlePostBalance = async () => {
    if (!isEditMode || !editingBalance || !editingBalance.id) {
        showMessage('No opening balance selected for posting')
      return
    }

    if (showPlanPostInModal && !approverCanPost) {
      showMessage(
        getResource(
          'workflowApproveBeforePost',
          'Please click Approved before posting.',
        ),
      )
      return
    }

    if (!isBalanced) {
      showMessage(unbalancedEntryMessage)
      return
    }

    try {
      const userId = typeof window !== 'undefined' ? (window.localStorage.getItem('current_user_id') || '') : ''
      const orgId = typeof window !== 'undefined' ? (window.localStorage.getItem('current_org_id') || '') : ''

      if (!orgId) {
        window.alert(getResource('errorOrgIdNotFound', 'Organization ID not found in business unit data'))
        return
      }

      // Prepare journal entry for posting to journal_entries table
      const journalPayload = {
        org_id: orgId,
        branch_id: selectedBranch || null,
        fiscal_year_id: editingBalance.fiscal_year_id || editingBalance.fiscalYearId || selectedFiscalYearId || undefined,
        voucher_no: editingBalance.voucher_number,
        transaction_date: voucherDate,
        entry_type: 'Opening Balance',
        reference_no: editingBalance.voucher_number,
        description: remarks || editingBalance.remarks || '',
        status: 'Posted',
        created_by: userId || null,
        posted_at: new Date().toISOString()
      }

      console.log('[OpeningBalancePage] Posting balance with payload:', journalPayload)

      // Call API to post opening balance to journal_entries table
      const voucherNo = editingBalance.voucher_number
      await postOpeningBalance(editingBalance.id, journalPayload)

      const balances = await fetchScopedOpeningBalances(selectedBusinessUnit)
      setSavedOpeningBalances(balances || [])
      await reloadListWorkflowStatuses(
        [String(editingBalance.id)],
        [
          editWorkflowCtx?.businessUnitId ||
            editingBalance.business_unit_id ||
            selectedBusinessUnit ||
            '',
        ].filter(Boolean) as string[],
      )

      handleCloseModal()
      window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))
      window.alert(
        getResource(
          'messageOpeningBalancePosted',
          `Opening balance posted successfully (Voucher: ${voucherNo})`,
        ).replace('{voucher}', voucherNo),
      )
    } catch (err) {
      console.error('[OpeningBalancePage] Error posting balance:', err)
      const errorMsg = err instanceof Error ? err.message : 'Failed to post opening balance'
      window.alert(`Error: ${errorMsg}`)
    }
  }

  return (
    <>
      <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={rtl ? 'rtl' : 'ltr'}>
      <div>
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
          <span>Workspace</span><ChevronRight size={12} className={rtl ? 'rotate-180' : ''} aria-hidden="true" />
          <span>Finance</span><ChevronRight size={12} className={rtl ? 'rotate-180' : ''} aria-hidden="true" />
          <strong aria-current="page" className="font-normal">{getResource('pageTitle', 'Opening Balances')}</strong>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="aq-heading !text-2xl">{getResource('pageTitle', 'Opening Balances')}</h1>
            <p className="aq-muted mt-[5px] !text-xs !leading-[18px]">{getResource('pageDescription', 'Manage opening balances for your financial accounts')}</p>
          </div>
          {showNewButton && (
            <button type="button" onClick={handleNewClick} className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
              <Plus size={15} aria-hidden="true" />{getResource('buttonNew', 'New')}
            </button>
          )}
        </div>
      </div>

      <div className="aq-surface flex min-h-[320px] min-w-0 flex-col gap-4 overflow-hidden p-4">
      <div className="flex shrink-0 flex-wrap items-center gap-[9px]">
        <select
          value={selectedBusinessUnit}
          onChange={(e) => {
            setSelectedBusinessUnit(e.target.value)
            setPage(1)
          }}
          className="aq-input h-[38px] !min-h-[38px] min-w-[180px] !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]"
          aria-label={getResource('placeholderSelectBusinessUnit', 'Select Business Unit')}
        >
          <option value="">{getResource('placeholderSelectBusinessUnit', 'Select Business Unit...')}</option>
          {businessUnits.map((bu) => (
            <option key={bu.id} value={bu.id}>
              {bu.name}
            </option>
          ))}
        </select>
        <div className="flex h-[38px] min-w-[220px] flex-1 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
          <Search size={15} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
          <input
            type="text"
            placeholder={getResource('searchPlaceholder', 'Search by voucher number...')}
            className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] !font-[var(--aq-font-sans)] placeholder:!text-[var(--aq-color-muted)] focus:!outline-none focus-visible:!outline-none"
            aria-label={getResource('searchPlaceholder', 'Search by voucher number')}
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setPage(1)
            }}
          />
        </div>
      </div>

      <div className="min-h-[220px] min-w-0 flex-1 overflow-auto rounded-[var(--aq-radius-card)] border border-[var(--aq-color-border)]">
          <table className="aq-table w-full min-w-[760px] border-collapse whitespace-nowrap text-xs text-left rtl:text-right">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderVoucherNumber', 'Voucher Number')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderVoucherDate', 'Voucher Date')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderTotalAmount', 'Total Amount')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderStatus', 'Status')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderIsPosted', 'Is Posted')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableHeaderActions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {paginatedBalances.length > 0 && paginatedBalances.map((balance) => (
                <tr key={balance.id} data-global-search-record={String(balance.id ?? '')}>
                  <td className="aq-code px-[17px] py-2 text-xs text-[var(--aq-color-primary)]">{balance.voucher_number}</td>
                  <td className="px-[17px] py-2 aq-muted">
                    {formatDate(balance.voucher_date)}
                  </td>
                  <td className="aq-code px-[17px] py-2">
                    {Number(balance.total_debit === balance.total_credit && balance.total_debit > 0 ? balance.total_debit : 0).toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces })}
                  </td>
                  <td className="px-[17px] py-2">
                    {(() => {
                      const statusDisplay = getWorkflowStatusDisplay(balance)
                      return (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusDisplay.className}`}
                        >
                          {statusDisplay.label}
                        </span>
                      )
                    })()}
                  </td>
                  <td className="px-[17px] py-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        balance.is_posted
                          ? 'bg-[var(--aq-color-success-soft)] text-[var(--aq-color-success)]'
                          : 'bg-[var(--aq-color-surface-subtle)] text-[var(--aq-color-muted)]'
                      }`}
                    >
                      {balance.is_posted
                        ? getResource('statusYes', 'Yes')
                        : getResource('statusNo', 'No')}
                    </span>
                  </td>
                  <td className="px-[17px] py-2">
                    <div className="flex items-center gap-1">
                      <button type="button" className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" title={getResource('tooltipEdit', 'Edit')} aria-label={getResource('tooltipEdit', 'Edit')} onClick={() => handleEditBalance(balance)}>
                        <Pencil size={18} strokeWidth={1.65} aria-hidden="true" />
                      </button>
                      <button type="button" className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)] disabled:opacity-50" disabled={balance.is_posted} title={getResource('tooltipDelete', 'Delete')} aria-label={getResource('tooltipDelete', 'Delete')} onClick={() => handleDeleteBalance(balance)}>
                        <Trash2 size={18} strokeWidth={1.65} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {paginatedBalances.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-[17px] py-12 text-center">
                    <div className="aq-muted">
                      <p className="text-sm">{getResource('gridNoData', 'No data to display')}</p>
                      <p className="text-xs text-slate-400 mt-1">{getResource('gridNoDataHint', 'Click New to create your first opening balance')}</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination (Sales Invoice style) */}
        {totalItems > 0 && (
          <AqPagination
            currentPage={page}
            pageSize={PAGE_SIZE}
            totalItems={totalItems}
            onPageChange={setPage}
            onInvalidPage={(message) => toast.error(message)}
            labels={{
              showing: getResource('pagination.showing', 'Showing'),
              of: getResource('pagination.of', 'of'),
              itemLabel: getResource('pagination.openingBalances', 'Opening balances'),
              previous: getResource('pagination.previous', 'Previous'),
              next: getResource('pagination.next', 'Next'),
              page: getResource('pagination.page', 'Page'),
              goToPage: getResource('pagination.goToPage', 'Go to page'),
              goToPagePlaceholder: getResource('pagination.goToPagePlaceholder', 'Go to page.'),
              go: getResource('pagination.go', 'Go'),
              invalidPage: (totalPages) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${totalPages}`),
            }}
          />
        )}
      </div>

      {isModalOpen && createPortal(
        <div className="finance-theme-portal fixed inset-0 z-50 flex items-center justify-center bg-[var(--aq-color-overlay)] p-2 backdrop-blur-[2px]">
          <div className="absolute inset-0" onClick={handleCloseModal} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label={getResource('modalTitleCreateOpeningBalance', 'Create Opening Balance')} className="aq-surface relative z-10 flex max-h-[95vh] w-full max-w-6xl flex-col overflow-hidden !rounded-[var(--aq-radius-dialog)] !shadow-[var(--aq-shadow-popover)] font-[var(--aq-font-sans)] text-[var(--aq-color-text)] [&_label]:!text-[var(--aq-color-muted)] [&_input]:!font-[var(--aq-font-sans)] [&_input]:!text-[13px] [&_select]:!font-[var(--aq-font-sans)] [&_select]:!text-[13px] [&_select>option]:!font-[var(--aq-font-sans)] [&_select>option]:!text-[13px] [&_textarea]:!font-[var(--aq-font-sans)] [&_textarea]:!text-[13px]">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--aq-color-border)] px-5 py-4">
              <div className="min-w-0">
                  <div className="aq-heading !m-0 !text-[18px] !leading-[27px]">
                    {isEditMode
                      ? isViewOnly
                        ? getResource('modalTitleViewOpeningBalance', 'View Opening Balance')
                        : getResource('modalTitleEditOpeningBalance', 'Edit Opening Balance')
                      : getResource('modalTitleCreateOpeningBalance', 'Create Opening Balance')}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="aq-muted text-xs">{getResource('pageDescription', 'Manage opening balances for your financial accounts')}</div>
                    {/* ✅ Show Send Back status badge */}
                    {isSentBackWorkflow && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 ml-2">
                        {getResource('statusSendBack', '↩ Send Back')}
                      </span>
                    )}
                  </div>
                </div>
              <div className="flex shrink-0 items-center gap-2">
                {(editingBalance?.id || editingBalance?.is_posted) && (
                  <button
                    type="button"
                    onClick={() => setShowPrintPreview(true)}
                    className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]"
                    title={getResource('buttonPrint', 'Print')}
                  >
                    <Printer className="w-4 h-4" />
                    {getResource('buttonPrint', 'Print')}
                  </button>
                )}
                <button type="button" onClick={handleCloseModal} className="aq-button--quiet grid h-8 w-8 shrink-0 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]" aria-label={getResource('buttonClose', 'Close')}>
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              <div className="border-b pb-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className={SI_LABEL_BLOCK}>{getResource('formLabelBusinessUnit', 'Business Unit')}</label>
                    <select
                      value={selectedBusinessUnit}
                      onChange={(e) => setSelectedBusinessUnit(e.target.value)}
                      disabled={isEditMode || isViewOnly || scopeType === 'organization' || scopeType === 'branch'}
                      className={OPENING_SELECT_CLASS + ' disabled:!cursor-not-allowed'}
                    >
                      <option value="">{getResource('placeholderSelect', '--Select--')}</option>
                      {businessUnits.map((bu) => (
                        <option key={bu.id} value={bu.id}>
                          {bu.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={SI_LABEL_BLOCK}>{getResource('formLabelVoucherNumber', 'Voucher Number')}</label>
                    <input
                      type="text"
                      placeholder={getResource('placeholderAutoGenerated', 'Auto-generated')}
                      value={isEditMode && editingBalance ? editingBalance.voucher_number : openingBalanceSeqCode}
                      className={OPENING_READONLY_CLASS}
                      disabled
                    />
                  </div>

                  <div>
                    <label className={SI_LABEL_BLOCK}>{getResource('formLabelBranch', 'Branch')}</label>
                    <select
                      value={selectedBranch}
                      onChange={(e) => setSelectedBranch(e.target.value)}
                      className={OPENING_SELECT_CLASS + ' disabled:!cursor-not-allowed'}
                      disabled={isBusyLoadingBranches || branches.length === 0 || isViewOnly || scopeType === 'branch'}
                    >
                      <option value="">{getResource('placeholderSelect', '--Select--')}</option>
                      {branches.map((br) => (
                        <option key={br.id} value={br.id}>
                          {br.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={SI_LABEL_BLOCK}>{getResource('formLabelVoucherDate', 'Voucher Date')}</label>
                    <DateInput
                      value={voucherDate}
                      onChange={(e) => setVoucherDate(e.target.value)}
                      disabled={isEditMode || isViewOnly}
                      className={OPENING_FIELD_CLASS + ' disabled:!cursor-not-allowed'}
                    />
                  </div>
                </div>

                <div className="mt-3 md:col-span-2">
                  <label className={SI_LABEL_BLOCK}>{getResource('formLabelRemarks', 'Remarks')}</label>
                  <textarea
                    placeholder={getResource('placeholderRemarks', 'Enter remarks...')}
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    disabled={isViewOnly}
                    className={OPENING_TEXTAREA_CLASS + ' disabled:!cursor-not-allowed'}
                  />
                </div>
              </div>

              {/* Warning message if not balanced */}
              {!isBalanced && (
                <div className="bg-amber-50 border border-amber-200 p-3 rounded flex items-start gap-3 print:hidden">
                  <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={18} />
                  <div>
                    <p className="text-xs text-amber-700">
                      <span className="font-bold">{getResource('warningTitleUnbalanced', 'Unbalanced Entry:')}</span> {getResource('warningMustBalance', 'Opening balances must balance. Current difference: {amount}').replace('{amount}', difference.toLocaleString(undefined, { minimumFractionDigits: decimalPlaces, maximumFractionDigits: decimalPlaces }))}
                    </p>
                  </div>
                </div>
              )}

              {/* ✅ Show info when entry is sent back - maker revising (read-only for the approver) */}
              {isSentBackWorkflow && (
                <div className="bg-amber-50 border border-amber-200 p-3 rounded flex items-start gap-3 print:hidden">
                  <AlertCircle className="text-amber-600 shrink-0 mt-0.5" size={18} />
                  <div>
                    {isNotThisUsersTurn ? (
                      <p className="text-xs text-amber-700">
                        <span className="font-bold">{getResource('statusSendBack', 'Sent Back for Revision:')}</span> {getResource('sendBackViewOnlyExplanation', 'This entry was sent back to the maker. It is currently with the maker and is read-only for you — no edit access until it is resubmitted.')}
                      </p>
                    ) : (
                      <p className="text-xs text-amber-700">
                        <span className="font-bold">{getResource('statusSendBack', 'Sent Back for Revision:')}</span> {getResource('sendBackExplanation', 'This entry was sent back by the approver. Please review and update as needed, then resubmit for approval. Only the Update button is available.')}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {workflowSetupHint && isPlanSelectorUser(user?.plan_type) && (
                <div className="bg-sky-50 border border-sky-200 p-3 rounded flex items-start gap-3 print:hidden">
                  <AlertCircle className="text-sky-600 shrink-0 mt-0.5" size={18} />
                  <p className="text-xs text-sky-800">{workflowSetupHint}</p>
                </div>
              )}

              {/* ✅ Show info if user is plan selector but doesn't have Advanced plan */}
              {isPlanSelectorUser(user?.plan_type) && !usePlanWorkflowButtons && isEditMode && (
                <div className="bg-blue-50 border border-blue-200 p-3 rounded flex items-start gap-3 print:hidden">
                  <AlertCircle className="text-blue-600 shrink-0 mt-0.5" size={18} />
                  <p className="text-xs text-blue-800">
                    Workflow approval is available for <strong>Advanced plan</strong> only. Your current plan is <strong>{user?.plan_type}</strong>. 
                    Please use the standard Save and Post buttons to manage this balance.
                  </p>
                </div>
              )}

              <div className="border rounded-lg overflow-visible print:border-black">
                <table className="w-full text-sm text-left rtl:text-right">
                  <thead className={SI_TABLE_HEAD}>
                    <tr>
                      <th className={SI_FORM_TH}>{getResource('tableHeaderAccount', 'Account')}</th>
                      <th className={SI_FORM_TH}>{getResource('tableHeaderAccountName', 'Account Name')}</th>
                      <th className={SI_FORM_TH}>{getResource('tableHeaderDebit', 'Debit')}</th>
                      <th className={SI_FORM_TH}>{getResource('tableHeaderCredit', 'Credit')}</th>
                      <th className={SI_FORM_TH}>{getResource('tableHeaderNarration', 'Narration')}</th>
                      <th className={SI_FORM_TH}>{getResource('tableHeaderCostCentre', 'Cost Centre')}</th>
                      <th className={SI_FORM_TH + ' w-12'}></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((row, idx) => (
                      <tr key={idx} className="group align-top">
                        <td className="px-0 py-3 w-44 min-w-[11rem] align-top">
                          <div className="relative w-full">
                            <input
                              type="text"
                              placeholder={isLoadingAccountsForEdit ? getResource('placeholderLoadingAccounts', 'Loading accounts...') : getResource('placeholderSearchAccount', 'Search Account...')}
                              className="h-10 w-full bg-slate-50 border border-slate-200 rounded-lg text-sm px-2 outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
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
                                      selectAccountForRow(idx, selectedAcc.id, selectedAcc.code)
                                    }
                                    break
                                  case 'Escape':
                                    e.preventDefault()
                                    setOpenDropdowns({ ...openDropdowns, [idx]: false })
                                    break
                                }
                              }}
                              disabled={isLoadingAccountsForEdit || isViewOnly}
                            />
                            {openDropdowns[idx] && (
                              <div className="absolute top-full left-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-30 max-h-72 w-max min-w-[18rem] overflow-y-auto">
                                {isLoadingAccountsForEdit ? (
                                  <div className="px-3 py-2 text-sm text-slate-500">Loading accounts...</div>
                                ) : (
                                  <>
                                    {filteredAccounts
                                      .filter(acc => 
                                        acc.code.toLowerCase().includes((searchInputs[idx] || '').toLowerCase()) ||
                                        acc.name.toLowerCase().includes((searchInputs[idx] || '').toLowerCase())
                                      )
                                      .map((acc, accIndex) => (
                                        <div
                                          key={acc.id}
                                          className={`px-3 py-2 cursor-pointer text-sm ${
                                            accIndex === selectedAccountIndex[idx] ? 'bg-sky-500 text-white' : 'hover:bg-sky-50'
                                          }`}
                                          onClick={() => selectAccountForRow(idx, acc.id, acc.code)}
                                        >
                                          {acc.code} - {acc.name}
                                        </div>
                                      ))}
                                    {filteredAccounts.filter(acc => 
                                      acc.code.toLowerCase().includes((searchInputs[idx] || '').toLowerCase()) ||
                                      acc.name.toLowerCase().includes((searchInputs[idx] || '').toLowerCase())
                                    ).length === 0 && (
                                      <div className="px-3 py-2 text-sm text-slate-500">No accounts found</div>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top text-slate-600 min-w-[220px]">
                          {(() => {
                            // Try to find account from filtered accounts first
                            const account = filteredAccounts.find(a => a.id === row.accountId)
                            if (account) {
                              return account.name
                            }
                            // Fallback to full accounts list
                            const fullAccount = accounts.find(a => a.id === row.accountId)
                            return fullAccount ? fullAccount.name : '-'
                          })()}
                        </td>
                        <td className="px-3 py-3 align-top">
                          <input
                            type="number"
                            className="h-8 w-full bg-slate-50 border-none rounded-lg text-sm px-2 outline-none focus:ring-2 focus:ring-sky-500/20 text-right font-mono disabled:opacity-50"
                            value={row.debit || ''}
                            onChange={(e) => updateRow(idx, 'debit', parseFloat(e.target.value) || 0)}
                            onBlur={() => handleDebitCreditBlur(idx, 'debit')}
                            disabled={isViewOnly}
                          />
                        </td>
                        <td className="px-3 py-3 align-top">
                          <input
                            type="number"
                            className="h-8 w-full bg-slate-50 border-none rounded-lg text-sm px-2 outline-none focus:ring-2 focus:ring-sky-500/20 text-right font-mono disabled:opacity-50"
                            value={row.credit || ''}
                            onChange={(e) => updateRow(idx, 'credit', parseFloat(e.target.value) || 0)}
                            onBlur={() => handleDebitCreditBlur(idx, 'credit')}
                            disabled={isViewOnly}
                          />
                        </td>
                        <td className="px-3 py-3 align-top">
                          <input
                            type="text"
                            placeholder={getResource('placeholderAddNote', 'Add note...')}
                            value={row.narration || ''}
                            onChange={(e) => updateRow(idx, 'narration', e.target.value)}
                            disabled={isViewOnly}
                            className="h-8 w-full bg-slate-50 border-none rounded-lg text-sm px-2 outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-50"
                          />
                        </td>
                        <td className="px-3 py-3 align-top min-w-[10rem]">
                          <div className="relative w-full min-w-0">
                            {!costCenterColumnEnabled ? (
                              <select
                                disabled
                                value={row.costCenterId ? String(row.costCenterId) : ''}
                                className="h-8 w-full min-w-0 bg-slate-100 border border-slate-200 rounded-lg text-sm px-2 text-slate-500 cursor-not-allowed truncate"
                                title={getResource(
                                  'costCenterAdvancedPlanOnly',
                                  'Cost center is available for Advanced plan and Administrator users only',
                                )}
                              >
                                <option value="">
                                  {row.costCenterId
                                    ? getCostCenterLabel(idx, row)
                                    : getResource('placeholderCostCenter', '-- Select CC --')}
                                </option>
                                {row.costCenterId ? (
                                  <option value={String(row.costCenterId)}>
                                    {getCostCenterLabel(idx, row)}
                                  </option>
                                ) : null}
                              </select>
                            ) : row.costCenterId ? (
                              <div className="relative h-8 w-full min-w-0">
                                <input
                                  type="text"
                                  readOnly
                                  value={getCostCenterLabel(idx, row)}
                                  onClick={() => tryOpenCostCenterModal(idx)}
                                  className={`absolute inset-0 w-full min-w-0 border border-slate-200 rounded-lg text-sm px-2 truncate outline-none focus:ring-2 focus:ring-sky-500/20 ${
                                    isViewOnly
                                      ? 'bg-slate-50 text-slate-700 cursor-pointer pr-2'
                                      : 'bg-white cursor-pointer hover:bg-slate-50 pr-7'
                                  }`}
                                  disabled={!row.accountId}
                                  title={
                                    isViewOnly
                                      ? 'Click to view amounts by level'
                                      : rowHasTransactionAmount(row)
                                        ? 'Click to enter amounts by level'
                                        : 'Enter debit or credit amount first'
                                  }
                                />
                                {!isViewOnly && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRows((prev) =>
                                        prev.map((r, i) =>
                                          i === idx
                                            ? { ...r, costCenterId: '', costCenterAllocations: [] }
                                            : r,
                                        ),
                                      )
                                    }
                                    className="absolute right-1 top-1/2 z-10 -translate-y-1/2 px-1 text-xs text-slate-500 hover:text-slate-700"
                                    title="Change cost center"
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
                                  setRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? { ...r, costCenterId: ccId, costCenterAllocations: [] }
                                        : r,
                                    ),
                                  )
                                }}
                                className="h-8 w-full min-w-0 bg-slate-50 border border-slate-200 rounded-lg text-sm px-2 outline-none focus:ring-2 focus:ring-sky-500/20 disabled:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-500 disabled:opacity-50"
                                disabled={isViewOnly || !row.accountId}
                              >
                              <option value="">
                                {!row.accountId
                                  ? 'Select account first'
                                  : getLineCostCenters(idx, row).length === 0
                                    ? 'No cost center for this account'
                                    : '-- Select CC --'}
                              </option>
                              {getLineCostCenters(idx, row).map((cc) => (
                                <option key={cc.id || cc.code} value={cc.id || cc.code || ''}>
                                  {cc.name}
                                </option>
                              ))}
                            </select>
                            )}
                            {costCenterColumnEnabled &&
                              row.costCenterId &&
                              (row.costCenterAllocations?.length ?? 0) > 0 && (
                                <p
                                  className="pointer-events-none absolute left-0 top-full mt-0.5 truncate text-[11px] leading-4 text-slate-500"
                                  title={getCostCenterLabel(idx, row)}
                                >
                                  {row.costCenterAllocations!.length} level amount(s) entered
                                </p>
                              )}
                          </div>
                        </td>
                        <td className="px-3 py-3 align-top">
                          {!isViewOnly && (
                            <button 
                              onClick={() => removeRow(idx)}
                              className="text-slate-300 hover:text-rose-500 transition-colors"
                              title={getResource('tooltipDeleteRow', 'Delete row')}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 font-bold text-slate-900 border-t-2 print:bg-white">
                    <tr>
                      <td className="px-2 py-4 print:py-3 print:hidden">
                        <button
                          type="button"
                          onClick={addRow}
                          disabled={isViewOnly}
                          className={SI_ADD_LINE_BTN + ' disabled:opacity-50 disabled:cursor-not-allowed'}
                        >
                          <Plus size={14} /> {getResource('buttonAddRow', 'Add Row')}
                        </button>
                      </td>
                      <td className="px-3 py-4 print:py-3 font-semibold">{getResource('labelTotal', 'Total')}</td>
                      <td className="px-3 py-4 print:py-3 text-right font-mono">{formatNumber(totalDebit)}</td>
                      <td className="px-3 py-4 print:py-3 text-right font-mono">{formatNumber(totalCredit)}</td>
                      <td colSpan={2} className="print:hidden"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {(editModalWorkflowAction === 'post' || isViewOnly || Boolean(workflowReason)) && (
                <div className="print:hidden">
                  <label className={SI_LABEL_BLOCK} htmlFor="opening-balance-workflow-reason">
                    {getResource('workflowReasonLabel', 'Reason')} *
                  </label>
                  <textarea
                    id="opening-balance-workflow-reason"
                    value={workflowReason || ''}
                    onChange={(e) => setWorkflowReason(e.target.value)}
                    disabled={isViewOnly}
                    readOnly={isViewOnly}
                    rows={2}
                    className={OPENING_TEXTAREA_CLASS + ' min-h-[4rem] resize-y disabled:!cursor-not-allowed'}
                  />
                </div>
              )}

              {/* Note */}
              {/* <div className="mt-3 text-sm text-slate-600 print:hidden">
                <div>Note: Generated Opening Journal Entry will be stored with other journal entries and can be reviewed under Finance - Journal Entry.</div>
              </div> */}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--aq-color-border)] bg-[var(--aq-color-surface-subtle)] px-5 py-4">
              <button type="button" onClick={handleCloseModal} className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs !font-medium !leading-[18px]">
                {editingBalance?.is_posted || isViewOnly
                  ? getResource('buttonClose', 'Close')
                  : getResource('buttonCancel', 'Cancel')}
              </button>
              {editingBalance?.is_posted ? (
                <span className="text-sm text-emerald-600 font-semibold">
                  {getResource('statusPosted', '✓ Posted')}
                </span>
              ) : (
                <>
                  {/* Approver (workflow 'post'): Show 4 workflow buttons only */}
                  {usePlanWorkflowButtons && editModalWorkflowAction === 'post' && editModalActionsReady && !isViewOnly && isEditMode && (
                    <>
                      <button
                        type="button"
                        disabled={workflowActionBusy || isWorkflowApprovedForPost}
                        onClick={handleRejectWorkflowAction}
                        className="px-3 py-2 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm border border-rose-200 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors"
                        title={isWorkflowApprovedForPost ? 'Entry already approved - only Post is available' : 'Reject this entry'}
                      >
                        {getResource('buttonReject', 'Reject')}
                      </button>
                      <button
                        type="button"
                        disabled={workflowActionBusy || isWorkflowApprovedForPost}
                        onClick={() => handleApproverWorkflowAction('Approve')}
                        className="px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        title={isWorkflowApprovedForPost ? 'Entry already approved' : 'Approve this entry'}
                      >
                        {getResource('buttonApproved', 'Approved')}
                      </button>
                      <button
                        type="button"
                        disabled={workflowActionBusy || isWorkflowApprovedForPost}
                        onClick={handleSendBackWorkflowAction}
                        className="px-3 py-2 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 text-sm border border-amber-200 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors"
                        title={isWorkflowApprovedForPost ? 'Entry already approved - only Post is available' : 'Send back for revision'}
                      >
                        {getResource('buttonSendBack', 'Send Back')}
                      </button>
                      <button
                        type="button"
                        onClick={handlePostBalance}
                        disabled={workflowActionBusy || !approverCanPost || !isBalanced}
                        className={SI_BTN_POST + ' flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed'}
                        title={
                          !approverCanPost
                            ? getResource('workflowApproveBeforePost', 'Please click Approved before posting.')
                            : !isBalanced
                              ? getResource('errorCannotPostUnbalanced', 'Cannot post unbalanced entry. Difference: {amount}').replace('{amount}', formatNumber(difference))
                              : getResource('buttonPostTitle', 'Post to Journal')
                        }
                      >
                        <Save size={16} />
                        <span>{getResource('buttonPost', 'Post')}</span>
                      </button>
                    </>
                  )}

                  {/* Maker (workflow 'update') in edit mode: Show Update button only */}
                  {usePlanWorkflowButtons && isEditMode && editModalWorkflowAction === 'update' && editModalActionsReady && !isViewOnly && (
                    <button type="button" onClick={saveOpeningBalance} className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
                      <Save size={16} />
                      <span>{getResource('buttonUpdate', 'Update')}</span>
                    </button>
                  )}

                  {/* Advanced workflow maker: new documents can only be saved;
                      saveOpeningBalance submits them to the configured approver. */}
                  {usePlanWorkflowButtons && !isEditMode && editModalActionsReady && !isViewOnly && (
                    <button type="button" onClick={saveOpeningBalance} className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
                      <Save size={16} />
                      <span>{getResource('buttonSave', 'Save')}</span>
                    </button>
                  )}

                  {/* Non-workflow users: Show Update and Post buttons (unless sent back) */}
                  {!isAdvancedWorkflowContext && editModalActionsReady && !isViewOnly && (
                    <>
                      <button type="button" onClick={saveOpeningBalance} className="aq-button aq-button--success inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]">
                        <Save size={16} />
                        <span>{isEditMode ? getResource('buttonUpdate', 'Update') : getResource('buttonSave', 'Save')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePostBalance}
                        disabled={!isBalanced}
                        className={SI_BTN_POST + ' flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed'}
                        title={
                          !isBalanced
                            ? getResource('errorCannotPostUnbalanced', 'Cannot post unbalanced entry. Difference: {amount}').replace('{amount}', formatNumber(difference))
                            : getResource('buttonPostTitle', 'Post to Journal')
                        }
                      >
                        <Save size={16} />
                        <span>{getResource('buttonPost', 'Post')}</span>
                      </button>
                    </>
                  )}

                  {isRejectedWorkflow && (
                    <span className="text-sm text-rose-600 font-semibold">
                      {getResource('statusRejected', '✗ Rejected')}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}

      {showPrintPreview && (
        <div className="fixed inset-0 bg-black/75 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[95vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-bold">
                {getResource('printOpeningBalancePreview', 'Opening Balance Preview')}
              </h3>
              <button
                type="button"
                onClick={() => setShowPrintPreview(false)}
                className="text-slate-500 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-auto flex-1 p-4">
              <OpeningBalancePrintPreview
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

      {costCenterColumnEnabled && amountsModalRowIndex !== null && (() => {
        const modalRow = rows[amountsModalRowIndex]
        if (!modalRow?.costCenterId) return null
        return (
          <JournalEntryCostCenterAmountsModal
            key={`${amountsModalRowIndex}-${modalRow.costCenterId}`}
            open
            costCenterId={modalRow.costCenterId}
            costCenterLabel={getCostCenterLabel(amountsModalRowIndex, modalRow)}
            costCenterType={costCenterType}
            debitAmount={
              amountsModalTxn?.rowIndex === amountsModalRowIndex
                ? amountsModalTxn.debit
                : modalRow.debit || 0
            }
            creditAmount={
              amountsModalTxn?.rowIndex === amountsModalRowIndex
                ? amountsModalTxn.credit
                : modalRow.credit || 0
            }
            initialAllocations={modalRow.costCenterAllocations?.map((r) => ({
              hierarchyNodeId: r.hierarchyNodeId,
              amount: r.amount,
              name: r.name,
            }))}
            readOnly={isViewOnly}
            onClose={closeAmountsModal}
            onSave={handleCostCenterAllocationsSave}
          />
        )
      })()}

      {/* Cost Center Modal */}
      <CostCenterModal
        open={isCostCenterModalOpen}
        onClose={() => setIsCostCenterModalOpen(false)}
        onSave={handleSaveCostCenter}
        simplified={true}
        businessUnitId={selectedBusinessUnit}
        businessUnitName={businessUnits.find(bu => bu.id === selectedBusinessUnit)?.name}
        orgId={typeof window !== 'undefined' ? (window.localStorage.getItem('current_org_id') || '') : ''}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirm.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle>{getResource('dialogTitleDeleteConfirm', 'Confirm Delete')}</AlertDialogTitle>
            <AlertDialogDescription className="aq-muted">
              {deleteConfirm.balance ? getResource('confirmDeleteMessage', 'Are you sure you want to delete {voucher}?').replace('{voucher}', deleteConfirm.balance.voucher_number) : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteConfirm({ isOpen: false, balance: null })}>
              {getResource('buttonCancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="aq-button aq-button--danger" disabled={isDeletingBalance}>
              {getResource('buttonOk', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Validation/Info Dialog */}
      <AlertDialog open={validationConfirm.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <AlertDialogTitle>{getResource('dialogTitleMessage', 'Message')}</AlertDialogTitle>
            <AlertDialogDescription className="aq-muted">
              {validationConfirm.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => {
              validationConfirm.onConfirm()
              setValidationConfirm({ isOpen: false, message: '', onConfirm: () => {} })
            }} className="aq-button aq-button--primary">
              {getResource('buttonOk', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </div>
    </>
  )
}