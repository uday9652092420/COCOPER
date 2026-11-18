/**
 * File: backend/src/finance/general-ledger.controller.ts
 * Purpose: Express controller for General Ledger report - detailed transaction history for accounts
 *
 * Endpoints:
 * - GET /api/finance/general-ledger - Fetch GL entries for an organization and optional account filter
 */

import express, { Request, Response } from 'express'
import { GeneralLedgerService } from './general-ledger.service.js'
import { DatabaseService } from '../database/database.service.js'

let generalLedgerService: GeneralLedgerService | null = null

/**
 * Get or initialize service
 */
function getService(): GeneralLedgerService {
  if (!generalLedgerService) {
    const dbService = new DatabaseService()
    generalLedgerService = new GeneralLedgerService(dbService)
    console.log('[GeneralLedgerController] Service initialized with DatabaseService')
  }
  return generalLedgerService
}

/**
 * GET /api/finance/general-ledger - Fetch GL entries
 *
 * Query Parameters:
 * - org_id (required): Organization ID
 * - business_unit_id (optional): Filter by business unit
 * - account_id (optional): Filter by specific account
 * - date_from (optional): Start date (YYYY-MM-DD format)
 * - date_to (optional): End date (YYYY-MM-DD format)
 * - limit (optional, default: 100): Records per page
 * - offset (optional, default: 0): Pagination offset
 *
 * Response:
 * {
 *   success: true,
 *   data: [
 *     {
 *       id: string,
 *       date: string (YYYY-MM-DD),
 *       account_id: string,
 *       account_code: string,
 *       account_name: string,
 *       description: string,
 *       debit: number,
 *       credit: number,
 *       balance: number (running balance),
 *       reference: string
 *     }
 *   ],
 *   total: number,
 *   page: number,
 *   limit: number,
 *   period_net_change?: number (Σ debit − Σ credit for ALL matching rows, not just the paginated slice)
 * }
 */
export async function getGeneralLedger(req: Request, res: Response): Promise<void> {
  try {
    const {
      org_id,
      business_unit_id,
      account_id,
      date_from,
      date_to,
      limit = '100',
      offset = '0'
    } = req.query

    // Validate required parameter
    if (!org_id) {
      console.error('[GET /api/finance/general-ledger] Missing org_id parameter')
      res.status(400).json({
        success: false,
        error: 'Missing required parameter: org_id',
        message: 'Organization ID is required'
      })
      return
    }

    console.log('[GET /api/finance/general-ledger] Fetching GL entries with params:', {
      org_id,
      business_unit_id: business_unit_id || 'all',
      account_id: account_id || 'all',
      date_from: date_from || 'start of time',
      date_to: date_to || 'today',
      limit,
      offset
    })

    const service = getService()
    const result = await service.getGeneralLedger(
      String(org_id),
      {
        businessUnitId: business_unit_id ? String(business_unit_id) : undefined,
        accountId: account_id ? String(account_id) : undefined,
        dateFrom: date_from ? String(date_from) : undefined,
        dateTo: date_to ? String(date_to) : undefined,
        limit: parseInt(String(limit), 10) || 100,
        offset: parseInt(String(offset), 10) || 0
      }
    )

    console.log('[GET /api/finance/general-ledger] ✅ Returned', result.data.length, 'entries')
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/general-ledger] ❌ Error:', err.message)
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to fetch general ledger',
      data: []
    })
  }
}
