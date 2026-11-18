/**
 * File: backend/src/ar/payments-received/payments-received.routes.ts
 * Purpose: Express-style route handlers wrapping NestJS service for customer payments CRUD
 *
 * Notes:
 * - This file exports plain functions compatible with Express mount patterns in server.ts
 * - Wraps PaymentsReceivedService methods into request/response handlers
 * - Handles error responses in Express format
 */

import * as express from 'express'
import { v4 as uuidv4 } from 'uuid'
import { DatabaseService } from '../../database/database.service'
import { parseExcludeClosedRanges } from '../../finance/fiscal-year-filter.util.js'
import { PaymentsReceivedService } from './payments-received.service'

const database = new DatabaseService()

/**
 * Calendar date → YYYY-MM-DD for journal_entries.transaction_date.
 * Never use toISOString() — it shifts DATE values back one day in UTC+ timezones.
 */
function toTransactionDate(receiptDate: unknown): string {
  const today = formatCalendarDateYmd(new Date())

  if (receiptDate == null || receiptDate === '') return today

  if (typeof receiptDate === 'string') {
    const fromString = extractYmdFromString(receiptDate)
    if (fromString) return fromString
  }

  if (receiptDate instanceof Date && !Number.isNaN(receiptDate.getTime())) {
    return formatCalendarDateYmd(receiptDate)
  }

  const fromString = extractYmdFromString(String(receiptDate))
  if (fromString) return fromString

  const parsed = new Date(String(receiptDate))
  if (!Number.isNaN(parsed.getTime())) return formatCalendarDateYmd(parsed)

  return today
}

function extractYmdFromString(value: string): string | null {
  const trimmed = value.trim()
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) return `${match[1]}-${match[2]}-${match[3]}`
  return null
}

/** Local calendar components (matches pg DATE semantics on typical app servers). */
function formatCalendarDateYmd(d: Date): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * findAll - GET /api/ar/payments
 * Purpose: Get list of all customer payments filtered by org_id and optional filters
 */
export async function findAll(req: express.Request, res: express.Response): Promise<void> {
  try {
    const orgId = (req.query as any).org_id
    const businessUnitId = (req.query as any).business_unit_id
    const branchId = (req.query as any).branch_id
    // ✅ IMPORTANT: fiscal_year_id is for sequencing only, NOT for filtering the list
    // fiscal_year_id is used to filter payments by the selected fiscal year.
    const fiscalYearId = (req.query as any).fiscal_year_id ||  (req.query as any).fiscalYearId
    // Use date range filtering instead (like SalesOrder does)
    const status = (req.query as any).status
    const customerId = (req.query as any).customer_id
    const dateFrom = (req.query as any).dateFrom || (req.query as any).date_from
    const dateTo = (req.query as any).dateTo || (req.query as any).date_to
    const excludeClosedRanges = parseExcludeClosedRanges((req.query as any).exclude_closed_ranges)

    console.log('[AR Payments] [findAll] Loading payments', { orgId, businessUnitId, branchId, status, customerId, dateFrom, dateTo, excludeClosedRanges })


    if (!orgId) {
      console.warn('[AR Payments] [findAll] Missing org_id parameter')
      res.status(400).json({ success: false, message: 'Missing required parameter: org_id' })
      return
    }

    let query = `
      SELECT 
        cp.id, cp.receipt_no, cp.receipt_date, cp.customer_id,
        cp.payment_mode, cp.amount, cp.currency, cp.account_id, cp.account_name,
        cp.reference_no, cp.customer_trn, cp.customer_contact_no, cp.notes,
        cp.status, cp.created_by, cp.org_id, cp.created_at, cp.updated_at,
        cp.cheque_date, cp.is_advance_payment, cp.advance_amount, cp.business_unit_id, cp.branch_id,
        cp.fiscal_year_id, c.name as customer_name
      FROM customer_payment cp
      LEFT JOIN customers c ON cp.customer_id = c.id
      WHERE cp.org_id = $1
    `
    const params: any[] = [orgId]
    let paramIndex = 2

    if (businessUnitId) {
      query += ` AND cp.business_unit_id = $${paramIndex}`
      params.push(businessUnitId)
      paramIndex++
    }
    //newly added
    if (fiscalYearId) {
      query += ` AND cp.fiscal_year_id = $${paramIndex}`
      params.push(fiscalYearId)
      paramIndex++
    }
    if (branchId) {
      query += ` AND cp.branch_id = $${paramIndex}`
      params.push(branchId)
      paramIndex++
    }
    if (status) {
      query += ` AND cp.status = $${paramIndex}`
      params.push(status)
      paramIndex++
    }
    if (customerId) {
      query += ` AND cp.customer_id = $${paramIndex}`
      params.push(customerId)
      paramIndex++
    }
    if (dateFrom) {
      query += ` AND cp.receipt_date::date >= $${paramIndex}::date`
      params.push(dateFrom)
      paramIndex++
    }
    if (dateTo) {
      query += ` AND cp.receipt_date::date <= $${paramIndex}::date`
      params.push(dateTo)
      paramIndex++
    }
    for (const closed of excludeClosedRanges) {
      query += ` AND NOT (cp.receipt_date::date >= $${paramIndex}::date AND cp.receipt_date::date <= $${paramIndex + 1}::date)`
      params.push(closed.dateFrom, closed.dateTo)
      paramIndex += 2
    }

    query += ` ORDER BY created_at DESC`

    console.log('[AR Payments] [findAll] Query:', query)
    console.log('[AR Payments] [findAll] Params:', params)
    
    const result = await database.query(query, params)
    console.log('[AR Payments] [findAll] Found', result.rows.length, 'payments')
    if (result.rows.length > 0) {
      console.log('[AR Payments] [findAll] Sample records:', result.rows.slice(0, 3).map(r => ({ id: r.id, receipt_no: r.receipt_no, status: r.status, receipt_date: r.receipt_date })))
    }

    const payments = (result.rows || []).map((p: any) => ({
      id: p.id,
      receipt_no: p.receipt_no,
      receipt_date: p.receipt_date,
      customer_id: p.customer_id,
      customer_name: p.customer_name || '',
      payment_mode: p.payment_mode,
      amount: Number(p.amount),
      currency: p.currency,
      account_id: p.account_id,
      account_name: p.account_name,
      reference_no: p.reference_no,
      customer_trn: p.customer_trn,
      customer_contact_no: p.customer_contact_no,
      notes: p.notes,
      status: p.status,
      created_by: p.created_by,
      org_id: p.org_id,
      cheque_date: p.cheque_date,
      is_advance_payment: p.is_advance_payment,
      advance_amount: Number(p.advance_amount),
      business_unit_id: p.business_unit_id,
      branch_id: p.branch_id,
      fiscal_year_id: p.fiscal_year_id,
      created_at: p.created_at,
      updated_at: p.updated_at
    }))

    res.status(200).json({
      success: true,
      data: payments,
      message: 'Payments retrieved successfully'
    })
  } catch (error: any) {
    console.error('[AR Payments] [findAll] ERROR:', error.message)
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch payments' })
  }
}

/**
 * findOne - GET /api/ar/payments/:id
 * Purpose: Get single customer payment by id (with org_id scope)
 */
export async function findOne(req: express.Request, res: express.Response): Promise<void> {
  try {
    const id = (req.params as any).id
    const orgId = (req.query as any).org_id
    console.log(`[AR Payments] [findOne] Loading payment ID: ${id} for org: ${orgId}`)

    let query = `
      SELECT 
        cp.id, cp.receipt_no, cp.receipt_date, cp.customer_id,
        cp.payment_mode, cp.amount, cp.currency, cp.account_id, cp.account_name,
        cp.reference_no, cp.customer_trn, cp.customer_contact_no, cp.notes,
        cp.status, cp.created_by, cp.org_id, cp.created_at, cp.updated_at,
        cp.cheque_date, cp.is_advance_payment, cp.advance_amount, cp.business_unit_id, cp.branch_id,
        cp.fiscal_year_id, c.name as customer_name
      FROM customer_payment cp
      LEFT JOIN customers c ON cp.customer_id = c.id
      WHERE cp.id = $1
    `
    const params: any[] = [id]

    if (orgId) {
      query += ` AND org_id = $2`
      params.push(orgId)
    }

    const result = await database.query(query, params)

    if (!result.rows || result.rows.length === 0) {
      console.warn(`[AR Payments] Payment not found: ${id}`)
      res.status(404).json({ success: false, message: 'Payment not found' })
      return
    }
    const p = result.rows[0]
    // Fetch allocations for this payment
    const allocationsResult = await database.query(
      `SELECT cpi.id, cpi.customer_receipt_id, cpi.invoice_no, cpi.invoice_date, cpi.due_amount, cpi.allocated_amount,
              si.id AS document_id
       FROM customer_payment_items 
       cpi LEFT JOIN sales_invoices si
         ON si.invoice_no = cpi.invoice_no
        AND si.customer_id = (SELECT customer_id FROM customer_payment WHERE id = $1)
       WHERE cpi.customer_receipt_id = $1
       ORDER BY cpi.created_at ASC`,
      [id]
    )

    console.log('[AR Payments] [findOne] Raw DB rows:', JSON.stringify(allocationsResult.rows, null, 2))

    const allocations = (allocationsResult.rows || []).map((a: any) => ({
      id: a.id,
      customer_receipt_id: a.customer_receipt_id,
      invoiceNo: a.invoice_no,
      invoiceDate: a.invoice_date,
      balance: Number(a.due_amount),
      applyAmount: Number(a.allocated_amount),
      document_id: a.document_id || undefined
    }))

    console.log(`[AR Payments] [findOne] Allocations data after mapping:`, JSON.stringify(allocations, null, 2))

    const payment = {
      id: p.id,
      receipt_no: p.receipt_no,
      receipt_date: p.receipt_date,
      customer_id: p.customer_id,
      customer_name: p.customer_name || '',
      payment_mode: p.payment_mode,
      amount: Number(p.amount),
      currency: p.currency,
      account_id: p.account_id,
      account_name: p.account_name,
      reference_no: p.reference_no,
      customer_trn: p.customer_trn,
      customer_contact_no: p.customer_contact_no,
      notes: p.notes,
      status: p.status,
      created_by: p.created_by,
      org_id: p.org_id,
      cheque_date: p.cheque_date,
      is_advance_payment: p.is_advance_payment,
      advance_amount: Number(p.advance_amount),
      business_unit_id: p.business_unit_id,
      branch_id: p.branch_id,
      fiscal_year_id: p.fiscal_year_id,
      created_at: p.created_at,
      updated_at: p.updated_at,
      allocations: allocations
    }

    console.log(`[AR Payments] [findOne] Loaded ${allocations.length} allocations for payment ${id}`)

    res.status(200).json({
      success: true,
      data: payment,
      message: 'Payment retrieved successfully'
    })
  } catch (error: any) {
    console.error('[AR Payments] [findOne] ERROR:', error.message)
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch payment' })
  }
}

/**
 * getCustomerAdvanceAmount - GET /api/ar/payments/advance/:customerId
 * Query params: businessUnitId (required), orgId (optional)
 * Returns: total remaining advance balance for customer in the BU.
 */
export async function getCustomerAdvanceAmount(req: express.Request, res: express.Response): Promise<void> {
  try {
    const customerId = (req.params as any).customerId
    const businessUnitId = (req.query as any).businessUnitId
    const orgId = (req.query as any).orgId || (req.query as any).org_id

    if (!customerId) {
      res.status(400).json({ success: false, message: 'customerId is required', data: null })
      return
    }
    if (!businessUnitId) {
      res.status(400).json({ success: false, message: 'businessUnitId is required', data: null })
      return
    }

    const params: any[] = [customerId, businessUnitId]
    let orgCond = ''
    if (orgId) {
      params.push(orgId)
      orgCond = ` AND cp.org_id = $3`
    }

    // Remaining advance per receipt:
    // - if cp.advance_amount is present and >0 → use it (we store remaining there after allocations)
    // - else remaining = amount - SUM(items.allocated_amount)
    const q = `
      SELECT COALESCE(SUM(
        CASE
          WHEN COALESCE(cp.advance_amount, 0) > 0 THEN COALESCE(cp.advance_amount, 0)::numeric
          ELSE GREATEST(
            0::numeric,
            COALESCE(cp.amount, 0)::numeric
              - COALESCE((
                  SELECT SUM(cpi.allocated_amount)::numeric
                  FROM customer_payment_items cpi
                  WHERE cpi.customer_receipt_id = cp.id
                ), 0::numeric)
          )
        END
      ), 0::numeric)::numeric(14,2) AS advance_amount
      FROM customer_payment cp
      WHERE cp.customer_id = $1::uuid
        AND cp.business_unit_id = $2::uuid
        ${orgCond}
        AND COALESCE(cp.is_advance_payment, FALSE) = TRUE
        AND LOWER(COALESCE(cp.status, '')) IN ('posted', 'completed')
    `

    const result = await database.query(q, params)
    const amount = Number(result.rows?.[0]?.advance_amount || 0)

    res.status(200).json({
      success: true,
      data: { advanceAmount: amount },
      message: 'Customer advance amount fetched successfully'
    })
  } catch (error: any) {
    console.error('[AR Payments] [getCustomerAdvanceAmount] ERROR:', error.message)
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch advance amount', data: null })
  }
}

/**
 * create - POST /api/ar/payments
 * Purpose: Create a new customer payment with allocations
 */
export async function create(req: express.Request, res: express.Response): Promise<void> {
  try {
    const payload = req.body
    console.log('[AR Payments] [create] Creating new payment', JSON.stringify(payload, null, 2))
    // Delegate creation to PaymentsReceivedService which handles
    // transactional numbering reservation and allocations atomically.
    const service = new PaymentsReceivedService(database)
    try {
      const created = await service.create(payload)
      res.status(201).json({ success: true, data: created, message: 'Payment created successfully' })
      return
    } catch (svcErr: any) {
      console.error('[AR Payments] [create] Service create failed:', svcErr?.message || svcErr)
      res.status(500).json({ success: false, message: svcErr?.message || 'Failed to create payment' })
      return
    }
  } catch (error: any) {
    console.error('[AR Payments] [create] ERROR:', error.message)
    res.status(500).json({ success: false, message: error.message || 'Failed to create payment' })
  }
}

/**
 * update - PUT /api/ar/payments/:id
 * Purpose: Update an existing customer payment
 */
export async function update(req: express.Request, res: express.Response): Promise<void> {
  const client = await database.getClient()

  try {
    await client.query('BEGIN')

    const id = (req.params as any).id
    const payload = req.body
    console.log(`[AR Payments] [update] Updating payment ID: ${id}`, JSON.stringify(payload, null, 2))

    const processAllocations =
      payload.allocations && Array.isArray(payload.allocations) && payload.status !== 'Posted'
    let oldAllocations: any[] = []
    let validAllocations: any[] = []
    let oldAllocationTargets: Array<{ ledgerId: string; invoiceId: string }> = []
    let newAllocationTargets: Array<{ ledgerId: string; invoiceId: string }> = []
    let oldAllocationCustomerId = ''
    let newAllocationCustomerId = ''
    let currentReceiptStatus = 'Draft'

    if (processAllocations) {
      const currentReceiptResult = await client.query(
        `SELECT id, customer_id, org_id, business_unit_id, branch_id, status
         FROM customer_payment
         WHERE id = $1
         FOR UPDATE`,
        [id]
      )
      if (!currentReceiptResult.rows?.length) {
        res.status(404).json({ success: false, message: 'Payment not found' })
        return
      }

      const currentReceipt = currentReceiptResult.rows[0]
      currentReceiptStatus = String(currentReceipt.status || 'Draft').trim()
      oldAllocationCustomerId = String(currentReceipt.customer_id)
      newAllocationCustomerId = String(payload.customer_id ?? currentReceipt.customer_id)
      const resolveInvoiceLedger = async (
        invoiceNo: unknown,
        customerId: string,
        receiptScope: any
      ): Promise<{ ledgerId: string; invoiceId: string }> => {
        const normalizedInvoiceNo = String(invoiceNo || '').trim()
        if (!normalizedInvoiceNo || !receiptScope.org_id) {
          throw new Error('Invoice number and receipt organization are required to resolve an allocation')
        }

        const invoiceResult = await client.query(
          `SELECT si.id::text AS invoice_id
           FROM sales_invoices si
           WHERE si.invoice_no = $1
             AND si.customer_id = $2::uuid
             AND si.organization_id = $3::uuid
             AND ($4::uuid IS NULL OR si.business_unit_id = $4::uuid)
             AND ($5::uuid IS NULL OR si.branch_id = $5::uuid)`,
          [
            normalizedInvoiceNo,
            customerId,
            receiptScope.org_id,
            receiptScope.business_unit_id,
            receiptScope.branch_id
          ]
        )
        if (invoiceResult.rows?.length !== 1) {
          throw new Error(`Invoice ${normalizedInvoiceNo} is missing or ambiguous within the receipt scope`)
        }

        const invoiceId = String(invoiceResult.rows[0].invoice_id)
        const ledgerResult = await client.query(
          `SELECT cl.id::text AS ledger_id
           FROM customer_ledger cl
           WHERE cl.document_id = $1::uuid
             AND cl.customer_id = $2::uuid
             AND LOWER(TRIM(cl.document_type)) = 'sales invoice'`,
          [invoiceId, customerId]
        )
        if (ledgerResult.rows?.length !== 1) {
          throw new Error(`Customer ledger row for invoice ${normalizedInvoiceNo} is missing or ambiguous`)
        }

        return { invoiceId, ledgerId: String(ledgerResult.rows[0].ledger_id) }
      }

      const oldAllocationsResult = await client.query(
        `SELECT invoice_no, allocated_amount FROM customer_payment_items WHERE customer_receipt_id = $1`,
        [id]
      )
      oldAllocations = oldAllocationsResult.rows || []
      validAllocations = (payload.allocations || []).filter((allocation: any) =>
        allocation.invoice_no && allocation.allocated_amount > 0
      )

      for (const allocation of oldAllocations) {
        oldAllocationTargets.push(
          await resolveInvoiceLedger(allocation.invoice_no, oldAllocationCustomerId, currentReceipt)
        )
      }

      const nextReceiptScope = { ...currentReceipt, customer_id: newAllocationCustomerId }
      for (const allocation of validAllocations) {
        newAllocationTargets.push(
          await resolveInvoiceLedger(allocation.invoice_no, newAllocationCustomerId, nextReceiptScope)
        )
      }
    }

    const query = `
      UPDATE customer_payment SET
        receipt_no = COALESCE($1, receipt_no),
        receipt_date = COALESCE($2, receipt_date),
        customer_id = COALESCE($3, customer_id),
        payment_mode = COALESCE($4, payment_mode),
        amount = COALESCE($5, amount),
        currency = COALESCE($6, currency),
        account_id = COALESCE($7, account_id),
        account_name = COALESCE($8, account_name),
        reference_no = COALESCE($9, reference_no),
        customer_trn = COALESCE($10, customer_trn),
        customer_contact_no = COALESCE($11, customer_contact_no),
        notes = COALESCE($12, notes),
        status = COALESCE($13, status),
        cheque_date = COALESCE($14, cheque_date),
        is_advance_payment = COALESCE($15, is_advance_payment),
        advance_amount = COALESCE($16, advance_amount),
        fiscal_year_id = COALESCE($17, fiscal_year_id),
        updated_at = NOW()
      WHERE id = $18
      RETURNING *
    `

    const result = await client.query(query, [
      payload.receipt_no,
      payload.receipt_date,
      payload.customer_id,
      payload.payment_mode,
      payload.amount,
      payload.currency,
      payload.account_id,
      payload.account_name,
      payload.reference_no,
      payload.customer_trn,
      payload.customer_contact_no,
      payload.notes,
      payload.status,
      payload.cheque_date || null,
      payload.is_advance_payment,
      payload.advance_amount,
      payload.fiscal_year_id || null,
      id
    ])

    if (!result.rows || result.rows.length === 0) {
      console.warn(`[AR Payments] [update] Payment not found: ${id}`)
      res.status(404).json({ message: 'Payment not found' })
      return
    }

    if (payload.allocations && Array.isArray(payload.allocations) && payload.status !== 'Posted') {
      console.log('[AR Payments] [update] Processing allocations updates')
      console.log('[AR Payments] [update] Received allocations:', JSON.stringify(payload.allocations, null, 2))
      const shouldRevertOldAllocations = currentReceiptStatus === 'Submitted'
      const shouldAddNewHold = String(payload.status || '').trim() === 'Submitted'

      if (shouldRevertOldAllocations) {
        try {
          console.log('[AR Payments] [update] Old allocations:', oldAllocations)

          for (const [index, oldAlloc] of oldAllocations.entries()) {
            const revertAmount = Number(oldAlloc.allocated_amount) || 0
            const { invoiceId, ledgerId } = oldAllocationTargets[index]
            const revertQuery = `
              UPDATE customer_ledger
              SET 
                hold_amount = GREATEST(COALESCE(hold_amount, 0) - $1, 0),
                balance_amount = (
                  SELECT cl.amount
                    - COALESCE(SUM(sr.total_amount), 0)
                    - COALESCE(cl.paid_amount, 0)
                    - GREATEST(COALESCE(cl.hold_amount, 0) - $1, 0)
                  FROM customer_ledger cl
                  LEFT JOIN sales_returns sr ON cl.document_id = sr.sales_invoice_id AND sr.status IN ('Posted', 'Cleared')
                  WHERE cl.id = $2::uuid
                    AND cl.document_id = $3::uuid
                    AND cl.customer_id = $4::uuid
                    AND cl.document_type = 'sales invoice'
                  GROUP BY cl.id, cl.amount
                  LIMIT 1
                )
              WHERE id = $2::uuid
                AND document_id = $3::uuid
                AND customer_id = $4::uuid
                AND document_type = 'sales invoice'
            `
            const revertResult = await client.query(revertQuery, [
              revertAmount,
              ledgerId,
              invoiceId,
              oldAllocationCustomerId
            ])
            console.log('[AR Payments] [update] Reverted invoice', oldAlloc.invoice_no, '- amount:', oldAlloc.allocated_amount, '- rows affected:', revertResult.rowCount)
          }
          console.log('[AR Payments] [update] Reverted old allocations from customer_ledger')
        } catch (revertErr: any) {
          console.warn('[AR Payments] [update] Warning: Failed to revert old allocations:', revertErr.message)
        }
      } else {
        console.log('[AR Payments] [update] Skipping old-allocation reversal because the previous receipt status was not Submitted')
      }

      try {
        const deleteQuery = `DELETE FROM customer_payment_items WHERE customer_receipt_id = $1`
        const deleteResult = await client.query(deleteQuery, [id])
        console.log('[AR Payments] [update] Deleted old allocations - rows deleted:', deleteResult.rowCount)
      } catch (deleteErr: any) {
        console.warn('[AR Payments] [update] Warning: Failed to delete old allocations:', deleteErr.message)
      }

      console.log('[AR Payments] [update] Valid allocations to insert:', validAllocations.length)

      for (const [index, allocation] of validAllocations.entries()) {
        const allocationQuery = `
          INSERT INTO customer_payment_items (
            id, customer_receipt_id, invoice_no, invoice_date, due_amount, allocated_amount
          ) VALUES ($1, $2, $3, $4, $5, $6)
        `

        const itemId = uuidv4()
        await client.query(allocationQuery, [
          itemId,
          id,
          allocation.invoice_no,
          allocation.invoice_date,
          allocation.balance_amount || allocation.balance,
          allocation.allocated_amount || allocation.applyAmount
        ])

        if (!shouldAddNewHold) {
          console.log('[AR Payments] [update] Final status is not Submitted; skipping hold update for invoice', allocation.invoice_no)
          continue
        }

        try {
          const allocatedAmount = Number(allocation.allocated_amount || allocation.applyAmount) || 0
          const ledgerUpdateQuery = `
            WITH inv AS (
              SELECT $2::uuid AS invoice_id
            ),
            ret AS (
              SELECT
                COALESCE(SUM(
                  CASE
                    WHEN sr.balance_amount IS NULL THEN COALESCE(sr.total_amount, 0)::numeric
                    WHEN COALESCE(sr.balance_amount, 0) = 0 THEN 0::numeric
                    ELSE COALESCE(sr.balance_amount, 0)::numeric
                  END
                ), 0::numeric) AS return_to_hold
              FROM sales_returns sr
              INNER JOIN inv ON sr.sales_invoice_id = inv.invoice_id
              WHERE sr.status IN ('Posted', 'Cleared')
            ),
            upd_ret AS (
              UPDATE sales_returns sr
              SET
                allocated_amount = CASE
                  WHEN sr.balance_amount IS NULL THEN COALESCE(sr.total_amount, 0)::numeric
                  WHEN COALESCE(sr.balance_amount, 0)::numeric > 0::numeric
                    THEN COALESCE(sr.allocated_amount, 0)::numeric + COALESCE(sr.balance_amount, 0)::numeric
                  ELSE COALESCE(sr.allocated_amount, 0)::numeric
                END,
                balance_amount = CASE
                  WHEN sr.balance_amount IS NULL THEN 0::numeric
                  WHEN COALESCE(sr.balance_amount, 0)::numeric > 0::numeric
                    THEN GREATEST(
                      0::numeric,
                      COALESCE(sr.total_amount, 0)::numeric
                        - (COALESCE(sr.allocated_amount, 0)::numeric + COALESCE(sr.balance_amount, 0)::numeric)
                    )
                  ELSE COALESCE(sr.balance_amount, 0)::numeric
                END
              FROM inv
              WHERE sr.sales_invoice_id = inv.invoice_id
                AND sr.status IN ('Posted', 'Cleared')
                AND (sr.balance_amount IS NULL OR COALESCE(sr.balance_amount, 0) > 0)
              RETURNING 1
            )
            UPDATE customer_ledger cl
            SET
              hold_amount = COALESCE(cl.hold_amount, 0)::numeric + $1::numeric + (SELECT return_to_hold FROM ret),
              balance_amount = GREATEST(
                0::numeric,
                COALESCE(cl.amount, 0)::numeric
                  - COALESCE(cl.paid_amount, 0)::numeric
                  - (COALESCE(cl.hold_amount, 0)::numeric + $1::numeric + (SELECT return_to_hold FROM ret))
              )
            WHERE cl.document_id = (SELECT invoice_id FROM inv)
              AND cl.id = $4::uuid
              AND cl.customer_id = $3::uuid
              AND LOWER(TRIM(cl.document_type)) IN ('sales invoice')
          `
          const { invoiceId, ledgerId } = newAllocationTargets[index]
          const ledgerResult = await client.query(ledgerUpdateQuery, [
            allocatedAmount,
            invoiceId,
            newAllocationCustomerId,
            ledgerId
          ])
          console.log('[AR Payments] [update] Updated customer_ledger for invoice', allocation.invoice_no, '- hold_amount:', allocatedAmount, '- rows affected:', ledgerResult.rowCount)
        } catch (ledgerErr: any) {
          console.warn('[AR Payments] [update] Failed to update customer_ledger for invoice', allocation.invoice_no, ':', ledgerErr.message)
        }
      }
    } else if (payload.status === 'Posted') {
      console.log('[AR Payments] [update] ⚠️ Payment is Posted - skipping allocation updates (allocations are finalized)')
    }

    await client.query('COMMIT')

    console.log('[AR Payments] [update] Payment updated successfully')
    res.status(200).json({
      success: true,
      data: result.rows[0],
      message: 'Payment updated successfully'
    })
  } catch (error: any) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackErr: any) {
      console.warn('[AR Payments] [update] Rollback warning:', rollbackErr.message)
    }

    console.error('[AR Payments] [update] ERROR:', error.message)
    res.status(500).json({ success: false, message: error.message || 'Failed to update payment' })
  } finally {
    client.release()
  }
}

/**
 * deletePayment - DELETE /api/ar/payments/:id
 * Purpose: Delete a customer payment and revert customer_ledger changes
 * Steps:
 * 1. Get payment details to find allocated invoices
 * 2. For each allocation, revert customer_ledger (reduce hold_amount, increase balance_amount)
 * 3. Delete from customer_payment_items
 * 4. Delete from customer_payment
 */
export async function deletePayment(req: express.Request, res: express.Response): Promise<void> {
  const client = await database.getClient()

  try {
    await client.query('BEGIN')

    const id = (req.params as any).id
    console.log(`[AR Payments] [delete] Deleting payment ID: ${id}`)

    const paymentQuery = `
      SELECT cp.id, cp.customer_id, cp.amount, cp.receipt_no, cp.status
      FROM customer_payment cp
      WHERE cp.id = $1::uuid
      LIMIT 1
      FOR UPDATE
    `
    const paymentResult = await client.query(paymentQuery, [id])

    if (!paymentResult.rows || paymentResult.rows.length === 0) {
      console.warn(`[AR Payments] [delete] Payment not found: ${id}`)
      res.status(404).json({ success: false, message: 'Payment not found' })
      return
    }

    const payment = paymentResult.rows[0]
    const paymentStatus = String(payment.status || 'Draft').trim()
    console.log('[AR Payments] [delete] Found payment:', payment.receipt_no, 'Amount:', payment.amount, 'Status:', paymentStatus)

    if (paymentStatus === 'Posted') {
      throw Object.assign(new Error('Posted receipts cannot be deleted. Reverse the posted entry instead.'), { status: 409 })
    }

    const allocationsQuery = `
      SELECT cpi.invoice_no, cpi.allocated_amount
      FROM customer_payment_items cpi
      WHERE cpi.customer_receipt_id = $1::uuid
    `
    const allocationsResult = await client.query(allocationsQuery, [id])
    const allocations = allocationsResult.rows || []

    if (paymentStatus === 'Draft') {
      console.log('[AR Payments] [delete] Draft payment detected; skipping ledger reversal because draft receipts do not reserve hold_amount')
    }

    console.log('[AR Payments] [delete] Found', allocations.length, 'allocations to revert')

    if (paymentStatus !== 'Draft') {
      for (const allocation of allocations) {
        try {
          console.log('[AR Payments] [delete] Reverting allocation - Invoice No:', allocation.invoice_no, 'Allocated Amount:', allocation.allocated_amount)

          const invoiceLookupQuery = `
            SELECT si.id as invoice_id
            FROM sales_invoices si
            WHERE si.invoice_no = $1 AND si.customer_id = $2::uuid
            LIMIT 1
          `
          const invoiceLookupResult = await client.query(invoiceLookupQuery, [
            allocation.invoice_no,
            payment.customer_id
          ])

          let invoiceId = null
          if (invoiceLookupResult.rows && invoiceLookupResult.rows.length > 0) {
            invoiceId = invoiceLookupResult.rows[0].invoice_id
            console.log('[AR Payments] [delete] Found invoice ID:', invoiceId)
          } else {
            console.warn('[AR Payments] [delete] Invoice not found:', allocation.invoice_no)
            continue
          }

          const allocationAmount = parseFloat(allocation.allocated_amount || 0) || 0
          const revertQuery = `
            WITH inv AS (
              SELECT $1::uuid AS invoice_id
            ),
            ret AS (
              SELECT
                COALESCE(SUM(
                  CASE
                    WHEN sr.balance_amount IS NULL THEN COALESCE(sr.total_amount, 0)::numeric
                    WHEN COALESCE(sr.balance_amount, 0)::numeric = 0::numeric
                      AND COALESCE(sr.allocated_amount, 0)::numeric = COALESCE(sr.total_amount, 0)::numeric
                      THEN COALESCE(sr.total_amount, 0)::numeric
                    WHEN COALESCE(sr.balance_amount, 0)::numeric > 0::numeric THEN COALESCE(sr.balance_amount, 0)::numeric
                    ELSE 0::numeric
                  END
                ), 0::numeric) AS return_to_revert
              FROM sales_returns sr
              INNER JOIN inv ON sr.sales_invoice_id = inv.invoice_id
              WHERE sr.status IN ('Posted', 'Cleared')
            ),
            upd_sr AS (
              UPDATE sales_returns sr
              SET
                allocated_amount = GREATEST(
                  0::numeric,
                  COALESCE(sr.allocated_amount, 0)::numeric - (SELECT return_to_revert FROM ret)
                ),
                balance_amount = CASE
                  WHEN GREATEST(0::numeric, COALESCE(sr.allocated_amount, 0)::numeric - (SELECT return_to_revert FROM ret)) = 0::numeric
                    THEN NULL
                  ELSE COALESCE(sr.balance_amount, 0)::numeric + (SELECT return_to_revert FROM ret)
                END
              FROM inv
              WHERE sr.sales_invoice_id = inv.invoice_id
                AND sr.status IN ('Posted', 'Cleared')
              RETURNING 1
            )
            UPDATE customer_ledger cl
            SET
              hold_amount = GREATEST(
                0::numeric,
                COALESCE(cl.hold_amount, 0)::numeric - $2::numeric - (SELECT return_to_revert FROM ret)
              ),
              balance_amount = GREATEST(
                0::numeric,
                COALESCE(cl.amount, 0)::numeric
                  - COALESCE(cl.paid_amount, 0)::numeric
                  - GREATEST(
                      0::numeric,
                      COALESCE(cl.hold_amount, 0)::numeric - $2::numeric - (SELECT return_to_revert FROM ret)
                    )
              )
            WHERE cl.document_id = (SELECT invoice_id FROM inv)
              AND cl.customer_id = $3::uuid
              AND LOWER(TRIM(cl.document_type)) IN ('sales invoice')
            RETURNING cl.id, (SELECT return_to_revert FROM ret) AS return_reverted
          `

          const r = await client.query(revertQuery, [invoiceId, allocationAmount, payment.customer_id])
          const returnReverted = parseFloat(r.rows?.[0]?.return_reverted || 0) || 0
          console.log('[AR Payments] [delete] ✅ Reverted ledger/returns:', {
            invoice_no: allocation.invoice_no,
            reverted_hold_payment: allocationAmount,
            reverted_hold_return: returnReverted,
          })
        } catch (ledgerErr: any) {
          console.error('[AR Payments] [delete] Error reverting ledger:', ledgerErr.message)
        }
      }
    }

    const deleteItemsQuery = `DELETE FROM customer_payment_items WHERE customer_receipt_id = $1::uuid`
    await client.query(deleteItemsQuery, [id])
    console.log('[AR Payments] [delete] ✅ Deleted allocation items')

    const deleteQuery = `DELETE FROM customer_payment WHERE id = $1::uuid`
    await client.query(deleteQuery, [id])
    console.log('[AR Payments] [delete] ✅ Deleted payment record')

    await client.query('COMMIT')

    res.status(200).json({
      success: true,
      data: null,
      message: 'Payment and allocations deleted successfully. Customer ledger reverted.'
    })
  } catch (error: any) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackErr: any) {
      console.warn('[AR Payments] [delete] Rollback warning:', rollbackErr.message)
    }

    console.error('[AR Payments] [delete] ERROR:', error.message)
    res.status(Number.isInteger(error?.status) ? error.status : 500).json({ success: false, message: error.message || 'Failed to delete payment' })
  } finally {
    client.release()
  }
}


//Added helper function

 async function  generateJournalEntryDocumentNumber(
  client: any,
  orgId: string,
  businessUnitId: string | null,
  branchId: string | null,
  fiscalYearId: string | null
): Promise<string> {

  const seqRes = await client.query(
    `
    SELECT *
    FROM sp_get_numberings(
      $1::uuid,
      $2::uuid,
      $3::uuid,
      $4::uuid
    )
    `,
    [
      orgId,
      businessUnitId,
      branchId,
      fiscalYearId
    ]
  )

  const jeRow = seqRes.rows.find(
    (r: any) => Number(r.menu_id) === 1103
  )

  if (!jeRow) {
    throw new Error('Journal Entry numbering not configured')
  }

  const prefix = (jeRow.prefix || 'JE').trim()
  const seedValue = String(jeRow.seed_value || '00001').trim()

  const voucherNo = `${prefix}-${seedValue}`

  const nextSeed = String(
    Number(seedValue) + Number(jeRow.increment_value || 1)
  ).padStart(seedValue.length, '0')

  await client.query(
    `
    CALL sp_save_numbering(
      $1::uuid,
      $2::integer,
      $3::text,
      $4::text,
      $5::integer,
      $6::boolean,
      $7::uuid,
      $8::bigint,
      $9::uuid,
      $10::uuid
    )
    `,
    [
      orgId,
      jeRow.documentid,
      prefix,
      nextSeed,
      jeRow.increment_value,
      jeRow.branch_wise,
      businessUnitId,
      jeRow.menu_id,
      jeRow.branch_wise ? branchId : null,
      fiscalYearId
    ]
  )

  return voucherNo
}
/**
 * postPayment - POST /api/ar/payments/:id/post
 * Purpose: Post/finalize a customer payment and create journal entries
 */
export async function postPayment(req: express.Request, res: express.Response): Promise<void> {

  const client = await database.getClient() // ✅
  try {

    
    const id = (req.params as any).id
    const userId = (req.headers as any)['x-user-id']
    const orgId = (req.query as any).org_id || (req.body as any).org_id
    
    console.log(`[AR Payments] [post] Posting payment ID: ${id} by user: ${userId}`)

    if (!userId) {
      console.warn('[AR Payments] [post] Missing user ID in headers')
      res.status(400).json({ success: false, message: 'Missing user ID' })
      return
    }
    if (!orgId) {
      res.status(400).json({ success: false, message: 'Missing organization ID' })
      return
    }

    await client.query('BEGIN')

    // Step 1: Fetch the payment with allocations (TO_CHAR avoids node-pg DATE timezone shift)
    const paymentQuery = `
      SELECT cp.*, TO_CHAR(cp.receipt_date, 'YYYY-MM-DD') AS receipt_date_str
      FROM customer_payment cp
      WHERE cp.id = $1
        AND cp.org_id = $2::uuid
      FOR UPDATE
    `
    const paymentResult = await client.query(paymentQuery, [id, orgId])

    // if (!paymentResult.rows || paymentResult.rows.length === 0) {
    //   console.warn(`[AR Payments] [post] Payment not found: ${id}`)
    //   res.status(404).json({ success: false, message: 'Payment not found' })
    //   return
    // }
    if (!paymentResult.rows || paymentResult.rows.length === 0) {
      throw Object.assign(new Error('Payment not found'), { status: 404 })
    }

    const payment = paymentResult.rows[0]
    console.log('[AR Payments] [post] Payment details:', payment)

    if (payment.status !== 'Submitted') {
      throw Object.assign(new Error(`Receipt cannot be posted from status: ${payment.status || 'Unknown'}`), { status: 409 })
    }

    const existingJournalResult = await client.query(
      `SELECT 1 FROM journal_entries WHERE transaction_id = $1 LIMIT 1`,
      [payment.id]
    )
    if (existingJournalResult.rows?.length) {
      throw Object.assign(new Error('A journal entry already exists for this receipt'), { status: 409 })
    }

    const fiscalYearId = payment.fiscal_year_id || null

    const journalVoucherNo =
  await generateJournalEntryDocumentNumber(
    client,
    payment.org_id,
    payment.business_unit_id,
    payment.branch_id,
    fiscalYearId
  )

console.log(
  '[AR Payments] Generated JE Voucher:',
  journalVoucherNo
)

    // Step 2: Fetch allocations for this payment
    const allocationsQuery = `
      SELECT * FROM customer_payment_items 
      WHERE customer_receipt_id = $1
    `
    const allocationsResult = await client.query(allocationsQuery, [id])
    const allocations = allocationsResult.rows || []
    console.log('[AR Payments] [post] Found', allocations.length, 'allocations')

    const allocationTargets: Array<{ allocation: any; ledgerId: string }> = []
    for (const allocation of allocations) {
      const invoiceNo = String(allocation.invoice_no || '').trim()
      const allocatedAmount = Number(allocation.allocated_amount)
      if (!invoiceNo || !Number.isFinite(allocatedAmount) || allocatedAmount <= 0) {
        throw Object.assign(new Error('Receipt contains an invalid invoice allocation'), { status: 422 })
      }

      const invoiceResult = await client.query(
        `SELECT si.id::text AS invoice_id
         FROM sales_invoices si
         INNER JOIN public.business_units bu ON bu.id = si.business_unit_id
         WHERE si.invoice_no = $1
           AND si.customer_id = $2::uuid
           AND si.status = 'Posted'
           AND bu.org_id = $3::uuid
           AND ($4::uuid IS NULL OR si.business_unit_id = $4::uuid)
           AND ($5::uuid IS NULL OR si.branch_id = $5::uuid)
         FOR UPDATE OF si`,
        [invoiceNo, payment.customer_id, payment.org_id, payment.business_unit_id, payment.branch_id]
      )
      if (invoiceResult.rows?.length !== 1) {
        throw Object.assign(new Error(`Invoice ${invoiceNo} is missing, ambiguous, or outside the receipt scope`), { status: 422 })
      }

      const invoiceId = String(invoiceResult.rows[0].invoice_id)
      const ledgerResult = await client.query(
        `SELECT cl.id::text AS ledger_id
         FROM customer_ledger cl
         WHERE cl.customer_id = $1::uuid
           AND LOWER(TRIM(cl.document_type)) = 'sales invoice'
           AND cl.document_id = $2::uuid
         FOR UPDATE`,
        [payment.customer_id, invoiceId]
      )
      if (ledgerResult.rows?.length !== 1) {
        throw Object.assign(new Error(`Customer ledger record for invoice ${invoiceNo} is missing or ambiguous`), { status: 422 })
      }

      allocationTargets.push({
        allocation,
        ledgerId: String(ledgerResult.rows[0].ledger_id),
      })
    }

    // Step 3: Create journal entry
    const journalEntryId = uuidv4()
    const journalEntryQuery = `
      INSERT INTO journal_entries (
        id, voucher_no, transaction_date, description, org_id, 
        reference_no, entry_type, status, created_by, business_unit_id, branch_id,
        posted_by, posted_at, voucher_type_id, fiscal_year_id, transaction_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING id
    `
    
    const transactionDate = toTransactionDate(payment.receipt_date_str ?? payment.receipt_date)
    console.log('[AR Payments] [post] Journal transaction_date from receipt_date:', transactionDate, {
      receipt_date_str: payment.receipt_date_str,
      receipt_date_raw: payment.receipt_date,
    })

    const journalEntryParams = [
      journalEntryId,
      // payment.receipt_no,  // voucher_no = reference_no
      journalVoucherNo,
      transactionDate,  // use receipt voucher date, not posting date
      payment.notes || `Customer Payment - ${payment.receipt_no}`,  // description from notes column
      payment.org_id,
      payment.receipt_no,  // reference_no
      'Receipt Voucher',  // entry_type
      'Posted',  // status
      userId,
      payment.business_unit_id,
      payment.branch_id,
      userId,  // posted_by
      new Date(),  // posted_at
      8,  // voucher_type_id
      fiscalYearId,
      payment.id
    ]

    const journalEntryResult = await client.query(journalEntryQuery, journalEntryParams)
    if (journalEntryResult.rows?.length !== 1) {
      throw new Error('Failed to create journal entry header')
    }
    console.log('[AR Payments] [post] Journal entry created:', journalEntryId, 'with voucher_no:', payment.receipt_no)

    // Step 4: Create journal entry lines
    // Line 1: Bank/Cash Account (Credit - reduce bank)
    try {
      const bankLineQuery = `
        INSERT INTO journal_entry_lines (
          id, journal_id, account_id, cost_center_id, supplier_id, 
          debit, credit, memo
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `
      
      const bankLineId = uuidv4()
      const bankLineResult = await client.query(bankLineQuery, [
        bankLineId,
        journalEntryId,
        payment.account_id,
        null,  // cost_center_id
        null,  // supplier_id
        payment.amount,  // debit (bank receives payment)
        0,     // credit
        `Payment from ${payment.receipt_no}`
      ])
      if (bankLineResult.rowCount !== 1) throw new Error('Failed to create bank journal line')
      console.log('[AR Payments] [post] ✅ Bank account journal line created (DEBIT)')
    } catch (bankErr: any) {
      console.warn('[AR Payments] [post] Warning: Failed to create bank journal line:', bankErr.message)
      throw bankErr
    }

    // Line 2: Customer Account (Debit - receive payment from customer)
    try {
      console.log('[AR Payments] [post] Fetching GL account for customer:', payment.customer_id)
      
      // Get customer's GL account from customer master and validate it exists in chart_of_accounts
      const customerQuery = `
        SELECT c.id, c.gl_account_id, c.name, coa.id as coa_id, coa.account_type
        FROM customers c
        LEFT JOIN chart_of_accounts coa ON c.gl_account_id::uuid = coa.id AND coa.is_active = true
        WHERE c.id = $1::uuid
      `
      const customerResult = await client.query(customerQuery, [payment.customer_id])
      
      if (!customerResult.rows || customerResult.rows.length === 0) {
        console.error('[AR Payments] [post] ERROR: Customer not found:', payment.customer_id)
      } else {
        const customer = customerResult.rows[0]
        console.log('[AR Payments] [post] Customer found:', customer.name, 'GL Account ID:', customer.gl_account_id)
        
        if (customer.gl_account_id && customer.coa_id) {
          const customerLineQuery = `
            INSERT INTO journal_entry_lines (
              id, journal_id, account_id, cost_center_id, supplier_id, customer_id,
              debit, credit, memo
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `
          
          const customerLineId = uuidv4()
          const customerLineResult = await client.query(customerLineQuery, [
            customerLineId,
            journalEntryId,
            customer.gl_account_id,
            null,  // cost_center_id
            null,  // supplier_id
            payment.customer_id,  // customer_id
            0,     // debit
            payment.amount,  // credit (customer AR account decreases)
            `Receipt from customer - ${payment.receipt_no}`
          ])
          if (customerLineResult.rowCount !== 1) throw new Error('Failed to create customer journal line')
          console.log('[AR Payments] [post] ✅ Customer account journal line created with GL Account:', customer.gl_account_id, 'Account Type:', customer.account_type, '(CREDIT)')
        } else if (customer.gl_account_id && !customer.coa_id) {
          console.warn('[AR Payments] [post] ⚠️ WARNING: Customer GL account ID exists but account is not active or not found in Chart of Accounts')
          console.warn('[AR Payments] [post] ⚠️ Customer:', customer.name, 'GL Account ID:', customer.gl_account_id)
          console.warn('[AR Payments] [post] ⚠️ Skipping customer journal line - please verify GL account is active in Chart of Accounts')
        } else {
          console.warn('[AR Payments] [post] ⚠️ WARNING: Customer GL account is NULL for customer:', customer.name, '(ID:', payment.customer_id, ')')
          console.warn('[AR Payments] [post] ⚠️ Please configure GL account for this customer in Customer Master')
        }
      }
    } catch (customerErr: any) {
      console.error('[AR Payments] [post] ❌ ERROR: Failed to create customer journal line:', customerErr.message)
      console.error('[AR Payments] [post] Stack:', customerErr.stack)
      throw customerErr
    }

    // Step 4.5: Update customer_ledger - transfer only this receipt's reserved allocation from hold_amount to paid_amount.
    try {
      console.log('[AR Payments] [post] Updating customer_ledger for', allocations.length, 'allocations')

      for (const { allocation, ledgerId } of allocationTargets) {
        const receiptAllocationAmount = Number(allocation.allocated_amount) || 0
        console.log('[AR Payments] [post] Processing allocation - Invoice No:', allocation.invoice_no, 'Receipt allocation amount:', receiptAllocationAmount)

        const ledgerResult = await client.query(
          `SELECT * FROM customer_ledger WHERE id = $1::uuid FOR UPDATE`,
          [ledgerId]
        )
        if (ledgerResult.rows?.length !== 1) {
          throw new Error(`Customer ledger record for invoice ${allocation.invoice_no} is no longer available`)
        }

        const ledger = ledgerResult.rows[0]
        const currentHoldAmount = parseFloat(ledger.hold_amount || 0) || 0
        const currentPaidAmount = parseFloat(ledger.paid_amount || 0) || 0
        const invoiceAmount = parseFloat(ledger.amount || 0) || 0

        if (receiptAllocationAmount > currentHoldAmount) {
          throw Object.assign(new Error(`Receipt allocation exceeds current hold for invoice ${allocation.invoice_no}. Hold=${currentHoldAmount}, allocation=${receiptAllocationAmount}`), { status: 409 })
        }

        const newHoldAmount = currentHoldAmount - receiptAllocationAmount
        const newPaidAmount = currentPaidAmount + receiptAllocationAmount
        const newBalanceAmount = Math.max(0, invoiceAmount - newPaidAmount - newHoldAmount)

        if (receiptAllocationAmount > 0) {
          const updateLedgerQuery = `
            UPDATE customer_ledger
            SET
              hold_amount = $1,
              paid_amount = $2,
              balance_amount = $3
            WHERE id = $4::uuid
          `
          const ledgerUpdateResult = await client.query(updateLedgerQuery, [
            newHoldAmount,
            newPaidAmount,
            newBalanceAmount,
            ledgerId
          ])
          if (ledgerUpdateResult.rowCount !== 1) {
            throw new Error(`Failed to update customer ledger for invoice ${allocation.invoice_no}`)
          }
          console.log('[AR Payments] [post] ✅ Updated customer_ledger:', {
            invoice: allocation.invoice_no,
            receipt_allocation_amount: receiptAllocationAmount,
            old_hold_amount: currentHoldAmount,
            new_hold_amount: newHoldAmount,
            new_paid_amount: newPaidAmount,
            new_balance_amount: newBalanceAmount
          })
        } else {
          console.warn('[AR Payments] [post] ⚠️ Receipt allocation amount is 0, skipping update for:', allocation.invoice_no)
        }
      }
    } catch (ledgerErr: any) {
      console.error('[AR Payments] [post] ❌ ERROR: Failed to update customer_ledger:', ledgerErr.message)
      console.error('[AR Payments] [post] Stack:', ledgerErr.stack)
      throw ledgerErr
    }

    // Step 5: Update payment status to Posted with posted_by and posted_at
    const updateQuery = `
      UPDATE customer_payment
      SET 
        status = 'Posted', 
        posted_by = $1,
        posted_at = NOW(),
        updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `

    const updateResult = await client.query(updateQuery, [userId, id])

    // if (!updateResult.rows || updateResult.rows.length === 0) {
    //   console.warn(`[AR Payments] [post] Failed to update payment status`)
    //   res.status(500).json({ success: false, message: 'Failed to update payment status' })
    //   return
    // }
    if (!updateResult.rows || updateResult.rows.length === 0) {
  throw new Error('Failed to update payment status')
}

    console.log('[AR Payments] [post] Payment posted successfully with journal entries')
    
    await client.query('COMMIT')

    res.status(200).json({
      success: true,
      data: updateResult.rows[0],
      message: 'Payment posted successfully with journal entries created'
    })


  } catch (error: any) {

    try {
      await client.query('ROLLBACK')
    } catch (rollbackErr: any) {
      console.error('[AR Payments] [post] ROLLBACK failed:', rollbackErr.message)
    }

    console.error('[AR Payments] [post] ERROR:', error.message)
    const statusCode = Number.isInteger(error?.status) ? error.status : 500
    res.status(statusCode).json({ success: false, message: error.message || 'Failed to post payment' })
  }
  finally{
  client.release()
  }
}
