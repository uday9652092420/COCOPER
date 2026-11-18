/**
 * File: backend/src/finance/trial-balance.service.ts
 * Purpose: Service to fetch and format Trial Balance report data
 */

import { DatabaseService } from '../database/database.service.js'
import { TrialBalanceRepository, TrialBalanceEntry, TBQueryParams } from './trial-balance.repository.js'

export interface TrialBalanceResponse {
  success: boolean
  data: TrialBalanceEntry[]
  total_debit: number
  total_credit: number
  is_balanced: boolean
}

export class TrialBalanceService {
  private repository: TrialBalanceRepository

  constructor(private dbService: DatabaseService) {
    this.repository = new TrialBalanceRepository(this.dbService)
    console.log('[TrialBalanceService] Repository initialized')
  }

  /**
   * getTrialBalance - Fetch trial balance with account balances
   * @param orgId - Organization ID (required)
   * @param params - Query parameters
   */
  async getTrialBalance(orgId: string, params: TBQueryParams): Promise<TrialBalanceResponse> {
    try {
      if (!orgId) {
        throw new Error('Organization ID is required')
      }

      console.log('[TrialBalanceService] Fetching trial balance for org:', orgId)

      const { entries, total_debit, total_credit } = await this.repository.getTrialBalance(orgId, params)

      // Check if books are balanced (within 0.01 tolerance for rounding)
      const isBalanced = Math.abs(total_debit - total_credit) < 0.01

      console.log('[TrialBalanceService] ✅ Trial Balance:')
      console.log(`  Total Debits: ${total_debit}`)
      console.log(`  Total Credits: ${total_credit}`)
      console.log(`  Balanced: ${isBalanced}`)

      return {
        success: true,
        data: entries,
        total_debit,
        total_credit,
        is_balanced: isBalanced
      }
    } catch (err: any) {
      console.error('[TrialBalanceService] ❌ Error fetching trial balance:', err.message)
      throw new Error(err.message || 'Failed to fetch trial balance')
    }
  }
}
