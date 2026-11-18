/**
 * File: backend/src/finance/budgets.repository.ts
 * Purpose: Database access layer for Budget header and detail operations.
 */

import { DatabaseService } from '../database/database.service.js'

export interface BudgetLineRow {
  detail_id?: string
  account_id: string
  account_code?: string
  account_name?: string
  previous_budget: number
  current_budget: number
  running_balance: number
}

export interface BudgetHeaderRow {
  budget_id: string
  org_id: string
  business_unit_id: string
  business_unit_name?: string
  financial_year_id: string
  financial_year_label?: string
  budget_name: string
  status: string
  created_by?: string | null
  created_date: string
  updated_by?: string | null
  updated_date?: string | null
  budget_lines?: BudgetLineRow[]
}

export interface UpsertBudgetPayload {
  budgetId?: string | null
  orgId: string
  businessUnitId: string
  financialYearId: string
  budgetName: string
  status?: string
  createdBy?: string | null
  budgetLines: Array<{
    accountId: string
    previousBudget?: number
    currentBudget?: number
    runningBalance?: number
  }>
}

export class BudgetsRepository {
  constructor(private db: DatabaseService) {}

  async listBudgets(orgId: string, businessUnitId?: string): Promise<BudgetHeaderRow[]> {
    const params: unknown[] = [orgId]
    let filter = 'WHERE bh.org_id = $1::uuid'
    if (businessUnitId) {
      params.push(businessUnitId)
      filter += ` AND bh.business_unit_id = $${params.length}::uuid`
    }

    const result = await this.db.query(
      `SELECT bh.budget_id, bh.org_id, bh.business_unit_id, bu.name AS business_unit_name,
              bh.financial_year_id, fy.year_label AS financial_year_label,
              bh.budget_name, bh.status, bh.created_by, bh.created_date,
              bh.updated_by, bh.updated_date
       FROM public.budget_header bh
       LEFT JOIN public.business_units bu ON bu.id = bh.business_unit_id
       LEFT JOIN public.fiscal_years fy ON fy.id = bh.financial_year_id
       ${filter}
       ORDER BY bh.created_date DESC`,
      params,
    )
    return result.rows.map((row) => this.mapHeaderRow(row))
  }

  async getBudgetById(budgetId: string): Promise<BudgetHeaderRow | null> {
    const headerResult = await this.db.query(
      `SELECT bh.budget_id, bh.org_id, bh.business_unit_id, bu.name AS business_unit_name,
              bh.financial_year_id, fy.year_label AS financial_year_label,
              bh.budget_name, bh.status, bh.created_by, bh.created_date,
              bh.updated_by, bh.updated_date
       FROM public.budget_header bh
       LEFT JOIN public.business_units bu ON bu.id = bh.business_unit_id
       LEFT JOIN public.fiscal_years fy ON fy.id = bh.financial_year_id
       WHERE bh.budget_id = $1::uuid`,
      [budgetId],
    )
    if (!headerResult.rows.length) return null

    const header = this.mapHeaderRow(headerResult.rows[0])
    header.budget_lines = await this.getBudgetLines(budgetId)
    return header
  }

  async getBudgetByScope(
    businessUnitId: string,
    financialYearId: string,
  ): Promise<BudgetHeaderRow | null> {
    const headerResult = await this.db.query(
      `SELECT bh.budget_id, bh.org_id, bh.business_unit_id, bu.name AS business_unit_name,
              bh.financial_year_id, fy.year_label AS financial_year_label,
              bh.budget_name, bh.status, bh.created_by, bh.created_date,
              bh.updated_by, bh.updated_date
       FROM public.budget_header bh
       LEFT JOIN public.business_units bu ON bu.id = bh.business_unit_id
       LEFT JOIN public.fiscal_years fy ON fy.id = bh.financial_year_id
       WHERE bh.business_unit_id = $1::uuid
         AND bh.financial_year_id = $2::uuid
       ORDER BY bh.created_date DESC
       LIMIT 1`,
      [businessUnitId, financialYearId],
    )
    if (!headerResult.rows.length) return null

    const header = this.mapHeaderRow(headerResult.rows[0])
    header.budget_lines = await this.getBudgetLines(header.budget_id)
    return header
  }

  async getFiscalYearStartDate(financialYearId: string): Promise<string | null> {
    const result = await this.db.query(
      `SELECT start_date::text AS start_date FROM public.fiscal_years WHERE id = $1::uuid`,
      [financialYearId],
    )
    if (!result.rows.length) return null
    const raw = String(result.rows[0].start_date || '')
    return raw.slice(0, 10) || null
  }

  async getBudgetLineForAccount(
    businessUnitId: string,
    financialYearId: string,
    accountId: string,
  ): Promise<BudgetLineRow | null> {
    const result = await this.db.query(
      `SELECT bd.detail_id, bd.account_id, coa.code AS account_code,
              COALESCE(coa.name_en, coa.name_ar, coa.code) AS account_name,
              bd.previous_budget, bd.current_budget, bd.running_balance
       FROM public.budget_details bd
       INNER JOIN public.budget_header bh ON bh.budget_id = bd.budget_id
       LEFT JOIN public.chart_of_accounts coa ON coa.id = bd.account_id
       WHERE bh.business_unit_id = $1::uuid
         AND bh.financial_year_id = $2::uuid
         AND bd.account_id = $3::uuid
       LIMIT 1`,
      [businessUnitId, financialYearId, accountId],
    )
    if (!result.rows.length) return null
    const row = result.rows[0]
    return {
      detail_id: String(row.detail_id),
      account_id: String(row.account_id),
      account_code: row.account_code ? String(row.account_code) : '',
      account_name: row.account_name ? String(row.account_name) : '',
      previous_budget: Number(row.previous_budget) || 0,
      current_budget: Number(row.current_budget) || 0,
      running_balance: Number(row.running_balance) || 0,
    }
  }

  async getPostedJournalLineImpacts(
    journalEntryId: string,
  ): Promise<Array<{ account_id: string; debit: number; credit: number }>> {
    const result = await this.db.query(
      `SELECT jel.account_id::text AS account_id,
              COALESCE(jel.debit, 0)::numeric AS debit,
              COALESCE(jel.credit, 0)::numeric AS credit
       FROM public.journal_entry_lines jel
       INNER JOIN public.journal_entries je ON je.id = jel.journal_id
       WHERE je.id = $1::uuid
         AND je.status = 'Posted'
         AND jel.account_id IS NOT NULL`,
      [journalEntryId],
    )
    return result.rows.map((row) => ({
      account_id: String(row.account_id),
      debit: Number(row.debit) || 0,
      credit: Number(row.credit) || 0,
    }))
  }

  async getPreviousBudgetForAccount(
    businessUnitId: string,
    financialYearId: string,
    accountId: string,
  ): Promise<number> {
    const result = await this.db.query(
      `SELECT bd.running_balance
       FROM public.budget_details bd
       INNER JOIN public.budget_header bh ON bh.budget_id = bd.budget_id
       INNER JOIN public.fiscal_years fy ON fy.id = bh.financial_year_id
       WHERE bh.business_unit_id = $1::uuid
         AND bd.account_id = $2::uuid
         AND fy.start_date < (
           SELECT start_date FROM public.fiscal_years WHERE id = $3::uuid
         )
       ORDER BY fy.start_date DESC
       LIMIT 1`,
      [businessUnitId, accountId, financialYearId],
    )
    if (!result.rows.length) return 0
    return Number(result.rows[0].running_balance) || 0
  }

  async upsertBudget(payload: UpsertBudgetPayload): Promise<BudgetHeaderRow> {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')

      const status = payload.status || 'Draft'
      let budgetId = payload.budgetId?.trim() || null

      if (budgetId) {
        const existing = await client.query(
          `SELECT budget_id FROM public.budget_header WHERE budget_id = $1::uuid`,
          [budgetId],
        )
        if (!existing.rows.length) {
          const err = new Error('Budget not found')
          ;(err as any).statusCode = 404
          throw err
        }

        await client.query(
          `UPDATE public.budget_header
           SET business_unit_id = $2::uuid,
               financial_year_id = $3::uuid,
               budget_name = $4,
               status = $5,
               updated_by = $6::uuid,
               updated_date = CURRENT_TIMESTAMP
           WHERE budget_id = $1::uuid`,
          [
            budgetId,
            payload.businessUnitId,
            payload.financialYearId,
            payload.budgetName.trim(),
            status,
            payload.createdBy || null,
          ],
        )

        await client.query(`DELETE FROM public.budget_details WHERE budget_id = $1::uuid`, [budgetId])
      } else {
        const insertResult = await client.query(
          `INSERT INTO public.budget_header
             (org_id, business_unit_id, financial_year_id, budget_name, status, created_by)
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5, $6::uuid)
           RETURNING budget_id`,
          [
            payload.orgId,
            payload.businessUnitId,
            payload.financialYearId,
            payload.budgetName.trim(),
            status,
            payload.createdBy || null,
          ],
        )
        budgetId = String(insertResult.rows[0].budget_id)
      }

      for (const line of payload.budgetLines) {
        const previous = Number(line.previousBudget) || 0
        const current = Number(line.currentBudget) || 0
        const running =
          line.runningBalance !== undefined && line.runningBalance !== null
            ? Number(line.runningBalance)
            : previous + current

        await client.query(
          `INSERT INTO public.budget_details
             (budget_id, account_id, previous_budget, current_budget, running_balance)
           VALUES ($1::uuid, $2::uuid, $3, $4, $5)`,
          [budgetId, line.accountId, previous, current, running],
        )
      }

      await client.query('COMMIT')

      const saved = await this.getBudgetById(budgetId!)
      if (!saved) {
        throw new Error('Failed to load saved budget')
      }
      return saved
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  async deleteBudget(budgetId: string): Promise<boolean> {
    const result = await this.db.query(
      `DELETE FROM public.budget_header WHERE budget_id = $1::uuid RETURNING budget_id`,
      [budgetId],
    )
    return result.rows.length > 0
  }

  /**
   * Create opening-year budget from year-close balances when none exists for BU + FY.
   * Amounts are stored in previous_budget; current_budget and running_balance start at 0.
   */
  async createBudgetFromYearCloseIfAbsent(params: {
    orgId: string
    businessUnitId: string
    financialYearId: string
    budgetName: string
    createdBy?: string | null
    lines: Array<{ accountId: string; previousBudget: number }>
  }): Promise<{ budgetId: string; created: boolean; lineCount: number } | null> {
    const { orgId, businessUnitId, financialYearId, budgetName, createdBy, lines } = params
    if (!orgId?.trim() || !businessUnitId?.trim() || !financialYearId?.trim()) return null

    const normalizedLines = lines
      .map((line) => ({
        accountId: String(line.accountId || '').trim(),
        previousBudget: Math.round((Number(line.previousBudget) || 0) * 10000) / 10000,
      }))
      .filter((line) => line.accountId && Math.abs(line.previousBudget) >= 0.0001)

    if (normalizedLines.length === 0) return null

    const existing = await this.getBudgetByScope(businessUnitId, financialYearId)
    if (existing?.budget_id) {
      return {
        budgetId: existing.budget_id,
        created: false,
        lineCount: existing.budget_lines?.length ?? 0,
      }
    }

    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')

      const insertResult = await client.query(
        `INSERT INTO public.budget_header
           (org_id, business_unit_id, financial_year_id, budget_name, status, created_by)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4, 'Draft', $5::uuid)
         RETURNING budget_id`,
        [orgId, businessUnitId, financialYearId, budgetName.trim(), createdBy || null],
      )
      const budgetId = String(insertResult.rows[0].budget_id)

      for (const line of normalizedLines) {
        await client.query(
          `INSERT INTO public.budget_details
             (budget_id, account_id, previous_budget, current_budget, running_balance)
           VALUES ($1::uuid, $2::uuid, $3, 0, 0)`,
          [budgetId, line.accountId, line.previousBudget],
        )
      }

      await client.query('COMMIT')
      return { budgetId, created: true, lineCount: normalizedLines.length }
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }

  private async getBudgetLines(budgetId: string): Promise<BudgetLineRow[]> {
    const result = await this.db.query(
      `SELECT bd.detail_id, bd.account_id, coa.code AS account_code,
              COALESCE(coa.name_en, coa.name_ar, coa.code) AS account_name,
              bd.previous_budget, bd.current_budget, bd.running_balance
       FROM public.budget_details bd
       LEFT JOIN public.chart_of_accounts coa ON coa.id = bd.account_id
       WHERE bd.budget_id = $1::uuid
       ORDER BY coa.code ASC NULLS LAST`,
      [budgetId],
    )
    return result.rows.map((row) => ({
      detail_id: String(row.detail_id),
      account_id: String(row.account_id),
      account_code: row.account_code ? String(row.account_code) : '',
      account_name: row.account_name ? String(row.account_name) : '',
      previous_budget: Number(row.previous_budget) || 0,
      current_budget: Number(row.current_budget) || 0,
      running_balance: Number(row.running_balance) || 0,
    }))
  }

  private mapHeaderRow(row: Record<string, unknown>): BudgetHeaderRow {
    return {
      budget_id: String(row.budget_id),
      org_id: String(row.org_id),
      business_unit_id: String(row.business_unit_id),
      business_unit_name: row.business_unit_name ? String(row.business_unit_name) : undefined,
      financial_year_id: String(row.financial_year_id),
      financial_year_label: row.financial_year_label ? String(row.financial_year_label) : undefined,
      budget_name: String(row.budget_name),
      status: String(row.status || 'Draft'),
      created_by: row.created_by ? String(row.created_by) : null,
      created_date: String(row.created_date ?? ''),
      updated_by: row.updated_by ? String(row.updated_by) : null,
      updated_date: row.updated_date ? String(row.updated_date) : null,
    }
  }
}
