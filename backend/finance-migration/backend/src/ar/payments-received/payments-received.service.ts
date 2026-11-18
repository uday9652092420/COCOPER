/**
 * File: backend/src/ar/payments-received/payments-received.service.ts
 * Purpose: Database-backed service providing CRUD operations for Payments Received using direct queries.
 *
 * Notes:
 * - Uses PostgreSQL direct queries to save and retrieve payment data
 * - Inserts into customer_payment and customer_payment_items tables
 * - Updates customer_ledger for allocated amounts
 */

import { Injectable } from '@nestjs/common'
import { DatabaseService } from '../../database/database.service'
import { CreatePaymentReceivedDto } from './dto/create-payment-received.dto'
import { UpdatePaymentReceivedDto } from './dto/update-payment-received.dto'
import { v4 as uuidv4 } from 'uuid'
import { generateDocumentNumberByMenuId } from '../../common/document-number.service.js'

/**
 * PaymentReceivedEntity
 * Purpose: Internal representation of a stored payment record.
 */
export interface PaymentReceivedEntity {
  id: string
  paymentNo?: string
  date?: string
  customerId?: string
  customerName: string
  invoiceId?: string
  method?: string
  reference?: string
  currency?: string
  amount?: number
  allocations?: any[]
  notes?: string
  status?: string
  createdAt: string
  updatedAt: string
}

/**
 * PaymentsReceivedService
 * Purpose: Provide CRUD operations using PostgreSQL direct queries.
 */
@Injectable()
export class PaymentsReceivedService {
  constructor(private readonly database: DatabaseService) {}

  /**
   * findAll
   * Purpose: Get list of payments from database
   */
  async findAll(q?: { search?: string }): Promise<PaymentReceivedEntity[]> {
    try {
      console.log('[PaymentsReceivedService] [findAll] Loading all payments from database...')
      
      let query = `
        SELECT 
          id, receipt_no, receipt_date, customer_id, customer_name,
          payment_mode, amount, currency, account_id, account_name,
          reference_no, customer_trn, customer_contact_no, notes,
          status, created_by, org_id, created_at, updated_at,
          cheque_date, is_advance_payment, advance_amount
        FROM customer_payment
        WHERE deleted_at IS NULL
        ORDER BY created_at DESC
      `
      
      const result = await this.database.query(query)
      console.log('[PaymentsReceivedService] [findAll] Found', result.rows.length, 'payments')
      
      // Map database records to PaymentReceivedEntity format
      return (result.rows || []).map((p: any) => ({
        id: p.id,
        paymentNo: p.receipt_no,
        date: p.receipt_date,
        customerId: p.customer_id,
        customerName: p.customer_name,
        invoiceId: p.invoiceId,
        method: p.payment_mode,
        reference: p.reference_no,
        currency: p.currency,
        amount: Number(p.amount),
        allocations: [],
        notes: p.notes,
        status: p.status,
        createdAt: p.created_at,
        updatedAt: p.updated_at
      }))
    } catch (error: any) {
      console.error('[PaymentsReceivedService] [findAll] ERROR:', error.message)
      throw error
    }
  }

  /**
   * findOne
   * Purpose: Get single payment by id from database.
   */
  async findOne(id: string): Promise<PaymentReceivedEntity | null> {
    try {
      console.log('[PaymentsReceivedService] [findOne] Loading payment ID:', id)
      
      const query = `
        SELECT 
          id, receipt_no, receipt_date, customer_id, customer_name,
          payment_mode, amount, currency, account_id, account_name,
          reference_no, customer_trn, customer_contact_no, notes,
          status, created_by, org_id, created_at, updated_at,
          cheque_date, is_advance_payment, advance_amount
        FROM customer_payment
        WHERE id = $1 AND deleted_at IS NULL
      `
      
      const result = await this.database.query(query, [id])
      
      if (!result.rows || result.rows.length === 0) {
        console.log('[PaymentsReceivedService] [findOne] Payment not found')
        return null
      }
      
      const p = result.rows[0]
      return {
        id: p.id,
        paymentNo: p.receipt_no,
        date: p.receipt_date,
        customerId: p.customer_id,
        customerName: p.customer_name,
        method: p.payment_mode,
        reference: p.reference_no,
        currency: p.currency,
        amount: Number(p.amount),
        allocations: [],
        notes: p.notes,
        status: p.status,
        createdAt: p.created_at,
        updatedAt: p.updated_at
      }
    } catch (error: any) {
      console.error('[PaymentsReceivedService] [findOne] ERROR:', error.message)
      throw error
    }
  }

  /**
   * create
   * Purpose: Create a new payment received (Receipt Voucher) record with transactional document numbering.
   * ✅ PATTERN: Matches sales-orders.service.ts for atomic numbering + payment creation
   */
  async create(payload: any): Promise<PaymentReceivedEntity> {
    const paymentId = uuidv4()
    const now = new Date().toISOString()
    
    try {
      console.log('[PaymentsReceivedService] [create] ========== CREATE PAYMENT START ==========')
      console.log('[PaymentsReceivedService] [create] Receipt No:', payload.receipt_no)
      console.log('[PaymentsReceivedService] [create] Customer ID:', payload.customer_id)
      console.log('[PaymentsReceivedService] [create] Amount:', payload.amount)
      console.log('[PaymentsReceivedService] [create] Allocations:', payload.allocations?.length || 0)
      console.log('[PaymentsReceivedService] [create] Database service available:', !!this.database)
      
      // ============================================================================
      // STEP 1: Resolve fiscal year (use provided or fall back to active)
      // ============================================================================
      let fiscalYearId = payload.fiscalYearId ?? payload.fiscal_year_id ?? null
      if (!fiscalYearId) {
        try {
          const fyRes = await this.database.query<{ id: string }>(
            `SELECT id FROM fiscal_years WHERE is_closed = false ORDER BY start_date LIMIT 1`
          )
          fiscalYearId = fyRes.rows?.[0]?.id ?? null
          console.log('[PaymentsReceivedService] [create] Resolved fiscalYearId to', fiscalYearId)
        } catch (fyErr: any) {
          console.warn('[PaymentsReceivedService] [create] Could not resolve active fiscal year:', fyErr?.message)
          fiscalYearId = null
        }
      }
      
      // ============================================================================
      // STEP 2: Use transactional client for atomic numbering + insert
      // ============================================================================
      const client = await this.database.getClient()
      let receiptNo = payload.receipt_no
      let paymentRecord: any = null
      
      try {
        await client.query('BEGIN')
        
        // Reserve/persist receipt number via numberings table if not provided
        if (!receiptNo || String(receiptNo).trim() === '') {
          const orgId = payload.org_id || null
          const businessUnitId = payload.business_unit_id || null
          const branchId = payload.branch_id || null
          
          console.log('[PaymentsReceivedService] [create] Reserving sequence via numberings for menu_id=902 (Receipt Voucher)')
          const reserved = await generateDocumentNumberByMenuId(client, orgId, businessUnitId, branchId, fiscalYearId, 902)
          receiptNo = reserved
          console.log('[PaymentsReceivedService] [create] Reserved receipt number:', receiptNo)
        }
        
        // Insert into customer_payment (using transactional client)
        const insertPaymentQuery = `
          INSERT INTO customer_payment (
            id, receipt_no, receipt_date, customer_id,
            business_unit_id, branch_id, payment_mode, amount, currency,
            account_id, account_name, reference_no, customer_trn,
            customer_contact_no, notes, status, created_by, org_id,
            cheque_date, is_advance_payment, advance_amount, fiscal_year_id, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9,
            $10, $11, $12, $13, $14, $15, $16, $17, $18,
            $19, $20, $21, $22, $23, $24
          )
          RETURNING *
        `
        
        console.log('[PaymentsReceivedService] [create] Executing INSERT via transactional client with receipt_no:', receiptNo)
        const paymentResult = await client.query(insertPaymentQuery, [
          paymentId,
          receiptNo,  // ✅ Use reserved/prepared receipt_no
          payload.receipt_date,
          payload.customer_id,
          payload.business_unit_id,
          payload.branch_id,
          payload.payment_mode,
          payload.amount,
          payload.currency || 'AED',
          payload.account_id,
          payload.account_name,
          payload.reference_no,
          payload.customer_trn,
          payload.customer_contact_no,
          payload.notes,
          payload.status || 'Draft',
          payload.created_by || 'system',
          payload.org_id,
          payload.cheque_date || null,
          payload.is_advance_payment || false,
          payload.advance_amount || 0,
          fiscalYearId,  // ✅ Use resolved fiscal_year_id
          now,
          now
        ])
        
        if (!paymentResult.rows || paymentResult.rows.length === 0) {
          throw new Error('Failed to create payment record')
        }
        
        paymentRecord = paymentResult.rows[0]
        console.log('[PaymentsReceivedService] [create] ✅ Payment header created with ID:', paymentId)
        console.log('[PaymentsReceivedService] [create] Receipt number:', paymentRecord.receipt_no)
        
        // ============================================================================
        // STEP 3: Insert allocations using transactional client
        // ============================================================================
        if (payload.allocations && Array.isArray(payload.allocations) && payload.allocations.length > 0) {
          // Filter allocations: require invoice_no and allocated_amount > 0
          const validAllocations = (payload.allocations || []).filter((a: any) => {
            const hasInvoice = a?.invoice_no && String(a.invoice_no).trim()
            const allocated = Number(a?.allocated_amount || 0)
            return !!hasInvoice && allocated > 0
          })

          console.log('[PaymentsReceivedService] [create] Received', payload.allocations.length, 'allocations,', validAllocations.length, 'valid to insert')

          if (validAllocations.length > 0) {
            for (const alloc of validAllocations) {
              const itemId = uuidv4()
              console.log('[PaymentsReceivedService] [create] Inserting allocation:', JSON.stringify(alloc))

              const insertItemQuery = `
                INSERT INTO customer_payment_items (
                  id, customer_receipt_id, invoice_no,
                  invoice_date, due_amount, allocated_amount, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
              `

              const dueAmount = alloc.balance_amount ?? alloc.balance ?? 0
              const allocatedAmount = Number(alloc.allocated_amount || 0)

              await client.query(insertItemQuery, [
                itemId,
                paymentId,
                alloc.invoice_no,
                alloc.invoice_date || null,
                dueAmount,
                allocatedAmount,
                now,
                now
              ])

              console.log('[PaymentsReceivedService] [create] ✅ Allocation item inserted with ID:', itemId)
            }
            console.log('[PaymentsReceivedService] [create] ✅ All valid allocations inserted')
          } else {
            console.log('[PaymentsReceivedService] [create] No valid allocations to insert')
          }
        }
        
        console.log('[PaymentsReceivedService] [create] ========== COMMITTING TRANSACTION ==========')
        await client.query('COMMIT')
      } catch (txErr: any) {
        try {
          await client.query('ROLLBACK')
        } catch (rbErr: any) {
          console.error('[PaymentsReceivedService] [create] Rollback failed:', rbErr.message)
        }
        throw txErr
      } finally {
        try {
          client.release()
        } catch (relErr: any) {
          console.warn('[PaymentsReceivedService] [create] ⚠️ Warning: client.release() failed:', relErr?.message || relErr)
        }
      }
      
      console.log('[PaymentsReceivedService] [create] ========== CREATE PAYMENT SUCCESS ==========')
      console.log('[PaymentsReceivedService] [create] Returning payment record with ID:', paymentRecord.id)
      
      return {
        id: paymentRecord.id,
        paymentNo: paymentRecord.receipt_no,
        date: paymentRecord.receipt_date,
        customerId: paymentRecord.customer_id,
        customerName: paymentRecord.customer_name,
        method: paymentRecord.payment_mode,
        reference: paymentRecord.reference_no,
        currency: paymentRecord.currency,
        amount: Number(paymentRecord.amount),
        allocations: [],
        notes: paymentRecord.notes,
        status: paymentRecord.status,
        createdAt: paymentRecord.created_at,
        updatedAt: paymentRecord.updated_at
      }
    } catch (error: any) {
      console.error('[PaymentsReceivedService] [create] ========== CREATE PAYMENT FAILED ==========')
      console.error('[PaymentsReceivedService] [create] Error Type:', error.constructor.name)
      console.error('[PaymentsReceivedService] [create] Error Code:', error.code)
      console.error('[PaymentsReceivedService] [create] Error Message:', error.message)
      console.error('[PaymentsReceivedService] [create] Error Detail:', error.detail)
      console.error('[PaymentsReceivedService] [create] Error Stack:', error.stack)
      console.error('[PaymentsReceivedService] [create] Full Error Object:', JSON.stringify(error, null, 2))
      throw error
    }
  }

  /**
   * update
   * Purpose: Update an existing payment record.
   */
  async update(id: string, payload: UpdatePaymentReceivedDto): Promise<PaymentReceivedEntity | null> {
    try {
      console.log('[PaymentsReceivedService] [update] Updating payment ID:', id)
      
      const now = new Date().toISOString()
      const updateQuery = `
        UPDATE customer_payment
        SET 
          receipt_date = COALESCE($1, receipt_date),
          payment_mode = COALESCE($2, payment_mode),
          amount = COALESCE($3, amount),
          currency = COALESCE($4, currency),
          reference_no = COALESCE($5, reference_no),
          notes = COALESCE($6, notes),
          status = COALESCE($7, status),
          fiscal_year_id = COALESCE($8, fiscal_year_id),
          updated_at = $9
        WHERE id = $10 AND deleted_at IS NULL
        RETURNING *
      `
      
      const result = await this.database.query(updateQuery, [
        (payload as any).date,
        (payload as any).method,
        (payload as any).amount,
        (payload as any).currency,
        (payload as any).reference,
        (payload as any).notes,
        (payload as any).status,
        (payload as any).fiscal_year_id || null,
        now,
        id
      ])
      
      if (!result.rows || result.rows.length === 0) {
        console.log('[PaymentsReceivedService] [update] Payment not found')
        return null
      }
      
      const p = result.rows[0]
      console.log('[PaymentsReceivedService] [update] Payment updated successfully')
      
      return {
        id: p.id,
        paymentNo: p.receipt_no,
        date: p.receipt_date,
        customerId: p.customer_id,
        customerName: p.customer_name,
        method: p.payment_mode,
        reference: p.reference_no,
        currency: p.currency,
        amount: Number(p.amount),
        allocations: [],
        notes: p.notes,
        status: p.status,
        createdAt: p.created_at,
        updatedAt: p.updated_at
      }
    } catch (error: any) {
      console.error('[PaymentsReceivedService] [update] ERROR:', error.message)
      throw error
    }
  }

  /**
   * remove
   * Purpose: Delete a payment by id (soft delete).
   */
  async remove(id: string): Promise<boolean> {
    try {
      console.log('[PaymentsReceivedService] [remove] Deleting payment ID:', id)
      
      const now = new Date().toISOString()
      const deleteQuery = `
        UPDATE customer_payment
        SET deleted_at = $1, updated_at = $2
        WHERE id = $3 AND deleted_at IS NULL
      `
      
      const result = await this.database.query(deleteQuery, [now, now, id])
      
      const deleted = (result as any).rowCount > 0
      console.log('[PaymentsReceivedService] [remove] Payment', deleted ? 'deleted' : 'not found')
      
      return deleted
    } catch (error: any) {
      console.error('[PaymentsReceivedService] [remove] ERROR:', error.message)
      throw error
    }
  }
}