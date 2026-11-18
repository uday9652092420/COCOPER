/**
 * File: backend/src/finance/budgets.controller.ts
 * Purpose: Express route handlers for Budget CRUD and upsert operations.
 */

import express from 'express'
import { DatabaseService } from '../database/database.service.js'
import { BudgetsRepository } from './budgets.repository.js'
import { BudgetsService } from './budgets.service.js'

let service: BudgetsService | null = null

async function getService(): Promise<BudgetsService> {
  if (!service) {
    const db = new DatabaseService()
    const repository = new BudgetsRepository(db)
    service = new BudgetsService(repository, db)
  }
  return service
}

function mapBudgetResponse(row: Record<string, unknown>) {
  return {
    budgetId: row.budget_id,
    orgId: row.org_id,
    businessUnitId: row.business_unit_id,
    businessUnitName: row.business_unit_name,
    financialYearId: row.financial_year_id,
    financialYearLabel: row.financial_year_label,
    budgetName: row.budget_name,
    status: row.status,
    createdBy: row.created_by,
    createdDate: row.created_date,
    updatedBy: row.updated_by,
    updatedDate: row.updated_date,
    budgetLines: Array.isArray(row.budget_lines)
      ? row.budget_lines.map((line: Record<string, unknown>) => ({
          detailId: line.detail_id,
          accountId: line.account_id,
          accountCode: line.account_code,
          accountName: line.account_name,
          previousBudget: line.previous_budget,
          currentBudget: line.current_budget,
          runningBalance: line.running_balance,
        }))
      : [],
  }
}

/**
 * GET /api/finance/budgets
 */
export const listBudgets = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const orgId = String(req.query.orgId || req.query.org_id || '')
    const businessUnitId = String(req.query.businessUnitId || req.query.business_unit_id || '')
    const svc = await getService()
    const rows = await svc.listBudgets(orgId, businessUnitId || undefined)
    res.json({ data: rows.map((r) => mapBudgetResponse(r as unknown as Record<string, unknown>)), status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to list budgets', status: 'error' })
  }
}

/**
 * GET /api/finance/budgets/by-scope
 */
export const getBudgetByScope = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const businessUnitId = String(req.query.businessUnitId || req.query.business_unit_id || '')
    const financialYearId = String(req.query.financialYearId || req.query.financial_year_id || '')
    const svc = await getService()
    const row = await svc.getBudgetByScope(businessUnitId, financialYearId)
    if (!row) {
      res.json({ data: null, status: 'success' })
      return
    }
    res.json({ data: mapBudgetResponse(row as unknown as Record<string, unknown>), status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get budget', status: 'error' })
  }
}

/**
 * GET /api/finance/budgets/previous-budget
 */
export const getPreviousBudget = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const businessUnitId = String(req.query.businessUnitId || req.query.business_unit_id || '')
    const financialYearId = String(req.query.financialYearId || req.query.financial_year_id || '')
    const accountId = String(req.query.accountId || req.query.account_id || '')
    const svc = await getService()
    const amount = await svc.getPreviousBudgetForAccount(businessUnitId, financialYearId, accountId)
    res.json({ data: { previousBudget: amount }, status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get previous budget', status: 'error' })
  }
}

/**
 * GET /api/finance/budgets/:id
 */
export const getBudget = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const { id } = req.params
    const svc = await getService()
    const row = await svc.getBudgetById(id)
    if (!row) {
      res.status(404).json({ error: 'Budget not found', status: 'error' })
      return
    }
    res.json({ data: mapBudgetResponse(row as unknown as Record<string, unknown>), status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get budget', status: 'error' })
  }
}

/**
 * POST /api/finance/budgets/upsert
 */
export const upsertBudget = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const body = req.body || {}
    const orgId = String(body.orgId || body.org_id || req.query.orgId || req.query.org_id || '')
    const userId = String(body.createdBy || body.created_by || body.userId || body.user_id || '')

    const svc = await getService()
    const saved = await svc.upsertBudget({
      budgetId: body.budgetId ?? body.budget_id ?? null,
      orgId,
      businessUnitId: String(body.businessUnitId || body.business_unit_id || ''),
      financialYearId: String(body.financialYearId || body.financial_year_id || ''),
      budgetName: String(body.budgetName || body.budget_name || ''),
      status: body.status || 'Draft',
      createdBy: userId || null,
      budgetLines: (body.budgetLines || body.budget_lines || []).map((line: Record<string, unknown>) => ({
        accountId: String(line.accountId || line.account_id || ''),
        previousBudget: Number(line.previousBudget ?? line.previous_budget ?? 0),
        currentBudget: Number(line.currentBudget ?? line.current_budget ?? 0),
        runningBalance: Number(line.runningBalance ?? line.running_balance ?? 0),
      })),
    })

    res.status(200).json({ data: mapBudgetResponse(saved as unknown as Record<string, unknown>), status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to save budget', status: 'error' })
  }
}

/**
 * POST /api/finance/budgets/check-entry-limits
 * Non-blocking budget warning check for journal entry save.
 */
export const checkJournalEntryBudgetLimits = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const body = req.body || {}
    const orgId = String(body.orgId || body.org_id || req.query.orgId || req.query.org_id || '')
    const businessUnitId = String(body.businessUnitId || body.business_unit_id || '')
    const financialYearId = String(body.financialYearId || body.financial_year_id || '')
    const journalEntryId = body.journalEntryId ?? body.journal_entry_id ?? null
    const lines = (body.lines || []).map((line: Record<string, unknown>) => ({
      accountId: String(line.accountId || line.account_id || ''),
      debit: Number(line.debit ?? 0),
      credit: Number(line.credit ?? 0),
    }))

    const svc = await getService()
    const result = await svc.checkJournalEntryBudgetWarnings({
      orgId,
      businessUnitId,
      financialYearId,
      journalEntryId: journalEntryId ? String(journalEntryId) : null,
      lines,
    })

    res.json({ data: result, status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({
      error: err?.message || 'Failed to check budget limits',
      status: 'error',
    })
  }
}

/**
 * GET /api/finance/budget-vs-actual
 */
export const getBudgetVsActualReport = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const orgId = String(req.query.orgId || req.query.org_id || '')
    const businessUnitId = String(req.query.businessUnitId || req.query.business_unit_id || '')
    const financialYearId = String(req.query.financialYearId || req.query.financial_year_id || '')
    const dateTo = String(req.query.dateTo || req.query.date_to || '').trim() || undefined

    const svc = await getService()
    const report = await svc.getBudgetVsActualReport({
      orgId,
      businessUnitId,
      financialYearId,
      dateTo,
    })
    res.json({ data: report, status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({
      error: err?.message || 'Failed to load budget vs actual report',
      status: 'error',
    })
  }
}

/**
 * DELETE /api/finance/budgets/:id
 */
export const deleteBudget = async (
  req: express.Request,
  res: express.Response,
): Promise<void> => {
  try {
    const { id } = req.params
    const svc = await getService()
    const deleted = await svc.deleteBudget(id)
    if (!deleted) {
      res.status(404).json({ error: 'Budget not found', status: 'error' })
      return
    }
    res.json({ status: 'success' })
  } catch (err: any) {
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to delete budget', status: 'error' })
  }
}
