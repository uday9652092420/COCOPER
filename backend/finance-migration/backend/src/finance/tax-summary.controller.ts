/**
 * File: backend/src/finance/tax-summary.controller.ts
 * Purpose: Express controller for Tax Summary report - aggregated tax liabilities and collections
 *
 * Endpoints:
 * - GET /api/finance/tax-summary - Fetch tax summary entries for an organization
 */

import express, { Request, Response } from 'express'
import { TaxSummaryService } from './tax-summary.service.js'
import { DatabaseService } from '../database/database.service.js'

let taxSummaryService: TaxSummaryService | null = null

/**
 * Get or initialize service
 */
function getService(): TaxSummaryService {
  if (!taxSummaryService) {
    const dbService = new DatabaseService()
    taxSummaryService = new TaxSummaryService(dbService)
    console.log('[TaxSummaryController] Service initialized with DatabaseService')
  }
  return taxSummaryService
}

/**
 * GET /api/finance/tax-summary - Fetch tax summary entries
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
 *     sales_summary: [
 *       {
 *         id: string,
 *         vat_code: string,
 *         tax_name: string,
 *         tax_rate: number,
 *         tax_type: 'Sales',
 *         taxable_amount: number,
 *         tax_amount: number
 *       }
 *     ],
 *     purchase_summary: [...],
 *     total_taxable_sales: number,
 *     total_sales_tax: number,
 *     total_taxable_purchases: number,
 *     total_purchase_tax: number
 *   }
 * }
 */
export async function getTaxSummary(req: Request, res: Response): Promise<void> {
  try {
    const { org_id, business_unit_id, date_from, date_to, transaction_type } = req.query

    // Validate required parameter
    if (!org_id) {
      console.error('[GET /api/finance/tax-summary] Missing org_id parameter')
      res.status(400).json({
        success: false,
        error: 'Missing required parameter: org_id',
        message: 'Organization ID is required'
      })
      return
    }

    console.log('[GET /api/finance/tax-summary] Request with params:', {
      org_id,
      business_unit_id,
      date_from,
      date_to
    })

    const service = getService()
    const result = await service.getTaxSummary(
      String(org_id),
      business_unit_id ? String(business_unit_id) : undefined,
      date_from ? String(date_from) : undefined,
      date_to ? String(date_to) : undefined,
      transaction_type ? String(transaction_type) : 'B2B'
    )

    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/tax-summary] Error:', err?.message || err)
    res.status(500).json({
      success: false,
      error: err?.message || 'Failed to fetch tax summary',
      message: 'Internal server error'
    })
  }
}

/**
 * Export as Express Router for mounting
 */
export const taxSummaryRouter = express.Router()

taxSummaryRouter.get('/', getTaxSummary)

export default taxSummaryRouter
