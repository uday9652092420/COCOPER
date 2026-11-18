/**
 * File: backend/src/ap/payments-sp.service.ts
 * Purpose: Service layer for Supplier Payments using stored procedures
 */

import { Injectable } from '@nestjs/common'
import { DatabaseService } from '../database/database.service'

@Injectable()
export class SupplierPaymentsService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Get supplier payments with filtering
   * Parameters may be null - stored procedure handles NULL values safely
   */
  async getPayments(
    orgId: string | null,
    businessUnitId?: string | null,
    branchId?: string | null,
    status?: string | null,
    fiscalYearId?: string | null,
    limit: number = 100,
    offset: number = 0
  ) {
    try {
      // DIAGNOSTIC: Log inputs as received
      console.log('[SupplierPaymentsService] getPayments - Input parameters:', {
        orgId: { value: orgId, isNull: orgId === null, type: typeof orgId },
        businessUnitId: { value: businessUnitId, isNull: businessUnitId === null, type: typeof businessUnitId },
        branchId: { value: branchId, isNull: branchId === null, type: typeof branchId },
        status: { value: status, isNull: status === null, type: typeof status },
        limit,
        offset
      })

      // Simple check: if orgId is null and we're not filtering by anything else, we could return empty
      // But let's just pass it to the database and let it handle it
      
      console.log('[SupplierPaymentsService] 📊 Calling sp_get_supplier_payments with parameters:', {
        p_org_id: orgId || 'null',
        p_business_unit_id: businessUnitId || 'null',
        p_branch_id: branchId || 'null',
        p_status: status || 'null',
        p_supplier_id: 'null',
        p_fiscal_year_id: fiscalYearId || 'null'
      })

      // Call stored procedure with explicit type casting to avoid "unknown" parameter type errors
      // Cast NULL values to their appropriate types: UUID::uuid, VARCHAR::varchar, INTEGER::integer
      const result = await this.db.query(
        'SELECT * FROM sp_get_supplier_payments($1::uuid, $2::uuid, $3::uuid, $4::varchar, $5::integer, $6::uuid)',
        [orgId, businessUnitId || null, branchId || null, status || null, null, fiscalYearId || null]
      )
      
      console.log('[SupplierPaymentsService] ✅ Query succeeded - returned', result.rows?.length || 0, 'rows')
      
      return result.rows || []
    } catch (error: any) {
      console.error('[SupplierPaymentsService] ❌ getPayments error:', {
        message: error.message,
        code: error.code,
        sqlState: error.sqlState,
        detail: error.detail
      })
      
      // If stored procedure doesn't exist, return empty array instead of throwing
      if (error.message?.includes('does not exist') || error.message?.includes('unknown function')) {
        console.warn('[SupplierPaymentsService] ⚠️ Stored procedure not deployed yet, returning empty data')
        return []
      }
      
      // For any other error, also return empty array with logging
      console.error('[SupplierPaymentsService] ⚠️ Query error, returning empty array:', error.message)
      return []
    }
  }

  /**
   * Get a single supplier payment
   */
  async getPaymentById(paymentId: string, orgId: string, fiscalYearId?: string) {
    try {
      // DIAGNOSTIC: Log inputs
      console.log('[SupplierPaymentsService] getPaymentById - Input parameters:', {
        paymentId: { value: paymentId, length: paymentId?.length },
        orgId: { value: orgId, length: orgId?.length }
      })

      // Basic validation
      if (!paymentId || !orgId) {
        console.error('[SupplierPaymentsService] ❌ Missing required parameters:', { paymentId: !!paymentId, orgId: !!orgId })
        throw new Error('paymentId and orgId are required')
      }

      console.log('[SupplierPaymentsService] 📊 Calling sp_get_supplier_payment_by_id with:', {
        paymentId,
        orgId
      })

      const result = await this.db.query(
        'SELECT * FROM sp_get_supplier_payment_by_id($1::uuid, $2::uuid, $3::uuid)',
        [paymentId, orgId, fiscalYearId || null]
      )
      
      console.log('[SupplierPaymentsService] ✅ Query succeeded - payment', result.rows?.length > 0 ? 'found' : 'not found')
      return result.rows[0] || null
    } catch (error: any) {
      console.error('[SupplierPaymentsService] ❌ getPaymentById error:', {
        message: error.message,
        code: error.code,
        sqlState: error.sqlState
      })
      throw error
    }
  }

  /**
   * getPaymentItems - Fetch allocated items for a specific payment
   */
  async getPaymentItems(paymentId: string): Promise<Array<{ supplier_ledger_id: number; allocated_amount: number }>> {
    try {
      console.log('[SupplierPaymentsService] Fetching items for payment:', paymentId)

      if (!paymentId) {
        console.warn('[SupplierPaymentsService] Missing paymentId')
        return []
      }

      const result = await this.db.query(
        `SELECT 
          supplier_ledger_id,
          payment_amount as allocated_amount
        FROM supplier_payment_items
        WHERE supplier_payment_id = $1::uuid
        ORDER BY created_at ASC`,
        [paymentId]
      )

      console.log('[SupplierPaymentsService] ✅ Fetched', result.rows?.length || 0, 'items for payment:', paymentId)
      return result.rows || []
    } catch (error: any) {
      console.error('[SupplierPaymentsService] ❌ Error fetching payment items:', {
        message: error.message,
        paymentId
      })
      return []
    }
  }

  /**
   * Look up bank account name from chart_of_accounts table
   * Uses the bank_account_id (which is a chart of accounts ID) to fetch the name_en
   * @param bankAccountId - UUID of the chart of accounts record
   * @returns Promise<string | null> - The name_en of the account, or null if not found
   */
  private async lookupBankAccountName(bankAccountId: string): Promise<string | null> {
    if (!bankAccountId) {
      return null
    }

    try {
      console.log('[SupplierPaymentsService] Looking up bank account name for ID:', bankAccountId)
      
      const result = await this.db.query(
        'SELECT name_en FROM chart_of_accounts WHERE id = $1::uuid AND is_active = true',
        [bankAccountId]
      )

      if (result.rows && result.rows.length > 0) {
        const accountName = result.rows[0].name_en
        console.log('[SupplierPaymentsService] ✅ Found bank account name:', accountName)
        return accountName
      } else {
        console.warn('[SupplierPaymentsService] ⚠️ No active account found for ID:', bankAccountId)
        return null
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsService] ❌ Error looking up bank account name:', error.message)
      return null
    }
  }

  /**
   * Create a new supplier payment
   * Calls sp_create_supplier_payment stored procedure
   * Returns success flag in response instead of throwing errors
   * Handles invalid UUID values gracefully
   */
  async createPayment(payload: any) {
    try {
      console.log('[SupplierPaymentsService] Creating payment with payload:', {
        payment_no: payload.payment_no,
        supplier_id: payload.supplier_id,
        business_unit_id: payload.business_unit_id,
        branch_id: payload.branch_id,
        org_id: payload.org_id
      })

      // Validate required fields exist
      const requiredFields = ['payment_no', 'payment_date', 'supplier_id', 'business_unit_id', 'branch_id', 'payment_mode', 'amount', 'org_id', 'created_by']
      const missingFields = requiredFields.filter(f => !payload[f])

      if (missingFields.length > 0) {
        console.warn('[SupplierPaymentsService] Missing fields:', missingFields)
        return {
          success: false,
          message: `Missing required fields: ${missingFields.join(', ')}`,
          payment_id: null
        }
      }

      // Convert supplier_id to integer
      let supplierId: number
      try {
        supplierId = parseInt(payload.supplier_id, 10)
        if (isNaN(supplierId)) {
          throw new Error('supplier_id must be a valid integer')
        }
      } catch (err) {
        console.warn('[SupplierPaymentsService] Invalid supplier_id:', payload.supplier_id)
        // Try to extract hex value if it's a UUID
        if (typeof payload.supplier_id === 'string' && payload.supplier_id.includes('-')) {
          const hexPart = payload.supplier_id.substring(0, 8)
          supplierId = parseInt(hexPart, 16)
          console.log('[SupplierPaymentsService] Extracted supplier_id from UUID hex:', supplierId)
        } else {
          return {
            success: false,
            message: 'Invalid supplier_id: must be a valid integer',
            payment_id: null
          }
        }
      }

      // Validate and sanitize UUID fields
      const businessUnitId = this.validateUUID(payload.business_unit_id, 'business_unit_id')
      const branchId = this.validateUUID(payload.branch_id, 'branch_id')
      const orgId = this.validateUUID(payload.org_id, 'org_id')
      // Accept fiscal year from snake_case or camelCase; REQUIRED (must be provided)
      const fiscalYearId = payload.fiscal_year_id || payload.fiscalYearId || null
      if (!fiscalYearId) {
        return {
          success: false,
          message: 'Missing required field: fiscal_year_id',
          payment_id: null
        }
      }
      // Validate fiscal year UUID
      const validatedFiscalYear = this.validateUUID(fiscalYearId, 'fiscal_year_id')
      if (!validatedFiscalYear) {
        return {
          success: false,
          message: 'Invalid fiscal_year_id: must be a valid UUID',
          payment_id: null
        }
      }

      if (!orgId) {
        return {
          success: false,
          message: 'Invalid org_id: must be a valid UUID',
          payment_id: null
        }
      }

      console.log('[SupplierPaymentsService] Processed parameters:', {
        supplierId,
        businessUnitId: businessUnitId ? '✓' : '✗',
        branchId: branchId ? '✓' : '✗',
        orgId: '✓'
      })

      console.log('[SupplierPaymentsService] bank_account field from payload:', {
        value: payload.bank_account,
        type: typeof payload.bank_account,
        isEmpty: !payload.bank_account,
        willPass: payload.bank_account || null
      })

      console.log('[SupplierPaymentsService] bank_account_id from payload:', {
        value: payload.bank_account_id,
        type: typeof payload.bank_account_id,
        isEmpty: !payload.bank_account_id
      })

      // Look up bank account name from chart_of_accounts if bank_account_id is provided
      let bankAccountName: string | null = null
      if (payload.bank_account_id) {
        console.log('[SupplierPaymentsService] 🔍 Looking up bank account name for ID:', payload.bank_account_id)
        bankAccountName = await this.lookupBankAccountName(payload.bank_account_id)
        console.log('[SupplierPaymentsService] 📋 Lookup result:', bankAccountName)
      } else if (payload.bank_account) {
        // Fallback: use the bank_account value from payload if no ID provided
        bankAccountName = payload.bank_account
        console.log('[SupplierPaymentsService] 📋 Using bank_account from payload:', bankAccountName)
      }

      // Prepare items JSON string if items are provided
      let itemsJsonString: string | null = null
      console.log('========== ITEMS DEBUG START ==========')
      console.log('[SupplierPaymentsService] Full payload keys:', Object.keys(payload))
      console.log('[SupplierPaymentsService] payload.items exists?', 'items' in payload)
      console.log('[SupplierPaymentsService] payload.items value:', payload.items)
      console.log('[SupplierPaymentsService] payload.items type:', typeof payload.items)
      console.log('[SupplierPaymentsService] Is array?', Array.isArray(payload.items))
      if (payload.items) {
        console.log('[SupplierPaymentsService] Array length:', payload.items.length)
      }
      console.log('========== ITEMS DEBUG END ==========')

      if (payload.items && Array.isArray(payload.items) && payload.items.length > 0) {
        console.log(`[SupplierPaymentsService] ✅ Preparing ${payload.items.length} allocation item(s)`)
        itemsJsonString = JSON.stringify(payload.items)
        console.log('[SupplierPaymentsService] ✅ Items JSON String:', itemsJsonString)
      } else {
        console.log('[SupplierPaymentsService] ⚠️  NO ITEMS - payload.items is:', payload.items)
      }

      console.log('[SupplierPaymentsService] Calling sp_create_supplier_payment with supplierId:', supplierId)
      // === Enforce canonical Payments sequencing (server-side authoritative fallback) ===
      try {
        const seqResult = await this.db.query(
          'SELECT * FROM sp_get_numberings($1::uuid, $2::uuid, $3::uuid, $4::uuid)',
          [orgId, businessUnitId || null, branchId || null, validatedFiscalYear || null]
        )
        const seqRows = seqResult.rows || []
        // Find the canonical payments row by menu_id 702 or document name containing 'payment'
        const paymentsRow: any = seqRows.find((r: any) => Number(r.menu_id) === 702) || seqRows.find((r: any) => (r.document_type || '').toLowerCase().includes('payment')) || null
        if (paymentsRow) {
          const prefix = (paymentsRow.prefix || '').trim()
          const seedStr = (paymentsRow.seed_value || '').trim() || '0'
          const seedNum = parseInt(seedStr, 10) || 0
          const increment = parseInt(String(paymentsRow.increment_value || '1'), 10) || 1
          const width = seedStr.length || 1
          const seedPadded = String(seedNum).padStart(width, '0')
          const generatedNumber = prefix && seedStr ? `${prefix}-${seedPadded}` : (prefix || seedPadded || '')
          if (generatedNumber) {
            console.log('[SupplierPaymentsService] Enforcing server-side payment_no from numberings:', generatedNumber)
            payload.payment_no = generatedNumber
            // store computed next seed info for persisting after create
            (payload as any)._seq_enforce = {
              documentid: paymentsRow.documentid,
              prefix,
              seedNum,
              increment,
              width,
              menu_id: paymentsRow.menu_id,
              branch_wise: !!paymentsRow.branch_wise,
              effectiveBranchId: paymentsRow.branch_id || null,
            }
          }
        } else {
          console.log('[SupplierPaymentsService] No payments numbering row found to enforce; proceeding with client-supplied payment_no')
        }
      } catch (seqErr) {
        console.error('[SupplierPaymentsService] Failed to load/compute payments numbering for enforcement:', seqErr)
      }

      // Log cheque_date details
      console.log('[SupplierPaymentsService] 🎫 CHEQUE DATE DEBUG:', {
        'payload.cheque_date': payload.cheque_date,
        'type': typeof payload.cheque_date,
        'isEmpty': !payload.cheque_date,
        'isNull': payload.cheque_date === null,
        'isUndefined': payload.cheque_date === undefined,
        'value_to_send': payload.cheque_date || null,
        'payment_mode': payload.payment_mode
      })
      
      console.log('[SupplierPaymentsService] Full parameter list to sp:', [
        payload.payment_no,
        payload.payment_date,
        supplierId,
        businessUnitId || null,
        branchId || null,
        payload.payment_mode || null,
        payload.amount,
        payload.currency || 'AED',
        payload.bank_account_id || null,
        payload.reference_cheque_no || null,
        payload.supplier_contact_no || null,
        payload.memo || null,
        payload.created_by,
        orgId,
        itemsJsonString,
        bankAccountName,
        payload.cheque_date || null
      ])

      const result = await this.db.query(
        'SELECT * FROM sp_create_supplier_payment($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)',
        [
          payload.payment_no || null,
          payload.payment_date,
          supplierId,
          businessUnitId,  // Now properly validated or NULL
          branchId,  // Now properly validated or NULL
          payload.payment_mode || null,
          payload.amount,
          payload.currency || 'AED',
          payload.bank_account_id || null,
          payload.reference_cheque_no || null,
          payload.supplier_contact_no || null,
          payload.memo || null,
          payload.created_by,
          orgId,
          itemsJsonString,  // ✅ $15 - items_json
          bankAccountName,  // ✅ $16 - bank_account
          payload.cheque_date || null,  // ✅ $17 - cheque_date
          payload.is_advance || false,  // ✅ $18 - is_advance
          payload.is_advance ? payload.amount : 0,  // ✅ $19 - remaining_balance (if advance, set to full amount)
          payload.original_advance_id || null,  // ✅ $20 - original_advance_id
          validatedFiscalYear // $21 - fiscal_year_id (required)
        ]
      )

      const spResult = result.rows[0]
      console.log('[SupplierPaymentsService] Stored procedure result:', spResult)

      if (!spResult) {
        return {
          success: false,
          message: 'Stored procedure returned no result',
          payment_id: null
        }
      }

      // If caller provided fiscal_year_id, persist it on the created supplier_payment row
      try {
        if (spResult && spResult.payment_id && validatedFiscalYear) {
          console.log('[SupplierPaymentsService] Persisting fiscal_year_id on created payment:', fiscalYearId)
          await this.db.query(
            `UPDATE public.supplier_payment SET fiscal_year_id = $1::uuid WHERE id = $2::uuid`,
            [validatedFiscalYear, spResult.payment_id]
          )
          console.log('[SupplierPaymentsService] fiscal_year_id persisted')
        }
      } catch (fyErr) {
        console.error('[SupplierPaymentsService] Failed to persist fiscal_year_id after create:', fyErr)
        // proceed - do not fail the whole operation for fiscal-year persistence
      }

        // If we enforced sequence server-side, persist the next seed to numberings now
        try {
          const seqMeta = (payload as any)._seq_enforce
          if (seqMeta && spResult && spResult.payment_id) {
            const usedNumericMatch = String(payload.payment_no || '').match(/(\d+)\s*$/)
            const usedNumeric = usedNumericMatch && usedNumericMatch[1] ? parseInt(usedNumericMatch[1], 10) : 0
            const nextSeedNum = Math.max(seqMeta.seedNum, usedNumeric) + seqMeta.increment
            const nextSeedPadded = String(nextSeedNum).padStart(seqMeta.width || 1, '0')

            console.log('[SupplierPaymentsService] Persisting next seed to numberings:', {
              orgId,
              documentid: seqMeta.documentid,
              prefix: seqMeta.prefix,
              nextSeedPadded,
              increment: seqMeta.increment,
              branch_wise: seqMeta.branch_wise,
              businessUnitId: businessUnitId || null,
              menu_id: seqMeta.menu_id,
              effectiveBranchId: seqMeta.effectiveBranchId,
              fiscalYear: validatedFiscalYear
            })

            await this.db.query(
              `CALL sp_save_numbering($1::UUID, $2::INTEGER, $3::TEXT, $4::TEXT, $5::INTEGER, $6::BOOLEAN, $7::UUID, $8::BIGINT, $9::UUID, $10::UUID)`,
              [
                orgId,
                seqMeta.documentid,
                seqMeta.prefix,
                nextSeedPadded,
                seqMeta.increment,
                seqMeta.branch_wise,
                businessUnitId || null,
                seqMeta.menu_id || null,
                seqMeta.effectiveBranchId || null,
                validatedFiscalYear || null,
              ]
            )
            console.log('[SupplierPaymentsService] ✅ Next seed persisted for payments numberings:', nextSeedPadded)
          }
        } catch (persistErr) {
          console.error('[SupplierPaymentsService] Failed to persist next seed after create:', persistErr)
        }

      return spResult
    } catch (error: any) {
      console.error('[SupplierPaymentsService] Error creating payment:', error.message || error)
      return {
        success: false,
        message: `Database error: ${error.message || 'Unknown error'}`,
        payment_id: null
      }
    }
  }

  /**
   * Validate if a value is a valid UUID format
   * If not valid, return null (which PostgreSQL will treat as NULL)
   * @param value - Value to validate as UUID
   * @param fieldName - Field name for logging
   * @returns Valid UUID string or null
   */
  private validateUUID(value: any, fieldName: string): string | null {
    if (!value) {
      return null
    }

    // Check if it's already a valid UUID format (8-4-4-4-12 hex digits)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    
    if (typeof value === 'string' && uuidRegex.test(value)) {
      return value
    }

    // If not valid UUID format, log and return null
    console.warn(`[validateUUID] Field "${fieldName}" has invalid UUID format: "${value}". Treating as NULL.`)
    return null
  }

  /**
   * Update a supplier payment
   */
  async updatePayment(paymentId: string, payload: any) {
    try {
      // Convert supplier_id to integer if provided
      let supplierId = null
      if (payload.supplier_id !== undefined && payload.supplier_id !== null) {
        supplierId = parseInt(payload.supplier_id, 10)
        if (isNaN(supplierId)) {
          throw new Error('Invalid supplier_id: must be a valid integer')
        }
      }

      // Look up bank account name from chart_of_accounts if bank_account_id is provided
      let bankAccountName: string | null = null
      if (payload.bank_account_id) {
        console.log('[SupplierPaymentsService] 🔍 Looking up bank account name for update, ID:', payload.bank_account_id)
        bankAccountName = await this.lookupBankAccountName(payload.bank_account_id)
        console.log('[SupplierPaymentsService] 📋 Lookup result for update:', bankAccountName)
      } else if (payload.bank_account) {
        // Fallback: use the bank_account value from payload if no ID provided
        bankAccountName = payload.bank_account
        console.log('[SupplierPaymentsService] 📋 Using bank_account from payload for update:', bankAccountName)
      }

      // Prepare items JSON string if items are provided (for update)
      let itemsJsonString: string | null = null
      if (payload.items && Array.isArray(payload.items) && payload.items.length > 0) {
        console.log(`[SupplierPaymentsService] ✅ UPDATE: Preparing ${payload.items.length} allocation item(s)`)
        itemsJsonString = JSON.stringify(payload.items)
        console.log('[SupplierPaymentsService] ✅ UPDATE Items JSON String:', itemsJsonString)
      } else {
        console.log('[SupplierPaymentsService] ⚠️ UPDATE: NO ITEMS - payload.items is:', payload.items)
      }

      console.log('[SupplierPaymentsService] UPDATE Call params:', {
        paymentId,
        itemsJsonString,
        supplierId,
        cheque_date: payload.cheque_date || null
      })

      // Accept fiscal_year_id from camelCase or snake_case for update; validate format if provided
      let fiscalYearIdForUpdate: string | null = null
      if (payload.fiscal_year_id !== undefined && payload.fiscal_year_id !== null) fiscalYearIdForUpdate = payload.fiscal_year_id
      if (payload.fiscalYearId !== undefined && payload.fiscalYearId !== null) fiscalYearIdForUpdate = payload.fiscalYearId
      if (fiscalYearIdForUpdate) {
        const v = this.validateUUID(fiscalYearIdForUpdate, 'fiscal_year_id')
        if (!v) throw new Error('Invalid fiscal_year_id: must be a valid UUID')
        fiscalYearIdForUpdate = v
      }

      const result = await this.db.query(
        'SELECT * FROM sp_update_supplier_payment($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)',
        [
          paymentId,
          payload.payment_date || null,
          supplierId,
          payload.payment_mode || null,
          payload.amount || null,
          payload.currency || null,
          payload.bank_account_id || null,
          payload.reference_cheque_no || null,
          payload.supplier_contact_no || null,
          payload.memo || null,
          payload.updated_by,
          payload.org_id,
          bankAccountName,
          itemsJsonString,  // ✅ $14 - items_json for update
          payload.status || null, // $15
          payload.cheque_date || null,  // ✅ $16 - cheque_date for update
          payload.is_advance !== undefined ? payload.is_advance : null,  // $17
          payload.remaining_balance !== undefined ? payload.remaining_balance : null,  // $18
          payload.original_advance_id || null, // $19
          fiscalYearIdForUpdate // $20 - fiscal_year_id for update
        ]
      )
      // Persist fiscal_year_id on update if provided
      try {
        if (payload.fiscal_year_id) {
          await this.db.query('UPDATE public.supplier_payment SET fiscal_year_id = $1::uuid WHERE id = $2::uuid', [payload.fiscal_year_id, paymentId])
        }
      } catch (fyErr) {
        console.error('[SupplierPaymentsService] Failed to persist fiscal_year_id on update:', fyErr)
      }
      return result.rows[0]
    } catch (error: any) {
      console.error('[SupplierPaymentsService] Error updating payment:', error)
      throw error
    }
  }

  /**
   * Delete a supplier payment
   */
  async deletePayment(paymentId: string, orgId: string, updatedBy: string) {
    try {
      const result = await this.db.query(
        'SELECT * FROM sp_delete_supplier_payment($1, $2, $3)',
        [paymentId, updatedBy, orgId]
      )
      return result.rows[0]
    } catch (error: any) {
      console.error('[SupplierPaymentsService] Error deleting payment:', error)
      throw error
    }
  }

  /**
   * Post/Clear a supplier payment
   */
  async postPayment(paymentId: string, orgId: string, updatedBy: string) {
    try {
      const result = await this.db.query(
        'SELECT * FROM sp_post_supplier_payment($1, $2, $3)',
        [paymentId, updatedBy, orgId]
      )
      return result.rows[0]
    } catch (error: any) {
      console.error('[SupplierPaymentsService] Error posting payment:', error)
      throw error
    }
  }

  /**
   * Void a supplier payment
   */
  async voidPayment(paymentId: string, voidReason: string, orgId: string, updatedBy: string) {
    try {
      const result = await this.db.query(
        'SELECT * FROM sp_void_supplier_payment($1, $2, $3, $4)',
        [paymentId, voidReason, updatedBy, orgId]
      )
      return result.rows[0]
    } catch (error: any) {
      console.error('[SupplierPaymentsService] Error voiding payment:', error)
      throw error
    }
  }

  /**
   * getSavedAllocationsForSupplier - Fetch total allocations for each invoice from database
   * Used for running balance calculation
   * Returns: Map of supplier_ledger_id to total allocated amount
   */
  async getSavedAllocationsForSupplier(
    supplierId: number,
    excludePaymentId?: string
  ): Promise<Record<string, number>> {
    try {
      let query = `
        SELECT 
          spi.supplier_ledger_id,
          SUM(spi.adjusted_amount) as total_allocated
        FROM supplier_payment_items spi
        JOIN supplier_payment sp ON sp.id = spi.supplier_payment_id
        WHERE sp.supplier_id = $1
          AND sp.status IN ('Draft', 'Cleared')
      `
      const params: any[] = [supplierId]

      if (excludePaymentId) {
        query += ` AND sp.id != $2::uuid`
        params.push(excludePaymentId)
      }

      query += ` GROUP BY spi.supplier_ledger_id`

      console.log('[SupplierPaymentsService] getSavedAllocationsForSupplier query:', query, 'params:', params)

      const result = await this.db.query(query, params)

      // Transform to Record<ledger_id, total_amount>
      const allocationsMap: Record<string, number> = {}
      if (result && result.rows && Array.isArray(result.rows)) {
        result.rows.forEach((row: any) => {
          allocationsMap[row.supplier_ledger_id] = parseFloat(row.total_allocated || 0)
        })
      }

      console.log('[SupplierPaymentsService] Allocations map:', allocationsMap)
      return allocationsMap
    } catch (error: any) {
      console.error('[SupplierPaymentsService] Error fetching saved allocations:', error)
      return {}
    }
  }
}

