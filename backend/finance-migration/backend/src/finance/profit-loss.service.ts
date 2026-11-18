/**
 * File: backend/src/finance/profit-loss.service.ts
 * Purpose: Service to fetch and format Profit & Loss report data
 */

import { DatabaseService } from '../database/database.service.js'
import { ProfitLossRepository, ProfitLossLineItem, PLQueryParams } from './profit-loss.repository.js'

export interface ProfitLossSection {
  title: string
  items: ProfitLossLineItem[]
  subtotal: number
}

export interface ProfitLossResponse {
  success: boolean
  data: {
    revenue: ProfitLossSection
    expenses: ProfitLossSection
    netProfit: number
    profitMargin: number
  }
  period: {
    dateFrom: string | null
    dateTo: string | null
  }
}

export class ProfitLossService {
  private repository: ProfitLossRepository

  constructor(private dbService: DatabaseService) {
    this.repository = new ProfitLossRepository(this.dbService)
    console.log('[ProfitLossService] Repository initialized')
  }

  /**
   * getProfitLoss - Fetch P&L with revenue, expenses, and profit calculations
   * @param orgId - Organization ID (required)
   * @param params - Query parameters
   */
  async getProfitLoss(orgId: string, params: PLQueryParams): Promise<ProfitLossResponse> {
    try {
      if (!orgId) {
        throw new Error('Organization ID is required')
      }

      console.log('[ProfitLossService] Fetching P&L for org:', orgId)

      const { revenue, expenses, totalRevenue, totalExpenses } = await this.repository.getProfitLoss(orgId, params)

      // Calculate net profit and profit margin
      const netProfit = totalRevenue - totalExpenses
      const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0

      console.log('[ProfitLossService] ✅ P&L Summary:')
      console.log(`  Total Revenue: ${totalRevenue}`)
      console.log(`  Total Expenses: ${totalExpenses}`)
      console.log(`  Net Profit: ${netProfit}`)
      console.log(`  Profit Margin: ${profitMargin.toFixed(2)}%`)

      return {
        success: true,
        data: {
          revenue: {
            title: 'Revenue',
            items: revenue,
            subtotal: totalRevenue
          },
          expenses: {
            title: 'Expenses',
            items: expenses,
            subtotal: totalExpenses
          },
          netProfit: parseFloat(netProfit.toFixed(2)),
          profitMargin: parseFloat(profitMargin.toFixed(2))
        },
        period: {
          dateFrom: params.dateFrom || null,
          dateTo: params.dateTo || null
        }
      }
    } catch (err: any) {
      console.error('[ProfitLossService] ❌ Error fetching P&L:', err.message)
      throw new Error(err.message || 'Failed to fetch profit & loss')
    }
  }
}
