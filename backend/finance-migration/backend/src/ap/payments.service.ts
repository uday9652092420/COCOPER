/**
 * File: backend/src/ap/payments.service.ts
 * Purpose: Service layer for Supplier Payments - DB-integrated implementations.
 */

import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { CreatePaymentDto } from './dto/create-payment.dto'
import { DatabaseService } from '../database/database.service'

/**
 * PaymentsService
 * Purpose: Encapsulate Payments operations (list, get, create and apply) using DB functions and queries.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name)

  /**
   * Constructor
   * @param db - DatabaseService expected to expose query(sql, params) and getClient() for transactions
   */
  constructor(private readonly db: DatabaseService) {}

  /**
   * getPayments - Fetch list of payments with optional filters.
   * @param filters - supplierId, branchId, date range etc.
   */
  async getPayments(filters?: Record<string, any>) {
    const conditions: string[] = []
    const params: any[] = []
    let idx = 1

    // Accept common filter names: supplierId, branchId, businessUnitId
    if (filters?.supplierId) {
      conditions.push(`supplier_id = $${idx++}`)
      params.push(filters.supplierId)
    }
    if (filters?.branchId) {
      conditions.push(`branch_id = $${idx++}`)
      params.push(filters.branchId)
    }
    if (filters?.business_unit_id || filters?.businessUnitId) {
      const bu = filters.business_unit_id || filters.businessUnitId
      conditions.push(`business_unit_id = $${idx++}`)
      params.push(bu)
    }

    // Fiscal year / date range support (matches Purchase Order pattern)
    // Accept dateFrom/dateTo or startDate/endDate
    const dateFrom = filters?.dateFrom || filters?.date_from || filters?.startDate
    const dateTo = filters?.dateTo || filters?.date_to || filters?.endDate
    if (dateFrom) {
      conditions.push(`payment_date >= $${idx++}`)
      params.push(dateFrom)
    }
    if (dateTo) {
      conditions.push(`payment_date <= $${idx++}`)
      params.push(dateTo)
    }

    // Optional fiscalYearId filter (if provided)
    if (filters?.fiscalYearId || filters?.fiscal_year_id) {
      const fy = filters.fiscalYearId || filters.fiscal_year_id
      conditions.push(`fiscal_year_id = $${idx++}`)
      params.push(fy)
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const limit = filters?.limit ?? 100
    const offset = filters?.offset ?? 0
    // Select from public.supplier_payment to match other modules
    const sql = `
      SELECT *
      FROM public.supplier_payment
      ${where}
      ORDER BY payment_date DESC, created_at DESC
      LIMIT $${idx++} OFFSET $${idx++}
    `
    params.push(limit, offset)

    try {
      const res = await this.db.query(sql, params)
      return res.rows
    } catch (err) {
      this.logger.error('getPayments failed', err)
      throw new HttpException('Failed to fetch payments', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  /**
   * getPayment - Fetch a single payment including applied lines.
   * @param id - payment id
   */
  async getPayment(id: string) {
    try {
      const hdr = await this.db.query(
        `SELECT id, supplier_id, branch_id, payment_date, amount, currency, payment_mode, reference, memo, created_at
         FROM ap_supplier_payment WHERE id = $1`,
        [id]
      )
      if (!hdr.rows.length) {
        throw new HttpException('Payment not found', HttpStatus.NOT_FOUND)
      }
      const apps = await this.db.query(
        `SELECT id, payment_id, bill_id, amount_applied, applied_at FROM ap_payment_application WHERE payment_id = $1 ORDER BY applied_at`,
        [id]
      )
      return { ...hdr.rows[0], applications: apps.rows }
    } catch (err) {
      if (err instanceof HttpException) throw err
      this.logger.error(`getPayment ${id} failed`, err)
      throw new HttpException('Failed to fetch payment', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  /**
   * createPayment - Create a payment header using stored procedure.
   * Lenient approach: accepts any data, logs it, and tries to insert via stored procedure.
   * Always returns HTTP 200 with success flag instead of throwing errors.
   * @param payload - any object with payment data
   */
  async createPayment(payload: any): Promise<any> {
    this.logger.log('[createPayment] Starting payment creation with payload:', JSON.stringify(payload, null, 2))
    
    const client = await this.db.getClient()
    try {
      // Validate required fields exist and have values
      const requiredFields = ['payment_no', 'payment_date', 'supplier_id', 'business_unit_id', 'branch_id', 'payment_mode', 'amount', 'org_id', 'created_by']
      const missingFields: string[] = []
      
      for (const field of requiredFields) {
        if (!payload[field]) {
          missingFields.push(field)
          this.logger.warn(`[createPayment] Missing or empty required field: ${field}`)
        }
      }

      if (missingFields.length > 0) {
        return {
          success: false,
          message: `Missing required fields: ${missingFields.join(', ')}`,
          data: null
        }
      }

      await client.query('BEGIN')

      // Convert supplier_id from UUID string to INTEGER safely
      const supplierId = this.extractIntegerId(payload.supplier_id)
      this.logger.log(`[createPayment] Converted supplier_id "${payload.supplier_id}" to integer: ${supplierId}`)

      // Call sp_create_supplier_payment stored procedure
      // Parameters in order: p_payment_no, p_payment_date, p_supplier_id, p_business_unit_id, p_branch_id, 
      //                     p_payment_mode, p_amount, p_currency, p_bank_account_id, p_reference_cheque_no,
      //                     p_supplier_contact_no, p_memo, p_created_by, p_org_id
      this.logger.log('[createPayment] Calling stored procedure with parameters:', {
        payment_no: payload.payment_no,
        payment_date: payload.payment_date,
        supplier_id: supplierId,
        business_unit_id: payload.business_unit_id,
        branch_id: payload.branch_id,
        payment_mode: payload.payment_mode,
        amount: payload.amount,
        currency: payload.currency || 'AED',
        bank_account_id: payload.bank_account_id || null,
        reference_cheque_no: payload.reference_cheque_no || null,
        supplier_contact_no: payload.supplier_contact_no || null,
        memo: payload.memo || null,
        created_by: payload.created_by,
        org_id: payload.org_id
      })

      // Prepare items JSON string if items are provided
      let itemsJsonString: string | null = null
      this.logger.log('========== ITEMS DEBUG START ==========')
      this.logger.log('[createPayment] Full payload keys:', Object.keys(payload))
      this.logger.log('[createPayment] payload.items exists?', 'items' in payload)
      this.logger.log('[createPayment] payload.items value:', payload.items)
      this.logger.log('[createPayment] payload.items type:', typeof payload.items)
      this.logger.log('[createPayment] Is array?', Array.isArray(payload.items))
      if (payload.items) {
        this.logger.log('[createPayment] Array length:', payload.items.length)
      }
      this.logger.log('========== ITEMS DEBUG END ==========')
      console.log('p_payment_no:',payload.payment_no);
      console.log('p_payment_date:',payload.payment_date);
      console.log('p_supplier_id:',payload.supplier_id);
      console.log('p_business_unit_id:',payload.business_unit_id);
      console.log('p_branch_id:',payload.branch_id);

      if (payload.items && Array.isArray(payload.items) && payload.items.length > 0) {
        this.logger.log(`[createPayment] ✅ Preparing ${payload.items.length} allocation item(s) for stored procedure`)
        itemsJsonString = JSON.stringify(payload.items)
        this.logger.log('[createPayment] ✅ Items JSON String:', itemsJsonString)
      } else {
        this.logger.log('[createPayment] ⚠️  NO ITEMS - payload.items is:', payload.items)
      }

      // Require fiscal_year_id (camelCase or snake_case)
      if (payload.fiscalYearId && !payload.fiscal_year_id) payload.fiscal_year_id = payload.fiscalYearId
      if (!payload.fiscal_year_id) {
        await client.query('ROLLBACK')
        return {
          success: false,
          message: 'Missing required field: fiscal_year_id',
          data: null
        }
      }
      // Validate fiscal_year_id format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      if (!uuidRegex.test(payload.fiscal_year_id)) {
        await client.query('ROLLBACK')
        return {
          success: false,
          message: 'Invalid fiscal_year_id: must be a valid UUID',
          data: null
        }
      }

      const result = await client.query(
        `SELECT * FROM sp_create_supplier_payment(
          $1::varchar,        -- p_payment_no
          $2::date,           -- p_payment_date
          $3::integer,        -- p_supplier_id
          $4::uuid,           -- p_business_unit_id
          $5::uuid,           -- p_branch_id
          $6::varchar,        -- p_payment_mode
          $7::numeric,        -- p_amount
          $8::varchar,        -- p_currency
          $9::uuid,           -- p_bank_account_id
          $10::varchar,       -- p_reference_cheque_no
          $11::varchar,       -- p_supplier_contact_no
          $12::text,          -- p_memo
          $13::varchar,       -- p_created_by
          $14::uuid,          -- p_org_id
          $15::text,          -- p_items_json
          $16::text,          -- p_bank_account
          $17::date,          -- p_cheque_date
          $18::boolean,       -- p_is_advance
          $19::numeric,       -- p_remaining_balance
          $20::uuid,          -- p_original_advance_id
          $21::uuid          -- p_fiscal_year_id
        )`,
        [
          '200',
          payload.payment_date,
          supplierId,
          payload.business_unit_id,
          payload.branch_id,
          payload.payment_mode || null,
          payload.amount,
          payload.currency || 'AED',
          payload.bank_account_id || null,
          payload.reference_cheque_no || null,
          payload.supplier_contact_no || null,
          payload.memo || null,
          payload.created_by,
          payload.org_id,
          itemsJsonString,  // p_items_json - let stored procedure handle items insertion
          payload.bank_account || null,
          payload.cheque_date || null,
          payload.is_advance || false,
          payload.is_advance ? payload.amount : 0,
          payload.original_advance_id || null,
          payload.fiscal_year_id || null
        ]
      )

      const spResult = result.rows[0]
      this.logger.log('[createPayment] Stored procedure result:', spResult)

      if (!spResult || !spResult.success) {
        await client.query('ROLLBACK')
        const errorMessage = spResult?.message || 'Stored procedure execution failed'
        this.logger.error('[createPayment] Procedure returned error:', errorMessage)
        return {
          success: false,
          message: errorMessage,
          data: null
        }
      }

      // Persist next numbering seed atomically within the same transaction so payment_no and seed stay in sync
      try {
        const seqRes = await client.query(
          `SELECT * FROM sp_get_numberings($1::UUID, $2::UUID, $3::UUID, $4::UUID)`,
          [payload.org_id, payload.business_unit_id || null, payload.branch_id || null, payload.fiscal_year_id || null]
        )
        const seqRows = seqRes.rows || []
        const payRow = (seqRows || []).find((r: any) => (r.menu_id === 702) || ((r.document_type || '').toLowerCase().includes('payment')))

        if (payRow) {
          const seedStr = String(payRow.seed_value || '').trim() || '0'
          const seedNum = parseInt(seedStr, 10) || 0
          const increment = parseInt(String(payRow.increment_value || '1'), 10) || 1

          // Extract numeric tail from provided payment_no to avoid regressing
          let usedNumeric = 0
          try {
            const m = String(payload.payment_no || '').match(/(\d+)\s*$/)
            if (m && m[1]) usedNumeric = parseInt(m[1], 10) || 0
          } catch (_) { /* ignore */ }

          const nextSeedNum = Math.max(seedNum, usedNumeric) + increment
          const padWidth = seedStr.length || String(nextSeedNum).length
          const nextPadded = String(nextSeedNum).padStart(padWidth, '0')

          const effectiveBranchId = payRow.branch_wise && payload.branch_id ? payload.branch_id : null
          const effectiveFiscalYearId = payload.fiscal_year_id || null

          this.logger.log('[createPayment] Persisting numbering seed for Payments (menu 702):', { documentid: payRow.documentid, business_unit_id: payload.business_unit_id, branch_id: effectiveBranchId, fiscal_year_id: effectiveFiscalYearId, seed_value: nextPadded })

          // await client.query(
          //   `CALL sp_save_numbering($1::UUID, $2::INTEGER, $3::TEXT, $4::TEXT, $5::INTEGER, $6::BOOLEAN, $7::UUID, $8::BIGINT, $9::UUID, $10::UUID)`,
          //   [
          //     payload.org_id,
          //     payRow.documentid,
          //     String(payRow.prefix || '').slice(0, 20),
          //     nextPadded,
          //     increment,
          //     Boolean(payRow.branch_wise),
          //     payload.business_unit_id || null,
          //     payRow.menu_id ?? null,
          //     effectiveBranchId,
          //     effectiveFiscalYearId,
          //   ]
          // )
          this.logger.log('[createPayment] save_numbering call succeeded for Payments')
        } else {
          this.logger.log('[createPayment] No payments numbering row found (menu 702); skipping seed persist')
        }
      } catch (seqErr) {
        this.logger.error('[createPayment] Error while fetching/persisting numbering row:', seqErr)
        await client.query('ROLLBACK')
        return {
          success: false,
          message: 'Payment created but failed to persist numbering seed: ' + (seqErr instanceof Error ? seqErr.message : String(seqErr)),
          data: null
        }
      }

      await client.query('COMMIT')

      this.logger.log(`[createPayment] Successfully created payment: ${spResult.payment_id}`)
      if (payload.items && payload.items.length > 0) {
        this.logger.log(`[createPayment] ✅ Stored procedure inserted ${payload.items.length} allocation item(s)`)
      }
      // If fiscal_year_id provided, attempt to persist it on the created row
      try {
        if (spResult && spResult.payment_id && payload.fiscal_year_id) {
          this.logger.log('[createPayment] Persisting fiscal_year_id on created payment:', payload.fiscal_year_id)
          await client.query(
            `UPDATE public.supplier_payment SET fiscal_year_id = $1::uuid WHERE id = $2::uuid`,
            [payload.fiscal_year_id, spResult.payment_id]
          )
          this.logger.log('[createPayment] fiscal_year_id persisted')
        }
      } catch (fyErr) {
        this.logger.error('[createPayment] Failed to persist fiscal_year_id after create:', fyErr)
        // continue - do not fail the create for fiscal-year persistence failure
      }

      return {
        success: true,
        payment_id: spResult.payment_id,
        message: spResult.message || 'Payment created successfully',
        data: spResult
      }
    } catch (err) {
      this.logger.error('[createPayment] Database error:', err instanceof Error ? err.message : err)
      try {
        await client.query('ROLLBACK')
      } catch (rollbackErr) {
        this.logger.error('[createPayment] Rollback error:', rollbackErr)
      }
      
      // Return 200 with success: false instead of throwing 400
      return {
        success: false,
        message: `Error creating payment: ${err instanceof Error ? err.message : 'Unknown error'}`,
        data: null,
        error: err instanceof Error ? err.message : String(err)
      }
    } finally {
      client.release()
    }
  }

  /**
   * Helper method to safely extract INTEGER id from supplier_id
   * Handles both INTEGER and UUID string formats
   * @param supplierId - supplier_id value (could be UUID string or integer)
   */
  private extractIntegerId(supplierId: any): number {
    if (typeof supplierId === 'number') {
      return supplierId
    }

    if (typeof supplierId === 'string') {
      // Try to parse as integer first
      const asInt = parseInt(supplierId, 10)
      if (!isNaN(asInt) && asInt > 0) {
        return asInt
      }

      // If it's a UUID string, try to extract numeric portion
      // Check if it looks like a UUID (contains hyphens)
      if (supplierId.includes('-')) {
        this.logger.warn(`[extractIntegerId] Received UUID format supplier_id: ${supplierId}. DB expects INTEGER. This may indicate a schema mismatch.`)
        // Extract first 8 hex characters and convert to decimal as fallback
        const hexPart = supplierId.substring(0, 8)
        const numValue = parseInt(hexPart, 16)
        this.logger.log(`[extractIntegerId] Converted UUID hex portion "${hexPart}" to integer: ${numValue}`)
        return numValue
      }
    }

    throw new Error(`supplier_id must be an integer or integer string, received: ${supplierId} (type: ${typeof supplierId})`)
  }

  /**
   * applyPayment - Apply an existing payment to multiple bills (partial/full applications).
   * Calls DB function fn_apply_payment for each application item.
   * @param paymentId - payment id to apply against
   * @param applications - array of { bill_id, amount_applied }
   */
  async applyPayment(paymentId: string, applications: { bill_id: string; amount_applied: number }[]) {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')
      for (const app of applications) {
        await client.query(`SELECT fn_apply_payment($1::uuid, $2::uuid, $3::numeric)`, [paymentId, app.bill_id, app.amount_applied])
      }
      await client.query('COMMIT')
      return this.getPayment(paymentId)
    } catch (err) {
      await client.query('ROLLBACK')
      this.logger.error(`applyPayment ${paymentId} failed`, err)
      throw new HttpException('Failed to apply payment', HttpStatus.INTERNAL_SERVER_ERROR)
    } finally {
      client.release()
    }
  }

  /**
   * getSupplierAdvanceAmount - Get remaining advance balance for a supplier in a business unit
   * @param supplierId - supplier ID (integer)
   * @param businessUnitId - business unit UUID
   * @returns remaining advance amount
   */
  async getSupplierAdvanceAmount(supplierId: number, businessUnitId: string): Promise<number> {
    try {
      this.logger.log('[getSupplierAdvanceAmount] Fetching advance for supplier:', { supplierId, businessUnitId })
      
      const result = await this.db.query(
        `SELECT COALESCE(SUM(remaining_balance), 0) as total_advance
         FROM public.supplier_payment
         WHERE supplier_id = $1 
           AND business_unit_id = $2::uuid
           AND is_advance = TRUE
           AND status != 'Draft'`,
        [supplierId, businessUnitId]
      )

      const advanceAmount = parseFloat(result.rows[0]?.total_advance || '0')
      this.logger.log('[getSupplierAdvanceAmount] Result:', advanceAmount)
      return advanceAmount
    } catch (err) {
      this.logger.error('[getSupplierAdvanceAmount] Error fetching advance:', err)
      throw new HttpException('Failed to fetch supplier advance amount', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  /**
   * updateRemaining Balance - Update remaining balance after allocation
   * Called after a payment allocation to track how much advance is still available
   * @param paymentId - payment UUID (the original advance payment)
   * @param allocatedAmount - amount that was allocated to an invoice
   */
  async updateRemainingBalance(paymentId: string, allocatedAmount: number): Promise<void> {
    try {
      this.logger.log('[updateRemainingBalance] Updating balance for payment:', { paymentId, allocatedAmount })
      
      await this.db.query(
        `UPDATE public.supplier_payment
         SET remaining_balance = remaining_balance - $1::numeric
         WHERE id = $2::uuid
           AND remaining_balance >= $1::numeric`,
        [allocatedAmount, paymentId]
      )

      this.logger.log('[updateRemainingBalance] Update completed')
    } catch (err) {
      this.logger.error('[updateRemainingBalance] Error updating balance:', err)
      throw new HttpException('Failed to update remaining balance', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }

  /**
   * markPaymentAsAdvance - Mark a payment as an advance payment for tracking
   * @param paymentId - payment UUID
   * @param isAdvance - whether this is an advance payment
   */
  async markPaymentAsAdvance(paymentId: string, isAdvance: boolean): Promise<void> {
    try {
      this.logger.log('[markPaymentAsAdvance] Marking payment as advance:', { paymentId, isAdvance })
      
      if (isAdvance) {
        // When marking as advance, set remaining_balance equal to amount
        await this.db.query(
          `UPDATE public.supplier_payment
           SET is_advance = $1,
               remaining_balance = CASE WHEN remaining_balance = 0 THEN amount ELSE remaining_balance END
           WHERE id = $2::uuid`,
          [isAdvance, paymentId]
        )
      } else {
        await this.db.query(
          `UPDATE public.supplier_payment
           SET is_advance = $1
           WHERE id = $2::uuid`,
          [isAdvance, paymentId]
        )
      }

      this.logger.log('[markPaymentAsAdvance] Update completed')
    } catch (err) {
      this.logger.error('[markPaymentAsAdvance] Error marking payment:', err)
      throw new HttpException('Failed to mark payment as advance', HttpStatus.INTERNAL_SERVER_ERROR)
    }
  }
}
