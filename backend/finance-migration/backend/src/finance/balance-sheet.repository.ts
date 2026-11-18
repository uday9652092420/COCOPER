/**
 * File: backend/src/finance/balance-sheet.repository.ts
 * Purpose: Database access layer for Balance Sheet report - queries and aggregates journal entry data by account type
 */

import { DatabaseService } from '../database/database.service.js'

export interface BalanceSheetItem {
  name: string
  amount: number
}

export interface BalanceSheetCategory {
  category: string
  items: BalanceSheetItem[]
}

export interface BalanceSheetData {
  assets: BalanceSheetCategory[]
  liabilities: BalanceSheetCategory[]
  equity: BalanceSheetCategory[]
}

export interface BSQueryParams {
  businessUnitId?: string
  dateFrom?: string
  dateTo?: string
}

export class BalanceSheetRepository {
  constructor(private dbService: DatabaseService) {}

  /**
   * Get Balance Sheet - Grouped by account type (Assets, Liabilities, Equity)
   */
  async getBalanceSheet(
    orgId: string,
    params: BSQueryParams
  ): Promise<BalanceSheetData> {
    const { businessUnitId, dateFrom, dateTo } = params

    console.log('[BalanceSheetRepository] Fetching Balance Sheet for org:', orgId)

    try {
      // Query accounts grouped by account_type
      // CRITICAL: Only fetch Balance Sheet accounts (Asset, Liabilities, Equity)
      // Exclude P&L accounts (Revenue, Expense, COGS, etc.)
      // CASE 
      //       WHEN coa.account_type ILIKE '%asset%' THEN 
      //         SUM(COALESCE(jel.debit, 0)) - SUM(COALESCE(jel.credit, 0))
      //       WHEN coa.account_type ILIKE '%Liabilities%' THEN 
      //         SUM(COALESCE(jel.credit, 0)) - SUM(COALESCE(jel.debit, 0))
      //       WHEN coa.account_type ILIKE '%equity%' OR coa.account_type ILIKE '%capital%' THEN 
      //         SUM(COALESCE(jel.credit, 0)) - SUM(COALESCE(jel.debit, 0))
      //       ELSE 
      //         SUM(COALESCE(jel.debit, 0)) - SUM(COALESCE(jel.credit, 0))
      //     END as balance
      const query = `
        SELECT
          coa.account_type,
          coa.code,
          coa.name_en as name,
          CASE 
            WHEN coa.account_type ILIKE '%asset%' THEN 
              SUM(COALESCE(jel.debit, 0)) - SUM(COALESCE(jel.credit, 0))
            WHEN coa.account_type ILIKE '%Liabilities%' THEN 
              SUM(COALESCE(jel.debit, 0)) - SUM(COALESCE(jel.credit, 0))
            WHEN coa.account_type ILIKE '%equity%' OR coa.account_type ILIKE '%capital%' THEN 
              SUM(COALESCE(jel.debit, 0)) - SUM(COALESCE(jel.credit, 0))
            ELSE 
              SUM(COALESCE(jel.debit, 0)) - SUM(COALESCE(jel.credit, 0))
          END as balance
        FROM journal_entry_lines jel
        JOIN journal_entries je ON jel.journal_id = je.id
        JOIN chart_of_accounts coa ON jel.account_id = coa.id
        WHERE je.org_id = $1
          AND je.status = 'Posted'
          AND (je.business_unit_id = $2 OR $2 IS NULL)
          AND (je.transaction_date >= $3 OR $3 IS NULL)
          AND (je.transaction_date <= $4 OR $4 IS NULL)
          AND coa.is_group = FALSE
          AND (
            coa.account_type ILIKE '%asset%'
            OR coa.account_type ILIKE '%Liabilities%'
            OR coa.account_type ILIKE '%equity%'
            OR coa.account_type ILIKE '%capital%'
          )
        GROUP BY coa.account_type, coa.code, coa.name_en
        HAVING SUM(COALESCE(jel.debit, 0)) + SUM(COALESCE(jel.credit, 0)) > 0
        ORDER BY coa.account_type ASC, coa.code ASC
      `

      const queryParams = [orgId, businessUnitId || null, dateFrom || null, dateTo || null]

      const result = await this.dbService.query(query, queryParams)
      const rows = result.rows || []

      console.log('[BalanceSheetRepository] Fetched', rows.length, 'accounts')

      // Group accounts by type
      const accountsByType: { [key: string]: any[] } = {}
      rows.forEach((row: any) => {
        // Normalize account type (handle both 'Asset' and 'Assets', 'Liability' and 'Liabilities', etc.)
        const normalizedType = row.account_type?.trim().toLowerCase() || ''
        let accountType = ''
        
        if (normalizedType.includes('asset')) accountType = 'Asset'
        else if (normalizedType.includes('liabilities')) accountType = 'Liabilities'
        else if (normalizedType.includes('equity') || normalizedType.includes('capital') || normalizedType.includes('retained')) accountType = 'Equity'
        else accountType = row.account_type // fallback to original
        
        if (!accountsByType[accountType]) {
          accountsByType[accountType] = []
        }
        accountsByType[accountType].push(row)
      })

      console.log('[BalanceSheetRepository] Grouped accounts by type:', Object.keys(accountsByType))

      // Build categorized balance sheet
      const assets: BalanceSheetCategory[] = []
      const liabilities: BalanceSheetCategory[] = []
      const equity: BalanceSheetCategory[] = []

      // Process ASSET accounts
      if (accountsByType['Asset'] && accountsByType['Asset'].length > 0) {
        const assetAccounts = accountsByType['Asset']
        
        // Separate into current and non-current based on code pattern
        const currentAssets = assetAccounts.filter(acc => this.isCurrentAsset(acc.code))
        const nonCurrentAssets = assetAccounts.filter(acc => !this.isCurrentAsset(acc.code))

        // If categorization fails (no current/non-current found), show all as Current Assets
        if (currentAssets.length === 0 && nonCurrentAssets.length === 0) {
          assets.push({
            category: 'Current Assets',
            items: assetAccounts.map(acc => ({
              name: acc.name,
              amount: parseFloat(acc.balance) || 0
            }))
          })
        } else {
          if (currentAssets.length > 0) {
            assets.push({
              category: 'Current Assets',
              items: currentAssets.map(acc => ({
                name: acc.name,
                amount: parseFloat(acc.balance) || 0
              }))
            })
          }

          if (nonCurrentAssets.length > 0) {
            assets.push({
              category: 'Non-Current Assets',
              items: nonCurrentAssets.map(acc => ({
                name: acc.name,
                amount: parseFloat(acc.balance) || 0
              }))
            })
          }
        }
      }

      // Process LIABILITY accounts
      if (accountsByType['Liabilities'] && accountsByType['Liabilities'].length > 0) {
        const liabilityAccounts = accountsByType['Liabilities']
        
        // Separate into current and non-current based on code pattern
        const currentLiabilities = liabilityAccounts.filter(acc => this.isCurrentLiability(acc.code))
        const nonCurrentLiabilities = liabilityAccounts.filter(acc => !this.isCurrentLiability(acc.code))

        // If categorization fails, show all as Current Liabilities
        if (currentLiabilities.length === 0 && nonCurrentLiabilities.length === 0) {
          liabilities.push({
            category: 'Current Liabilities',
            items: liabilityAccounts.map(acc => ({
              name: acc.name,
              amount: parseFloat(acc.balance) || 0
            }))
          })
        } else {
          if (currentLiabilities.length > 0) {
            liabilities.push({
              category: 'Current Liabilities',
              items: currentLiabilities.map(acc => ({
                name: acc.name,
                amount: parseFloat(acc.balance) || 0
              }))
            })
          }

          if (nonCurrentLiabilities.length > 0) {
            liabilities.push({
              category: 'Non-Current Liabilities',
              items: nonCurrentLiabilities.map(acc => ({
                name: acc.name,
                amount: parseFloat(acc.balance) || 0
              }))
            })
          }
        }
      }

      // Process EQUITY accounts
      if (accountsByType['Equity'] && accountsByType['Equity'].length > 0) {
        equity.push({
          category: 'Shareholders Equity',
          items: accountsByType['Equity'].map(acc => ({
            name: acc.name,
            amount: parseFloat(acc.balance) || 0
          }))
        })
      }

      return {
        assets,
        liabilities,
        equity
      }
    } catch (err: any) {
      console.error('[BalanceSheetRepository] ❌ Error fetching balance sheet:', err.message)
      throw new Error(err.message || 'Failed to fetch balance sheet from database')
    }
  }

  /**
   * Helper to determine if an asset account is current
   * Usually accounts starting with 1 are current, 2+ are non-current
   */
  private isCurrentAsset(code: string): boolean {
    // This is a simple heuristic - adjust based on your chart of accounts structure
    const firstDigit = code[0]
    return firstDigit === '1' // First level code starting with 1 = current asset
  }

  /**
   * Helper to determine if a liability account is current
   * Usually accounts starting with 2 are current, 3+ are non-current
   */
  private isCurrentLiability(code: string): boolean {
    // This is a simple heuristic - adjust based on your chart of accounts structure
    const firstDigit = code[0]
    return firstDigit === '2' // First level code starting with 2 = current liability
  }
}
