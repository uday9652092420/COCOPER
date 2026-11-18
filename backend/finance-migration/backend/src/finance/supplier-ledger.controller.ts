/**
 * File: backend/src/finance/supplier-ledger.controller.ts
 * Purpose: Express controller for Supplier Ledger endpoints
 * 
 * Endpoints:
 * - GET /api/finance/supplier-ledger - fetch unpaid invoices for supplier
 * - GET /api/finance/bank-accounts - fetch bank and cash accounts
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'

const database = new DatabaseService()

/**
 * GET /api/finance/supplier-ledger
 * Purpose: Fetch unpaid invoices from supplier ledger (stored procedure)
 * Query params:
 *   - org_id (required) - Organization ID
 *   - supplier_id (optional) - Filter by supplier ID
 *   - business_unit_id (optional) - Filter by business unit ID
 *   - branch_id (optional) - Filter by branch ID
 *   - payment_date (optional) - Payment date for due date validation (format: YYYY-MM-DD)
 */
export async function getSupplierLedger(req: Request, res: Response): Promise<void> {
  try {
    const orgId = req.query.org_id as string
    const supplierId = req.query.supplier_id as string | undefined
    const businessUnitId = req.query.business_unit_id as string | undefined
    const branchId = req.query.branch_id as string | undefined
    const paymentDate = req.query.payment_date as string | undefined

    console.log('[SupplierLedgerController] GET /supplier-ledger', {
      orgId,
      supplierId,
      businessUnitId,
      branchId,
      paymentDate
    })

    if (!orgId) {
      console.error('[SupplierLedgerController] Missing org_id parameter')
      res.status(400).json({
        success: false,
        data: [],
        message: 'org_id parameter is required'
      })
      return
    }

    // Convert supplier_id to INT (or NULL if not provided)
    const supplierIdInt = supplierId && supplierId !== '' ? parseInt(supplierId, 10) : null

    // Call stored procedure: get_supplier_ledger_invoices(p_supplier_id, p_business_unit_id, p_branch_id, p_payment_date)
    const query = 'SELECT * FROM get_supplier_ledger_invoices($1, $2, $3, $4)'
    const params = [
      supplierIdInt,
      businessUnitId || null,
      branchId || null,
      paymentDate || null
    ]

    console.log('[SupplierLedgerController] Executing query:', query, 'with params:', params)

    const result = await database.query(query, params)

    console.log('[SupplierLedgerController] Query result:', {
      rowCount: result.rows?.length || 0,
      firstRow: result.rows?.[0]
    })

    res.status(200).json({
      success: true,
      data: result.rows || [],
      count: result.rows?.length || 0,
      message: 'Supplier ledger fetched successfully'
    })
  } catch (error: any) {
    console.error('[SupplierLedgerController] Error fetching supplier ledger:', error.message)
    console.error('[SupplierLedgerController] Stack:', error.stack)

    res.status(500).json({
      success: false,
      data: [],
      message: `Failed to fetch supplier ledger: ${error.message || 'Unknown error'}`
    })
  }
}

/**
 * GET /api/finance/supplier-ledger/by-ids
 * Purpose: Fetch specific supplier ledger entries by their IDs (for fully paid invoices)
 * Query params:
 *   - org_id (required) - Organization ID
 *   - ids (required) - Comma-separated ledger IDs
 *   - business_unit_id (optional) - Filter by business unit ID
 *   - branch_id (optional) - Filter by branch ID
 */
export async function getSupplierLedgerByIds(req: Request, res: Response): Promise<void> {
  try {
    const orgId = req.query.org_id as string
    const idsParam = req.query.ids as string
    const businessUnitId = req.query.business_unit_id as string | undefined
    const branchId = req.query.branch_id as string | undefined

    console.log('[SupplierLedgerController] GET /supplier-ledger/by-ids', {
      orgId,
      idsParam,
      businessUnitId,
      branchId
    })

    if (!orgId || !idsParam) {
      console.error('[SupplierLedgerController] Missing required parameters: org_id or ids')
      res.status(400).json({
        success: false,
        data: [],
        message: 'org_id and ids parameters are required'
      })
      return
    }

    // Parse comma-separated IDs into array of integers
    const ids = idsParam
      .split(',')
      .map(id => parseInt(id.trim(), 10))
      .filter(id => !isNaN(id))

    if (ids.length === 0) {
      console.error('[SupplierLedgerController] No valid IDs provided')
      res.status(400).json({
        success: false,
        data: [],
        message: 'No valid IDs provided'
      })
      return
    }

    console.log('[SupplierLedgerController] Parsed IDs:', ids)

    // Query directly from supplier_ledger and purchase_invoice tables
    // (Don't use the function which filters out balance_amount <= 0)
    // This allows us to fetch fully-paid invoices that are still allocated
    let whereConditions = ['sl.id = ANY($1)', 'pi.status = \'Posted\'']
    const params: (number[] | string | null | undefined)[] = [ids]
    let paramIndex = 2

    if (businessUnitId) {
      whereConditions.push(`pi.business_unit_id = $${paramIndex}`)
      params.push(businessUnitId)
      paramIndex++
    }

    if (branchId) {
      whereConditions.push(`pi.branch_id = $${paramIndex}`)
      params.push(branchId)
      paramIndex++
    }

    const query = `
      SELECT 
        sl.id::INT,
        sl.supplier_id,
        COALESCE(s.name, 'Unknown')::VARCHAR as supplier_name,
        sl.document_id,
        COALESCE(pi.invoice_number, sl.document_type)::VARCHAR as invoice_no,
        pi.invoice_date::DATE,
        pi.due_date::DATE,
        sl.amount::NUMERIC as invoice_amount,
        sl.balance_amount::NUMERIC,
        sl.currency::VARCHAR,
        pi.status::VARCHAR as invoice_status,
        pi.business_unit_id,
        pi.branch_id,
        sl.posting_date::DATE
      FROM supplier_ledger sl
      LEFT JOIN supplier s ON sl.supplier_id = s.id
      INNER JOIN purchase_invoice pi ON sl.document_id = pi.id 
        AND LOWER(TRIM(sl.document_type)) IN ('purchase invoice', 'purchase')
      WHERE ${whereConditions.join(' AND ')}
      ORDER BY sl.posting_date ASC
    `

    console.log('[SupplierLedgerController] Executing by-ids query with params:', params)

    const result = await database.query(query, params)

    console.log('[SupplierLedgerController] By-ids query result:', {
      rowCount: result.rows?.length || 0,
      ids: result.rows?.map((r: any) => r.id)
    })

    res.status(200).json({
      success: true,
      data: result.rows || [],
      count: result.rows?.length || 0,
      message: 'Supplier ledger entries fetched successfully'
    })
  } catch (error: any) {
    console.error('[SupplierLedgerController] Error fetching supplier ledger by IDs:', error.message)
    console.error('[SupplierLedgerController] Stack:', error.stack)

    res.status(500).json({
      success: false,
      data: [],
      message: `Failed to fetch supplier ledger entries: ${error.message || 'Unknown error'}`
    })
  }
}

/**
 * GET /api/finance/bank-accounts
 * Purpose: Fetch bank & cash accounts for an organization
 * Query params: org_id (required)
 */
export async function getBankAccounts(req: Request, res: Response): Promise<void> {
  try {
    const orgId = req.query.org_id as string

    console.log('[SupplierLedgerController] GET /bank-accounts', { orgId })

    if (!orgId) {
      console.error('[SupplierLedgerController] Missing org_id parameter')
      res.status(400).json({
        success: false,
        data: [],
        message: 'org_id parameter is required'
      })
      return
    }

    // Query bank accounts - JOIN with chart_of_accounts to get chart_code and chart_name
    const query = `
      SELECT 
        ba.id, ba.org_id, ba.business_unit_id,
        ba.name, ba.account_number, ba.bank_name, 
        COALESCE(coa.code, '')::VARCHAR as chart_code,
        COALESCE(coa.name_en, '')::VARCHAR as chart_name,
        ba.type, ba.currency, ba.balance, ba.status, ba.created_at
      FROM bank_accounts ba
      LEFT JOIN chart_of_accounts coa ON ba.bank_name = coa.id
      WHERE ba.org_id = $1 AND ba.status = 'Active'
      ORDER BY ba.name ASC
    `

    console.log('[SupplierLedgerController] Executing query for bank accounts')

    const result = await database.query(query, [orgId])

    console.log('[SupplierLedgerController] Bank accounts result:', {
      rowCount: result.rows?.length || 0,
      firstRow: result.rows?.[0]
    })

    res.status(200).json({
      success: true,
      data: result.rows || [],
      count: result.rows?.length || 0,
      message: 'Bank accounts fetched successfully'
    })
  } catch (error: any) {
    console.error('[SupplierLedgerController] Error fetching bank accounts:', error.message)
    console.error('[SupplierLedgerController] Stack:', error.stack)

    res.status(500).json({
      success: false,
      data: [],
      message: `Failed to fetch bank accounts: ${error.message || 'Unknown error'}`
    })
  }
}

/**
 * GET /api/finance/invoice/:invoiceId/return-amount
 * Purpose: Fetch total return amount for a specific invoice
 * Used in PaymentModal to display return amount against each invoice
 * Calculation (open return amount):
 * - if purchase_return.balance_amount = 0          → contributes 0
 * - if purchase_return.balance_amount is NULL      → contributes grand_total (fallback to computed total)
 * - else                                           → contributes balance_amount
 */
export async function getInvoiceReturnAmount(req: Request, res: Response): Promise<void> {
  try {
    const { invoiceId } = req.params

    if (!invoiceId) {
      res.status(400).json({
        success: false,
        data: 0,
        message: 'invoiceId parameter is required'
      })
      return
    }

    // purchase_return references purchase_invoice.id directly
    // We sum the effective OPEN return amount of all POSTED returns for this invoice.
    const query = `
      SELECT
        COALESCE(SUM(
          CASE
            WHEN pr.balance_amount IS NULL THEN
              COALESCE(
                NULLIF(pr.grand_total, 0),
                NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0),
                0
              )::numeric
            WHEN COALESCE(pr.balance_amount, 0) = 0 THEN
              0::numeric
            ELSE
              COALESCE(pr.balance_amount, 0)::numeric
          END
        ), 0)::NUMERIC(14,2) as return_amount
      FROM purchase_return pr
      WHERE pr.invoice_id = $1::INT
      AND LOWER(TRIM(pr.status)) = 'posted'
    `

    console.log('[SupplierLedgerController] Fetching return amount for invoice:', invoiceId)

    const result = await database.query(query, [invoiceId])
    const returnAmountStr = result.rows?.[0]?.return_amount || '0'
    const returnAmount = parseFloat(returnAmountStr)

    console.log('[SupplierLedgerController] Return amount:', returnAmount)

    res.status(200).json({
      success: true,
      data: returnAmount,
      returnAmount: returnAmount,
      message: 'Invoice return amount fetched successfully'
    })
  } catch (error: any) {
    console.error('[SupplierLedgerController] Error fetching invoice return amount:', error.message)
    console.error('[SupplierLedgerController] Stack:', error.stack)

    res.status(500).json({
      success: false,
      data: 0,
      returnAmount: 0,
      message: `Failed to fetch invoice return amount: ${error.message || 'Unknown error'}`
    })
  }
}

/**
 * Export as default for dynamic mounting in server.ts
 */
export default {
  getSupplierLedger,
  getSupplierLedgerByIds,
  getBankAccounts,
  getInvoiceReturnAmount
}
