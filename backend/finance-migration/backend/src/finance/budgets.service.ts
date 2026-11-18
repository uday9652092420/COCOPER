/**
 * File: backend/src/finance/budgets.service.ts
 * Purpose: Business logic for Budget operations.
 */

import { DatabaseService } from '../database/database.service.js'
import { BudgetsRepository, type UpsertBudgetPayload } from './budgets.repository.js'
import { TrialBalanceService } from './trial-balance.service.js'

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

export interface BudgetVsActualRow {
  accountId: string
  accountCode?: string
  accountName: string
  budgeted: number
  actual: number
  variance: number
  utilization: number
  isOverBudget: boolean
}

export interface BudgetVsActualReport {
  financialYearId: string
  financialYearLabel?: string | null
  businessUnitId: string
  businessUnitName?: string | null
  budgetName?: string | null
  dateFrom: string | null
  dateTo: string
  rows: BudgetVsActualRow[]
  totals: {
    totalBudgeted: number
    totalActual: number
    netVariance: number
    isFavorable: boolean
  }
  overBudgetAccounts: Array<{ accountId: string; accountName: string }>
}

export class BudgetsService {
  private trialBalanceService: TrialBalanceService

  constructor(
    private repository: BudgetsRepository,
    dbService?: DatabaseService,
  ) {
    this.trialBalanceService = new TrialBalanceService(dbService ?? new DatabaseService())
  }

  listBudgets(orgId: string, businessUnitId?: string) {
    if (!orgId?.trim()) {
      throw { message: 'Organization ID is required', statusCode: 400 }
    }
    return this.repository.listBudgets(orgId, businessUnitId)
  }

  getBudgetById(budgetId: string) {
    if (!budgetId?.trim()) {
      throw { message: 'Budget ID is required', statusCode: 400 }
    }
    return this.repository.getBudgetById(budgetId)
  }

  getBudgetByScope(businessUnitId: string, financialYearId: string) {
    if (!businessUnitId?.trim() || !financialYearId?.trim()) {
      throw { message: 'Business Unit and Financial Year are required', statusCode: 400 }
    }
    return this.repository.getBudgetByScope(businessUnitId, financialYearId)
  }

  getPreviousBudgetForAccount(businessUnitId: string, financialYearId: string, accountId: string) {
    if (!businessUnitId?.trim() || !financialYearId?.trim() || !accountId?.trim()) {
      throw { message: 'Business Unit, Financial Year, and Account are required', statusCode: 400 }
    }
    return this.repository.getPreviousBudgetForAccount(businessUnitId, financialYearId, accountId)
  }

  async upsertBudget(payload: UpsertBudgetPayload) {
    if (!payload.orgId?.trim()) {
      throw { message: 'Organization ID is required', statusCode: 400 }
    }
    if (!payload.businessUnitId?.trim()) {
      throw { message: 'Business Unit is required', statusCode: 400 }
    }
    if (!payload.financialYearId?.trim()) {
      throw { message: 'Financial Year is required', statusCode: 400 }
    }
    if (!payload.budgetName?.trim()) {
      throw { message: 'Budget Name is required', statusCode: 400 }
    }
    if (!Array.isArray(payload.budgetLines) || payload.budgetLines.length === 0) {
      throw { message: 'At least one budget line is required', statusCode: 400 }
    }

    const accountIds = payload.budgetLines.map((l) => String(l.accountId || '').trim())
    const uniqueIds = new Set(accountIds)
    if (uniqueIds.size !== accountIds.length || accountIds.some((id) => !id)) {
      throw { message: 'Each budget line must have a unique account', statusCode: 400 }
    }

    const validStatuses = ['Draft', 'Completed', 'Approved']
    const normalizedStatus = validStatuses.includes(payload.status || '')
      ? payload.status
      : 'Draft'

    const normalizedLines = payload.budgetLines.map((line) => {
      const previous = Number(line.previousBudget) || 0
      const current = Number(line.currentBudget) || 0
      const running =
        line.runningBalance !== undefined && line.runningBalance !== null
          ? Number(line.runningBalance)
          : previous + current
      return {
        accountId: String(line.accountId),
        previousBudget: previous,
        currentBudget: current,
        runningBalance: running,
      }
    })

    try {
      return await this.repository.upsertBudget({
        ...payload,
        budgetName: payload.budgetName.trim(),
        status: normalizedStatus,
        budgetLines: normalizedLines,
      })
    } catch (err: any) {
      if (err?.code === '23505') {
        throw {
          message: 'A budget already exists for the selected Business Unit and Financial Year',
          statusCode: 409,
        }
      }
      throw err
    }
  }

  deleteBudget(budgetId: string) {
    if (!budgetId?.trim()) {
      throw { message: 'Budget ID is required', statusCode: 400 }
    }
    return this.repository.deleteBudget(budgetId)
  }

  /**
   * Non-blocking budget check for journal entry save.
   * Uses the same running-balance vs current-budget rule as the Budget screen.
   */
  async checkJournalEntryBudgetWarnings(payload: {
    orgId: string
    businessUnitId: string
    financialYearId: string
    journalEntryId?: string | null
    lines: JournalEntryBudgetCheckLine[]
  }): Promise<JournalEntryBudgetCheckResult> {
    const { orgId, businessUnitId, financialYearId, journalEntryId, lines } = payload

    if (!orgId?.trim() || !businessUnitId?.trim() || !financialYearId?.trim()) {
      throw { message: 'Organization, Business Unit, and Financial Year are required', statusCode: 400 }
    }
    if (!Array.isArray(lines) || lines.length === 0) {
      return { hasWarnings: false, warnings: [] }
    }

    const budget = await this.repository.getBudgetByScope(businessUnitId, financialYearId)
    if (!budget?.budget_lines?.length) {
      return { hasWarnings: false, warnings: [] }
    }

    const budgetByAccount = new Map(
      budget.budget_lines.map((line) => [line.account_id, line]),
    )

    const newImpactByAccount = new Map<string, number>()
    for (const line of lines) {
      const accountId = String(line.accountId || '').trim()
      if (!accountId || !budgetByAccount.has(accountId)) continue
      const impact = (Number(line.debit) || 0) - (Number(line.credit) || 0)
      newImpactByAccount.set(accountId, (newImpactByAccount.get(accountId) || 0) + impact)
    }

    if (newImpactByAccount.size === 0) {
      return { hasWarnings: false, warnings: [] }
    }

    const fyStartDate = await this.repository.getFiscalYearStartDate(financialYearId)
    if (!fyStartDate) {
      return { hasWarnings: false, warnings: [] }
    }

    const today = new Date().toISOString().slice(0, 10)
    const trialBalance = await this.trialBalanceService.getTrialBalance(orgId, {
      businessUnitId,
      dateFrom: fyStartDate,
      dateTo: today,
      level: 'account',
    })

    const runningBalanceByAccount = new Map(
      trialBalance.data.map((entry) => [entry.account_id, Number(entry.balance) || 0]),
    )

    const oldImpactByAccount = new Map<string, number>()
    if (journalEntryId?.trim()) {
      const existingLines = await this.repository.getPostedJournalLineImpacts(journalEntryId)
      for (const line of existingLines) {
        if (!budgetByAccount.has(line.account_id)) continue
        const impact = line.debit - line.credit
        oldImpactByAccount.set(
          line.account_id,
          (oldImpactByAccount.get(line.account_id) || 0) + impact,
        )
      }
    }

    const warnings: JournalEntryBudgetWarning[] = []

    for (const [accountId, newImpact] of newImpactByAccount) {
      const budgetLine = budgetByAccount.get(accountId)!
      const currentBudget = Number(budgetLine.current_budget) || 0
      const tbBalance = runningBalanceByAccount.get(accountId) || 0
      const oldImpact = oldImpactByAccount.get(accountId) || 0
      const adjustedRunningBalance = tbBalance - oldImpact
      const projectedBalance = adjustedRunningBalance + newImpact

      if (projectedBalance > currentBudget) {
        warnings.push({
          accountId,
          accountCode: budgetLine.account_code,
          accountName: budgetLine.account_name,
          currentBudget,
          runningBalance: adjustedRunningBalance,
          projectedBalance,
          transactionAmount: Math.abs(newImpact),
        })
      }
    }

    return {
      hasWarnings: warnings.length > 0,
      warnings,
    }
  }

  /**
   * Budget vs Actual report: compares budget line current_budget to trial balance running balances.
   */
  async getBudgetVsActualReport(payload: {
    orgId: string
    businessUnitId: string
    financialYearId: string
    dateTo?: string
  }): Promise<BudgetVsActualReport> {
    const { orgId, businessUnitId, financialYearId } = payload
    if (!orgId?.trim() || !businessUnitId?.trim() || !financialYearId?.trim()) {
      throw { message: 'Organization, Business Unit, and Financial Year are required', statusCode: 400 }
    }

    const budget = await this.repository.getBudgetByScope(businessUnitId, financialYearId)
    const fyStartDate = await this.repository.getFiscalYearStartDate(financialYearId)
    const dateTo = String(payload.dateTo || new Date().toISOString().slice(0, 10)).slice(0, 10)

    if (!budget?.budget_lines?.length) {
      return {
        financialYearId,
        financialYearLabel: budget?.financial_year_label ?? null,
        businessUnitId,
        businessUnitName: budget?.business_unit_name ?? null,
        budgetName: budget?.budget_name ?? null,
        dateFrom: fyStartDate,
        dateTo,
        rows: [],
        totals: {
          totalBudgeted: 0,
          totalActual: 0,
          netVariance: 0,
          isFavorable: true,
        },
        overBudgetAccounts: [],
      }
    }

    const runningBalanceByAccount = new Map<string, number>()
    if (fyStartDate) {
      const trialBalance = await this.trialBalanceService.getTrialBalance(orgId, {
        businessUnitId,
        dateFrom: fyStartDate,
        dateTo,
        level: 'account',
      })
      for (const entry of trialBalance.data) {
        runningBalanceByAccount.set(entry.account_id, Number(entry.balance) || 0)
      }
    }

    const rows: BudgetVsActualRow[] = budget.budget_lines.map((line) => {
      const budgeted = Number(line.current_budget) || 0
      const actual = runningBalanceByAccount.get(line.account_id) ?? 0
      const variance = budgeted - actual
      const utilization = budgeted > 0 ? (actual / budgeted) * 100 : 0
      return {
        accountId: line.account_id,
        accountCode: line.account_code,
        accountName: line.account_name || line.account_code || line.account_id,
        budgeted,
        actual,
        variance,
        utilization,
        isOverBudget: actual > budgeted,
      }
    })

    rows.sort((a, b) => a.accountName.localeCompare(b.accountName))

    const totalBudgeted = rows.reduce((sum, row) => sum + row.budgeted, 0)
    const totalActual = rows.reduce((sum, row) => sum + row.actual, 0)
    const netVariance = totalBudgeted - totalActual

    return {
      financialYearId,
      financialYearLabel: budget.financial_year_label ?? null,
      businessUnitId,
      businessUnitName: budget.business_unit_name ?? null,
      budgetName: budget.budget_name ?? null,
      dateFrom: fyStartDate,
      dateTo,
      rows,
      totals: {
        totalBudgeted,
        totalActual,
        netVariance,
        isFavorable: netVariance >= 0,
      },
      overBudgetAccounts: rows
        .filter((row) => row.isOverBudget)
        .map((row) => ({ accountId: row.accountId, accountName: row.accountName })),
    }
  }
}
