/**
 * File: backend/src/finance/profit-loss.controller.ts
 * Purpose: Express controller for Profit & Loss report - aggregated revenue vs expenses
 *
 * Endpoints:
 * - GET /api/finance/profit-loss - Fetch P&L entries for an organization
 */

import express, { Request, Response } from 'express'
import { ProfitLossService } from './profit-loss.service.js'
import { DatabaseService } from '../database/database.service.js'

let profitLossService: ProfitLossService | null = null

/**
 * Get or initialize service
 */
function getService(): ProfitLossService {
  if (!profitLossService) {
    const dbService = new DatabaseService()
    profitLossService = new ProfitLossService(dbService)
    console.log('[ProfitLossController] Service initialized with DatabaseService')
  }
  return profitLossService
}

/**
 * GET /api/finance/profit-loss - Fetch Profit & Loss entries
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
 *     revenue: {
 *       title: 'Revenue',
 *       items: [
 *         {
 *           account_id: string,
 *           account_code: string,
 *           account_name: string,
 *           account_type: string,
 *           amount: number
 *         }
 *       ],
 *       subtotal: number
 *     },
 *     expenses: {
 *       title: 'Expenses',
 *       items: [...],
 *       subtotal: number
 *     },
 *     netProfit: number,
 *     profitMargin: number
 *   },
 *   period: {
 *     dateFrom: string | null,
 *     dateTo: string | null
 *   }
 * }
 */
export async function getProfitLoss(req: Request, res: Response): Promise<void> {
  try {
    const { org_id, business_unit_id, branch_id, date_from, date_to } = req.query

    // Validate required parameter
    if (!org_id) {
      console.error('[GET /api/finance/profit-loss] Missing org_id parameter')
      res.status(400).json({
        success: false,
        error: 'Missing required parameter: org_id',
        message: 'Organization ID is required'
      })
      return
    }

    console.log('[GET /api/finance/profit-loss] Fetching P&L with params:', {
      org_id,
      business_unit_id: business_unit_id || 'all',
      branch_id: branch_id || 'all',
      date_from: date_from || 'start of time',
      date_to: date_to || 'today'
    })

    const service = getService()
    const result = await service.getProfitLoss(String(org_id), {
      businessUnitId: business_unit_id ? String(business_unit_id) : undefined,
      branchId: branch_id ? String(branch_id) : undefined,
      dateFrom: date_from ? String(date_from) : undefined,
      dateTo: date_to ? String(date_to) : undefined
    })

    console.log('[GET /api/finance/profit-loss] ✅ Returned P&L data')
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/profit-loss] ❌ Error:', err.message)
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to fetch profit & loss',
      data: {
        revenue: { title: 'Revenue', items: [], subtotal: 0 },
        expenses: { title: 'Expenses', items: [], subtotal: 0 },
        netProfit: 0,
        profitMargin: 0
      }
    })
  }
}
