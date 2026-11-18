/**
 * File: src/services/budgetsApi.ts
 * Purpose: Page-scoped API wrapper for Budgets (CRUD + upsert).
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface BudgetLinePayload {
  detailId?: string
  accountId: string
  accountCode?: string
  accountName?: string
  previousBudget: number
  currentBudget: number
  runningBalance: number
}

export interface BudgetPayload {
  budgetId?: string | null
  orgId?: string
  businessUnitId: string
  businessUnitName?: string | null
  financialYearId: string
  financialYearLabel?: string | null
  budgetName: string
  status?: 'Draft' | 'Completed' | 'Approved'
  budgetLines: BudgetLinePayload[]
  createdBy?: string | null
  createdDate?: string
}

export interface BudgetListItem extends BudgetPayload {
  budgetId: string
}

function unwrapData<T>(result: unknown): T | null {
  if (!result) return null
  if (typeof result === 'object' && result !== null && 'data' in result) {
    return (result as { data: T }).data
  }
  return result as T
}

export const getBudgets = async (orgId?: string, businessUnitId?: string) => {
  const result = await apiFetch(FINANCE_ENDPOINTS.BUDGETS.LIST_FILTERED(orgId, businessUnitId))
  return unwrapData<BudgetListItem[]>(result) ?? []
}

export const getBudgetById = async (id: string): Promise<BudgetPayload | null> => {
  const result = await apiFetch(FINANCE_ENDPOINTS.BUDGETS.GET(id))
  return unwrapData<BudgetPayload>(result)
}

export const getBudgetByScope = async (
  businessUnitId: string,
  financialYearId: string,
): Promise<BudgetPayload | null> => {
  const result = await apiFetch(
    FINANCE_ENDPOINTS.BUDGETS.BY_SCOPE(businessUnitId, financialYearId),
  )
  return unwrapData<BudgetPayload>(result)
}

export const getPreviousBudgetForAccount = async (
  businessUnitId: string,
  financialYearId: string,
  accountId: string,
): Promise<number> => {
  const result = await apiFetch(
    FINANCE_ENDPOINTS.BUDGETS.PREVIOUS_BUDGET(businessUnitId, financialYearId, accountId),
  )
  const data = unwrapData<{ previousBudget: number }>(result)
  return Number(data?.previousBudget) || 0
}

export const upsertBudget = async (payload: BudgetPayload): Promise<BudgetPayload> => {
  const result = await apiFetch(FINANCE_ENDPOINTS.BUDGETS.UPSERT, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const data = unwrapData<BudgetPayload>(result)
  if (!data) throw new Error('Failed to save budget')
  return data
}

export const deleteBudget = async (id: string) => {
  return apiFetch(FINANCE_ENDPOINTS.BUDGETS.DELETE(id), { method: 'DELETE' })
}

export interface JournalEntryBudgetCheckLine {
  accountId: string
  debit?: number
  credit?: number
}

export interface JournalEntryBudgetWarning {
  accountId: string
  accountCode?: string
  accountName?: string
  currentBudget: number
  runningBalance: number
  projectedBalance: number
  transactionAmount: number
}

export interface JournalEntryBudgetCheckResult {
  hasWarnings: boolean
  warnings: JournalEntryBudgetWarning[]
}

export const formatBudgetWarningAccountLabel = (warning: JournalEntryBudgetWarning): string => {
  const label = [warning.accountCode, warning.accountName].filter(Boolean).join(' - ')
  return label || warning.accountId
}

export const buildBudgetExceededWarningMessage = (
  warnings: JournalEntryBudgetWarning[],
  singleAccountTemplate: string,
  multipleAccountsHeader: string,
): string => {
  if (warnings.length === 1) {
    return singleAccountTemplate.replace('{account}', formatBudgetWarningAccountLabel(warnings[0]))
  }

  return [
    multipleAccountsHeader,
    '',
    ...warnings.map(formatBudgetWarningAccountLabel),
  ].join('\n')
}

export const checkJournalEntryBudgetLimits = async (payload: {
  orgId: string
  businessUnitId: string
  financialYearId: string
  journalEntryId?: string | null
  lines: JournalEntryBudgetCheckLine[]
}): Promise<JournalEntryBudgetCheckResult> => {
  const result = await apiFetch(FINANCE_ENDPOINTS.BUDGETS.CHECK_ENTRY_LIMITS, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const data = unwrapData<JournalEntryBudgetCheckResult>(result)
  return data ?? { hasWarnings: false, warnings: [] }
}
