/**
 * File: backend/src/finance/balance-sheet.service.ts
 * Purpose: Service to fetch and format Balance Sheet report data
 * Includes Net Profit/Loss from P&L report as Retained Earnings in Equity
 */

import { DatabaseService } from '../database/database.service.js'
import { BalanceSheetRepository, BalanceSheetData, BSQueryParams } from './balance-sheet.repository.js'
import { ProfitLossService } from './profit-loss.service.js'

export interface BalanceSheetResponse {
  success: boolean
  data: BalanceSheetData
  totals: {
    totalAssets: number
    totalLiabilities: number
    totalEquity: number
  }
}

export class BalanceSheetService {
  private repository: BalanceSheetRepository
  private plService: ProfitLossService

  constructor(private dbService: DatabaseService) {
    this.repository = new BalanceSheetRepository(this.dbService)
    this.plService = new ProfitLossService(this.dbService)
    console.log('[BalanceSheetService] Repository initialized')
  }

  /**
   * getBalanceSheet - Fetch balance sheet with assets, liabilities, and equity
   * Includes Net Profit/Loss from P&L as "Retained Earnings"
   * @param orgId - Organization ID (required)
   * @param params - Query parameters
   */
  async getBalanceSheet(orgId: string, params: BSQueryParams): Promise<BalanceSheetResponse> {
    try {
      if (!orgId) {
        throw new Error('Organization ID is required')
      }

      console.log('[BalanceSheetService] Fetching balance sheet for org:', orgId, 'params:', params)

      const data = await this.repository.getBalanceSheet(orgId, params)

      // Fetch P&L data to get Net Profit/Loss (Retained Earnings)
      let netProfitLoss = 0
      let plFetchSucceeded = false
      try {
        console.log('[BalanceSheetService] Fetching P&L data for retained earnings...')
        const plResponse = await this.plService.getProfitLoss(orgId, {
          businessUnitId: params.businessUnitId,
          branchId: undefined,
          dateFrom: params.dateFrom,
          dateTo: params.dateTo
        })
        
        if (!plResponse.success) {
          console.warn('[BalanceSheetService] P&L returned success=false')
        } else {
          // The P&L repository uses inverted sign for income (Debit - Credit instead of Credit - Debit)
          // Retained Earnings = negative of (totalRevenue + totalExpenses)
          const totalRevenue = plResponse.data?.revenue?.subtotal || 0
          const totalExpenses = plResponse.data?.expenses?.subtotal || 0
          netProfitLoss = totalRevenue + totalExpenses
          //netProfitLoss = -(totalRevenue + totalExpenses)
          plFetchSucceeded = true
          console.log('[BalanceSheetService] ✅ P&L totalRevenue:', totalRevenue, 'totalExpenses:', totalExpenses)
          console.log('[BalanceSheetService] ✅ Calculated Retained Earnings (negative value):', netProfitLoss)
        }
      } catch (err: any) {
        console.warn('[BalanceSheetService] ❌ Could not fetch P&L data for retained earnings:', err.message)
      }

      // Always update Retained Earnings if P&L fetch succeeded (even if value is 0)
      if (plFetchSucceeded) {
        // Find or create Shareholders Equity category
        let shareholdersEquity = data.equity.find(cat => cat.category === 'Shareholders Equity')
        if (!shareholdersEquity) {
          shareholdersEquity = {
            category: 'Shareholders Equity',
            items: []
          }
          data.equity.push(shareholdersEquity)
        }

        // Remove any existing Retained Earnings account (database balance) and replace with P&L-derived value
        shareholdersEquity.items = shareholdersEquity.items.filter(
          item => item.name.toLowerCase().trim() !== 'retained earnings'
        )
        
        console.log('[BalanceSheetService] ✅ Updated Retained Earnings to P&L value:', netProfitLoss)
        shareholdersEquity.items.push({
          name: 'Retained Earnings',
          amount: netProfitLoss
        })
      }

      // Calculate totals
      const totalAssets = data.assets.reduce((sum, cat) => sum + cat.items.reduce((s, i) => s + i.amount, 0), 0)
      const totalLiabilities = data.liabilities.reduce((sum, cat) => sum + cat.items.reduce((s, i) => s + i.amount, 0), 0)
      const totalEquity = data.equity.reduce((sum, cat) => sum + cat.items.reduce((s, i) => s + i.amount, 0), 0)

      console.log('[BalanceSheetService] ✅ Balance Sheet:')
      console.log(`  Total Assets: ${totalAssets}`)
      console.log(`  Total Liabilities: ${totalLiabilities}`)
      console.log(`  Total Equity: ${totalEquity}`)
      console.log(`  Balanced: ${Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.01}`)

      return {
        success: true,
        data,
        totals: {
          totalAssets,
          totalLiabilities,
          totalEquity
        }
      }
    } catch (err: any) {
      console.error('[BalanceSheetService] ❌ Error fetching balance sheet:', err.message)
      throw new Error(err.message || 'Failed to fetch balance sheet')
    }
  }
}

