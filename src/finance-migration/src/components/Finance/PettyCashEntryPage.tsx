/**
 * File: src/components/Finance/PettyCashEntryPage.tsx
 * Purpose: List and manage petty cash entries with business unit filter and search.
 */

import React, { useState, useEffect } from 'react'
import { Plus, Search, Pencil, Trash2, ChevronRight } from 'lucide-react'
import {
  SI_MODAL_OVERLAY,
} from '../../styles/salesInvoiceUiStyles'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
} from '../ui/alert-dialog'
import { useBusinessUnitsStore } from '../../stores/businessUnitsStore'
import { useChartOfAccountsStore } from '../../stores/chartOfAccountsStore'
import { getResourcesAsArray } from '../../services/orgSettingsApi'
import { useAuth } from '../../context/AuthContext'
import { useFiscalYearListScope } from '@/hooks/useFiscalYearListScope'
import { useFiscalYear } from '@/context/FiscalYearContext'
import { useGlobalSearchTarget } from '../../hooks/useGlobalSearchTarget'
import { loadBusinessUnitsForUser } from '../../services/userScopedUnitsLoader'
import type { BusinessUnitData } from '../../services/businessUnitsApi'
import PettyCashForm from './PettyCashForm'
import { getPettyCashEntries, deletePettyCashEntry, type PettyCashPayload } from '../../services/pettyCashEntriesApi'
import { useFinanceWorkflow } from '../../hooks/useFinanceWorkflow'
import { workflowAPI, type WorkflowStep } from '../../services/workflowAPI'
import { workflowDocumentAPI, type WorkflowDocumentStatusMap } from '../../services/workflowDocumentAPI'
import { useOpeningBalancePlanWorkflow, hasWorkflowApprovalPlan } from '../../utils/workflowPlan'

import { getOrgSettings } from '../../services/orgSettingsApi'
import dayjs from 'dayjs'
import { useLocalizationStore } from '../../stores/localizationStore'
import { AqPagination } from '../ui/AqPagination'


/**
 * PettyCashEntryPage - renders the list of petty cash entries with filters.
 * Supports Maker/Approver workflow for Advanced plans (Petty Cash document_id = 1104)
 */
export default function PettyCashEntryPage() {
  const { organization, language, user } = useAuth()
  const { fiscalDateRange, excludeClosedDateRanges, selectedFiscalYearId, applyListFilter } =
    useFiscalYearListScope()
  const { setSelectedFiscalYearId, loading: fiscalYearsLoading } = useFiscalYear()
  const { target: globalSearchTarget, clearTarget: clearGlobalSearchTarget } =
    useGlobalSearchTarget('finance-petty-cash-entry')
  const scopeType = user?.scope_type || 'organization'
  const businessUnitsArray = useBusinessUnitsStore((s) => s.businessUnits) || []
  const fetchBusinessUnits = useBusinessUnitsStore((s) => s.fetchAll)
  const [scopedBusinessUnits, setScopedBusinessUnits] = React.useState<BusinessUnitData[]>([])
  const [scopedBusinessUnitsLoading, setScopedBusinessUnitsLoading] = React.useState(true)
  const [entries, setEntries] = React.useState<PettyCashPayload[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>('')
  const [formOpen, setFormOpen] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [editingEntryId, setEditingEntryId] = React.useState<string | undefined>(undefined)
  const [notificationBusinessUnit, setNotificationBusinessUnit] = React.useState<string>(() =>
    sessionStorage.getItem('erp:workflow-business-unit') || '',
  )
  const [resources, setResources] = useState<Record<string, string>>({})
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; id?: string }>({ isOpen: false })
  const [messageDialog, setMessageDialog] = useState<{ isOpen: boolean; type: 'success' | 'error'; title: string; message: string }>({ isOpen: false, type: 'error', title: '', message: '' })
  const [budgetWarningDialog, setBudgetWarningDialog] = useState<{ isOpen: boolean; message: string }>({ isOpen: false, message: '' })
  const [pendingSuccessDialog, setPendingSuccessDialog] = useState<{ title: string; message: string } | null>(null)
  const [currentPage, setCurrentPage] = React.useState(1)
  
  const [dateFormat, setDateFormat] = useState('DD-MM-YYYY')
  const decimalPlaces = useLocalizationStore((state) => state.decimalPlaces)
  

  // Workflow state: approver can only post (not create new)
  const [workflowContextBUId, setWorkflowContextBUId] = React.useState<string>('')
  const workflowResult = useFinanceWorkflow({
    screenType: 'petty-cash',
    businessUnitId: workflowContextBUId || selectedBusinessUnitId,
    documentId: editingEntryId,
    isPosted: false,
  })

  // Plan workflow support
  const usePlanWorkflowButtons = useOpeningBalancePlanWorkflow(user?.plan_type)
  const workflowEnabled = usePlanWorkflowButtons
  
  // Workflow states for modal (edit mode)
  const [editModalWorkflowAction, setEditModalWorkflowAction] = useState<'update' | 'post' | 'none' | null>(null)
  const [editModalActionsReady, setEditModalActionsReady] = useState(true)
  
  // Workflow states for list page (approver can only post, not create)
  const [pageWorkflowAction, setPageWorkflowAction] = useState<'update' | 'post' | 'none' | null>(null)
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
  const [workflowReason, setWorkflowReason] = useState<string | null>(null)
  
  // Workflow status map for entries (for displaying status badges)
  const [listWorkflowStatusMap, setListWorkflowStatusMap] = useState<WorkflowDocumentStatusMap>({})

  const PETTY_CASH_MENU_ID = 1104 // Petty Cash Entry document ID
  const recordsPerPage = 10 // Records per page for pagination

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

  /**
   * getResource - retrieve a resource value with fallback
   */

  const getResource = (key: string, fallback: string): string => {
    return resources[key] ?? fallback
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

  /**
   * getStatusLabel - get translated status label from database resources
   */
  const getStatusLabel = (status?: string): string => {
    if (!status) return getResource('statusDraft', 'Draft')
    
    switch (status) {
      case 'Draft':
        return getResource('statusDraft', 'Draft')
      case 'Posted':
        return getResource('statusPosted', 'Posted')
      case 'Submitted':
        return getResource('statusSubmitted', 'Submitted')
      default:
        return status
    }
  }

  /**
   * canDeleteEntry - Check if an entry can be deleted (only Draft or Submitted entries can be deleted)
   */
  const canDeleteEntry = (entry?: PettyCashPayload): boolean => {
    if (!entry) return false
    // Only Draft or Submitted entries can be deleted (before approval)
    const status = entry.status?.toLowerCase() || 'draft'
    return status === 'draft' || status === 'submitted'
  }

  /**
   * getWorkflowStatusDisplay - Show actual database status + workflow status as badge
   * Returns label and styling for draft/submitted/posted/approved status
   * Priority: Posted > Workflow Status (if enabled) > Draft
   */
  const getWorkflowStatusDisplay = (entry?: PettyCashPayload) => {
    const draft = {
      label: getResource('statusDraft', 'Draft'),
      className: 'aq-badge--info',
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
        className: 'aq-badge--danger',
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
          className: 'aq-badge--success',
        }
      }

      // Send Back in workflow - ORANGE
      if (wfAction.includes('send back') || wfAction === 'send back') {
        return {
          label: getResource('statusSendBack', 'Send Back'),
          className: 'aq-badge--warning',
        }
      }

      // Rejected in workflow - RED
      if (wfStatus === 'rejected' || wfAction === 'reject' || wfAction === 'rejected') {
        return {
          label: getResource('statusReject', 'Reject'),
          className: 'aq-badge--danger',
        }
      }

      // Pending Approval in workflow - BLUE
      if (
        wfStatus === 'in progress' ||
        wfStatus === 'pending' ||
        wfStatus === 'completed' ||
        wfAction.includes('submit')
      ) {
        return {
          label: getResource('statusPendingApproval', 'Pending Approval'),
          className: 'aq-badge--info',
        }
      }
    }

    // If Submitted in database and no workflow status matched above, show Pending Approval
    if (dbStatus === 'submitted') {
      return {
        label: getResource('statusPendingApproval', 'Pending Approval'),
        className: 'aq-badge--info',
      }
    }

    return draft
  }

  /**
   * loadPettyCashWorkflowStatusMap - Load workflow status for petty cash entries
   */
  const loadPettyCashWorkflowStatusMap = async (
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
          documentId: PETTY_CASH_MENU_ID,
          documentReferenceIds: pendingRefs,
        })
        Object.assign(map, chunk)
      }
    } catch (err) {
      console.warn('[PettyCashEntryPage] workflow status load failed:', err)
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
            (e) => e.id && e.businessUnitId === selectedBusinessUnitId,
          )

      const byBu = new Map<string, string[]>()
      for (const e of entriesForStatus) {
        const bu = String(e.businessUnitId || selectedBusinessUnitId || '')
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
        const chunk = await loadPettyCashWorkflowStatusMap(refList, [buId])
        Object.assign(merged, chunk)
      }
      setListWorkflowStatusMap((prev) => ({ ...prev, ...merged }))
    },
    [entries, selectedBusinessUnitId, workflowEnabled, user?.id],
  )

  React.useEffect(() => {
    reloadListWorkflowStatuses()
  }, [reloadListWorkflowStatuses])
  React.useEffect(() => {
    const loadResources = async () => {
      if (!organization) return
      try {
        const orgId = organization.id?.toString()
        const menuId = 1104 // Petty Cash Entry menu ID
        if (!orgId) return
        const resourcesArray = await getResourcesAsArray(orgId, language || 'en', menuId)
        const resourcesMap: Record<string, string> = {}
        resourcesArray.forEach((r: any) => {
          resourcesMap[r.resource_key] = r.resource_value
        })
        setResources(resourcesMap)
      } catch (err) {
        console.error('[PettyCashEntryPage] Error loading resources:', err)
      }
    }
    loadResources()
  }, [language, organization])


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
      return dayjs(dateValue).format(dateFormat)
    }
    //

  /**
   * Keep store business units warm for other components.
   */
  React.useEffect(() => {
    const initializeData = async () => {
      try {
        await fetchBusinessUnits()
      } catch (err) {
        console.error('[PettyCashEntryPage] Error loading business units:', err)
      }
    }
    initializeData()
  }, [fetchBusinessUnits])

  /**
   * Load business units with user scope (same pattern as EInvoiceDetails).
   */
  React.useEffect(() => {
    const loadScopedBusinessUnits = async () => {
      setScopedBusinessUnitsLoading(true)
      try {
        const buData = await loadBusinessUnitsForUser()
        setScopedBusinessUnits(buData)
        const notifiedBusinessUnit = notificationBusinessUnit &&
          buData.some((bu) => String(bu.id) === notificationBusinessUnit)
          ? notificationBusinessUnit
          : ''

        if (scopeType === 'organization' || scopeType === 'branch') {
          const buId = notifiedBusinessUnit || (buData[0]?.id ? String(buData[0].id) : '')
          setSelectedBusinessUnitId(buId)
          setWorkflowContextBUId(buId)
        } else {
          const defaultBuId = buData[0]?.id ? String(buData[0].id) : ''
          setSelectedBusinessUnitId((prev) =>
            notifiedBusinessUnit ||
              (buData.some((bu) => String(bu.id) === prev) ? prev : defaultBuId)
          )
          if (notifiedBusinessUnit) {
            setWorkflowContextBUId(notifiedBusinessUnit)
          } else if (!workflowContextBUId && defaultBuId) {
            setWorkflowContextBUId(defaultBuId)
          }
        }
        if (notifiedBusinessUnit) {
          setNotificationBusinessUnit('')
          sessionStorage.removeItem('erp:workflow-business-unit')
        }
      } catch (err) {
        console.error('[PettyCashEntryPage] Failed loading scoped business units:', err)
        setScopedBusinessUnits([])
      } finally {
        setScopedBusinessUnitsLoading(false)
      }
    }

    loadScopedBusinessUnits()
  }, [scopeType, notificationBusinessUnit])

  React.useEffect(() => {
    if (!globalSearchTarget || scopedBusinessUnitsLoading || fiscalYearsLoading) return

    const businessUnit = scopedBusinessUnits.find(
      (item) => String(item.id) === globalSearchTarget.businessUnitId,
    )
    if (!businessUnit) {
      clearGlobalSearchTarget()
      return
    }

    const targetBusinessUnitId = String(businessUnit.id)
    if (selectedBusinessUnitId !== targetBusinessUnitId) {
      setSelectedBusinessUnitId(targetBusinessUnitId)
      setWorkflowContextBUId(targetBusinessUnitId)
      return
    }

    const targetFiscalYearId = globalSearchTarget.fiscalYearId ?? ''
    if (selectedFiscalYearId !== targetFiscalYearId) {
      setSelectedFiscalYearId(targetFiscalYearId)
      return
    }
    if (loading) return

    setSearchTerm(globalSearchTarget.sequenceCode || globalSearchTarget.recordName || '')
    setCurrentPage(1)
    clearGlobalSearchTarget()
  }, [
    globalSearchTarget,
    scopedBusinessUnitsLoading,
    fiscalYearsLoading,
    scopedBusinessUnits,
    selectedBusinessUnitId,
    selectedFiscalYearId,
    setSelectedFiscalYearId,
    loading,
    clearGlobalSearchTarget,
  ])

  /**
   * loadEntries - Fetch petty cash entries from the backend
   */
  const loadEntries = async (buId?: string) => {
    try {
      setLoading(true)
      setError(null)
      const data = await getPettyCashEntries(buId, fiscalDateRange, excludeClosedDateRanges)
      if (!data) {
        setError('Unable to load petty cash entries.')
        setEntries([])
      } else {
        setEntries(
          applyListFilter(data, (e) => e.postingDate || e.transactionDate || e.transaction_date),
        )
      }
    } catch (err) {
      console.error('Error loading petty cash entries:', err)
      setError('Unable to load petty cash entries.')
      setEntries([])
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => {
    loadEntries(selectedBusinessUnitId || undefined)
    // Load chart of accounts
    const { fetchAccounts } = useChartOfAccountsStore.getState()
    fetchAccounts()
  }, [selectedBusinessUnitId, selectedFiscalYearId])

  /**
   * Reset pagination when search term changes or entries reload
   */
  React.useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm, entries])

  /**
   * ✅ Reload workflow statuses immediately after entries load
   */
  React.useEffect(() => {
    if (!loading && entries.length > 0) {
      reloadListWorkflowStatuses()
    }
  }, [entries, reloadListWorkflowStatuses, loading])

  /**
   * Normalize workflow text for comparison
   */
  const normWorkflowText = (value?: string | null) =>
    String(value || '')
      .trim()
      .toLowerCase()

  /**
   * Check if workflow actor matches
   */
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

  /**
   * Check if condition is "Always"
   */
  const isAlwaysConditionLabel = (conditionLabel?: string | null) =>
    normWorkflowText(conditionLabel) === 'always'

  /**
   * Normalize allowed actions
   */
  const normalizeAllowedActions = (allowed?: string | string[] | null) => {
    if (Array.isArray(allowed)) {
      return allowed.map((a) => normWorkflowText(a)).filter(Boolean).join(',')
    }
    return normWorkflowText(allowed)
  }

  /**
   * Check if action is "Approve"
   */
  const isApproveAllowedAction = (allowed?: string | string[] | null) => {
    const action = normalizeAllowedActions(allowed)
    return action === 'approve' || action === 'approved' || action.includes('approve')
  }

  /**
   * Check if action is for Maker (Draft/Update)
   */
  const isMakerDraftAction = (allowed?: string | string[] | null) => {
    const action = normalizeAllowedActions(allowed)
    return action.includes('draft') || action.includes('update')
  }

  /**
   * Resolve workflow modal action based on workflow steps
   */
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

  /**
   * Load workflow match for Petty Cash Entry
   */
  type PettyCashWorkflowMatch = {
    action: 'update' | 'post' | 'none'
    businessUnitId: string
    moduleId: number
    workflowStatus?: string
    workflowReason?: string | null
    canApprove?: boolean
  }

  const loadPettyCashWorkflowMatch = async (
    extraBuIds: string[] = [],
    documentReferenceId?: string,
  ): Promise<PettyCashWorkflowMatch | null> => {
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
        .filter((a) => Number(a.document_id) === PETTY_CASH_MENU_ID)
        .forEach((a) => {
          if (a.business_unit_id) buIds.add(String(a.business_unit_id))
        })

      let makerMatch: PettyCashWorkflowMatch | null = null
      let approverMatch: PettyCashWorkflowMatch | null = null

      for (const buId of buIds) {
        const defs = await workflowAPI.getByBusinessUnit(buId)
        const pcDef = defs.find(
          (d) =>
            Number(d.documentId) === PETTY_CASH_MENU_ID &&
            (d.steps?.length ?? 0) > 0,
        )
        if (!pcDef?.steps?.length || !pcDef.moduleId) continue

        const action = resolveWorkflowModalAction(pcDef.steps, actorId, actorNames)
        if (action === 'post' && !approverMatch) {
          approverMatch = {
            action: 'post',
            businessUnitId: buId,
            moduleId: Number(pcDef.moduleId),
          }
        }
        if (action === 'update' && !makerMatch) {
          makerMatch = {
            action: 'update',
            businessUnitId: buId,
            moduleId: Number(pcDef.moduleId),
          }
        }
      }

      if (documentReferenceId) {
        for (const buId of buIds) {
          try {
            const { map, moduleId: resolvedModuleId } =
              await workflowDocumentAPI.getStatusMapFlexible({
                businessUnitId: buId,
                moduleIds: [11, 8],
                documentId: PETTY_CASH_MENU_ID,
                documentReferenceIds: [String(documentReferenceId)],
              })
            const workflowRow = map[String(documentReferenceId)]

            if (workflowRow) {
              const workflowStatus = normWorkflowText(workflowRow.status)
              const workflowAction = normWorkflowText(workflowRow.action)
              const workflowReason = workflowAction.includes('send back')
                ? workflowRow.actionReason || null
                : workflowRow.rejectionReason || null
              const currentUserMatches =
                (workflowRow.currentUserId != null &&
                  String(workflowRow.currentUserId) === actorId) ||
                workflowActorMatches(
                  workflowRow.currentUserId,
                  workflowRow.currentUserName,
                  actorId,
                  actorNames,
                )

              if (workflowStatus === 'rejected' || workflowAction === 'reject' || workflowAction === 'rejected') {
                return {
                  action: 'none',
                  businessUnitId: buId,
                  moduleId: resolvedModuleId,
                  workflowStatus,
                  workflowReason,
                }
              }

              if (workflowAction.includes('send back') || workflowStatus.includes('send back')) {
                return {
                  action: currentUserMatches ? 'update' : 'none',
                  businessUnitId: buId,
                  moduleId: resolvedModuleId,
                  workflowStatus: 'send back',
                  workflowReason,
                }
              }

              if (workflowStatus === 'in progress' || workflowStatus === 'pending') {
                if (currentUserMatches && workflowRow.canApprove) {
                  return {
                    action: 'post',
                    businessUnitId: buId,
                    moduleId: resolvedModuleId,
                    workflowStatus,
                    workflowReason,
                    canApprove: true,
                  }
                }

                if (currentUserMatches) {
                  return {
                    action: 'update',
                    businessUnitId: buId,
                    moduleId: resolvedModuleId,
                    workflowStatus,
                    workflowReason,
                  }
                }

                return {
                  action: 'none',
                  businessUnitId: buId,
                  moduleId: resolvedModuleId,
                  workflowStatus,
                  workflowReason,
                  canApprove: false,
                }
              }

              if (
                currentUserMatches &&
                (workflowStatus === 'approved' ||
                  (workflowStatus === 'completed' && workflowAction.includes('approve')))
              ) {
                return {
                  action: 'post',
                  businessUnitId: buId,
                  moduleId: resolvedModuleId,
                  workflowStatus,
                  workflowReason,
                  canApprove: false,
                }
              }

              return {
                action: currentUserMatches ? 'update' : 'none',
                businessUnitId: buId,
                moduleId: resolvedModuleId,
                workflowStatus,
                workflowReason,
                canApprove: false,
              }
            }

            const pending = await workflowDocumentAPI.getPendingForUser(
              PETTY_CASH_MENU_ID,
              buId,
            )
            const pendingRow = pending.find(
              (row) => String(row.document_reference_id) === String(documentReferenceId),
            )
            if (pendingRow) {
              const pendingStatus = normWorkflowText(pendingRow.status)
              if (pendingStatus === 'rejected' || pendingStatus === 'reject') {
                return {
                  action: 'none',
                  businessUnitId: String(pendingRow.business_unit_id || buId),
                  moduleId: Number(pendingRow.module_id || resolvedModuleId || 11),
                  workflowStatus: pendingStatus,
                  canApprove: false,
                }
              }
              return {
                action: pendingStatus.includes('send back') ? 'update' : 'post',
                businessUnitId: String(pendingRow.business_unit_id || buId),
                moduleId: Number(pendingRow.module_id || resolvedModuleId || 11),
                workflowStatus: pendingStatus,
                canApprove: !pendingStatus.includes('send back'),
              }
            }
          } catch (err) {
            console.warn('[PettyCashEntryPage] Runtime workflow lookup failed:', err)
          }
        }

        // A configured approver is not the current document assignee.
        if (makerMatch) return makerMatch
        return {
          action: 'none',
          businessUnitId: String(extraBuIds[0] || selectedBusinessUnitId || ''),
          moduleId: Number(approverMatch?.moduleId || 11),
        }
      }

      // Maker takes precedence
      if (makerMatch) return makerMatch
      if (approverMatch) return approverMatch
      return null
    } catch (err) {
      console.error('[PettyCashEntryPage] Workflow lookup failed:', err)
      return null
    }
  }

  /**
   * Submit Petty Cash Entry to approver
   */
  const submitPettyCashEntryToApprover = async (entryId: string) => {
    if (!workflowEnabled || !user?.id) return

    try {
      const match = await loadPettyCashWorkflowMatch([selectedBusinessUnitId])
      if (!match) return

      // Start workflow
      await workflowDocumentAPI.start({
        businessUnitId: match.businessUnitId,
        moduleId: match.moduleId,
        documentId: PETTY_CASH_MENU_ID,
        documentReferenceId: entryId,
      }).catch(() => undefined)

      // Submit to approver (advance workflow to next step)
      await workflowDocumentAPI.approve({
        businessUnitId: match.businessUnitId,
        moduleId: match.moduleId,
        documentId: PETTY_CASH_MENU_ID,
        documentReferenceId: entryId,
        action: 'Approve',
      }).catch(() => undefined)

      // Send approver notification email
      await sendPettyCashApproverEmail(entryId)

      // ✅ IMMEDIATELY reload workflow status for this entry to show "Pending Approval" right away
      await reloadListWorkflowStatuses([String(entryId)], [match.businessUnitId])

      // Notify workflow system about changes
      window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))
    } catch (err) {
      console.warn('[PettyCashEntryPage] Failed to submit to approver:', err)
    }
  }

  /**
   * sendPettyCashApproverEmail - Notify approver via email when maker submits for approval
   */
  const sendPettyCashApproverEmail = async (entryId: string) => {
    if (!workflowEnabled || !user?.id) return

    try {
      // Check if user has Advanced Workflow Email Plan
      if (!hasWorkflowApprovalPlan(user?.plan_type)) {
        console.debug('[PettyCashEntryPage] User does not have workflow approval plan')
        return
      }

      const match = await loadPettyCashWorkflowMatch([selectedBusinessUnitId])
      if (!match) return

      const res = await workflowDocumentAPI.notifyApprover({
        businessUnitId: match.businessUnitId,
        moduleId: match.moduleId,
        documentId: PETTY_CASH_MENU_ID,
        documentReferenceId: entryId,
      })

      if (res?.sent) {
        console.debug('[PettyCashEntryPage] Approver notification sent successfully')
      } else if (res?.skipped) {
        console.debug('[PettyCashEntryPage] Approver notification skipped:', res?.reason)
      } else {
        console.warn('[PettyCashEntryPage] Failed to send approver notification:', res?.error)
      }
    } catch (err) {
      console.warn('[PettyCashEntryPage] Error sending approver notification:', err)
    }
  }

  /**
   * handleApproverWorkflowAction - Approver actions (Approve, Reject, Send Back)
   * Called when approver clicks workflow buttons in edit modal
   */
  const handleApproverWorkflowAction = async (
    action: 'Approve' | 'Reject' | 'Send Back',
    reason?: string,
  ) => {
    if (!editingEntryId || !editWorkflowCtx) {
      setMessageDialog({
        isOpen: true,
        type: 'error',
        title: getResource('errorDialogTitle', 'Error'),
        message: getResource(
          'workflowNotConfigured',
          'Workflow is not configured for this petty cash entry.',
        ),
      })
      return
    }

    const ownership = await loadPettyCashWorkflowMatch(
      [editWorkflowCtx.businessUnitId],
      String(editingEntryId),
    )
    if (
      ownership?.action !== 'post' ||
      !ownership.canApprove ||
      ownership.businessUnitId !== editWorkflowCtx.businessUnitId
    ) {
      setMessageDialog({
        isOpen: true,
        type: 'error',
        title: getResource('errorDialogTitle', 'Error'),
        message: getResource(
          'workflowNotYourTurn',
          'This petty cash entry is not currently assigned to you.',
        ),
      })
      return
    }

    setSaving(true)
    try {
      // Start workflow if not already started
      await workflowDocumentAPI
        .start({
          businessUnitId: editWorkflowCtx.businessUnitId,
          moduleId: editWorkflowCtx.moduleId,
          documentId: PETTY_CASH_MENU_ID,
          documentReferenceId: String(editingEntryId),
        })
        .catch(() => ({ started: false }))

      // Call approve action with the specified action
      const res = await workflowDocumentAPI.approve({
        businessUnitId: editWorkflowCtx.businessUnitId,
        moduleId: editWorkflowCtx.moduleId,
        documentId: PETTY_CASH_MENU_ID,
        documentReferenceId: String(editingEntryId),
        action,
        ...(action === 'Reject' && reason
          ? { rejectionReason: reason }
          : action === 'Send Back' && reason
            ? { actionReason: reason }
            : {}),
      })

      // Reload entries and workflow statuses
      await loadEntries(selectedBusinessUnitId)
      if (editingEntryId) {
        await reloadListWorkflowStatuses([String(editingEntryId)], [
          editWorkflowCtx?.businessUnitId || selectedBusinessUnitId || '',
        ])
      }

      // Send notification to maker if Send Back or Reject
      if (action === 'Send Back' || action === 'Reject') {
        await sendPettyCashApproverEmail(String(editingEntryId))
        // ❌ DO NOT dispatch event here - it causes the approver to see their own action as a notification popup
        // The approver's own send-back action should NOT trigger a popup for them
        // Notification popup should only appear on login/polling for OTHER users' pending items
      } else {
        // For other actions, notify workflow system about changes (but don't show popup for current user)
        window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))
      }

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
        setFormOpen(false)
        setEditingEntryId(undefined)
      }, 1500)
    } catch (err) {
      const raw =
        err instanceof Error ? err.message : getResource('workflowActionFailed', 'Workflow action failed')
      
      console.error('[PettyCashEntryPage] Workflow action failed:', err)
      setMessageDialog({
        isOpen: true,
        type: 'error',
        title: getResource('errorDialogTitle', 'Error'),
        message: raw,
      })
    } finally {
      setSaving(false)
    }
  }

  /**
   * Workflow: Resolve modal action (edit mode OR create mode)
   */
  useEffect(() => {
    // ✅ Load workflow action for BOTH edit (editingEntryId set) AND create (formOpen without editingEntryId)
    if (!workflowEnabled || !formOpen || !user?.id) {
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
      const match = await loadPettyCashWorkflowMatch(
        [selectedBusinessUnitId],
        editingEntryId,
      )

      if (!cancelled) {
        setEditModalWorkflowAction(match?.action ?? null)
        setWorkflowDocStatus(match?.workflowStatus ?? null)
        setWorkflowReason(match?.workflowReason ?? null)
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
  }, [formOpen, editingEntryId, selectedBusinessUnitId, user?.id, user?.username, user?.full_name, user?.email, workflowEnabled])

  /**
   * Workflow: Hide New button for approver (page level)
   */
  useEffect(() => {
    if (!workflowEnabled || !user?.id) {
      setPageWorkflowAction(null)
      setPageWorkflowReady(true)
      return
    }

    setPageWorkflowReady(false)
    let cancelled = false
    const resolve = async () => {
      const match = await loadPettyCashWorkflowMatch()
      if (!cancelled) {
        setPageWorkflowAction(match?.action ?? null)
        setPageWorkflowReady(true)
      }
    }
    resolve()
    return () => {
      cancelled = true
    }
  }, [selectedBusinessUnitId, user?.id, user?.username, user?.full_name, user?.email, workflowEnabled])

  /**
   * Workflow: Enable Post when workflow is Approved
   */
  useEffect(() => {
    if (!workflowEnabled || !formOpen || !editingEntryId || editModalWorkflowAction !== 'post' || !editWorkflowCtx) {
      return
    }

    let cancelled = false
    const ref = String(editingEntryId)
    const { businessUnitId, moduleId } = editWorkflowCtx

    const loadStatus = async () => {
      try {
        const moduleCandidates = [moduleId, 11, 8].filter((id, i, arr) => arr.indexOf(id) === i)

        let { map, moduleId: resolvedModuleId } = await workflowDocumentAPI.getStatusMapFlexible({
          businessUnitId,
          moduleIds: moduleCandidates,
          documentId: PETTY_CASH_MENU_ID,
          documentReferenceIds: [ref],
        })
        if (!map[ref]) {
          await workflowDocumentAPI
            .start({
              businessUnitId,
              moduleId: resolvedModuleId,
              documentId: PETTY_CASH_MENU_ID,
              documentReferenceId: ref,
            })
            .catch(() => undefined)
          const retry = await workflowDocumentAPI.getStatusMapFlexible({
            businessUnitId,
            moduleIds: moduleCandidates,
            documentId: PETTY_CASH_MENU_ID,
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
        console.error('[PettyCashEntryPage] Failed to load workflow status:', err)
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
  }, [formOpen, editModalWorkflowAction, editingEntryId, editWorkflowCtx, workflowEnabled])

  /**
   * Listen for workflow notification changes and reload entries
   */
  React.useEffect(() => {
    const handleWorkflowChanged = () => {
      loadEntries(selectedBusinessUnitId || undefined).catch((err) => console.warn('[PettyCashEntryPage] reload after workflow change failed:', err))
    }

    if (!workflowEnabled) return

    window.addEventListener('erp:workflow-notifications-changed', handleWorkflowChanged)
    return () => {
      window.removeEventListener('erp:workflow-notifications-changed', handleWorkflowChanged)
    }
  }, [workflowEnabled, selectedBusinessUnitId])

  /**
   * handleDelete - Open delete confirmation dialog (only for Draft entries)
   */
  const handleDelete = (entryId?: string) => {
    if (!entryId) return
    const entry = entries.find((e) => String(e.id ?? '') === entryId)
    if (!canDeleteEntry(entry)) {
      const status = entry?.status || 'Draft'
      setMessageDialog({
        isOpen: true,
        type: 'error',
        title: getResource('deleteNotAllowedTitle', 'Cannot Delete Entry'),
        message: getResource(
          'deleteNotAllowedMessage',
          `Only Draft entries can be deleted. This entry is in ${status} status.`
        ),
      })
      return
    }
    setDeleteConfirm({ isOpen: true, id: entryId })
  }

  /**
   * handleConfirmDelete - Execute delete after confirmation
   */
  const handleConfirmDelete = async () => {
    if (!deleteConfirm.id) return
    
    setDeleteConfirm({ isOpen: false })
    setSaving(true)
    try {
      setError(null)
      await deletePettyCashEntry(deleteConfirm.id)
      await loadEntries(selectedBusinessUnitId || undefined)
      // Show success using AlertDialog from parent page level
      // Note: User feedback handled by page reloading entries
    } catch (err) {
      console.error('Failed to delete petty cash entry:', err)
      setError('Unable to delete petty cash entry.')
    } finally {
      setSaving(false)
    }
  }

  /**
   * Filter entries by search term and sort by reference in descending order
   */
  const normalizedSearch = searchTerm.trim().toLowerCase()
  const filteredEntries = React.useMemo(() => {
    let filtered = entries
    
    // Filter by search term
    if (normalizedSearch) {
      filtered = entries.filter((entry) => {
        const resolvedReference =
          entry.reference ||
          (entry as any).referenceNo ||
          (entry as any).reference_no ||
          (entry as any).reference_no  ||
          (entry as any).reference_no  ||
          ''
        const matchFields = [
          resolvedReference,
          entry.businessUnitId,
          entry.status,
          entry.notes,
          entry.postingDate?.toString(),
          (entry as any).transactionDate?.toString(),
          entry.totalAmount?.toString()
        ]
        return matchFields.some((field) => {
          if (!field) return false
          return String(field).toLowerCase().includes(normalizedSearch)
        })
      })
    }
    
    // Sort by reference number in descending order (highest to lowest, newest first)
    return filtered.sort((a, b) => {
      const refA =
        a.reference ||
        (a as any).referenceNo ||
        (a as any).reference_no ||
        (a as any).voucherNo ||
        (a as any).voucher_no ||
        ''
      const refB =
        b.reference ||
        (b as any).referenceNo ||
        (b as any).reference_no ||
        (b as any).voucherNo ||
        (b as any).voucher_no ||
        ''
      
      // Extract numeric part from reference (e.g., "PC-16" → 16)
      const numA = parseInt(String(refA).split('-').pop() || '0', 10)
      const numB = parseInt(String(refB).split('-').pop() || '0', 10)
      
      // Sort in descending order (highest first)
      return numB - numA
    })
  }, [entries, normalizedSearch])

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / recordsPerPage))

  React.useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  const displayEntries = React.useMemo(() => {
    const start = (currentPage - 1) * recordsPerPage
    return filteredEntries.slice(start, start + recordsPerPage)
  }, [filteredEntries, currentPage, recordsPerPage])

  /**
   * Format date in readable format
   */
  // const formatDate = (dateStr?: string | null) => {
  //   if (!dateStr) return '-'
  //   try {
  //     const date = new Date(dateStr)
  //     return date.toLocaleDateString()
  //   } catch {
  //     return dateStr
  //   }
  // }

  /**
   * Get business unit name by ID
   */
  const getBusinessUnitName = (buId?: string | null) => {
    if (!buId) return 'Global / Company'
    const bu =
      scopedBusinessUnits.find((b: any) => String(b.id) === String(buId)) ||
      businessUnitsArray.find((b: any) => String(b.id) === String(buId))
    return bu?.name ?? buId
  }

  return (
    <div className="w-full min-w-0 space-y-4 p-4 font-[var(--aq-font-sans)] text-[var(--aq-color-text)]" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {formOpen && (
        <div className={SI_MODAL_OVERLAY}>
          <div
            className="absolute inset-0 bg-[var(--aq-color-overlay)]"
            onClick={() => {
              setFormOpen(false)
              setEditingEntryId(undefined)
            }}
          />
          <div className="relative w-full max-w-6xl z-10 my-auto px-2">
            <PettyCashForm
              editingId={editingEntryId}
              financialYearId={selectedFiscalYearId || undefined}
              resources={resources}
              getResource={getResource}
              onSaveComplete={({ successMessage, budgetWarningMessage }) =>
                showSuccessDialogOrAfterWarning(
                  getResource('successDialogTitle', 'Success'),
                  successMessage,
                  budgetWarningMessage,
                )
              }
              onClose={() => {
                setFormOpen(false)
                setEditingEntryId(undefined)
              }}
              onSuccess={async (savedEntryId?: string) => {
                setFormOpen(false)
                const currentEditingId = editingEntryId
                setEditingEntryId(undefined)
                await loadEntries(selectedBusinessUnitId || undefined)
                
                // ✅ Reload workflow status to refresh dashboard badge (especially after Post)
                if (currentEditingId) {
                  await reloadListWorkflowStatuses([String(currentEditingId)], [
                    selectedBusinessUnitId || '',
                  ])
                }
                
                // ✅ FIRST: Submit to workflow if enabled and await to ensure status updates immediately
                // This must happen BEFORE notification event so entry is in approver inbox when dashboard fetches
                if (workflowEnabled && savedEntryId) {
                  await submitPettyCashEntryToApprover(savedEntryId)
                }
                
                // ✅ THEN: Dispatch notification event to show dashboard popup
                // This triggers WorkflowNotificationContext refresh() to fetch the newly submitted entry
                window.dispatchEvent(new CustomEvent('erp:workflow-notifications-changed'))
              }}
              workflowAction={editModalWorkflowAction === 'none' ? null : editModalWorkflowAction}
              workflowStatus={workflowDocStatus}
              workflowReason={workflowReason}
              workflowReady={editModalActionsReady}
              approverCanPost={approverCanPost}
              workflowReadOnly={
                editModalWorkflowAction === 'none' ||
                normWorkflowText(workflowDocStatus) === 'rejected' ||
                normWorkflowText(workflowDocStatus) === 'reject'
              }
              onApproverAction={editModalWorkflowAction === 'post' ? handleApproverWorkflowAction : undefined}
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-[7px] text-[11px] leading-[16.5px] text-[var(--aq-color-muted)]">
            <span>Workspace</span>
            <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
            <span>Finance</span>
            <ChevronRight size={12} strokeWidth={1.65} className="shrink-0" aria-hidden="true" />
            <strong aria-current="page" className="font-normal">{getResource('pageTitle', 'Petty Cash Entry')}</strong>
          </nav>
          <h1 className="aq-heading !text-2xl">{getResource('pageTitle', 'Petty Cash Entry')}</h1>
          <p className="aq-muted mt-[5px] text-xs leading-[18px]">
            {getResource('pageDescription', 'Record and manage petty cash expenses')}
          </p>
        </div>
        {pageWorkflowAction !== 'post' && pageWorkflowReady && (
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="aq-button aq-button--primary inline-flex h-[38px] !min-h-[38px] shrink-0 items-center justify-center gap-[7px] !px-[13px] !text-xs !font-medium !leading-[18px] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={15} strokeWidth={1.65} aria-hidden="true" />
            <span>{getResource('buttonNew', 'New Entry')}</span>
          </button>
        )}
      </div>

      <div className="aq-surface flex min-h-[320px] min-w-0 flex-col overflow-hidden">
        <div className="flex shrink-0 flex-wrap items-center gap-[9px] p-4">
        <select
          value={selectedBusinessUnitId}
          onChange={(e) => setSelectedBusinessUnitId(e.target.value)}
          disabled={scopeType === 'organization' || scopeType === 'branch'}
          className="aq-input h-[38px] !min-h-[38px] min-w-[180px] !px-[10px] !py-[8px] !text-[13px] !font-[var(--aq-font-sans)] [&>option]:!text-[13px] [&>option]:!font-[var(--aq-font-sans)] disabled:cursor-not-allowed"
        >
          <option value="">{getResource('filterAllBusinessUnits', 'All Business Units')}</option>
          {(scopedBusinessUnits.length > 0 ? scopedBusinessUnits : businessUnitsArray).map((bu: any) => (
            <option key={bu.id} value={bu.id}>
              {bu.name}
            </option>
          ))}
        </select>
        <div className="flex h-[38px] min-w-[220px] flex-1 items-center gap-2 rounded-[var(--aq-radius-control)] border border-[var(--aq-color-control-border)] bg-[var(--aq-color-surface)] px-[10px] transition-colors hover:border-[var(--aq-color-primary)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--aq-color-focus)] focus-within:outline-offset-2">
          <Search className="shrink-0 text-[var(--aq-color-muted)]" size={15} aria-hidden="true" />
          <input
            type="text"
            placeholder={getResource('placeholderSearch', 'Search by reference, status, amount...')}
            className="aq-input h-full !min-h-0 min-w-0 flex-1 !border-0 !bg-transparent !px-0 !py-0 !text-[13px] !font-[var(--aq-font-sans)] !text-[var(--aq-color-text)] placeholder:!text-[var(--aq-color-muted)] focus:!outline-none focus-visible:!outline-none"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="min-w-0 flex-1 overflow-auto border-y border-[var(--aq-color-border)]">
          <table className="aq-table w-full min-w-[850px] border-collapse text-xs">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableColumnDate', 'Date')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableColumnReference', 'Reference')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableColumnStatus', 'Status')}</th>
                <th className="h-9 px-[17px] py-[9px] text-end text-[11px] font-normal leading-[16.5px]">{getResource('tableColumnAmount', 'Amount')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableColumnNotes', 'Notes')}</th>
                <th className="h-9 px-[17px] py-[9px] text-start text-[11px] font-normal leading-[16.5px]">{getResource('tableColumnActions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td className="px-[17px] py-6 text-center text-sm text-[var(--aq-color-muted)]" colSpan={6}>
                    {getResource('messageLoadingEntries', 'Loading petty cash entries...')}
                  </td>
                </tr>
              )}
              {!loading && error && (
                <tr>
                  <td className="px-[17px] py-6 text-center text-sm text-[var(--aq-color-danger)]" colSpan={6}>
                    {error}
                  </td>
                </tr>
              )}
              {!loading && !error && filteredEntries.length === 0 && (
                <tr>
                  <td className="px-[17px] py-6 text-center text-sm text-[var(--aq-color-muted)]" colSpan={6}>
                    {getResource('messageNoEntriesFound', 'No petty cash entries found.')}
                  </td>
                </tr>
              )}
              {!loading && !error && displayEntries.map((entry) => (
                <tr key={entry.id ?? Math.random()} data-global-search-record={String(entry.id ?? '')}>
                  <td className="px-[17px] py-2 text-[13px]">
                    {formatDate(((entry as any).transactionDate || entry.postingDate || undefined) as string | undefined)}
                  </td>
                  <td className="px-[17px] py-2 text-[13px] font-medium">
                    {entry.reference || (entry as any).referenceNo || (entry as any).reference_no  || '-'}
                  </td>
                  <td className="px-[17px] py-2 text-[13px]">
                    {(() => {
                      const wfDisplay = getWorkflowStatusDisplay(entry)
                      return (
                        <span className={`aq-badge ${wfDisplay.className}`}>
                          {wfDisplay.label}
                        </span>
                      )
                    })()}
                  </td>
                  <td className="px-[17px] py-2 text-end text-[13px] font-medium tabular-nums">
                    {(Number(entry.totalAmount) || 0).toFixed(decimalPlaces || 2)}
                  </td>
                  <td className="max-w-xs truncate px-[17px] py-2 text-[13px]">
                    {entry.notes ?? '-'}
                  </td>
                  <td className="px-[17px] py-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="aq-button--quiet grid h-8 w-8 place-items-center border-0 bg-transparent p-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-focus)]"
                        title={getResource('buttonEdit', 'Edit')}
                        aria-label={getResource('buttonEdit', 'Edit entry')}
                        onClick={() => {
                          setEditingEntryId(String(entry.id ?? ''))
                          setFormOpen(true)
                        }}
                        disabled={saving}
                      >
                        <Pencil size={16} strokeWidth={1.65} />
                      </button>
                      <button
                        type="button"
                        className="grid h-8 w-8 place-items-center rounded-[var(--aq-radius-control)] border-0 bg-transparent p-0 text-[var(--aq-color-danger)] transition-colors hover:bg-[var(--aq-color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aq-color-danger)] disabled:cursor-not-allowed disabled:opacity-50"
                        onClick={() => handleDelete(String(entry.id ?? ''))}
                        disabled={saving || !canDeleteEntry(entry)}
                        title={!canDeleteEntry(entry) ? `Cannot delete ${entry?.status || 'Draft'} entries` : 'Delete entry'}
                      >
                        <Trash2 size={16} strokeWidth={1.65} className={!canDeleteEntry(entry) ? 'text-[var(--aq-color-disabled-text)]' : ''} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
      </div>

      {!loading && !error && filteredEntries.length > 0 && (
        <AqPagination
          currentPage={currentPage}
          pageSize={recordsPerPage}
          totalItems={filteredEntries.length}
          onPageChange={setCurrentPage}
          onInvalidPage={(_message, attemptedPage) =>
            setCurrentPage(
              Number.isFinite(attemptedPage) && attemptedPage >= 1
                ? Math.min(attemptedPage, totalPages)
                : 1,
            )
          }
          labels={{
            showing: getResource('pagination.showing', 'Showing'),
            of: getResource('pagination.of', 'of'),
            itemLabel: getResource('pagination.itemLabel', 'entries'),
            previous: getResource('pagination.previous', 'Previous'),
            next: getResource('pagination.next', 'Next'),
            page: getResource('pagination.page', 'Page'),
            goToPage: getResource('pagination.goToPage', 'Go to page'),
            goToPagePlaceholder: getResource('pagination.goToPagePlaceholder', 'Go to page'),
            go: getResource('pagination.go', 'Go'),
            invalidPage: (total) => getResource('pagination.invalidPage', `Please enter a page between 1 and ${total}`),
          }}
        />
      )}
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteConfirm.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{getResource('deleteConfirmTitle', 'Delete Petty Cash Entry')}</h2>
            <AlertDialogDescription className="aq-muted">
              {getResource('gridConfirmDelete', 'Are you sure you want to delete this petty cash entry?')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteConfirm({ isOpen: false })}>
              {getResource('buttonCancel', 'Cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete} className="aq-button aq-button--danger h-[38px] !min-h-[38px] !px-[13px] !text-xs">
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Budget Warning Dialog (non-blocking, shown on list page after save) */}
      <AlertDialog open={budgetWarningDialog.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{getResource('warningDialogTitle', 'Warning')}</h2>
            <AlertDialogDescription className="text-[var(--aq-color-warning)] whitespace-pre-line">
              {budgetWarningDialog.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={handleBudgetWarningDismiss}
              className="aq-button aq-button--secondary h-[38px] !min-h-[38px] !px-[13px] !text-xs"
            >
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Message Dialog */}
      <AlertDialog open={messageDialog.isOpen}>
        <AlertDialogContent className="aq-surface !top-[5%] !translate-y-0">
          <AlertDialogHeader>
            <h2 className="text-lg font-semibold">{messageDialog.title}</h2>
            <AlertDialogDescription className={messageDialog.type === 'error' ? 'text-[var(--aq-color-danger)]' : 'text-[var(--aq-color-success)]'}>
              {messageDialog.message}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setMessageDialog({ ...messageDialog, isOpen: false })} className={messageDialog.type === 'error' ? 'aq-button aq-button--danger h-[38px] !min-h-[38px] !px-[13px] !text-xs' : 'aq-button aq-button--success h-[38px] !min-h-[38px] !px-[13px] !text-xs'}>
              {getResource('buttonOK', 'OK')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}