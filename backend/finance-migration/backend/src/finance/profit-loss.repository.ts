/**
 * File: backend/src/finance/profit-loss.repository.ts
 * Purpose: Database access layer for Profit & Loss report - queries and aggregates journal entry data by income/expense accounts
 * 
 *  AND (
            LOWER(coa.account_type) LIKE '%income%'
            OR LOWER(coa.account_type) LIKE '%revenue%'
            OR LOWER(coa.account_type) LIKE '%sales%'
          )

      AND (
            LOWER(coa.account_type) LIKE '%expense%'
            OR LOWER(coa.account_type) LIKE '%cost%'
            OR LOWER(coa.account_type) LIKE '%cogs%'
          )
 */

import { DatabaseService } from '../database/database.service.js'

export interface ProfitLossLineItem {
  account_id: string
  account_code: string
  account_name: string
  account_type: string
  amount: number
}

export interface PLQueryParams {
  businessUnitId?: string
  branchId?: string
  dateFrom?: string
  dateTo?: string
}

export class ProfitLossRepository {
  constructor(private dbService: DatabaseService) {}

  /**
   * Get Profit & Loss - Income vs Expense accounts aggregated from journal entries
   * Revenue/Income accounts: Credit balance = positive in P&L
   * Expense/Cost accounts: Debit balance = positive in P&L
   */
  async getProfitLoss(
    orgId: string,
    params: PLQueryParams
  ): Promise<{
    revenue: ProfitLossLineItem[]
    expenses: ProfitLossLineItem[]
    totalRevenue: number
    totalExpenses: number
  }> {
    const { businessUnitId, branchId, dateFrom, dateTo } = params

    console.log('[ProfitLossRepository] Fetching P&L for org:', orgId)
    console.log('[ProfitLossRepository] With params:', { businessUnitId, branchId, dateFrom, dateTo })

    try {
      // Query for Revenue/Income Accounts
      // For income accounts: Use debit - credit formula (consistent with GL)
      const revenueQuery = `
        SELECT
          jel.account_id,
          coa.code as account_code,
          coa.name_en as account_name,
          coa.account_type,
          SUM(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0)) as amount
        FROM journal_entry_lines jel
        JOIN journal_entries je ON jel.journal_id = je.id
        JOIN chart_of_accounts coa ON jel.account_id = coa.id
        WHERE je.org_id = $1
          AND je.status = 'Posted'
          AND (je.business_unit_id = $2 OR $2 IS NULL)
          AND (je.branch_id = $3 OR $3 IS NULL)
          AND (je.transaction_date >= $4 OR $4 IS NULL)
          AND (je.transaction_date <= $5 OR $5 IS NULL)
          AND coa.is_group = FALSE
         
        AND LOWER(coa.account_type) = 'income'
        GROUP BY jel.account_id, coa.code, coa.name_en, coa.account_type
        HAVING SUM(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0)) != 0
        ORDER BY coa.code ASC
      `

      // Query for Expense/Cost Accounts
      // For expense accounts: Debit balance = positive expenses
      const expenseQuery = `
        SELECT
          jel.account_id,
          coa.code as account_code,
          coa.name_en as account_name,
          coa.account_type,
          SUM(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0)) as amount
        FROM journal_entry_lines jel
        JOIN journal_entries je ON jel.journal_id = je.id
        JOIN chart_of_accounts coa ON jel.account_id = coa.id
        WHERE je.org_id = $1
          AND je.status = 'Posted'
          AND (je.business_unit_id = $2 OR $2 IS NULL)
          AND (je.branch_id = $3 OR $3 IS NULL)
          AND (je.transaction_date >= $4 OR $4 IS NULL)
          AND (je.transaction_date <= $5 OR $5 IS NULL)
          AND coa.is_group = FALSE
        
        AND LOWER(coa.account_type) = 'expenses'
        GROUP BY jel.account_id, coa.code, coa.name_en, coa.account_type
        HAVING SUM(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0)) != 0
        ORDER BY coa.code ASC
      `

      const queryParams = [
        orgId,
        businessUnitId ?? null,
        branchId ?? null,
        dateFrom ?? null,
        dateTo ?? null,
      ]

      console.log('[ProfitLossRepository] Executing revenue query')
      const revenueResult = await this.dbService.query(revenueQuery, queryParams)

      console.log('[ProfitLossRepository] Executing expense query')
      const expenseResult = await this.dbService.query(expenseQuery, queryParams)

      console.log('[ProfitLossRepository] ✅ Fetched', revenueResult.rows.length, 'revenue accounts and', expenseResult.rows.length, 'expense accounts')

      // Process revenue items
      const revenueItems: ProfitLossLineItem[] = []
      let totalRevenue = 0

      for (const row of revenueResult.rows) {
        const amount = parseFloat(row.amount) || 0
        revenueItems.push({
          account_id: row.account_id,
          account_code: row.account_code,
          account_name: row.account_name,
          account_type: row.account_type,
          amount: parseFloat(amount.toFixed(2))
        })
        totalRevenue += amount
      }

      // Process expense items
      const expenseItems: ProfitLossLineItem[] = []
      let totalExpenses = 0

      for (const row of expenseResult.rows) {
        const amount = parseFloat(row.amount) || 0
        expenseItems.push({
          account_id: row.account_id,
          account_code: row.account_code,
          account_name: row.account_name,
          account_type: row.account_type,
          amount: parseFloat(amount.toFixed(2))
        })
        totalExpenses += amount
      }

      return {
        revenue: revenueItems,
        expenses: expenseItems,
        totalRevenue: parseFloat(totalRevenue.toFixed(2)),
        totalExpenses: parseFloat(totalExpenses.toFixed(2))
      }
    } catch (err: any) {
      console.error('[ProfitLossRepository] ❌ Error fetching P&L:', err.message)
      throw new Error(`Failed to fetch profit & loss: ${err.message}`)
    }
  }
}
