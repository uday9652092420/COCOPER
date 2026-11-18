/**
 * File: src/components/Finance/JournalEntryPage.tsx
 * Purpose: List and manage journal entries with multi-language support.
 */

import React, { useState, useEffect } from 'react'
import { Plus, Search, Download, Calendar, Pencil, Trash2, Eye, RotateCcw, ChevronRight, Check, X as XIcon } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
} from '../ui/alert-dialog'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYear } from '@/context/FiscalYearContext'
import { useUserPermissions } from '../../hooks/useUserPermissions'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import { getOrganizationId } from '../../lib/organizationContext'
import JournalEntryForm, { JournalEntryPayload as JournalEntryFormPayload } from './JournalEntryForm'
import { JournalEntryPayload as JournalEntryApiPayload } from '../../services/journalEntriesApi'
import { journalEntryProcApi } from '../../services/journalEntryProcApi'
import { buildBudgetExceededWarningMessage, checkJournalEntryBudgetLimits } from '../../services/budgetsApi'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { listFiltersFromAuthUser, loadBusinessUnitsForUser, type BusinessUnitData } from '../../services/userScopedUnitsLoader'
import { useLocalizationStore } from '../../stores/localizationStore'
import { AqPagination } from '../ui/AqPagination'
import { toast } from 'sonner'
import { formatLocalizedAmount } from '../../utils/amountFormat'
import { formatDateDDMMYYYY } from '@/utils/dateFormat'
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

const JOURNAL_ENTRY_CREATE_REQUEST_KEY = 'erp:journal-entry-create-request'
const JOURNAL_ENTRY_COLUMNS = [
  'voucher_no',
  'transaction_date',
  'reference_no',
  'entry_type',
  'status',
  'amount',
] as const
/**
 * JournalEntryPage - renders the list of financial journal entries.
 * Supports Maker/Approver workflow for Advanced plans (Journal Entry document_id = 1103)
 */
export default function JournalEntryPage() {
  const { rtl, user, organization, language } = useAuth()
  const {
    canCreate,
    canEdit,
    canDelete,
    isLoading: permissionsLoading,
    lastChecked: permissionsLastChecked,
  } = useUserPermissions('Journal Entry')
  const {
    selectedFiscalYearId,
    setSelectedFiscalYearId,
    loading: fiscalYearsLoading,
  } = useFiscalYear()
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } =
    useGlobalSearchTarget('finance-journal-entry')
  const scopeType = user?.scope_type || 'organization'
  const listScopeFilters = React.useMemo(
    () => listFiltersFromAuthUser(user),
    [user?.id, user?.scope_type, user?.business_unit_id, user?.scope_value],
  )
  const [activeForm, setActiveForm] = useState<'create' | 'edit' | null>(null)
  const [formInitial, setFormInitial] = React.useState<JournalEntryFormPayload | null>(null)
  const [editingMeta, setEditingMeta] = React.useState<JournalEntryApiPayload | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id?: string }>({ isOpen: false })
  const [messageDialog, setMessageDialog] = useState<{ isOpen: boolean; type: 'success' | 'error' | 'warning' | 'alert'; title: string; message: string }>({ isOpen: false, type: 'error', title: '', message: '' })
  const [budgetWarningDialog, setBudgetWarningDialog] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [pendingSuccessDialog, setPendingSuccessDialog] = useState<{ title: string; message: string } | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [entries, setEntries] = React.useState<JournalEntryApiPayload[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [businessUnitsData, setBusinessUnitsData] = React.useState<BusinessUnitData[]>([])
  const [businessUnitsLoaded, setBusinessUnitsLoaded] = React.useState(false)
  const [resources, setResources] = React.useState<Record<string, string>>({})
  const [currentPage, setCurrentPage] = React.useState(1)
  const [searchPool, setSearchPool] = React.useState<JournalEntryApiPayload[]>([])
  const [searchLoading, setSearchLoading] = React.useState(false)
  const recordsPerPage = 10
  
  // Business Unit selection
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = React.useState<string>('')
  const [notificationBusinessUnit, setNotificationBusinessUnit] = React.useState<string>(() =>
    sessionStorage.getItem('erp:workflow-business-unit') || '',
  )
  const [buLoading, setBuLoading] = React.useState(false)
  const [pendingCreateRequestId, setPendingCreateRequestId] = React.useState<string | null>(null)
  const handledCreateRequestId = React.useRef<string | null>(null)
  const buScopeLocked = scopeType === 'organization' || scopeType === 'branch'

  // Workflow states for modal (edit mode)
  const [editModalWorkflowAction, setEditModalWorkflowAction] = useState<'update' | 'post' | null>(null)
  const [editModalActionsReady, setEditModalActionsReady] = useState(true)
  
  // Workflow states for list page (approver can only post, not create)
  const [pageWorkflowAction, setPageWorkflowAction] = useState<'update' | 'post' | null>(null)
  const [pageWorkflowReady, setPageWorkflowReady] = useState(false)
  
  // Runtime workflow context for the open voucher
  const [editWorkflowCtx, setEditWorkflowCtx] = useState<{
    businessUnitId: string
    moduleId: number
  } | null>(null)
  
  // Approver can post only after workflow is Approved
  const [approverCanPost, setApproverCanPost] = useState(false)
  const [workflowActionBusy, setWorkflowActionBusy] = useState(false)
  const [workflowDocStatus, setWorkflowDocStatus] = useState<string | null>(null)
  const [workflowRejectionReason, setWorkflowRejectionReason] = useState<string | null>(null)
  
  // Workflow status map for entries (for displaying status badges)
  const [listWorkflowStatusMap, setListWorkflowStatusMap] = useState<WorkflowDocumentStatusMap>({})

  const JOURNAL_ENTRY_MENU_ID = 1103 // Journal Entry document ID
  
  // Load business units on mount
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
    let cancelled = false

    const loadBUs = async () => {
      setBuLoading(true)
      setBusinessUnitsLoaded(false)
      try {
        const data = await loadBusinessUnitsForUser()
        if (cancelled) return
        setBusinessUnitsData(data || [])
        const notifiedBusinessUnit = notificationBusinessUnit &&
          data.some((bu) => String(bu.id) === notificationBusinessUnit)
          ? notificationBusinessUnit
          : ''
        if (buScopeLocked) {
          setSelectedBusinessUnitId(notifiedBusinessUnit || (data[0]?.id ? String(data[0].id) : ''))
        } else {
          setSelectedBusinessUnitId((prev) =>
            notifiedBusinessUnit ||
              (data.some((bu) => String(bu.id) === prev)
                ? prev
                : (data[0]?.id ? String(data[0].id) : ''))
          )
        }
        if (notifiedBusinessUnit) {
          setNotificationBusinessUnit('')
          sessionStorage.removeItem('erp:workflow-business-unit')
        }
      } catch (err: any) {
        if (cancelled) return
        console.error('[JournalEntryPage] Failed to load business units:', err)
      } finally {
        if (!cancelled) {
          setBuLoading(false)
          setBusinessUnitsLoaded(true)
        }
      }
    }
    loadBUs()
    return () => {
      cancelled = true
    }
  }, [scopeType, notificationBusinessUnit])

  useEffect(() => {
    if (!globalSearchTarget || buLoading || !businessUnitsLoaded || fiscalYearsLoading) return

    const businessUnit = businessUnitsData.find(
      (item) => String(item.id) === globalSearchTarget.businessUnitId,
    )
    if (!businessUnit) {
      clearGlobalSearchTarget()
      return
    }

    const targetBusinessUnitId = String(businessUnit.id)
    if (selectedBusinessUnitId !== targetBusinessUnitId) {
      setSelectedBusinessUnitId(targetBusinessUnitId)
      return
    }

    const targetFiscalYearId = globalSearchTarget.fiscalYearId ?? ''
    if (selectedFiscalYearId !== targetFiscalYearId) {
      setSelectedFiscalYearId(targetFiscalYearId)
      return
    }

    setSearchTerm(globalSearchTarget.sequenceCode || globalSearchTarget.recordName || '')
    setCurrentPage(1)
    clearGlobalSearchTarget()
  }, [
    globalSearchTarget,
    buLoading,
    businessUnitsLoaded,
    fiscalYearsLoading,
    businessUnitsData,
    selectedBusinessUnitId,
    selectedFiscalYearId,
    setSelectedFiscalYearId,
    clearGlobalSearchTarget,
  ])

  const decimalPlaces = useLocalizationStore((s) => s.decimalPlaces)
  const decimalSeparator = useLocalizationStore((s) => s.decimalSeparator)
  const thousandSeparator = useLocalizationStore((s) => s.thousandSeparator)
  const locInitialized = useLocalizationStore((s) => s.initialized)
  const initializeLocalization = useLocalizationStore((s) => s.initialize)

  const amountFormatSettings = React.useMemo(
    () => ({ decimalPlaces, decimalSeparator, thousandSeparator }),
    [decimalPlaces, decimalSeparator, thousandSeparator]
  )
  const scrollBarRef = React.useRef<HTMLDivElement>(null)
  const tableContainerRef = React.useRef<HTMLDivElement>(null)
  const listRequestIdRef = React.useRef(0)

  // Plan workflow support
  const usePlanWorkflowButtons = useOpeningBalancePlanWorkflow(user?.plan_type)
  const workflowEnabled = usePlanWorkflowButtons

  // Normalize workflow text for comparison
  const normWorkflowText = (value?: string | null) =>
    String(value || '')
      .trim()
      .toLowerCase()

  // Check if workflow actor matches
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

  // Check if condition is "Always"
  const isAlwaysConditionLabel = (conditionLabel?: string | null) =>
    normWorkflowText(conditionLabel) === 'always'

  // Normalize allowed actions
  const normalizeAllowedActions = (allowed?: string | string[] | null) => {
    if (Array.isArray(allowed)) {
      return allowed.map((a) => normWorkflowText(a)).filter(Boolean).join(',')
    }
    return normWorkflowText(allowed)
  }

  // Check if action is "Approve"
  const isApproveAllowedAction = (allowed?: string | string[] | null) => {
    const action = normalizeAllowedActions(allowed)
    return action === 'approve' || action === 'approved' || action.includes('approve')
  }

  // Check if action is for Maker (Draft/Update)
  const isMakerDraftAction = (allowed?: string | string[] | null) => {
    const action = normalizeAllowedActions(allowed)
    return action.includes('draft') || action.includes('update')
  }

  // Resolve workflow modal action based on workflow steps
  const resolveWorkflowModalAction = (
    steps: WorkflowStep[],
    actorId: string,
    actorNames: string[],
  ): 'update' | 'post' | null => {
    if (!steps.length) return null

    let showUpdate = false
    let showPost = false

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

      // Maker: step owner with Draft / Update / Always
      if (
        isStepOwner &&
        (isAlwaysConditionLabel(step.conditionLabel) ||
          isMakerDraftAction(step.allowedActions))
      ) {
        showUpdate = true
      }

      // Approver: named as next-step user
      if (isNextStepUser) {
        showPost = true
      }

      // Multi-step: approver owns a later step with Approve action
      if (isStepOwner && isApproveAllowedAction(step.allowedActions)) {
        showPost = true
      }
    }

    // Fallback: first-step owner is always the maker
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
    }

    if (isFirstStepOwner && showUpdate) return 'update'
    if (showPost) return 'post'
    if (showUpdate) return 'update'
    return null
  }

  // Load workflow match for Journal Entry
  const loadJournalEntryWorkflowMatch = async (
    extraBuIds: string[] = [],
    documentReferenceId?: string,
  ): Promise<{ action: 'update' | 'post'; businessUnitId: string; moduleId: number } | null> => {
    if (!user?.id) return null
    const actorId = String(user.id)
    const actorNames = [user?.username, user?.full_name, user?.email]
      .filter(Boolean)
      .map((n) => normWorkflowText(n))

    const buIds = new Set<string>()
    if (selectedBusinessUnitId) buIds.add(String(selectedBusinessUnitId))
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
        .filter((a) => Number(a.document_id) === JOURNAL_ENTRY_MENU_ID)
        .forEach((a) => {
          if (a.business_unit_id) buIds.add(String(a.business_unit_id))
        })

      let makerMatch: { action: 'update' | 'post'; businessUnitId: string; moduleId: number } | null = null
      let approverMatch: { action: 'update' | 'post'; businessUnitId: string; moduleId: number } | null = null

      for (const buId of buIds) {
        const defs = await workflowAPI.getByBusinessUnit(buId)
        const jeDef = defs.find(
          (d) =>
            Number(d.documentId) === JOURNAL_ENTRY_MENU_ID &&
            (d.steps?.length ?? 0) > 0,
        )
        if (!jeDef?.steps?.length || !jeDef.moduleId) continue

        const action = resolveWorkflowModalAction(jeDef.steps, actorId, actorNames)
        if (action === 'post' && !approverMatch) {
          approverMatch = {
            action: 'post',
            businessUnitId: buId,
            moduleId: Number(jeDef.moduleId),
          }
        }
        if (action === 'update' && !makerMatch) {
          makerMatch = {
            action: 'update',
            businessUnitId: buId,
            moduleId: Number(jeDef.moduleId),
          }
        }
      }

      // Maker takes precedence
      if (makerMatch) return makerMatch
      if (approverMatch) return approverMatch
      return null
    } catch (err) {
      console.error('[JournalEntryPage] Workflow lookup failed:', err)
      return null
    }
  }

  /**
   * getResource - retrieve a resource value with fallback
   */
  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
  }

  /**
   * getColumnLabel - get the localized label for a column header
   */
  const getColumnLabel = (columnKey: string): string => {
    const columnKeyMap: Record<string, string> = {
      'voucher_no': 'tableColumnVoucherNo',
      'transaction_date': 'tableColumnTransactionDate',
      'reference_no': 'tableColumnReferenceNo',
      'entry_type': 'tableColumnEntryType',
      'status': 'tableColumnStatus',
      'description': 'tableColumnDescription',
      'amount': 'tableColumnAmount'
    }
    
    const resourceKey = columnKeyMap[columnKey]
    if (resourceKey) {
      // Map fallback values for display
      const fallbackMap: Record<string, string> = {
        'voucher_no': 'Voucher No',
        'transaction_date': 'Transaction Date',
        'reference_no': 'Reference No',
        'entry_type': 'Entry Type',
        'status': 'Status',
        'description': 'Description',
        'amount': 'Amount'
      }
      return getResource(resourceKey, fallbackMap[columnKey] || columnKey)
    }
    
    // For unmapped columns, capitalize and replace underscores with spaces
    return columnKey
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  /**
   * getWorkflowStatusDisplay - Show actual database status + workflow status as badge
   * Returns label and styling for draft/submitted/posted/approved status
   * Priority: Posted > Workflow Status (if enabled) > Draft
   */
  const getWorkflowStatusDisplay = (entry?: JournalEntryApiPayload) => {
    const draft = {
      label: getResource('statusDraft', 'Draft'),
      className: 'bg-slate-100 text-slate-700',
    }

    if (!entry) {
      return draft
    }

    // ✅ PRIORITY 1: Check actual database status first
    const dbStatus = (entry.status || '').toLowerCase()
    
    // If Posted in database, always show Posted (highest priority) - RED
    if (dbStatus === 'posted') {
      return {
        label: getResource('statusPosted', 'Posted'),
        className: 'bg-red-100 text-red-800',
      }
    }

    // ✅ PRIORITY 2: Always check workflow status if enabled (BEFORE checking submitted)
    if (workflowEnabled) {
      const entryId = String(entry.id || '')
      const wfRow = entryId ? (listWorkflowStatusMap || {})[entryId] : undefined
      const wfStatus = wfRow?.status?.toLowerCase()
      const wfAction = (wfRow?.action || '').toLowerCase()

      // Already Approved in workflow - GREEN
      if (
        wfStatus === 'approved' ||
        (wfStatus === 'completed' && wfAction.includes('approve'))
      ) {
        return {
          label: getResource('statusApproved', 'Approved'),
          className: 'bg-green-100 text-green-800',
        }
      }

      // Send Back in workflow - ORANGE
      if (wfAction.includes('send back') || wfAction === 'send back') {
        return {
          label: getResource('statusSendBack', 'Send Back'),
          className: 'bg-orange-100 text-orange-800',
        }
      }

      // Rejected in workflow - RED
      if (wfStatus === 'rejected' || wfAction === 'reject' || wfAction === 'rejected') {
        return {
          label: getResource('statusReject', 'Reject'),
          className: 'bg-rose-100 text-rose-700',
        }
      }

      // Pending Approval in workflow
      if (
        wfStatus === 'in progress' ||
        wfStatus === 'pending' ||
        wfStatus === 'completed' ||
        wfAction.includes('submit')
      ) {
        return {
          label: getResource('statusPendingApproval', 'Pending Approval'),
          className: 'bg-blue-100 text-blue-800',
        }
      }
    }

    // If Submitted in database and no workflow status matched above, show Submitted
    if (dbStatus === 'submitted') {
      return {
        label: getResource('statusSubmitted', 'Submitted'),
        className: 'bg-amber-50 text-amber-700',
      }
    }

    return draft
  }

  /**
   * loadJournalEntryWorkflowStatusMap - Load workflow status for journal entries
   * Similar to Opening Balance - fetches status from workflow API
   */
  const loadJournalEntryWorkflowStatusMap = async (
    refs: string[],
    extraBuIds: string[] = [],
  ): Promise<WorkflowDocumentStatusMap> => {
    const map: WorkflowDocumentStatusMap = {}
    if (!refs.length || !workflowEnabled) return map

    const buIds = new Set<string>()
    if (selectedBusinessUnitId) buIds.add(String(selectedBusinessUnitId))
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
          documentId: JOURNAL_ENTRY_MENU_ID,
          documentReferenceIds: pendingRefs,
        })
        Object.assign(map, chunk)
      }
    } catch (err) {
      console.warn('[JournalEntryPage] workflow status load failed:', err)
    }
    return map
  }

  /**
   * reloadListWorkflowStatuses - Reload workflow status for all entries in list
   */
  const reloadListWorkflowStatuses = React.useCallback(
    async (refs?: string[], extraBuIds: string[] = []) => {
      const entriesForStatus = refs?.length
        ? entries.filter((e) => e.id && refs.includes(String(e.id)))
        : entries.filter(
            (e) => e.id && e.business_unit_id === selectedBusinessUnitId,
          )

      const byBu = new Map<string, string[]>()
      for (const e of entriesForStatus) {
        const bu = String(e.business_unit_id || selectedBusinessUnitId || '')
        if (!bu || !e.id) continue
        if (!byBu.has(bu)) byBu.set(bu, [])
        byBu.get(bu)!.push(String(e.id))
      }

      if (refs?.length && byBu.size === 0) {
        const fallbackBu = extraBuIds[0] || selectedBusinessUnitId || ''
        if (fallbackBu) byBu.set(String(fallbackBu), refs.map(String))
      }

      const merged: WorkflowDocumentStatusMap = {}
      for (const [buId, refList] of byBu) {
        const chunk = await loadJournalEntryWorkflowStatusMap(refList, [buId])
        Object.assign(merged, chunk)
      }
      setListWorkflowStatusMap((prev) => ({ ...prev, ...merged }))
    },
    [entries, selectedBusinessUnitId, workflowEnabled, user?.id],
  )

  React.useEffect(() => {
    reloadListWorkflowStatuses()
  }, [reloadListWorkflowStatuses])
  const loadResources = async () => {
    try {
      const orgId = organization?.id?.toString()
      const menuId = 1103  // Journal Entry menu ID
      
      if (!orgId) {
        console.warn('[JournalEntryPage] No organization ID available')
        return
      }
      
      const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
      const resourcesMap: Record<string, string> = {}
      resourcesArray.forEach((r: any) => {
        resourcesMap[r.resource_key] = r.resource_value
      })
      setResources(resourcesMap)
    } catch (err) {
      console.warn('[JournalEntryPage] Failed to load resources:', err)
    }
  }

  /**
   * refreshJournalEntryLists - Refresh the full list used by both grid modes.
   * The request id prevents an older response from replacing newer state.
   */
  const refreshJournalEntryLists = React.useCallback(async () => {
    const requestId = ++listRequestIdRef.current

    if (!selectedBusinessUnitId) {
      if (requestId === listRequestIdRef.current) {
        setEntries([])
        setSearchPool([])
        setError(null)
        setLoading(false)
      }
      return
    }

    try {
      setLoading(true)
      setError(null)
      const orgId = organization?.id != null ? String(organization.id) : undefined
      const data = await journalEntryProcApi.getEntries({
        limit: 10000,
        offset: 0,
        orgId,
        ...listScopeFilters,
        businessUnitId: selectedBusinessUnitId,
        fiscalYearId: selectedFiscalYearId,
        excludeDraftPettyCash: true,  // ✅ Hide Petty Cash entries until Posted
      })

      if (requestId !== listRequestIdRef.current) return

      if (!data) {
        setError('Unable to load journal entries from the server.')
        setEntries([])
        setSearchPool([])
      } else {
        const nextEntries = Array.isArray(data) ? data : []
        setEntries(nextEntries)
        setSearchPool(nextEntries)
      }
    } catch (err) {
      if (requestId !== listRequestIdRef.current) return
      console.error('Backend unreachable', err)
      setError('Unable to load journal entries from the server.')
      setEntries([])
      setSearchPool([])
    } finally {
      if (requestId === listRequestIdRef.current) setLoading(false)
    }
  }, [organization?.id, selectedBusinessUnitId, selectedFiscalYearId, listScopeFilters])

  React.useEffect(() => {
    if (!locInitialized) {
      initializeLocalization().catch(() => {})
    }
  }, [locInitialized, initializeLocalization])

  React.useEffect(() => {
    const loadData = async () => {
      loadResources()
      try {
        const buData = await loadBusinessUnitsForUser()
        setBusinessUnitsData(buData)
      } catch (err) {
        console.error('[JournalEntryPage] Error loading scoped business units:', err)
        setBusinessUnitsData([])
      }
    }
    loadData()
  }, [language, organization?.id, scopeType, user?.id, user?.business_unit_id, user?.scope_value])

  const normalizedSearch = searchTerm.trim().toLowerCase()
  const isSearchActive = normalizedSearch.length > 0

  React.useEffect(() => {
    if (!isSearchActive) {
      setSearchPool([])
      return
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      setSearchLoading(true)
      try {
        await refreshJournalEntryLists()
      } catch (err) {
        console.error('[JournalEntryPage] Search load failed:', err)
      } finally {
        if (!cancelled) setSearchLoading(false)
      }
    }, 300)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    isSearchActive,
    normalizedSearch,
    scopeType,
    user?.id,
    user?.business_unit_id,
    user?.scope_value,
    organization?.id,
    selectedBusinessUnitId,
    selectedFiscalYearId,
    refreshJournalEntryLists,
  ])

  React.useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, selectedBusinessUnitId])

  React.useEffect(() => {
    if (isSearchActive) return
    refreshJournalEntryLists()
  }, [
    language,
    organization?.id,
    scopeType,
    user?.id,
    user?.business_unit_id,
    user?.scope_value,
    isSearchActive,
    selectedBusinessUnitId,
    selectedFiscalYearId,
    refreshJournalEntryLists,
  ])

  /**
   * ✅ Reload workflow statuses immediately after entries load
   */
  React.useEffect(() => {
    if (!loading && entries.length > 0) {
      reloadListWorkflowStatuses()
    }
  }, [entries, reloadListWorkflowStatuses, loading])

  // Workflow: Resolve modal action (edit mode)
  useEffect(() => {
    if (!usePlanWorkflowButtons) {
      setEditModalWorkflowAction(null)
      setEditWorkflowCtx(null)
      setApproverCanPost(false)
      setWorkflowDocStatus(null)
      setWorkflowRejectionReason(null)
      setEditModalActionsReady(true)
      return
    }
    if (!activeForm || activeForm !== 'edit' || editingMeta?.status === 'Posted') {
      setEditModalWorkflowAction(null)
      setEditWorkflowCtx(null)
      setApproverCanPost(false)
      setWorkflowDocStatus(null)
      setWorkflowRejectionReason(null)
      setEditModalActionsReady(true)
      return
    }
    if (!user?.id) {
      setEditModalWorkflowAction(null)
      setEditWorkflowCtx(null)
      setApproverCanPost(false)
      setWorkflowDocStatus(null)
      setWorkflowRejectionReason(null)
      setEditModalActionsReady(true)
      return
    }

    setEditModalActionsReady(false)
    setApproverCanPost(false)
    setWorkflowDocStatus(null)
    let cancelled = false

    const resolve = async () => {
      const extraBuIds = editingMeta?.business_unit_id
        ? [String(editingMeta.business_unit_id)]
        : []
      const match = await loadJournalEntryWorkflowMatch(
        extraBuIds,
        editingMeta?.id ? String(editingMeta.id) : undefined,
      )

      let resolvedWorkflowStatus: string | null = null
      let resolvedRejectionReason: string | null = null
      if (editingMeta?.id) {
        const businessUnitId =
          match?.businessUnitId || editingMeta.business_unit_id || selectedBusinessUnitId
        if (businessUnitId) {
          try {
            const moduleCandidates = [
              match?.moduleId,
              11,
              8,
            ].filter((id, index, values) => id && values.indexOf(id) === index) as number[]
            const { map } = await workflowDocumentAPI.getStatusMapFlexible({
              businessUnitId: String(businessUnitId),
              moduleIds: moduleCandidates,
              documentId: JOURNAL_ENTRY_MENU_ID,
              documentReferenceIds: [String(editingMeta.id)],
            })
            const workflowRow = map[String(editingMeta.id)]
            resolvedWorkflowStatus = workflowRow?.status || workflowRow?.action || null
            const workflowAction = normWorkflowText(workflowRow?.action)
            resolvedRejectionReason = workflowAction.includes('send back')
              ? workflowRow?.actionReason || null
              : workflowRow?.rejectionReason || null
          } catch (statusError) {
            console.warn('[JournalEntryPage] Failed to load modal workflow status:', statusError)
          }
        }
      }

      if (!cancelled) {
        setEditModalWorkflowAction(match?.action ?? null)
        setWorkflowDocStatus(resolvedWorkflowStatus)
        setWorkflowRejectionReason(resolvedRejectionReason)
        if (match) {
          setEditWorkflowCtx({
            businessUnitId: match.businessUnitId,
            moduleId: match.moduleId,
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
    activeForm,
    editingMeta?.id,
    editingMeta?.status,
    editingMeta?.business_unit_id,
    selectedBusinessUnitId,
    user?.id,
    user?.username,
    user?.full_name,
    user?.email,
    usePlanWorkflowButtons,
  ])

  // Workflow: Hide New button for approver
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
      const match = await loadJournalEntryWorkflowMatch()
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
    selectedBusinessUnitId,
    user?.id,
    user?.username,
    user?.full_name,
    user?.email,
    usePlanWorkflowButtons,
  ])

  // Workflow: Enable Post when workflow is Approved
  useEffect(() => {
    if (!usePlanWorkflowButtons) {
      return
    }
    if (
      !activeForm ||
      activeForm !== 'edit' ||
      editModalWorkflowAction !== 'post' ||
      !editingMeta?.id ||
      !editWorkflowCtx
    ) {
      return
    }

    let cancelled = false
    const ref = String(editingMeta.id)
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
            documentId: JOURNAL_ENTRY_MENU_ID,
            documentReferenceIds: [ref],
          })
        if (!map[ref]) {
          await workflowDocumentAPI
            .start({
              businessUnitId,
              moduleId: resolvedModuleId,
              documentId: JOURNAL_ENTRY_MENU_ID,
              documentReferenceId: ref,
            })
            .catch(() => undefined)
          const retry = await workflowDocumentAPI.getStatusMapFlexible({
            businessUnitId,
            moduleIds: moduleCandidates,
            documentId: JOURNAL_ENTRY_MENU_ID,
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
      } catch (err) {
        console.error('[JournalEntryPage] Failed to load workflow status:', err)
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
    activeForm,
    editModalWorkflowAction,
    editingMeta?.id,
    editWorkflowCtx,
    usePlanWorkflowButtons,
  ])

  /**
   * Listen for workflow notification changes and reload entries
   */
  React.useEffect(() => {
    const handleWorkflowChanged = () => {
      refreshJournalEntryLists().catch((err) => console.warn('[JournalEntryPage] reload after workflow change failed:', err))
    }

    if (!workflowEnabled) return

    window.addEventListener('erp:workflow-notifications-changed', handleWorkflowChanged)
    return () => {
      window.removeEventListener('erp:workflow-notifications-changed', handleWorkflowChanged)
    }
  }, [refreshJournalEntryLists, workflowEnabled])

  const normalizeDate = (value?: unknown) => {
    if (value instanceof Date) {
      if (Number.isNaN(value.getTime())) return ''
      const localDate = [
        value.getFullYear(),
        String(value.getMonth() + 1).padStart(2, '0'),
        String(value.getDate()).padStart(2, '0'),
      ].join('-')
      return formatDateDDMMYYYY(localDate)
    }
    if (typeof value !== 'string' || !value.trim()) return ''

    const trimmed = value.trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed) || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(trimmed)) {
      return formatDateDDMMYYYY(trimmed)
    }

    const date = new Date(trimmed)
    if (Number.isNaN(date.getTime())) return formatDateDDMMYYYY(trimmed) || trimmed.slice(0, 10)

    const localDate = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-')
    return formatDateDDMMYYYY(localDate)
  }

  const formatDate = (dateValue: unknown) => normalizeDate(dateValue)

  const mapEntryToForm = (entry: JournalEntryApiPayload): JournalEntryFormPayload => {
    const lines = Array.isArray(entry.lines)
      ? entry.lines.map((line: any, index: number) => ({
          id: line.id ?? `${entry.id || 'entry'}_${index}`,
          accountId: line.account_id ?? undefined,
          accountName: line.account_name ?? '',
          debit: Number(line.debit ?? 0),
          credit: Number(line.credit ?? 0),
          narration: line.memo ?? '',
          costCenterId: line.cost_center_id ?? undefined,
          costCenterAllocations: Array.isArray(line.cost_center_allocations)
            ? line.cost_center_allocations.map((row: any) => ({
                hierarchyNodeId: row.hierarchy_node_id,
                amount: Number(row.amount) || 0,
                name: row.node_name,
              }))
            : undefined,
          customerId: line.customer_id ?? undefined,
          supplierId: line.supplier_id != null ? Number(line.supplier_id) : undefined,
        }))
      : []

    const rawDate = (entry as any).transaction_date ?? (entry as any).postingDate
    const normalizedDateValue = normalizeDate(rawDate)
    
    // Debug logging for timezone issues
    if (rawDate !== normalizedDateValue) {
      console.log('[JournalEntry Date Normalization]', {
        raw: rawDate,
        normalized: normalizedDateValue,
        entryId: entry.id
      })
    }

    return {
      id: entry.id,
      date: normalizedDateValue,
      reference: (entry as any).reference_no ?? entry.reference ?? (entry as any).voucher_no ?? '',
      businessUnitId:
        (entry as any).business_unit_id ?? entry.businessUnitId ?? selectedBusinessUnitId,
      businessUnitName: (entry as any).business_unit_name ?? entry.businessUnitName,
      branchId: (entry as any).branch_id ?? entry.branchId ?? undefined,  // ✅ Map branch_id from database
      lines,
      description: (entry as any).description ?? entry.notes ?? '',
      createdAt: (entry as any).created_at ?? entry.createdAt,
      entry_type: (entry as any).entry_type ?? 'Journal Entry',
      voucher_type_id: (entry as any).voucher_type_id ?? 2,
      fiscalYearId: (entry as any).fiscal_year_id ?? entry.fiscalYearId ?? undefined,
      // Include org_id from entry if available
      orgId: (entry as any).org_id
    }
  }

  const createdBy = user?.id ?? null

  const buildApiPayload = (payload: JournalEntryFormPayload, base?: JournalEntryApiPayload) => {
    // Get org_id from payload (passed from form) or from business unit data or fallback to base
    let finalOrgId = payload.orgId
    if (!finalOrgId && payload.businessUnitId) {
      const bu = businessUnitsData.find((b) => String(b.id) === String(payload.businessUnitId))
      finalOrgId = bu?.org_id
    }
    if (!finalOrgId && base) {
      finalOrgId = (base as any).org_id
    }
    
    // ✅ When CREATING entry in workflow-enabled mode, automatically set to "Submitted"
    // This way the entry goes directly to "Pending Approval" (approver inbox) without extra steps
    // When UPDATING or workflow disabled, use existing status (or 'Draft' as fallback)
    const isCreate = !base?.id
    const statusValue = isCreate && usePlanWorkflowButtons && editModalWorkflowAction === 'update' ? 'Submitted' : ((base as any)?.status ?? 'Draft')
    
    const apiPayload: any = {
      transaction_date: payload.date,
      description: payload.description ?? null,
      branch_id: (payload as any).branchId ? String((payload as any).branchId) : ((base as any)?.branch_id ?? null),  // ✅ Use form branchId
      org_id: finalOrgId ? String(finalOrgId) : null,
      reference_no: payload.reference ?? null,
      entry_type: payload.entry_type ?? (base as any)?.entry_type ?? 'Journal Entry',
      source_type:
        (base as any)?.source_type ?? (base as any)?.sourceType ?? 'journal-entry',
      status: statusValue,
      created_by: (base as any)?.created_by ?? (createdBy ? String(createdBy) : null),
      business_unit_id: payload.businessUnitId ?? null,
      voucher_type_id: payload.voucher_type_id ?? (base as any)?.voucher_type_id ?? 2,  // ✅ Use form voucher_type_id
      fiscal_year_id: (base as any)?.fiscal_year_id ?? (base as any)?.fiscalYearId ?? selectedFiscalYearId ?? null,
      lines: payload.lines.map((line) => ({
        account_id: line.accountId ?? null,
        memo: line.narration ?? '',
        cost_center_id: line.costCenterId ?? null,
        cost_center_allocations: (line.costCenterAllocations || []).map((row) => ({
          hierarchy_node_id: row.hierarchyNodeId,
          amount: row.amount ?? 0,
        })),
        debit: line.debit ?? 0,
        credit: line.credit ?? 0,
        customer_id: line.customerId ?? null,
        supplier_id: line.supplierId ?? null,
      }))
    }

    if ((base as any)?.voucher_no) {
      apiPayload.voucher_no = (base as any).voucher_no
    }

    return apiPayload
  }

  const openCreateForm = () => {
    setFormInitial(null)
    setEditingMeta(null)
    setActiveForm('create')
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
      if (moduleId === 'finance-journal-entry') return

      sessionStorage.removeItem(JOURNAL_ENTRY_CREATE_REQUEST_KEY)
      setPendingCreateRequestId(null)
    }

    window.addEventListener('erp:open-journal-entry-create', handleCreateRequest)
    window.addEventListener('erp:select-module', handleModuleSelection)
    acceptCreateRequest(sessionStorage.getItem(JOURNAL_ENTRY_CREATE_REQUEST_KEY))

    return () => {
      window.removeEventListener('erp:open-journal-entry-create', handleCreateRequest)
      window.removeEventListener('erp:select-module', handleModuleSelection)
    }
  }, [])

  useEffect(() => {
    if (!pendingCreateRequestId || handledCreateRequestId.current === pendingCreateRequestId) return
    if (permissionsLoading || permissionsLastChecked === null || buLoading || !businessUnitsLoaded) return
    if (usePlanWorkflowButtons && !pageWorkflowReady) return

    const consumeRequest = () => {
      handledCreateRequestId.current = pendingCreateRequestId
      if (sessionStorage.getItem(JOURNAL_ENTRY_CREATE_REQUEST_KEY) === pendingCreateRequestId) {
        sessionStorage.removeItem(JOURNAL_ENTRY_CREATE_REQUEST_KEY)
      }
      setPendingCreateRequestId(null)
    }

    const workflowAllowsCreate = !usePlanWorkflowButtons || pageWorkflowAction !== 'post'
    const hasValidBusinessUnit = Boolean(
      selectedBusinessUnitId &&
      businessUnitsData.some((businessUnit) => String(businessUnit.id) === selectedBusinessUnitId),
    )

    if (!canCreate || !workflowAllowsCreate || !hasValidBusinessUnit) {
      consumeRequest()
      return
    }

    consumeRequest()
    openCreateForm()
  }, [
    pendingCreateRequestId,
    permissionsLoading,
    permissionsLastChecked,
    buLoading,
    businessUnitsLoaded,
    usePlanWorkflowButtons,
    pageWorkflowReady,
    pageWorkflowAction,
    canCreate,
    selectedBusinessUnitId,
    businessUnitsData,
  ])

  const openEditForm = async (entryId: string) => {
    try {
      setLoading(true)
      setError(null)
      const entry = await journalEntryProcApi.getEntry(entryId)
      if (!entry) {
        setError('Unable to load the selected journal entry.')
        return
      }
      setEditingMeta(entry)
      setFormInitial(mapEntryToForm(entry))
      setActiveForm('edit')
    } catch (err) {
      console.error('Failed to load journal entry for edit', err)
      setError('Unable to load the selected journal entry.')
    } finally {
      setLoading(false)
    }
  }

  const closeForm = () => {
    setActiveForm(null)
    setFormInitial(null)
    setEditingMeta(null)
  }

  const handleShowError = (errorMsg: string) => {
    setMessageDialog({ isOpen: true, type: 'error', title: getResource('errorDialogTitle', 'Error'), message: errorMsg })
  }
  const handleShowAlert = (message: string) => {
  // If you use a dialog state:
  setMessageDialog({
    isOpen: true,
    type: 'warning',  // or 'alert'
    title: getResource('alertTitle', 'Unbalanced Journal Entry'),
    message,
  })
}

  const getBudgetWarningMessage = async (
    payload: JournalEntryFormPayload,
    orgId: string,
    journalEntryId?: string | null,
  ): Promise<string | null> => {
    if (!canEditCostCenterFeatures(user)) return null
    if (!selectedFiscalYearId || !payload.businessUnitId) return null

    try {
      const result = await checkJournalEntryBudgetLimits({
        orgId,
        businessUnitId: String(payload.businessUnitId),
        financialYearId: String(selectedFiscalYearId),
        journalEntryId: journalEntryId ? String(journalEntryId) : null,
        lines: payload.lines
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
        getResource(
          'warningJournalEntryBudgetExceeded',
          'You are exceeding the current budget limit for the account {account}.',
        ),
        getResource(
          'warningJournalEntryBudgetExceededMultiple',
          'You are exceeding the current budget limit for the following accounts:',
        ),
      )
    } catch (err) {
      console.warn('[JournalEntryPage] Budget warning check failed (save continues):', err)
      return null
    }
  }

  const showSuccessDialogOrAfterWarning = (
    successTitle: string,
    successMessage: string,
    warningMessage: string | null,
  ) => {
    if (warningMessage) {
      setPendingSuccessDialog({ title: successTitle, message: successMessage })
      setBudgetWarningDialog({ isOpen: true, message: warningMessage })
      return
    }
    setMessageDialog({ isOpen: true, type: 'success', title: successTitle, message: successMessage })
  }

  const handleBudgetWarningDismiss = () => {
    setBudgetWarningDialog({ isOpen: false, message: '' })
    setPendingSuccessDialog((pending) => {
      if (pending) {
        setMessageDialog({
          isOpen: true,
          type: 'success',
          title: pending.title,
          message: pending.message,
        })
      }
      return null
    })
  }

  const handleSave = async (payload: JournalEntryFormPayload) => {
    try {
      setSaving(true)
      setError(null)

      // Validate that we have org_id (required for database)
      let finalOrgId = payload.orgId
      if (!finalOrgId && payload.businessUnitId) {
        const bu = businessUnitsData.find((b) => String(b.id) === String(payload.businessUnitId))
        finalOrgId = bu?.org_id
      }

      if (!finalOrgId) {
        setError('Organization ID not found. Please select a business unit.')
        setSaving(false)
        return
      }

      const apiPayload = buildApiPayload(payload, editingMeta ?? undefined)
      
      let result
      if (activeForm === 'edit' && editingMeta?.id) {
        console.log('[JournalEntry Save] Sending to API:', {
          id: editingMeta.id,
          transaction_date: apiPayload.transaction_date,
          payload_date: payload.date,
          original_date: (editingMeta as any).transaction_date
        })
        result = await journalEntryProcApi.updateEntry(editingMeta.id, apiPayload as any)
        const updatedMsg = getResource('successJournalEntryUpdated', 'Journal entry updated successfully')
        const budgetWarningMessage = await getBudgetWarningMessage(
          payload,
          String(finalOrgId),
          String(editingMeta.id),
        )
        showSuccessDialogOrAfterWarning(
          getResource('successDialogTitle', 'Success'),
          updatedMsg,
          budgetWarningMessage,
        )
        
        // ✅ Submit to workflow if enabled and not already an approver
        if (workflowEnabled && editModalWorkflowAction !== 'post') {
          void submitJournalEntryToApprover(String(editingMeta.id))
        }
      } else {
        console.log('[JournalEntry Create] Sending to API:', {
          transaction_date: apiPayload.transaction_date,
          payload_date: payload.date
        })
        result = await journalEntryProcApi.saveEntry(apiPayload as any)
        const voucherNo = (result as any)?.voucher_no || (result as any)?.voucherNo || apiPayload.voucher_no
        const successMsgTemplate = getResource('successJournalEntrySaved', 'Journal entry saved successfully (Voucher: {voucherNo})')
        const successMsg = successMsgTemplate.replace('{voucherNo}', voucherNo)
        const savedEntryId =
          (result as any)?.id || (result as any)?.journal_id || (result as any)?.journalId || null
        const budgetWarningMessage = await getBudgetWarningMessage(
          payload,
          String(finalOrgId),
          savedEntryId ? String(savedEntryId) : null,
        )
        showSuccessDialogOrAfterWarning(
          getResource('successDialogTitle', 'Success'),
          successMsg,
          budgetWarningMessage,
        )

        // ✅ Submit to workflow if enabled
        if (workflowEnabled) {
          const idToSubmit = (result as any)?.id || (result as any)?.journal_id || (result as any)?.journalId
          if (idToSubmit) {
            console.log('[JournalEntryPage] Submitting entry to approver:', idToSubmit)
            void submitJournalEntryToApprover(String(idToSubmit))
          } else {
            console.warn('[JournalEntryPage] No entry ID found, skipping approver submission')
          }
        } else {
          console.log('[JournalEntryPage] Workflow not enabled, skipping approver submission')
        }
      }
      
      closeForm()
      setCurrentPage(1)
      await refreshJournalEntryLists()
    } catch (err) {
      console.error('Failed to save journal entry', err)
      const errorMsg = err instanceof Error ? err.message : 'Failed to save journal entry'
      setError(errorMsg)
      setMessageDialog({ isOpen: true, type: 'error', title: getResource('errorDialogTitle', 'Error'), message: `${errorMsg}` })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = (entryId?: string) => {
    if (!entryId) return
    setDeleteConfirm({ isOpen: true, id: entryId })
  }

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.id) return

    try {
      setError(null)
      await journalEntryProcApi.deleteEntry(deleteConfirm.id)
      setCurrentPage(1)
      await refreshJournalEntryLists()
      setDeleteConfirm({ isOpen: false })
    } catch (err) {
      console.error('Failed to delete journal entry', err)
      setError('Unable to delete journal entry.')
      setDeleteConfirm({ isOpen: false })
    }
  }

  const handlePost = async (payload: JournalEntryFormPayload) => {
    try {
      setSaving(true)
      setError(null)

      if (!editingMeta?.id) {
        setError('Entry ID not found.')
        setSaving(false)
        return
      }

      // Build API payload for posting
      const apiPayload = buildApiPayload(payload, editingMeta ?? undefined)
      
      // Update status to Posted and set posted_at and posted_by
      const postPayload = {
        ...apiPayload,
        status: 'Posted',
        posted_at: new Date().toISOString(),
        posted_by: createdBy ? String(createdBy) : null
      }

      console.log('[JournalEntry Post] Payload being sent:', postPayload)
      console.log('[JournalEntry Post] posted_at:', postPayload.posted_at)
      console.log('[JournalEntry Post] posted_by:', postPayload.posted_by)

      const result = await journalEntryProcApi.updateEntry(editingMeta.id, postPayload as any)
      console.log('[JournalEntry Post] Result after posting:', result)
      
      const postedMsg = getResource('successJournalEntryPosted', 'Journal entry posted successfully')
      setMessageDialog({ isOpen: true, type: 'success', title: getResource('successDialogTitle', 'Success'), message: postedMsg })
      
      closeForm()
      setCurrentPage(1)
      await refreshJournalEntryLists()
    } catch (err) {
      console.error('Failed to post journal entry', err)
      const errorMsg = err instanceof Error ? err.message : 'Failed to post journal entry'
      setError(errorMsg)
      setMessageDialog({ isOpen: true, type: 'error', title: getResource('errorDialogTitle', 'Error'), message: `${errorMsg}` })
    } finally {
      setSaving(false)
    }
  }

  /**
   * sendJournalEntryApproverEmail - Notify approver via email after maker submit
   * Advanced plan feature: sends Gmail to approver after journal entry saved
   */
  const sendJournalEntryApproverEmail = (
    documentReferenceId: string,
    ctx: { businessUnitId: string; moduleId: number },
  ) => {
    if (!hasAdvancedWorkflowEmailPlan(user?.plan_type)) return
    void workflowDocumentAPI
      .notifyApprover({
        businessUnitId: ctx.businessUnitId,
        moduleId: ctx.moduleId,
        documentId: JOURNAL_ENTRY_MENU_ID,
        documentReferenceId,
      })
      .then((emailRes) => {
        if (emailRes?.sent) {
          console.log('[JournalEntryPage] approval email sent to', emailRes.to)
        } else if (!emailRes?.skipped) {
          console.warn('[JournalEntryPage] approval email not sent:', emailRes)
        }
      })
      .catch((emailErr) => {
        console.warn('[JournalEntryPage] approval email notify failed:', emailErr)
      })
  }

  /**
   * handleApproverWorkflowAction - Approver actions (Approve, Reject, Send Back)
   * Called when approver clicks workflow buttons in edit modal
   */
  const handleApproverWorkflowAction = async (
    action: 'Approve' | 'Reject' | 'Send Back',
    rejectionReason?: string,
  ) => {
    if (!editingMeta?.id) {
      setMessageDialog({
        isOpen: true,
        type: 'error',
        title: getResource('errorDialogTitle', 'Error'),
        message: 'No journal entry selected for workflow action',
      })
      return
    }

    // ✅ For Reject and Send Back: Use selectedBusinessUnitId + Module 8 (Finance-Journal) if editWorkflowCtx is not set
    const workflowCtx: { businessUnitId: string; moduleId: number } = editWorkflowCtx || {
      businessUnitId: String(selectedBusinessUnitId),
      moduleId: 8, // Finance-Journal module
    }

    if (!workflowCtx.businessUnitId) {
      setMessageDialog({
        isOpen: true,
        type: 'error',
        title: getResource('errorDialogTitle', 'Error'),
        message: 'Business unit not selected for workflow action',
      })
      return
    }

    setSaving(true)
    try {
      // Start workflow if not already started
      await workflowDocumentAPI
        .start({
          businessUnitId: workflowCtx.businessUnitId,
          moduleId: workflowCtx.moduleId,
          documentId: JOURNAL_ENTRY_MENU_ID,
          documentReferenceId: String(editingMeta.id),
        })
        .catch(() => ({ started: false }))

      // Call approve action with the specified action
      const res = await workflowDocumentAPI.approve({
        businessUnitId: workflowCtx.businessUnitId,
        moduleId: workflowCtx.moduleId,
        documentId: JOURNAL_ENTRY_MENU_ID,
        documentReferenceId: String(editingMeta.id),
        action,
        ...(action === 'Reject' && rejectionReason
          ? { rejectionReason }
          : action === 'Send Back' && rejectionReason
            ? { actionReason: rejectionReason }
            : {}),
      })

      // Reload entries and workflow statuses
      const docId = String(editingMeta.id)
      await refreshJournalEntryLists()
      await reloadListWorkflowStatuses([docId], [
        workflowCtx.businessUnitId,
        ...(editingMeta.business_unit_id
          ? [String(editingMeta.business_unit_id)]
          : []),
      ])
      
      // Notify workflow system about changes
      window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))

      // ✅ Add small delay to allow state updates to complete before showing message
      await new Promise(resolve => setTimeout(resolve, 300))

      // Handle Approve action - enable posting
      if (action === 'Approve') {
        setApproverCanPost(true)
        setMessageDialog({
          isOpen: true,
          type: 'success',
          title: getResource('successDialogTitle', 'Success'),
          message: res?.message || getResource('workflowApprovedSuccess', 'Approved successfully.'),
        })
        return
      }

      // Handle other actions - show message and close
      setMessageDialog({
        isOpen: true,
        type: 'success',
        title: getResource('successDialogTitle', 'Success'),
        message: res?.message || getResource('workflowActionSuccess', '{action} completed.').replace('{action}', action),
      })
      setTimeout(() => {
        closeForm()
      }, 1500)
    } catch (err) {
      const raw =
        err instanceof Error ? err.message : getResource('workflowActionFailed', 'Workflow action failed')
      const isMissingWorkflow =
        raw.includes('No active workflow') || raw.includes('Workflow not found')
      
      if (isMissingWorkflow) {
        console.warn('[JournalEntryPage] workflow action skipped:', raw)
        setMessageDialog({
          isOpen: true,
          type: 'error',
          title: getResource('errorDialogTitle', 'Error'),
          message: getResource(
            'workflowNotConfigured',
            'Workflow is not configured for this journal entry.',
          ),
        })
      } else {
        setMessageDialog({
          isOpen: true,
          type: 'error',
          title: getResource('errorDialogTitle', 'Error'),
          message: raw,
        })
      }
    } finally {
      setSaving(false)
    }
  }

  /**
   * submitJournalEntryToApprover - Submit journal entry for approval after save
   * Creates workflow and advances to approver step, sending notification
   */
  const submitJournalEntryToApprover = async (documentReferenceId: string) => {
    const buId =
      selectedBusinessUnitId ||
      editingMeta?.business_unit_id ||
      ''
    const extraBuIds = buId ? [String(buId)] : []
    let ctx = editWorkflowCtx
    if (!ctx) {
      // Try to load workflow configuration
      if (buId) {
        const workflowDefs = await workflowAPI
          .getByBusinessUnit(buId)
          .catch(() => [])
        const jeDef = workflowDefs.find(
          (d: any) => Number(d.documentId) === JOURNAL_ENTRY_MENU_ID &&
            (d.steps?.length ?? 0) > 0
        )
        if (jeDef) {
          ctx = { businessUnitId: String(buId), moduleId: jeDef.moduleId }
        } else if (buId) {
          ctx = { businessUnitId: String(buId), moduleId: 11 }
        }
      }
    }

    if (!ctx?.businessUnitId) {
      console.warn('[JournalEntryPage] no workflow BU — cannot notify approver')
      return
    }

    try {
      const startRes = await workflowDocumentAPI
        .start({
          businessUnitId: ctx.businessUnitId,
          moduleId: ctx.moduleId,
          documentId: JOURNAL_ENTRY_MENU_ID,
          documentReferenceId,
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
            documentId: JOURNAL_ENTRY_MENU_ID,
            documentReferenceId,
            action: 'Approve',
          })
          submittedToApprover = submitRes?.success !== false
        } catch (approveErr) {
          console.warn(
            '[JournalEntryPage] workflow submit to approver failed (sending email anyway):',
            approveErr,
          )
        }
      } else {
        console.warn(
          '[JournalEntryPage] workflow not started after save (sending email anyway):',
          (startRes as { reason?: string })?.reason,
        )
      }

      // ✅ Send email notification to approver
      // Backend approve already queues Gmail on successful maker submit — avoid duplicate mail.
      if (!submittedToApprover) {
        sendJournalEntryApproverEmail(documentReferenceId, ctx)
      }

      // ✅ Reload workflow statuses to update status badge in table
      void reloadListWorkflowStatuses([documentReferenceId], extraBuIds)
      
      // Notify workflow system about changes
      window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))
    } catch (err) {
      console.warn('[JournalEntryPage] workflow submit after save failed:', err)
      // ✅ Still try to send email even if workflow failed
      if (ctx?.businessUnitId) {
        sendJournalEntryApproverEmail(documentReferenceId, ctx)
      }
    }
  }

  const columns = JOURNAL_ENTRY_COLUMNS

  const getEntryColumnValue = (entry: JournalEntryApiPayload, columnKey: string): unknown => {
    const row = entry as Record<string, unknown>
    if (columnKey === 'voucher_no') {
      return row.voucher_no ?? row.voucherNumber ?? row.voucher_number ?? ''
    }
    if (columnKey === 'transaction_date') {
      return row.transaction_date ?? row.transactionDate ?? row.date ?? row.postingDate
    }
    if (columnKey === 'reference_no') {
      return row.reference_no ?? row.referenceNo ?? row.reference ?? ''
    }
    if (columnKey === 'entry_type') {
      const entryType = String(
        row.entry_type ?? row.entryType ?? row.transaction_type ?? row.transactionType ?? row.source_type ?? row.sourceType ?? '',
      )
      const labels: Record<string, string> = {
        'opening-balance': 'Opening Balance',
        'journal-entry': 'Journal Entry',
        'petty-cash': 'Petty Cash',
      }
      return labels[entryType.toLowerCase()] ?? entryType
    }
    if (columnKey === 'amount') {
      const amount = row.amount ?? row.total_amount ?? row.totalAmount
      if (amount !== null && amount !== undefined) return amount
      const debit = Number(row.total_debit ?? row.totalDebit ?? row.debit ?? 0)
      const credit = Number(row.total_credit ?? row.totalCredit ?? row.credit ?? 0)
      return debit || credit || 0
    }
    return row[columnKey]
  }

  const sourceEntries = isSearchActive ? searchPool : entries

  const filteredEntries = React.useMemo(() => {
    if (!normalizedSearch) return sourceEntries
    return sourceEntries.filter((entry) => {
      return columns.some((key) => {
        const value = getEntryColumnValue(entry, key)
        if (value === null || value === undefined) return false
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
          return String(value).toLowerCase().includes(normalizedSearch)
        }
        try {
          return JSON.stringify(value).toLowerCase().includes(normalizedSearch)
        } catch {
          return false
        }
      })
    })
  }, [columns, sourceEntries, normalizedSearch])

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / recordsPerPage))

  const displayEntries = React.useMemo(() => {
    const start = (currentPage - 1) * recordsPerPage
    return filteredEntries.slice(start, start + recordsPerPage)
  }, [filteredEntries, currentPage, recordsPerPage])

  React.useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  const formatCellValue = (value: unknown, columnKey?: string) => {
    if (value === null || value === undefined) return '-'
    
    // Normalize date columns to prevent timezone shift display issues
    if (columnKey === 'transaction_date') {
      return formatDate(value)
    }
    
    if (columnKey === 'amount') {
      const num = typeof value === 'number' ? value : parseFloat(String(value))
      if (Number.isFinite(num)) {
        return formatLocalizedAmount(num, amountFormatSettings)
      }
    }
    
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return String(value)
    }
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={rtl ? 'rtl' : 'ltr'}>
      {activeForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--aq-color-overlay)] p-4 backdrop-blur-[2px]">
          <div className="absolute inset-0" onClick={closeForm} aria-hidden="true" />
          <div className="relative w-full max-w-7xl z-10 my-auto">
            <JournalEntryForm
              initial={formInitial}
              status={(editingMeta as any)?.status ?? 'Draft'}
              workflowReadOnly={normWorkflowText(workflowDocStatus) === 'rejected' || normWorkflowText(workflowDocStatus) === 'reject'}
              rejectionReason={workflowRejectionReason}
              resources={resources}
              onSave={handleSave}
              onPost={editModalWorkflowAction === 'post' ? undefined : handlePost}
              onSuccess={async () => {
                closeForm()
                const currentEditingId = editingMeta?.id
                
                // ✅ Reload entries and workflow statuses after posting
                await refreshJournalEntryLists()
                if (currentEditingId) {
                  await reloadListWorkflowStatuses([String(currentEditingId)], [selectedBusinessUnitId])
                }
                
                // ✅ FIRST: Submit to workflow if enabled and await to ensure status updates immediately
                // This must happen BEFORE notification event so entry is in approver inbox when dashboard fetches
                if (workflowEnabled && currentEditingId) {
                  await submitJournalEntryToApprover(String(currentEditingId))
                }
                
                // ✅ THEN: Dispatch notification event to show dashboard popup
                // This triggers WorkflowNotificationContext refresh() to fetch the newly submitted entry
                window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))
              }}
              onClose={closeForm}
              onShowError={handleShowError}
              onShowAlert={handleShowAlert}
              workflowAction={usePlanWorkflowButtons ? editModalWorkflowAction : null}
              workflowReady={editModalActionsReady}
              approverCanPost={approverCanPost}
              selectedBusinessUnitId={selectedBusinessUnitId}
              onApproverAction={editModalWorkflowAction === 'post' ? handleApproverWorkflowAction : undefined}
            />
          </div>
        </div>
      )}
      <div>
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
          <span>Workspace</span><ChevronRight size={12} className={rtl ? 'rotate-180' : ''} aria-hidden="true" />
          <span>Finance</span><ChevronRight size={12} className={rtl ? 'rotate-180' : ''} aria-hidden="true" />
          <strong aria-current="page" className="font-normal">{getResource('pageTitle', 'Journal Entries')}</strong>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="aq-heading !text-2xl">{getResource('pageTitle', 'Journal Entries')}</h1>
            <p className="aq-muted mt-[5px] !text-xs !leading-[18px]">{getResource('pageDescription', 'Manage journal entries')}</p>
          </div>
          {/* Show New button if: not workflow enabled, OR (workflow ready AND not an approver) */}
          {canCreate && (!usePlanWorkflowButtons || (pageWorkflowReady && pageWorkflowAction !== 'post')) && (
            <button type="button" onClick={openCreateForm} className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px]" disabled={!selectedBusinessUnitId}>
              <Plus size={15} aria-hidden="true" />{getResource('buttonNew', 'New')}
            </button>
          )}
        </div>
      </div>

      <div className="aq-surface flex min-h-[320px] min-w-0 flex-col gap-4 overflow-hidden p-4">
      <div className="flex shrink-0 flex-wrap items-center gap-[9px]">
        <select
          value={selectedBusinessUnitId}
          onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
          disabled={buLoading || businessUnitsData.length === 0 || buScopeLocked}
          className="aq-input h-[38px] !min-h-[38px] min-w-[180px] !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!font-[var(--aq-font-sans)] [&>option]:!text-[13px]"
          aria-label={getResource('selectBusinessUnit', 'Select Business Unit')}
        >
          <option value="">{getResource('selectBusinessUnit', 'Select Business Unit')}</option>
          {businessUnitsData.map((bu) => (
            <option key={bu.id} value={bu.id}>
              {bu.name}
            </option>
          ))}
        </select>
        <div className="flex h-[38px] min-w-[220px] flex-1 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
          <Search size={15} className="shrink-0 text-[var(--aq-color-muted)]" aria-hidden="true" />
          <input
            type="text"
            placeholder={getResource('placeholderSearch', 'Search')}
            className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] !font-[var(--aq-font-sans)] placeholder:!text-[var(--aq-color-muted)] focus:!outline-none focus-visible:!outline-none"
            aria-label={getResource('placeholderSearch', 'Search')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[10px] !text-xs !font-medium !leading-[18px]"
          onClick={() => refreshJournalEntryLists()}
          disabled={loading}
          title="Refresh journal entries"
        >
          <RotateCcw size={14} className={loading ? 'animate-spin' : ''} />
        </button>
        <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center gap-[7px] !px-[10px] !text-xs !font-medium !leading-[18px]">
          <Calendar size={14} />
          {getResource('labelDate', 'Date')}
        </button>
        <button type="button" className="aq-button aq-button--secondary inline-flex h-[38px] !min-h-[38px] items-center justify-center !px-[10px] !text-xs !font-medium !leading-[18px]">
          <Download size={14} />
        </button>
      </div>

      <div className="min-h-[220px] min-w-0 flex-1 overflow-auto rounded-[var(--aq-radius-card)] border border-[var(--aq-color-border)]">
          <table className="aq-table w-full min-w-[1100px] border-collapse whitespace-nowrap text-xs text-left rtl:text-right">
            <thead className="sticky top-0 z-10">
              <tr>
                {columns.map((key) => (
                  <th key={key} className="h-9 whitespace-nowrap px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">
                    {getColumnLabel(key)}
                  </th>
                ))}
                <th className="h-9 whitespace-nowrap px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableColumnActions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {(loading || (isSearchActive && searchLoading)) && (
                <tr>
                  <td className="px-[17px] py-6 aq-muted" colSpan={Math.max(columns.length + 1, 1)}>
                    {getResource('messageLoadingJournalEntries', 'Loading journal entries...')}
                  </td>
                </tr>
              )}
              {!loading && !(isSearchActive && searchLoading) && error && (
                <tr>
                  <td className="px-[17px] py-6 text-[var(--aq-color-danger)]" colSpan={Math.max(columns.length + 1, 1)}>
                    {error}
                  </td>
                </tr>
              )}
              {!loading && !(isSearchActive && searchLoading) && !error && filteredEntries.length === 0 && (
                <tr>
                  <td className="px-[17px] py-6 aq-muted" colSpan={Math.max(columns.length + 1, 1)}>
                    {getResource('messageNoEntriesFound', 'No journal entries found.')}
                  </td>
                </tr>
              )}
              {!loading && !(isSearchActive && searchLoading) && !error && displayEntries.map((entry, index) => (
                <tr key={entry.id ?? index} data-global-search-record={String(entry.id ?? '')}>
                  {columns.map((key) => (
                    <td key={key} className="max-w-[320px] whitespace-normal px-[17px] py-2 align-top text-xs">
                      {key === 'status' && workflowEnabled ? (
                        (() => {
                          const statusDisplay = getWorkflowStatusDisplay(entry)
                          return (
                            <span
                              className={`inline-flex items-center rounded-[var(--aq-radius-control)] px-2 py-0.5 text-xs font-medium ${statusDisplay.className}`}
                            >
                              {statusDisplay.label}
                            </span>
                          )
                        })()
                      ) : (
                        <span className="block max-w-xs break-words">
                          {formatCellValue(getEntryColumnValue(entry, key), key)}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="px-[17px] py-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
                        onClick={() => openEditForm(String(entry.id ?? ''))}
                        disabled={saving}
                        title="View entry details"
                      >
                        <Eye size={16} aria-hidden="true" />
                      </button>
                      {(entry as any).status !== 'Posted' && canEdit ? (
                        <button
                          type="button"
                          className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
                          onClick={() => openEditForm(String(entry.id ?? ''))}
                          disabled={saving || (entry as any).status === 'Posted'}
                          title={(entry as any).status === 'Posted' ? 'Cannot edit posted entries' : 'Edit entry'}
                        >
                          <Pencil size={16} aria-hidden="true" />
                        </button>
                         ) : (
      <span className="w-8 h-8 inline-block" />
    )}
    
                      {(entry as any).status !== 'Posted' && canDelete ? (
                        <button
                          type="button"
                          className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)]"
                          onClick={() => handleDelete(String(entry.id ?? ''))}
                          disabled={saving || (entry as any).status === 'Posted'}
                          title={(entry as any).status === 'Posted' ? 'Cannot delete posted entries' : 'Delete entry'}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      ) : (
      <span className="w-8 h-8 inline-block" />
    )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      {/* Pagination Controls */}
      {!loading && !searchLoading && !error && filteredEntries.length > 0 && (
        <AqPagination
          currentPage={currentPage}
          pageSize={recordsPerPage}
          totalItems={filteredEntries.length}
          onPageChange={setCurrentPage}
          onInvalidPage={(message) => toast.error(message)}
          labels={{
            showing: getResource('pagination.showing', 'Showing'),
            of: getResource('pagination.of', 'of'),
            itemLabel: getResource('pagination.journalEntries', 'Journal entries'),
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

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirm.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{getResource('deleteConfirmTitle', 'Delete Journal Entry')}</h2>
            <AlertDialogDescription className="aq-muted">
              {getResource('gridConfirmDelete', 'Are you sure you want to delete this journal entry?')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteConfirm({ isOpen: false })}>
              {getResource('buttonCancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="aq-button aq-button--danger">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Budget Warning Dialog (non-blocking) */}
      <AlertDialog open={budgetWarningDialog.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">
              {getResource('warningDialogTitle', 'Warning')}
            </h2>
            <AlertDialogDescription className="text-[var(--aq-color-warning)] whitespace-pre-line">
              {budgetWarningDialog.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={handleBudgetWarningDismiss}
              className="aq-button aq-button--primary"
            >
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Message Dialog for Success/Error */}
      <AlertDialog open={messageDialog.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{messageDialog.title}</h2>
            <AlertDialogDescription className={messageDialog.type === 'error' ? 'text-[var(--aq-color-danger)]' : 'aq-muted'}>
              {messageDialog.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setMessageDialog({ ...messageDialog, isOpen: false })} className={messageDialog.type === 'error' ? 'aq-button aq-button--danger' : 'aq-button aq-button--primary'}>
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
