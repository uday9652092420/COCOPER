/**
 * File: src/hooks/useFinanceWorkflow.ts
 * Purpose: Custom hook for workflow detection across all 22 screens (Finance, Inventory, Procurement, Sales)
 * Returns workflow action (update/post) and ready state
 */

import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  useOpeningBalancePlanWorkflow,
} from '../utils/workflowPlan'
import type { ScreenType } from '../config/workflowScreenConfig'

interface UseFinanceWorkflowOptions {
  screenType: ScreenType
  businessUnitId?: string
  documentId?: string
  isPosted?: boolean
}

interface UseFinanceWorkflowResult {
  workflowAction: 'update' | 'post' | null
  ready: boolean
  workflowStatus: string | null
  canPost: boolean
  isMaker: boolean
  usePlanWorkflow: boolean
  error?: string
}

/**
 * useFinanceWorkflow - Simplified workflow detection for finance screens
 * For now, returns a default state that allows both maker and approver flows
 * The actual workflow routing happens in OpeningBalancePage as a reference implementation
 * This hook primarily checks if the plan supports workflows
 */
export const useFinanceWorkflow = (options: UseFinanceWorkflowOptions): UseFinanceWorkflowResult => {
  const { user } = useAuth()
  const { screenType, businessUnitId, isPosted } = options
  const [ready, setReady] = useState(true)
  
  const usePlanWorkflow = useOpeningBalancePlanWorkflow(user?.plan_type)

  // Simplified approach: if plan doesn't support workflow, use defaults
  // If it does, user is treated as maker by default (can create and update)
  // Actual approver role detection happens at page level (see OpeningBalancePage pattern)
  const workflowAction = usePlanWorkflow ? 'update' : null
  const isMaker = true // Default to maker role

  return {
    workflowAction,
    ready,
    workflowStatus: null,
    canPost: true,
    isMaker,
    usePlanWorkflow,
    error: undefined,
  }
}
