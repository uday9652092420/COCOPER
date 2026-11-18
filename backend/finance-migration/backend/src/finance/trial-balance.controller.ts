/**
 * File: backend/src/finance/trial-balance.controller.ts
 * Purpose: Express controller for Trial Balance report - grouped account balances
 *
 * Endpoints:
 * - GET /api/finance/trial-balance - Fetch trial balance entries for an organization
 */

import express, { Request, Response } from 'express'
import { TrialBalanceService } from './trial-balance.service.js'
import { DatabaseService } from '../database/database.service.js'

let trialBalanceService: TrialBalanceService | null = null

/**
 * Get or initialize service
 */
function getService(): TrialBalanceService {
  if (!trialBalanceService) {
    const dbService = new DatabaseService()
    trialBalanceService = new TrialBalanceService(dbService)
    console.log('[TrialBalanceController] Service initialized with DatabaseService')
  }
  return trialBalanceService
}

/**
 * GET /api/finance/trial-balance - Fetch trial balance entries
 *
 * Query Parameters:
 * - org_id (required): Organization ID
 * - business_unit_id (optional): Filter by business unit
 * - date_from (optional): Start date (YYYY-MM-DD format)
 * - date_to (optional): End date (YYYY-MM-DD format)
 * - level (optional): Hierarchical level - 'account' | 'subgroup' | 'group' (default: 'account')
 *
 * Response:
 * {
 *   success: true,
 *   data: [
 *     {
 *       account_id: string,
 *       account_code: string,
 *       account_name: string,
 *       account_type: string,
 *       debit: number,
 *       credit: number,
 *       balance: number
 *     }
 *   ],
 *   total_debit: number,
 *   total_credit: number,
 *   is_balanced: boolean
 * }
 */
export async function getTrialBalance(req: Request, res: Response): Promise<void> {
  try {
    const { org_id, business_unit_id, date_from, date_to, level } = req.query

    // Validate required parameter
    if (!org_id) {
      console.error('[GET /api/finance/trial-balance] Missing org_id parameter')
      res.status(400).json({
        success: false,
        error: 'Missing required parameter: org_id',
        message: 'Organization ID is required'
      })
      return
    }

    // Validate level parameter if provided
    const validLevels = ['account', 'subgroup', 'group']
    if (level && !validLevels.includes(String(level))) {
      console.error('[GET /api/finance/trial-balance] Invalid level parameter:', level)
      res.status(400).json({
        success: false,
        error: 'Invalid level parameter',
        message: 'Level must be one of: account, subgroup, group'
      })
      return
    }

    console.log('[GET /api/finance/trial-balance] Fetching trial balance with params:', {
      org_id,
      business_unit_id: business_unit_id || 'all',
      date_from: date_from || 'start of time',
      date_to: date_to || 'today',
      level: level || 'account'
    })

    const service = getService()
    const result = await service.getTrialBalance(String(org_id), {
      businessUnitId: business_unit_id ? String(business_unit_id) : undefined,
      dateFrom: date_from ? String(date_from) : undefined,
      dateTo: date_to ? String(date_to) : undefined,
      level: level ? (String(level) as 'account' | 'subgroup' | 'group') : 'account'
    })

    console.log('[GET /api/finance/trial-balance] ✅ Returned', result.data.length, `${level || 'account'} entries`)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/trial-balance] ❌ Error:', err.message)
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to fetch trial balance',
      data: []
    })
  }
}
