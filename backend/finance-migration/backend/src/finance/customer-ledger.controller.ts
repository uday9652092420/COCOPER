/**
 * File: backend/src/finance/customer-ledger.controller.ts
 * Purpose: Express controller for Customer Ledger endpoints
 * 
 * Endpoints:
 * - GET /api/finance/customer-ledger - fetch unpaid invoices for customer
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'

const database = new DatabaseService()

/**
 * GET /api/finance/customer-ledger
 * Purpose: Fetch unpaid invoices from customer ledger (stored procedure)
 * Query params:
 *   - org_id (required) - Organization ID
 *   - customer_id (optional) - Filter by customer ID
 *   - business_unit_id (optional) - Filter by business unit ID
 *   - branch_id (optional) - Filter by branch ID
 *   - payment_date (optional) - Payment date for due date validation (format: YYYY-MM-DD)
 */
export async function getCustomerLedger(req: Request, res: Response): Promise<void> {
  try {
    const orgId = req.query.org_id as string
    const customerId = req.query.customer_id as string | undefined
    const businessUnitId = req.query.business_unit_id as string | undefined
    const branchId = req.query.branch_id as string | undefined
    const paymentDate = req.query.payment_date as string | undefined

    console.log('[CustomerLedgerController] GET /customer-ledger', {
      orgId,
      customerId,
      businessUnitId,
      branchId,
      paymentDate
    })

    if (!orgId) {
      console.error('[CustomerLedgerController] Missing org_id parameter')
      res.status(400).json({
        success: false,
        data: [],
        message: 'org_id parameter is required'
      })
      return
    }

    // Call stored procedure: get_customer_ledger_invoices(p_customer_id, p_business_unit_id, p_branch_id, p_payment_date)
    const query = 'SELECT * FROM get_customer_ledger_invoices($1, $2, $3, $4)'
    const params = [
      customerId || null,
      businessUnitId || null,
      branchId || null,
      paymentDate || null
    ]

    console.log('[CustomerLedgerController] Executing query:', query, 'with params:', params)

    const result = await database.query(query, params)

    console.log('[CustomerLedgerController] Query result:', {
      rowCount: result.rows?.length || 0,
      firstRow: result.rows?.[0]
    })

    // Dates are already formatted as YYYY-MM-DD strings from the stored procedure
    res.status(200).json({
      success: true,
      data: result.rows || [],
      count: result.rows?.length || 0,
      message: 'Customer ledger fetched successfully'
    })
  } catch (error: any) {
    console.error('[CustomerLedgerController] Error fetching customer ledger:', error.message)
    console.error('[CustomerLedgerController] Stack:', error.stack)

    res.status(500).json({
      success: false,
      data: [],
      message: `Failed to fetch customer ledger: ${error.message || 'Unknown error'}`
    })
  }
}
