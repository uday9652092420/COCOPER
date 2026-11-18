/**
 * File: backend/src/finance/general-ledger.service.ts
 * Purpose: Service to fetch and calculate running balances for General Ledger report
 */

import { DatabaseService } from '../database/database.service.js'
import { GeneralLedgerRepository, GeneralLedgerEntry, GLQueryParams } from './general-ledger.repository.js'

export interface GeneralLedgerResponse {
  success: boolean
  data: GeneralLedgerEntry[]
  total: number
  page: number
  limit: number
  /** Σ(debit − credit) over all lines matching filters (not just the current page). */
  period_net_change?: number
}

export class GeneralLedgerService {
  private repository: GeneralLedgerRepository

  constructor(private dbService: DatabaseService) {
    this.repository = new GeneralLedgerRepository(this.dbService)
    console.log('[GeneralLedgerService] Repository initialized')
  }

  /**
   * getGeneralLedger - Fetch GL entries with running balance
   * @param orgId - Organization ID (required)
   * @param params - Query parameters
   */
  async getGeneralLedger(orgId: string, params: GLQueryParams): Promise<GeneralLedgerResponse> {
    try {
      if (!orgId) {
        throw new Error('Organization ID is required')
      }

      console.log('[GeneralLedgerService] Fetching GL entries for org:', orgId)

      const { entries, total, periodNetChange } = await this.repository.getGeneralLedgerEntries(orgId, params)

      console.log('[GeneralLedgerService] ✅ Fetched', entries.length, 'GL entries, total:', total)

      return {
        success: true,
        data: entries,
        total,
        page: Math.floor(params.offset / params.limit) + 1,
        limit: params.limit,
        period_net_change: periodNetChange,
      }
    } catch (err: any) {
      console.error('[GeneralLedgerService] ❌ Error fetching GL:', err.message)
      throw new Error(err.message || 'Failed to fetch general ledger')
    }
  }
}
