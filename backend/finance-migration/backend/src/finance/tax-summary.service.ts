/**
 * File: backend/src/finance/tax-summary.service.ts
 * Purpose: Service to fetch and format Tax Summary report data
 */

import { DatabaseService } from '../database/database.service.js'
import {
  TaxSummaryRepository,
  TaxSummaryResponse
} from './tax-summary.repository.js'

export interface TaxSummaryResult {
  success: boolean
  data: TaxSummaryResponse
}

export class TaxSummaryService {
  private repository: TaxSummaryRepository

  constructor(private dbService: DatabaseService) {
    this.repository = new TaxSummaryRepository(this.dbService)
    console.log('[TaxSummaryService] Repository initialized')
  }

  /**
   * getTaxSummary - Fetch tax summary with sales and purchase tax breakdown
   * @param orgId - Organization ID (required)
   * @param businessUnitId - Business Unit ID (optional)
   * @param dateFrom - Start date (optional)
   * @param dateTo - End date (optional)
   */
  async getTaxSummary(
    orgId: string,
    businessUnitId?: string,
    dateFrom?: string,
    dateTo?: string,
     transactionType: string = 'B2B'
  ): Promise<TaxSummaryResult> {
    try {
      if (!orgId) {
        throw new Error('Organization ID is required')
      }

      console.log('[TaxSummaryService] Fetching tax summary for org:', orgId, {
        businessUnitId,
        dateFrom,
        dateTo
      })

      const data = await this.repository.getTaxSummary(orgId, businessUnitId, dateFrom, dateTo, transactionType)

      console.log('[TaxSummaryService] ✅ Tax Summary:')
      console.log(`  Sales Tax Summary: ${data.sales_summary.length} entries`)
      console.log(`  Total Sales Tax: ${data.total_sales_tax}`)
      
      return {
        success: true,
        data
      }
    } catch (err: any) {
      console.error('[TaxSummaryService] ❌ Error fetching tax summary:', err.message)
      throw new Error(err.message || 'Failed to fetch tax summary')
    }
  }
}
