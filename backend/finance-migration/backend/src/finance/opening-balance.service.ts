/**
 * File: backend/src/finance/opening-balance.service.ts
 * Purpose: Business logic layer for Opening Balance operations
 */

import { OpeningBalanceRepository } from './opening-balance.repository.js'

export interface OpeningBalancePayload {
  orgId: string
  businessUnitId: string
  fiscalYearId?: string
  transactionDate: string
  voucherNo?: string
  lines: Array<{
    accountId: string
    debit?: number
    credit?: number
    narration?: string
    costCenterId?: string
    costCenterAllocations?: Array<{ hierarchyNodeId: string; amount: number }>
    cost_center_allocations?: Array<{ hierarchy_node_id: string; amount: number }>
  }>
  createdBy?: string
  remarks?: string
  branchId?: string
}

export class OpeningBalanceService {
  private repository: OpeningBalanceRepository

  constructor() {
    this.repository = new OpeningBalanceRepository()
  }

  /**
   * Create opening balance entry
   */
  async createOpeningBalance(payload: OpeningBalancePayload) {
    try {
      console.log('[OpeningBalanceService] Creating opening balance for BU:', payload.businessUnitId)
      
      // Validate balance
      const totalDebit = payload.lines.reduce((sum, line) => sum + (line.debit || 0), 0)
      const totalCredit = payload.lines.reduce((sum, line) => sum + (line.credit || 0), 0)
      
      if (Math.abs(totalDebit - totalCredit) > 0.01) {
        console.warn('[OpeningBalanceService] Warning: Unbalanced entries - Debit:', totalDebit, 'Credit:', totalCredit)
      }

      const entry = await this.repository.createOpeningBalance(payload)
      console.log('[OpeningBalanceService] ✓ Opening balance created:', entry.id)
      return entry
    } catch (err: any) {
      console.error('[OpeningBalanceService] Error creating opening balance:', err?.message || err)
      throw err
    }
  }

  /**
   * List opening balances with optional search by account code and name
   */
  async listOpeningBalances(
    businessUnitId?: string,
    limit: number = 50,
    offset: number = 0,
    accountCode?: string,
    accountName?: string,
    dateFrom?: string,
    dateTo?: string,
    excludeClosedRanges?: { dateFrom: string; dateTo: string }[],
    fiscalYearId?: string,
  ) {
    try {
      console.log('[OpeningBalanceService] Fetching opening balances')
      const entries = await this.repository.listOpeningBalances(
        businessUnitId,
        limit,
        offset,
        accountCode,
        accountName,
        dateFrom,
        dateTo,
        excludeClosedRanges,
        fiscalYearId,
      )
      console.log('[OpeningBalanceService] ✓ Fetched', entries.length, 'opening balance entries')
      return entries
    } catch (err: any) {
      console.error('[OpeningBalanceService] Error fetching opening balances:', err?.message || err)
      throw {
        message: err?.message || 'Failed to fetch opening balances',
        statusCode: 500
      }
    }
  }

  /**
   * Get opening balance by ID
   */
  async getOpeningBalanceById(id: string) {
    try {
      console.log('[OpeningBalanceService] Fetching opening balance:', id)
      const entry = await this.repository.getOpeningBalanceById(id)
      if (!entry) {
        console.warn('[OpeningBalanceService] Opening balance not found:', id)
        return null
      }
      console.log('[OpeningBalanceService] ✓ Found opening balance:', entry.id)
      return entry
    } catch (err: any) {
      console.error('[OpeningBalanceService] Error fetching opening balance:', err?.message || err)
      throw {
        message: err?.message || 'Failed to fetch opening balance',
        statusCode: 500
      }
    }
  }

  /**
   * Update opening balance entry
   */
  async updateOpeningBalance(id: string, payload: any) {
    try {
      console.log('[OpeningBalanceService] Updating opening balance:', id)
      
      // Validate balance
      const totalDebit = payload.lines.reduce((sum: number, line: any) => sum + (line.debit || 0), 0)
      const totalCredit = payload.lines.reduce((sum: number, line: any) => sum + (line.credit || 0), 0)
      
      if (Math.abs(totalDebit - totalCredit) > 0.01) {
        console.warn('[OpeningBalanceService] Warning: Unbalanced entries - Debit:', totalDebit, 'Credit:', totalCredit)
      }

      const entry = await this.repository.updateOpeningBalance(id, payload)
      console.log('[OpeningBalanceService] ✓ Opening balance updated:', id)
      return entry
    } catch (err: any) {
      console.error('[OpeningBalanceService] Error updating opening balance:', err?.message || err)
      throw err
    }
  }

  /**
   * Post opening balance entry to journal_entries table
   */
  async postOpeningBalance(id: string, payload: any) {
    try {
      console.log('[OpeningBalanceService] Posting opening balance:', id)
      
      // Call repository to post the balance
      const entry = await this.repository.postOpeningBalance(id, payload)
      console.log('[OpeningBalanceService] ✓ Opening balance posted:', id)
      return entry
    } catch (err: any) {
      console.error('[OpeningBalanceService] Error posting opening balance:', err?.message || err)
      throw {
        message: err?.message || 'Failed to post opening balance',
        statusCode: 500
      }
    }
  }

  /**
   * Delete opening balance entry
   */
  async deleteOpeningBalance(id: string) {
    try {
      console.log('[OpeningBalanceService] Deleting opening balance:', id)
      
      // Call repository to delete the balance
      const result = await this.repository.deleteOpeningBalance(id)
      console.log('[OpeningBalanceService] ✓ Opening balance deleted:', id)
      return result
    } catch (err: any) {
      console.error('[OpeningBalanceService] Error deleting opening balance:', err?.message || err)
      throw {
        message: err?.message || 'Failed to delete opening balance',
        statusCode: 500
      }
    }
  }
}
