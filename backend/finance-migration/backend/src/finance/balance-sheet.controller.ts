/**
 * File: backend/src/finance/balance-sheet.controller.ts
 * Purpose: Express controller for Balance Sheet report - assets, liabilities, and equity
 *
 * Endpoints:
 * - GET /api/finance/balance-sheet - Fetch balance sheet entries for an organization
 */

import express, { Request, Response } from 'express'
import { BalanceSheetService } from './balance-sheet.service.js'
import { DatabaseService } from '../database/database.service.js'

let balanceSheetService: BalanceSheetService | null = null

/**
 * Get or initialize service
 */
function getService(): BalanceSheetService {
  if (!balanceSheetService) {
    const dbService = new DatabaseService()
    balanceSheetService = new BalanceSheetService(dbService)
    console.log('[BalanceSheetController] Service initialized with DatabaseService')
  }
  return balanceSheetService
}

/**
 * GET /api/finance/balance-sheet - Fetch Balance Sheet entries
 *
 * Query Parameters:
 * - org_id (required): Organization ID
 * - business_unit_id (optional): Filter by business unit
 * - date_from (optional): Start date (YYYY-MM-DD format)
 * - date_to (optional): End date (YYYY-MM-DD format)
 *
 * Response:
 * {
 *   success: true,
 *   data: {
 *     assets: {
 *       category: 'Current Assets' | 'Non-Current Assets',
 *       items: [
 *         {
 *           name: string,
 *           amount: number
 *         }
 *       ]
 *     },
 *     liabilities: {...},
 *     equity: {...}
 *   },
 *   totals: {
 *     totalAssets: number,
 *     totalLiabilities: number,
 *     totalEquity: number
 *   }
 * }
 */
export async function getBalanceSheet(req: Request, res: Response): Promise<void> {
  try {
    const { org_id, business_unit_id, date_from, date_to } = req.query

    // Validate required parameter
    if (!org_id) {
      console.error('[GET /api/finance/balance-sheet] Missing org_id parameter')
      res.status(400).json({
        success: false,
        error: 'Missing required parameter: org_id',
        message: 'Organization ID is required'
      })
      return
    }

    console.log('[BalanceSheetController] GET /api/finance/balance-sheet', {
      org_id,
      business_unit_id: business_unit_id || 'all',
      date_from: date_from || 'all',
      date_to: date_to || 'all'
    })

    const service = getService()
    const result = await service.getBalanceSheet(org_id as string, {
      businessUnitId: business_unit_id as string | undefined,
      dateFrom: date_from as string | undefined,
      dateTo: date_to as string | undefined
    })

    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/balance-sheet] ❌ Error:', err)
    res.status(500).json({
      success: false,
      error: 'Failed to fetch balance sheet',
      message: err.message || 'An error occurred while fetching balance sheet data'
    })
  }
}
