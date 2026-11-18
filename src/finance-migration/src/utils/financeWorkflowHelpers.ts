/**
 * File: src/utils/financeWorkflowHelpers.ts
 * Purpose: Reusable workflow helper functions for Finance module screens (Opening Balance, Journal Entry, Petty Cash)
 * Pattern: Maker (Draft → Update) → Approver (Approve → Post)
 */

import { WorkflowStep } from '../services/workflowAPI'

/**
 * Normalize workflow field text (lowercase, trim)
 */
export const normWorkflowText = (value?: string | null): string => {
  return String(value || '')
    .trim()
    .toLowerCase()
}

/**
 * Check if user name matches workflow step user
 */
export const workflowActorMatches = (
  stepUserNames: string | string[] | null | undefined,
  actorId: string,
  actorNames: string[]
): boolean => {
  if (!stepUserNames) return false
  const stepNames = Array.isArray(stepUserNames)
    ? stepUserNames.map(normWorkflowText)
    : [normWorkflowText(stepUserNames)]
  const normalizedActorNames = actorNames.map(normWorkflowText)
  return stepNames.some((name) => normalizedActorNames.includes(name) && name !== '')
}

/**
 * Check if action includes "approve"
 */
export const isApproveAllowedAction = (allowed?: string | string[] | null): boolean => {
  if (!allowed) return false
  const action = Array.isArray(allowed)
    ? allowed.map((a) => normWorkflowText(a)).filter(Boolean).join(',')
    : normWorkflowText(allowed)
  return action === 'approve' || action === 'approved' || action.includes('approve')
}

/**
 * Check if step condition is "Always"
 */
export const isAlwaysCondition = (conditionLabel?: string | null): boolean => {
  return normWorkflowText(conditionLabel) === 'always'
}

/**
 * Check if action is Draft/Update/Always (maker action)
 */
export const isMakerDraftAction = (allowed?: string | string[] | null): boolean => {
  if (!allowed) return true // Default to maker actions if no restriction
  const action = Array.isArray(allowed)
    ? allowed.map((a) => normWorkflowText(a)).join(',')
    : normWorkflowText(allowed)
  return (
    action.includes('draft') ||
    action.includes('update') ||
    action.includes('create') ||
    action.includes('always')
  )
}

/**
 * Resolve workflow action for modal (update vs post based on user role)
 * Two-step approval: Maker updates (Draft/Update) → Approver posts (Approve)
 */
export const resolveWorkflowModalAction = (
  steps: WorkflowStep[],
  actorId: string,
  actorNames: string[]
): 'update' | 'post' | null => {
  if (!steps || steps.length === 0) return null

  let showPost = false

  for (const step of steps) {
    const isStepOwner = workflowActorMatches(
      (step as any).stepUserName || (step as any).user_name,
      actorId,
      actorNames
    )
    const isNextStepUser = workflowActorMatches(
      (step as any).nextStepUserName || (step as any).next_step_user_name,
      actorId,
      actorNames
    )

    // Maker: step owner with Draft / Update / Always (step 1 is usually Draft → Update button)
    if (
      isStepOwner &&
      (isAlwaysCondition((step as any).conditionLabel || (step as any).condition_label) ||
        isMakerDraftAction((step as any).allowedActions || (step as any).allowed_actions))
    ) {
      return 'update' // Maker can update
    }

    // Approver: named as next-step user — do not require Approve on the maker row (that row is Draft)
    if (isNextStepUser) {
      showPost = true
    }

    // Multi-step: approver owns a later step with Approve action
    if (isStepOwner && isApproveAllowedAction((step as any).allowedActions || (step as any).allowed_actions)) {
      showPost = true
    }
  }

  // Fallback: first-step owner is always the maker for Opening Balance / Journal Entry / Petty Cash
  if (steps.length > 0) {
    const firstStep = steps[0]
    if (
      workflowActorMatches(
        (firstStep as any).stepUserName || (firstStep as any).user_name,
        actorId,
        actorNames
      )
    ) {
      if (showPost) return 'post'
      return 'update'
    }
  }

  if (showPost) return 'post'
  return 'update' // Default to update for makers
}

/**
 * Check if user is a maker (step 1 owner)
 */
export const isMakerUser = (
  steps: WorkflowStep[],
  actorId: string,
  actorNames: string[]
): boolean => {
  if (steps.length === 0) return true
  const firstStep = steps[0]
  return workflowActorMatches(
    (firstStep as any).stepUserName || (firstStep as any).user_name,
    actorId,
    actorNames
  )
}

/**
 * Finance module document IDs
 */
export const FINANCE_DOCUMENT_IDS = {
  OPENING_BALANCE: 1102,
  JOURNAL_ENTRY: 1103,
  PETTY_CASH: 1104,
  BANK_RECONCILIATION: 1105, // Future
}

/**
 * Finance module IDs for workflow
 */
export const FINANCE_MODULE_IDS = {
  FINANCE: 11,
}

/**
 * Get document ID for a finance screen
 */
export const getFinanceDocumentId = (
  screenType: 'opening-balance' | 'journal-entry' | 'petty-cash' | 'bank-reconciliation'
): number => {
  const idMap = {
    'opening-balance': FINANCE_DOCUMENT_IDS.OPENING_BALANCE,
    'journal-entry': FINANCE_DOCUMENT_IDS.JOURNAL_ENTRY,
    'petty-cash': FINANCE_DOCUMENT_IDS.PETTY_CASH,
    'bank-reconciliation': FINANCE_DOCUMENT_IDS.BANK_RECONCILIATION,
  }
  return idMap[screenType] || FINANCE_DOCUMENT_IDS.OPENING_BALANCE
}
