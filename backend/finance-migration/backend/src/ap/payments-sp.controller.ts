/**
 * File: backend/src/ap/payments-sp.controller.ts
 * Purpose: NestJS controller for Supplier Payments REST API
 *
 * Routes (with global /api prefix):
 *  - POST   /payments              - Create payment
 *  - PUT    /payments/:paymentId   - Update payment
 *  - DELETE /payments/:paymentId   - Delete payment
 *  - POST   /payments/:paymentId/post  - Post/Clear payment
 *  - POST   /payments/:paymentId/void  - Void payment
 *  - GET    /payments              - List payments
 *  - GET    /payments/:paymentId   - Get single payment
 */

import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpException,
  HttpStatus
} from '@nestjs/common'
import { SupplierPaymentsService } from './payments-sp.service'
import { parseExcludeClosedRanges } from '../finance/fiscal-year-filter.util'

@Controller('payments')
export class SupplierPaymentsController {
  constructor(private readonly paymentsService: SupplierPaymentsService) {}

  /**
   * GET /payments
   * List supplier payments with optional filters
   */
  @Get()
  async getPayments(
    @Query('org_id') orgId?: string,
    @Query('business_unit_id') businessUnitId?: string,
    @Query('branch_id') branchId?: string,
    @Query('status') status?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('date_from') date_from?: string,
    @Query('date_to') date_to?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('exclude_closed_ranges') exclude_closed_ranges?: string,
    @Query('fiscal_year_id') fiscal_year_id?: string,
  ) {
    try {
      // DIAGNOSTIC: Log the EXACT query parameters received
      console.log('[SupplierPaymentsController] GET /payments - Raw query parameters:', {
        orgId: { value: orgId, type: typeof orgId, isDefined: orgId !== undefined },
        businessUnitId: { value: businessUnitId, type: typeof businessUnitId, isDefined: businessUnitId !== undefined },
        branchId: { value: branchId, type: typeof branchId, isDefined: branchId !== undefined },
        status: { value: status, type: typeof status, isDefined: status !== undefined },
        limit: { value: limit, type: typeof limit, isDefined: limit !== undefined },
        offset: { value: offset, type: typeof offset, isDefined: offset !== undefined }
      })

      // Safely extract parameters with null defaults
      // Don't throw errors for missing or empty values - just treat as null/undefined
      const safeOrgId = orgId && orgId.trim() !== '' ? orgId.trim() : null
      const safeBusinessUnitId = businessUnitId && businessUnitId.trim() !== '' ? businessUnitId.trim() : null
      const safeBranchId = branchId && branchId.trim() !== '' ? branchId.trim() : null
      const safeStatus = status && status.trim() !== '' ? status.trim() : null

      let parsedLimit = 100
      let parsedOffset = 0

      if (limit && limit !== '' && !isNaN(Number(limit))) {
        const parsedLimitValue = parseInt(limit, 10)
        if (parsedLimitValue > 0) {
          parsedLimit = parsedLimitValue
        }
      }

      if (offset && offset !== '' && !isNaN(Number(offset))) {
        const parsedOffsetValue = parseInt(offset, 10)
        if (parsedOffsetValue >= 0) {
          parsedOffset = parsedOffsetValue
        }
      }

      console.log('[SupplierPaymentsController] ✅ Calling service with safe parameters:', {
        orgId: safeOrgId || 'null',
        businessUnitId: safeBusinessUnitId || 'null',
        branchId: safeBranchId || 'null',
        status: safeStatus || 'null',
        parsedLimit,
        parsedOffset
      })

      // Call service with safe parameters (may be null)
      const safeFiscalYearId = fiscal_year_id && fiscal_year_id.trim() !== '' ? fiscal_year_id.trim() : null

      let payments = await this.paymentsService.getPayments(
        safeOrgId,
        safeBusinessUnitId,
        safeBranchId,
        safeStatus,
        safeFiscalYearId,
        parsedLimit,
        parsedOffset
      )

      const rangeFrom = (dateFrom || date_from || '').trim().slice(0, 10)
      const rangeTo = (dateTo || date_to || '').trim().slice(0, 10)
      if (rangeFrom && rangeTo) {
        payments = (payments || []).filter((p: { payment_date?: string }) => {
          const d = String(p.payment_date || '').slice(0, 10)
          return d >= rangeFrom && d <= rangeTo
        })
      }
      const excludeClosedRanges = parseExcludeClosedRanges(exclude_closed_ranges)
      if (excludeClosedRanges.length) {
        payments = (payments || []).filter((p: { payment_date?: string }) => {
          const d = String(p.payment_date || '').slice(0, 10)
          return !excludeClosedRanges.some(
            (closed) => d >= closed.dateFrom && d <= closed.dateTo,
          )
        })
      }

      console.log('[SupplierPaymentsController] ✅ SERVICE RETURNED:', { paymentCount: payments.length })

      return {
        success: true,
        data: payments,
        message: 'Payments fetched successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] ❌ ERROR:', {
        message: error.message,
        code: error.code,
        isHttpException: error instanceof HttpException,
        errorDetails: error.detail,
        stack: error.stack
      })
      
      // NEVER throw HTTP errors for GET /payments
      // Always return 200 with graceful response
      // This prevents 400/500 errors from blocking the frontend
      return {
        success: false,
        data: [],
        message: error.message || 'Error fetching payments'
      }
    }
  }

  /**
   * GET /payments/allocations/supplier/:supplierId
   * Fetch all saved allocations for a supplier (for running balance calculation)
   * MUST come BEFORE generic @Get(':paymentId') route
   */
  @Get('allocations/supplier/:supplierId')
  async getSavedAllocationsForSupplier(
    @Param('supplierId') supplierId: string,
    @Query('excludePaymentId') excludePaymentId?: string
  ) {
    try {
      console.log('[SupplierPaymentsController] GET /allocations/supplier/:supplierId received:', { supplierId, excludePaymentId })

      if (!supplierId) {
        return {
          success: false,
          data: {},
          message: 'Supplier ID is required'
        }
      }

      const supplierIdNum = parseInt(supplierId, 10)
      if (isNaN(supplierIdNum)) {
        return {
          success: false,
          data: {},
          message: 'Invalid supplier ID'
        }
      }

      const allocationsMap = await this.paymentsService.getSavedAllocationsForSupplier(
        supplierIdNum,
        excludePaymentId
      )

      console.log('[SupplierPaymentsController] ✅ Allocations result:', allocationsMap)

      return {
        success: true,
        data: allocationsMap,
        message: 'Saved allocations fetched successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] GET /allocations/supplier/:supplierId error:', error)
      return {
        success: false,
        data: {},
        message: 'Error fetching allocations'
      }
    }
  }

  /**
   * POST /payments/:paymentId/post
   * Post/Clear a supplier payment
   * MUST come BEFORE @Get(':paymentId') for proper route matching
   */
  @Post(':paymentId/post')
  async postPayment(
    @Param('paymentId') paymentId: string,
    @Body() body: { org_id: string; updated_by: string }
  ) {
    try {
      console.log('[SupplierPaymentsController] POST /:paymentId/post received:', { paymentId, org_id: body?.org_id })

      if (!body.org_id || !paymentId) {
        console.error('[SupplierPaymentsController] POST /:paymentId/post missing fields:', { paymentId: !!paymentId, org_id: !!body?.org_id })
        throw new HttpException('Missing required fields', HttpStatus.BAD_REQUEST)
      }

      const result = await this.paymentsService.postPayment(paymentId, body.org_id, body.updated_by)

      console.log('[SupplierPaymentsController] POST /:paymentId/post result:', result)

      return {
        success: result.success || false,
        message: result.message || 'Payment posted successfully',
        data: result
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] POST /:paymentId/post error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error posting payment'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * POST /payments/:paymentId/void
   * Void a supplier payment
   * MUST come BEFORE @Get(':paymentId') for proper route matching
   */
  @Post(':paymentId/void')
  async voidPayment(
    @Param('paymentId') paymentId: string,
    @Body() body: { org_id: string; updated_by: string; void_reason?: string }
  ) {
    try {
      console.log('[SupplierPaymentsController] POST /:paymentId/void received:', { paymentId, org_id: body?.org_id })

      if (!body.org_id || !paymentId) {
        console.error('[SupplierPaymentsController] POST /:paymentId/void missing fields:', { paymentId: !!paymentId, org_id: !!body?.org_id })
        throw new HttpException('Missing required fields', HttpStatus.BAD_REQUEST)
      }

      const result = await this.paymentsService.voidPayment(
        paymentId,
        body.void_reason || '',
        body.org_id,
        body.updated_by
      )

      console.log('[SupplierPaymentsController] POST /:paymentId/void result:', result)

      return {
        success: result.success || false,
        message: result.message || 'Payment voided successfully',
        data: result
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] POST /:paymentId/void error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error voiding payment'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * GET /payments/:paymentId
   * Get a single supplier payment
   * Comes AFTER more specific routes like :paymentId/post and :paymentId/void
   */
  @Get(':paymentId')
  async getPaymentById(
    @Param('paymentId') paymentId: string,
    @Query('org_id') orgId: string,
    @Query('fiscal_year_id') fiscal_year_id?: string
  ) {
    try {
      console.log('[SupplierPaymentsController] GET /payments/:paymentId request received', {
        paymentId,
        orgId
      })

      if (!paymentId || paymentId.trim() === '') {
        console.error('[SupplierPaymentsController] Missing paymentId parameter')
        throw new HttpException(
          {
            success: false,
            message: 'Missing required parameter: paymentId'
          },
          HttpStatus.BAD_REQUEST
        )
      }

      if (!orgId || orgId.trim() === '') {
        console.error('[SupplierPaymentsController] Missing org_id parameter')
        throw new HttpException(
          {
            success: false,
            message: 'Missing required parameter: org_id'
          },
          HttpStatus.BAD_REQUEST
        )
      }

      const payment = await this.paymentsService.getPaymentById(paymentId, orgId, fiscal_year_id)

      if (!payment) {
        console.warn('[SupplierPaymentsController] Payment not found', { paymentId, orgId })
        throw new HttpException(
          {
            success: false,
            message: 'Payment not found'
          },
          HttpStatus.NOT_FOUND
        )
      }

      return {
        success: true,
        data: payment,
        message: 'Payment fetched successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] GET /payments/:paymentId error:', error)
      
      // Re-throw if it's already an HttpException
      if (error instanceof HttpException) {
        throw error
      }

      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error fetching payment'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * GET /payments/:paymentId/items
   * Get allocated items for a specific payment
   */
  @Get(':paymentId/items')
  async getPaymentItems(@Param('paymentId') paymentId: string) {
    try {
      console.log('[SupplierPaymentsController] GET /payments/:paymentId/items request received', { paymentId })

      if (!paymentId || paymentId.trim() === '') {
        return {
          success: false,
          data: [],
          message: 'Missing paymentId parameter'
        }
      }

      const items = await this.paymentsService.getPaymentItems(paymentId)

      return {
        success: true,
        data: items,
        message: 'Payment items fetched successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] GET /payments/:paymentId/items error:', error)
      return {
        success: true,
        data: [],
        message: 'No items found'
      }
    }
  }

  /**
   * POST /payments
   * Create a new supplier payment
   * Lenient endpoint: accepts any payload and returns HTTP 200 with success flag
   */
  @Post()
  async createPayment(@Body() payload: any) {
    console.log('[SupplierPaymentsController] POST /payments request received')
    console.log('[SupplierPaymentsController] Full payload:', JSON.stringify(payload, null, 2))
    console.log('[SupplierPaymentsController] 🔍 ITEMS ANALYSIS:')
    console.log('  - payload.items exists?', 'items' in payload)
    console.log('  - payload.items value:', payload?.items)
    console.log('  - payload.items type:', typeof payload?.items)
    console.log('  - payload.items is array?', Array.isArray(payload?.items))
    if (Array.isArray(payload?.items)) {
      console.log('  - payload.items length:', payload.items.length)
      console.log('  - payload.items contents:', JSON.stringify(payload.items, null, 2))
    }
    console.log('[SupplierPaymentsController] bank_account field specifically:', {
      value: payload?.bank_account,
      type: typeof payload?.bank_account,
      isDefined: payload?.bank_account !== undefined,
      isEmpty: !payload?.bank_account
    })

    try {
      // Log required fields
      console.log('[SupplierPaymentsController] Payload fields check:', {
        org_id: payload?.org_id ? '✓' : '✗',
        payment_no: payload?.payment_no ? '✓' : '✗',
        supplier_id: payload?.supplier_id ? '✓' : '✗',
        business_unit_id: payload?.business_unit_id ? '✓' : '✗',
        branch_id: payload?.branch_id ? '✓' : '✗',
        bank_account: payload?.bank_account ? `✓ "${payload.bank_account}"` : '✗ [NULL/MISSING]',
        items: payload?.items ? `✓ ${Array.isArray(payload.items) ? payload.items.length + ' items' : 'not an array'}` : '✗ [NULL/MISSING]'
      })

      // Quick validation - log but don't throw
      if (!payload) {
        console.warn('[SupplierPaymentsController] Empty payload received')
        return {
          success: false,
          message: 'Empty payload',
          data: null
        }
      }

      // Pass to service - NO validation errors, just pass through
      const result = await this.paymentsService.createPayment(payload)

      console.log('[SupplierPaymentsController] Service returned:', result)

      // If creation was successful, fetch the full payment data to return to client
      if (result.success && result.payment_id) {
        const fullPaymentData = await this.paymentsService.getPaymentById(result.payment_id, payload.org_id)
        console.log('[SupplierPaymentsController] Fetched full payment data:', fullPaymentData)

        return {
          success: true,
          data: fullPaymentData,
          message: 'Payment created successfully'
        }
      }

      return {
        success: result.success || false,
        data: result,
        message: result.message || (result.success ? 'Payment created successfully' : 'Payment creation failed')
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] POST /payments error:', error)

      // Always return 200 with error in response body
      return {
        success: false,
        data: null,
        message: error.message || 'Error creating payment'
      }
    }
  }

  /**
   * PUT /payments/:paymentId
   * Update an existing supplier payment
   */
  @Put(':paymentId')
  async updatePayment(
    @Param('paymentId') paymentId: string,
    @Body() payload: any
  ) {
    try {
      if (!payload.org_id || !paymentId) {
        throw new HttpException('Missing required fields', HttpStatus.BAD_REQUEST)
      }

      const result = await this.paymentsService.updatePayment(paymentId, payload)

      // If update was successful, fetch the full payment data to return to client
      if (result.success) {
        const fullPaymentData = await this.paymentsService.getPaymentById(paymentId, payload.org_id)
        console.log('[SupplierPaymentsController] Fetched full payment data after update:', fullPaymentData)

        return {
          success: true,
          data: fullPaymentData,
          message: 'Payment updated successfully'
        }
      }

      return {
        success: true,
        data: result,
        message: 'Payment updated successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] PUT error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error updating payment'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * DELETE /payments/:paymentId
   * Delete a supplier payment
   */
  @Delete(':paymentId')
  async deletePayment(
    @Param('paymentId') paymentId: string,
    @Body() body: { org_id: string; updated_by: string }
  ) {
    try {
      if (!body.org_id || !paymentId) {
        throw new HttpException('Missing required fields', HttpStatus.BAD_REQUEST)
      }

      const result = await this.paymentsService.deletePayment(paymentId, body.org_id, body.updated_by)

      return {
        success: true,
        message: 'Payment deleted successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] DELETE error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error deleting payment'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }
}

// ============================================================================
// Express-style handlers for server.ts mounting system
// ============================================================================

import { Pool } from 'pg'

let pgPool: Pool | null = null

/**
 * Get or create a database connection pool
 */
function getPool(): Pool {
  if (!pgPool) {
    // Use connection string like DatabaseService does
    const connectionString =
      process.env.DATABASE_URL ||
      `postgresql://${process.env.DB_USER || 'myuser'}:${process.env.DB_PASSWORD || 'P@ssw0rd'}@${process.env.DB_HOST || '192.168.1.252'}:${process.env.DB_PORT || 5433}/${process.env.DB_NAME || 'maipro_erp'}`

    pgPool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    })

    pgPool.on('error', (err: any) => {
      console.error('[payments-sp] Unexpected error on idle connection:', err)
    })

    console.log('[payments-sp] Database pool initialized')
  }
  return pgPool
}

/**
 * Express GET /api/payments - List all supplier payments
 * USES STORED PROCEDURE: sp_get_supplier_payments
 */
export const listPayments = async (req: any, res: any) => {
  try {
    const { org_id, business_unit_id, branch_id, status, supplier_id } = req.query

    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] listPayments: Database pool is not initialized')
      return res.status(200).json({ 
        success: false, 
        message: 'Database connection unavailable',
        data: [] 
      })
    }

    // ========== CALL STORED PROCEDURE ==========
    const query = `
      SELECT * FROM sp_get_supplier_payments(
        $1::uuid,      -- org_id
        $2::uuid,      -- business_unit_id
        $3::uuid,      -- branch_id
        $4::varchar,   -- status
        $5::integer,   -- supplier_id
        $6::uuid       -- fiscal_year_id (optional)
      )
    `

    const params = [org_id || null, business_unit_id || null, branch_id || null, status || null, supplier_id || null, req.query.fiscal_year_id || null]

    console.log('[payments-sp] listPayments: Calling sp_get_supplier_payments')
    console.log('[payments-sp] listPayments PARAMS:', { org_id, business_unit_id, branch_id, status, supplier_id })

    let result
    try {
      result = await pool.query(query, params)
    } catch (dbError: any) {
      console.error('[payments-sp] listPayments DATABASE ERROR:')
      console.error('  Code:', dbError.code)
      console.error('  Message:', dbError.message)
      console.error('  Detail:', dbError.detail)
      console.error('  Full error:', dbError)

      // NEVER return 400/500 - always return 200 with success:false
      // This allows frontend to gracefully handle data loading
      console.log('[payments-sp] listPayments: Returning graceful error response (200)')
      return res.status(200).json({ 
        success: false, 
        message: `Unable to fetch payments: ${dbError.message}`,
        data: [] 
      })
    }

    const rows = result?.rows || []
    console.log('[payments-sp] listPayments: Query succeeded with', rows.length, 'rows')
    console.log('[payments-sp] listPayments: RETURNING SUCCESS - success:true, dataLength:', rows.length)

    return res.status(200).json({ 
      success: true, 
      data: rows,
      count: rows.length,
      message: `Found ${rows.length} payment(s)`
    })
  } catch (error: any) {
    console.error('[payments-sp] listPayments UNEXPECTED ERROR:', {
      message: error.message,
      code: error.code,
      stack: error.stack?.split('\n').slice(0, 5)
    })
    // Return 200 with graceful error response instead of 500
    return res.status(200).json({ 
      success: false, 
      message: 'Unable to fetch payments - check server logs',
      data: []
    })
  }
}

/**
 * Express GET /api/payments/:id - Get single payment
 * USES STORED PROCEDURE: sp_get_supplier_payment_by_id
 */
export const getPayment = async (req: any, res: any) => {
  try {
    const { id } = req.params
    const { org_id } = req.query

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    if (!id || !uuidRegex.test(id)) {
      console.warn('[payments-sp] getPayment: Invalid id:', id)
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid payment id format (must be UUID)'
      })
    }

    if (!org_id || !uuidRegex.test(org_id)) {
      console.warn('[payments-sp] getPayment: Invalid org_id:', org_id)
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid org_id format (must be UUID)'
      })
    }

    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] getPayment: Database pool is not initialized')
      return res.status(503).json({ 
        success: false, 
        message: 'Database connection unavailable'
      })
    }

    // ========== CALL STORED PROCEDURE ==========
    const query = `
      SELECT * FROM sp_get_supplier_payment_by_id(
        $1,  -- payment_id
        $2,  -- org_id
        $3   -- fiscal_year_id (optional)
      )
    `

    const params = [id, org_id, req.query.fiscal_year_id || null]

    console.log('[payments-sp] getPayment: Calling sp_get_supplier_payment_by_id')
    console.log('[payments-sp] getPayment PARAMS:', { id, org_id })

    let result
    try {
      result = await pool.query(query, params)
    } catch (dbError: any) {
      console.error('[payments-sp] getPayment DATABASE ERROR:')
      console.error('  Code:', dbError.code)
      console.error('  Message:', dbError.message)
      console.error('  Detail:', dbError.detail)

      if (dbError.code === '42P01') {
        return res.status(503).json({ 
          success: false, 
          message: 'Database table not found'
        })
      }

      return res.status(400).json({ 
        success: false, 
        message: `Database error: ${dbError.message}`
      })
    }

    const rows = result?.rows || []

    if (rows.length === 0) {
      console.log('[payments-sp] getPayment: Payment not found for id:', id)
      return res.status(404).json({ 
        success: false, 
        message: 'Payment not found'
      })
    }

    console.log('[payments-sp] getPayment SUCCESS: Found payment', id)

    return res.json({ 
      success: true, 
      data: rows[0],
      message: 'Payment fetched successfully'
    })
  } catch (error: any) {
    console.error('[payments-sp] getPayment UNEXPECTED ERROR:', {
      message: error.message,
      code: error.code,
      stack: error.stack?.split('\n').slice(0, 5)
    })
    return res.status(500).json({ 
      success: false, 
      message: 'Internal server error (check logs)'
    })
  }
}


// ── payment_no uniqueness allocator ──────────────────────────────────────────
// CONSTRAINT: supplier_payment_bu_branch_payment_no_key UNIQUE (business_unit_id, branch_id, payment_no)
//
// If the preferred number is already taken (stale document-sequencing seed,
// double-submit, etc.) we increment the numeric part — PA-01 → PA-02 → PA-03…
// preserving zero-padding width so the sequence stays clean.
async function allocateUniquePaymentNo(
  pool: any,
  preferred: string,
  businessUnitId: string | null,
  branchId: string | null
): Promise<string> {
  const bu = businessUnitId || null
  const br = branchId || null

  // Split the preferred number into prefix and numeric suffix
  // e.g. "PA-01"  → prefix="PA-", numStr="01"
  //      "PAY-0003" → prefix="PAY-", numStr="0003"
  //      "PAY-1234567890" (timestamp fallback) → keep as-is base
  const match = preferred.match(/^(.*?)(\d+)$/)
  const base   = match ? match[1] : preferred   // e.g. "PA-"
  const numStr = match ? match[2] : ''          // e.g. "01"
  const width  = numStr.length || 1             // preserve zero-padding
  let   num    = parseInt(numStr, 10) || 1

  for (let attempt = 0; attempt < 200; attempt++) {
    const candidate =
      attempt === 0
        ? preferred
        : `${base}${String(num).padStart(width, '0')}`

    try {
      const dup = await pool.query(
        `SELECT 1 FROM supplier_payment
         WHERE payment_no = $1
           AND (business_unit_id IS NOT DISTINCT FROM $2::uuid)
           AND (branch_id IS NOT DISTINCT FROM $3::uuid)
         LIMIT 1`,
        [candidate, bu, br]
      )
      if (!dup.rows?.length) return candidate
    } catch {
      // query error — just return the candidate and let the SP handle it
      return candidate
    }

    num++
  }

  // Absolute last resort (should never be reached in practice)
  return `${preferred}-${Date.now()}`
}

/**
 * Express POST /api/payments - Create supplier payment
 * USES STORED PROCEDURE: sp_create_supplier_payment
 * 
 * Required fields in request body:
 * - org_id (UUID)
 * - business_unit_id (UUID)
 * - branch_id (UUID)
 * - supplier_id (UUID)
 * - amount (numeric > 0)
 * - payment_mode (string)
 * - bank_account_id (UUID) - can also use account_id alias
 * - payment_date (YYYY-MM-DD)
 * 
 * Optional fields:
 * - payment_no (auto-generated if not provided)
 * - currency (default: AED)
 * - reference_cheque_no
 * - supplier_contact_no
 * - memo
 * - created_by (default: system)
 */
export const createPayment = async (req: any, res: any) => {
  try {
    // ========== EXTRACT REQUEST BODY ==========
    const {
      org_id,
      business_unit_id,
      branch_id,
      supplier_id,
      amount,
      payment_mode,
      bank_account_id,
      account_id, // Alias for bank_account_id
      payment_date,
      payment_no,
      currency,
      reference_cheque_no,
      supplier_contact_no,
      memo,
      created_by,
      items,  // NEW: Extract items array if provided
      bank_account  // NEW: Extract bank_account name
    } = req.body

    const errors: string[] = []

    // ========== VALIDATE REQUIRED FIELDS - LENIENT (only check null/undefined) ==========
    if (!org_id) errors.push('org_id is required')
    if (!business_unit_id) errors.push('business_unit_id is required')
    if (!branch_id) errors.push('branch_id is required')
    if (!supplier_id) errors.push('supplier_id is required')
    if (amount === null || amount === undefined) errors.push('amount is required')
    if (!payment_mode) errors.push('payment_mode is required')
    if (!payment_date) errors.push('payment_date is required')

    // Check bank_account_id or account_id alias
    const finalBankAccountId = bank_account_id || account_id
    if (!finalBankAccountId) errors.push('bank_account_id (or account_id) is required')

    // Return 400 ONLY if truly required fields are missing
    if (errors.length > 0) {
      console.warn('[payments-sp] createPayment MISSING REQUIRED FIELDS:', errors)
      console.warn('[payments-sp] createPayment Received:', {
        org_id: !!org_id,
        business_unit_id: !!business_unit_id,
        branch_id: !!branch_id,
        supplier_id: !!supplier_id,
        amount: amount,
        payment_mode: !!payment_mode,
        payment_date: !!payment_date,
        bank_account_id: !!bank_account_id,
        account_id: !!account_id
      })
      return res.status(400).json({
        success: false,
        message: 'Missing required fields: ' + errors.join(', '),
        errors: errors
      })
    }

    // ========== GET DATABASE POOL ==========
    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] createPayment: Database pool not initialized')
      return res.status(503).json({
        success: false,
        message: 'Database connection unavailable',
        data: null
      })
    }

    // ========== CALL STORED PROCEDURE ==========
    const finalCurrency = currency || 'AED'
    const finalCreatedBy = created_by || 'system'

    const query = `
      SELECT * FROM sp_create_supplier_payment(
        $1::varchar,      -- payment_no
        $2::date,         -- payment_date
        $3::integer,      -- supplier_id
        $4::uuid,         -- business_unit_id
        $5::uuid,         -- branch_id
        $6::varchar,      -- payment_mode
        $7::numeric,      -- amount
        $8::varchar,      -- currency
        $9::uuid,         -- bank_account_id
        $10::varchar,     -- reference_cheque_no
        $11::varchar,     -- supplier_contact_no
        $12::text,        -- memo
        $13::varchar,     -- created_by
        $14::uuid,        -- org_id
        $15::text,        -- items_json (IMPORTANT: NEW)
        $16::varchar,     -- bank_account (IMPORTANT: NEW)
        $17::date,        -- cheque_date (IMPORTANT: NEW)
        $18::boolean,     -- is_advance (IMPORTANT: NEW)
        $19::numeric,     -- remaining_balance (IMPORTANT: NEW)
        $20::uuid,        -- original_advance_id (IMPORTANT: NEW)
        $21::uuid         -- fiscal_year_id (optional)
      )
    `

    // Helper function to validate UUID format
    const isValidUUID = (value: any): boolean => {
      if (!value) return false
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      return typeof value === 'string' && uuidRegex.test(value)
    }

    // Sanitize UUID fields - replace invalid UUIDs with NULL
    const validatedBusinessUnitId = isValidUUID(business_unit_id) ? business_unit_id : null
    const validatedBranchId = isValidUUID(branch_id) ? branch_id : null
    const validatedOrgId = isValidUUID(org_id) ? org_id : null
    const validatedBankAccountId = isValidUUID(finalBankAccountId) ? finalBankAccountId : null
    // Accept fiscal year from either camelCase or snake_case; REQUIRED (must be non-null)
    const fiscalYearParam = req.body.fiscalYearId || req.body.fiscal_year_id || null
    if (!fiscalYearParam || !isValidUUID(fiscalYearParam)) {
      console.error('[payments-sp] createPayment: fiscal_year_id is required and must be a valid UUID:', req.body.fiscalYearId || req.body.fiscal_year_id)
      return res.status(400).json({ success: false, message: 'Invalid or missing fiscal_year_id: must be a valid UUID' })
    }
//     // Accept fiscal year from either camelCase or snake_case (OPTIONAL)
// const fiscalYearParam = req.body.fiscalYearId || req.body.fiscal_year_id || null

// if (fiscalYearParam && !isValidUUID(fiscalYearParam)) {
//   console.error(
//     '[payments-sp] createPayment: Invalid fiscal_year_id:',
//     fiscalYearParam
//   )

//   return res.status(400).json({
//     success: false,
//     message: 'Invalid fiscal_year_id: must be a valid UUID'
//   })
// }

    if (!validatedOrgId) {
      console.error('[payments-sp] createPayment: org_id is not a valid UUID:', org_id)
      return res.status(400).json({
        success: false,
        message: 'Invalid org_id format: must be a valid UUID'
      })
    }

    if (!validatedBusinessUnitId) {
      console.warn('[payments-sp] createPayment: business_unit_id is not a valid UUID, using NULL:', business_unit_id)
    }
    if (!validatedBranchId) {
      console.warn('[payments-sp] createPayment: branch_id is not a valid UUID, using NULL:', branch_id)
    }

    // Allocate a payment_no unique for (business_unit_id, branch_id) — avoids
    // CONSTRAINT supplier_payment_bu_branch_payment_no_key UNIQUE (business_unit_id, branch_id, payment_no)
    // violations caused by stale document-sequencing seeds or double submits.
    const preferredPaymentNo = payment_no || `PAY-${Date.now()}`
    const finalPaymentNo = await allocateUniquePaymentNo(
      pool,
      preferredPaymentNo,
      validatedBusinessUnitId,
      validatedBranchId
    )
    if (finalPaymentNo !== preferredPaymentNo) {
      console.warn('[payments-sp] payment_no adjusted to satisfy UNIQUE(business_unit_id, branch_id, payment_no):', {
        requested: preferredPaymentNo,
        used: finalPaymentNo
      })
    }

    // Build items JSON string from request body if provided
    let itemsJsonString: string | null = null
    console.log('[payments-sp] createPayment: Checking for items in request body')
    console.log('[payments-sp] items extracted:', items)
    console.log('[payments-sp] items type:', typeof items)
    console.log('[payments-sp] Is array?:', Array.isArray(items))
    
    if (items && Array.isArray(items) && items.length > 0) {
      console.log('[payments-sp] ✅ Found items array with', items.length, 'items')
      itemsJsonString = JSON.stringify(items)
      console.log('[payments-sp] Items JSON string:', itemsJsonString)
    } else {
      console.log('[payments-sp] ⚠️  No items in request body')
    }

    // ========== GENERATE DEFAULT MEMO IF NOT PROVIDED ==========
    let finalMemo = memo && memo.trim() ? memo.trim() : null
    console.log('[payments-sp] createPayment: Initial memo value:', { memo, finalMemo, isMemoEmpty: !finalMemo })
    
    if (!finalMemo) {
      try {
        // Fetch supplier name
        console.log('[payments-sp] createPayment: Generating default memo for supplier_id:', supplier_id)
        const supplierQuery = `SELECT supplier_name FROM suppliers WHERE id = $1`
        const supplierResult = await pool.query(supplierQuery, [supplier_id])
        
        console.log('[payments-sp] createPayment: Supplier query result:', { 
          found: supplierResult?.rows?.length > 0,
          supplier: supplierResult?.rows?.[0]
        })
        
        if (supplierResult?.rows?.[0]?.supplier_name) {
          const supplierName = supplierResult.rows[0].supplier_name
          const formattedDate = new Date(payment_date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          })
          finalMemo = `Payment for ${supplierName} - ${formattedDate}`
          console.log('[payments-sp] ✅ Generated default memo:', finalMemo)
        } else {
          console.warn('[payments-sp] ⚠️  Could not find supplier for default memo generation')
          // If supplier not found, use supplier_id in the memo
          const formattedDate = new Date(payment_date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          })
          finalMemo = `Supplier Payment - ${formattedDate}`
          console.log('[payments-sp] ✅ Generated fallback memo:', finalMemo)
        }
      } catch (memoError: any) {
        console.error('[payments-sp] ⚠️  Error generating default memo:', memoError.message)
        const formattedDate = new Date(payment_date).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        })
        finalMemo = `Supplier Payment - ${formattedDate}`
        console.log('[payments-sp] ✅ Generated fallback memo (error recovery):', finalMemo)
      }
    } else {
      console.log('[payments-sp] createPayment: User provided memo, not generating default:', finalMemo)
    }

    const params = [
      //finalPaymentNo,
      payment_no,
      payment_date,
      parseInt(supplier_id, 10),  // Convert to integer
      validatedBusinessUnitId,
      validatedBranchId,
      payment_mode,
      Number(amount),
      finalCurrency,
      validatedBankAccountId,
      reference_cheque_no || null,
      supplier_contact_no || null,
      finalMemo,
      finalCreatedBy,
      validatedOrgId,
      itemsJsonString,  // ✅ $15 - items_json
      bank_account || null,  // ✅ $16 - bank_account
      req.body.cheque_date || null,  // ✅ $17 - cheque_date
      req.body.is_advance || false,  // ✅ $18 - is_advance
      req.body.is_advance ? Number(amount) : 0,  // ✅ $19 - remaining_balance (if advance, set to full amount)
      req.body.original_advance_id || null,  // ✅ $20 - original_advance_id
      fiscalYearParam // $21 - fiscal_year_id (optional)
    ]

    console.log('[payments-sp] createPayment: About to call sp_create_supplier_payment')
    console.log('[payments-sp] createPayment REQUEST BODY:', {
      payment_no: req.body.payment_no,
      payment_date: req.body.payment_date,
      supplier_id: req.body.supplier_id,
      business_unit_id: req.body.business_unit_id,
      branch_id: req.body.branch_id,
      payment_mode: req.body.payment_mode,
      amount: req.body.amount,
      currency: req.body.currency,
      bank_account_id: req.body.bank_account_id || req.body.account_id,
      reference_cheque_no: req.body.reference_cheque_no,
      supplier_contact_no: req.body.supplier_contact_no,
      memo: req.body.memo,
      cheque_date: req.body.cheque_date,
      created_by: req.body.created_by,
      org_id: req.body.org_id
    })
    console.log('[payments-sp] createPayment STORED PROCEDURE PARAMS:', {
      '$1 - payment_no': params[0],
      '$2 - payment_date': params[1],
      '$3 - supplier_id': params[2],
      '$4 - business_unit_id': params[3],
      '$5 - branch_id': params[4],
      '$6 - payment_mode': params[5],
      '$7 - amount': params[6],
      '$8 - currency': params[7],
      '$9 - bank_account_id': params[8],
      '$10 - reference_cheque_no': params[9],
      '$11 - supplier_contact_no': params[10],
      '$12 - memo': params[11],
      '$13 - created_by': params[12],
      '$14 - org_id': params[13],
      '$15 - items_json': params[14],
      '$16 - bank_account': params[15],
      '$17 - cheque_date': params[16],
      '$18 - is_advance': params[17],
      '$19 - remaining_balance': params[18],
      '$20 - original_advance_id': params[19],
      '$21 - fiscal_year_id': params[20]
    })

    let result
    try {
      result = await pool.query(query, params)
    } catch (dbError: any) {
      console.error('[payments-sp] createPayment DATABASE ERROR:')
      console.error('  Code:', dbError.code)
      console.error('  Message:', dbError.message)
      console.error('  Detail:', dbError.detail)
      console.error('  Hint:', dbError.hint)
      console.error('  SQL State:', dbError.sqlState)
      console.error('  Severity:', dbError.severity)
      console.error('  Full Error Object:', JSON.stringify({
        code: dbError.code,
        message: dbError.message,
        detail: dbError.detail,
        hint: dbError.hint,
        sqlState: dbError.sqlState,
        severity: dbError.severity,
        query: query.substring(0, 100) + '...',
        params: params.map((p, i) => i === 0 ? 'payment_no' : i === 1 ? 'payment_date' : '[UUID/DATA]')
      }, null, 2))

      // Return database error with full message to frontend
      const errorMsg = dbError.detail || dbError.message || 'Unknown database error'
      return res.status(400).json({
        success: false,
        message: `Database error: ${errorMsg}`,
        error_code: dbError.code,
        error_detail: dbError.detail,
        error_severity: dbError.severity
      })
    }

    // ========== HANDLE STORED PROCEDURE RESPONSE ==========
    const spResult = result?.rows?.[0]
    if (!spResult) {
      console.error('[payments-sp] createPayment: No response from stored procedure')
      console.error('[payments-sp] createPayment Query result:', result)
      return res.status(500).json({
        success: false,
        message: 'No response from payment creation (stored procedure did not return result)'
      })
    }

    console.log('[payments-sp] createPayment STORED PROCEDURE RESPONSE:', spResult)

    // Check stored procedure success flag
    if (!spResult.success) {
      console.warn('[payments-sp] createPayment: SP returned success=false')
      console.warn('[payments-sp] createPayment SP Error Message:', spResult.message)

      // If SP still reports a duplicate (race window between our check and SP insert),
      // retry once with a fresh unique number.
      const isDuplicatePaymentNo =
        typeof spResult.message === 'string' &&
        spResult.message.toLowerCase().includes('payment number already exists')

      if (isDuplicatePaymentNo) {
        // ── Root cause check ──────────────────────────────────────────────────
        // The SP may check payment_no without branch_id.
        // DB constraint is UNIQUE (business_unit_id, branch_id, payment_no)
        // so the same payment_no IS allowed across different branches.
        let trueConflict = true
        try {
          const ourCheck = await pool.query(
            `SELECT 1 FROM supplier_payment
             WHERE payment_no = $1
               AND (business_unit_id IS NOT DISTINCT FROM $2::uuid)
               AND (branch_id       IS NOT DISTINCT FROM $3::uuid)
             LIMIT 1`,
            [finalPaymentNo, validatedBusinessUnitId, validatedBranchId]
          )
          if (!ourCheck.rows?.length) {
            trueConflict = false
            console.warn('[payments-sp] SP check too broad — number is free for this branch, bypassing SP duplicate check')
          }
        } catch { /* ignore */ }

        if (!trueConflict) {
          // ── Direct insert bypass ─────────────────────────────────────────
          // The SP's internal duplicate guard is wrong (it ignores branch_id).
          // The combination (BU, branch, payment_no) IS unique per the DB constraint.
          // Insert directly into supplier_payment, bypassing the SP's false rejection.
          try {
            const { v4: uuidv4 } = await import('uuid')
            const newId = uuidv4()

            // Detect which optional columns exist to avoid "column does not exist" errors
            const colCheck = await pool.query(`
              SELECT column_name FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'supplier_payment'
                AND column_name IN ('cheque_date','chequedate','bank_account','is_advance','remaining_balance','original_advance_id')
            `)
            const existingCols = new Set(colCheck.rows.map((r: any) => r.column_name))

            // Build dynamic INSERT from only real columns
            const colNames: string[] = [
              'id','payment_no','payment_date','supplier_id','business_unit_id','branch_id',
              'payment_mode','amount','currency','bank_account_id','reference_cheque_no',
              'supplier_contact_no','memo','created_by','org_id','status','created_at','updated_at',
            ]
            const colVals: any[] = [
              newId, finalPaymentNo, payment_date, parseInt(supplier_id, 10),
              validatedBusinessUnitId, validatedBranchId,
              payment_mode || null, Number(amount), finalCurrency, validatedBankAccountId,
              reference_cheque_no || null, supplier_contact_no || null, params[11],
              finalCreatedBy, validatedOrgId, 'Draft', new Date(), new Date(),
            ]

            const optionals: Array<[string, string, any]> = [
              ['bank_account',         'bank_account',       bank_account || null],
              ['cheque_date',          'cheque_date',        req.body.cheque_date || null],
              ['chequedate',           'chequedate',         req.body.cheque_date || null],
              ['is_advance',           'is_advance',         req.body.is_advance || false],
              ['remaining_balance',    'remaining_balance',  req.body.is_advance ? Number(amount) : 0],
              ['original_advance_id',  'original_advance_id', req.body.original_advance_id || null],
              ['fiscal_year_id',       'fiscal_year_id',      fiscalYearParam]
            ]
            for (const [col, , val] of optionals) {
              if (existingCols.has(col)) {
                colNames.push(col)
                colVals.push(val)
              }
            }

            const placeholders = colVals.map((_, i) => `$${i + 1}`).join(', ')
            const directInsert = await pool.query(
              `INSERT INTO public.supplier_payment (${colNames.join(', ')})
               VALUES (${placeholders})
               RETURNING id`,
              colVals
            )
            if (directInsert.rows[0]?.id) {
              spResult.success = true
              spResult.payment_id = directInsert.rows[0].id
              spResult.message = 'Payment created (direct insert, SP branch check bypassed)'
              console.log('[payments-sp] ✅ Direct insert succeeded, payment_id:', spResult.payment_id)
            } else {
              throw new Error('Direct insert returned no ID')
            }
          } catch (directErr: any) {
            console.error('[payments-sp] Direct insert failed:', directErr.message)
            return res.status(400).json({ success: false, message: directErr.message })
          }
        } else {
          // True duplicate — allocate next free number and retry SP
          const retryNo = await allocateUniquePaymentNo(pool, preferredPaymentNo, validatedBusinessUnitId, validatedBranchId)
          console.warn('[payments-sp] True duplicate — retrying with:', retryNo)
          const retryParams = [...params]
          retryParams[0] = retryNo
          let retryResult
          try {
            retryResult = await pool.query(query, retryParams)
          } catch (retryErr: any) {
            return res.status(400).json({ success: false, message: retryErr.message })
          }
          const retrySpResult = retryResult?.rows?.[0]
          if (retrySpResult?.success) {
            spResult.success = true
            spResult.payment_id = retrySpResult.payment_id
            spResult.message = retrySpResult.message
          } else {
            return res.status(400).json({
              success: false,
              message: retrySpResult?.message || 'Failed to create payment after retry'
            })
          }
        }
      } else {
        return res.status(400).json({
          success: false,
          message: spResult.message || 'Failed to create payment in database'
        })
      }
    }

    // Success - fetch the created payment record
    const paymentId = spResult.payment_id
    console.log('[payments-sp] createPayment SUCCESS: Created payment with ID:', paymentId)

    // If caller provided fiscal year, attempt to persist it (non-fatal)
    if (fiscalYearParam) {
      try {
        await pool.query('UPDATE public.supplier_payment SET fiscal_year_id = $1::uuid WHERE id = $2::uuid', [fiscalYearParam, paymentId])
        console.log('[payments-sp] createPayment: fiscal_year_id persisted/ensured')
      } catch (fyErr: any) {
        console.warn('[payments-sp] createPayment: Failed to persist fiscal_year_id (non-fatal):', fyErr?.message || fyErr)
      }
    }

    // ✅ NEW (SAVE only): If allocations exist, mark linked purchase returns as fully allocated.
    // This is intentionally NOT part of POST (sp_post_supplier_payment).
    try {
      if (items && Array.isArray(items) && items.length > 0) {
        const ledgerIds = items
          .map((it: any) => it?.supplier_ledger_id ?? it?.supplier_ledger_invoice_id)
          .map((x: any) => parseInt(String(x), 10))
          .filter((n: number) => Number.isFinite(n))
        if (ledgerIds.length > 0) {
          const upd = await pool.query(
            `
            UPDATE purchase_return pr
            SET
              allocated_amount = COALESCE(
                NULLIF(pr.grand_total, 0),
                NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0),
                0
              )::numeric,
              balance_amount = 0::numeric
            FROM supplier_ledger sl
            WHERE sl.id = ANY($1::int[])
              AND pr.invoice_id = sl.document_id
              AND LOWER(TRIM(pr.status)) = 'posted'
            `,
            [ledgerIds]
          )
          console.log('[payments-sp] createPayment: purchase_return rows updated:', upd?.rowCount || 0)

          // ✅ Keep supplier_ledger balance correct after SAVE:
          // In many deployments, balance_amount is re-derived from (amount - paid_amount - hold_amount).
          // So we sync hold_amount to include BOTH:
          //  - draft/pending payment allocations
          //  - posted purchase return totals (so balance deducts returns)
          const holdSync = await pool.query(
            `
            UPDATE supplier_ledger sl
            SET hold_amount = COALESCE(ph.hold_payments, 0::numeric) + COALESCE(rt.ret_total, 0::numeric)
            FROM (
              SELECT
                spi.supplier_ledger_id::int AS sl_id,
                COALESCE(SUM(spi.payment_amount::numeric), 0::numeric) AS hold_payments
              FROM supplier_payment_items spi
              INNER JOIN supplier_payment sp ON sp.id = spi.supplier_payment_id
              WHERE sp.status IN ('Draft', 'Pending')
                AND spi.supplier_ledger_id = ANY($1::int[])
              GROUP BY spi.supplier_ledger_id
            ) ph
            LEFT JOIN (
              SELECT
                sl2.id AS sl_id,
                COALESCE(SUM(
                  COALESCE(
                    NULLIF(pr.grand_total, 0),
                    NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0),
                    0
                  )::numeric
                ), 0::numeric) AS ret_total
              FROM supplier_ledger sl2
              LEFT JOIN purchase_return pr
                ON pr.invoice_id = sl2.document_id
               AND LOWER(TRIM(pr.status)) = 'posted'
              WHERE sl2.id = ANY($1::int[])
              GROUP BY sl2.id
            ) rt ON rt.sl_id = ph.sl_id
            WHERE sl.id = ph.sl_id
            `,
            [ledgerIds]
          )
          console.log('[payments-sp] createPayment: supplier_ledger hold synced (payments+returns):', holdSync?.rowCount || 0)
        }
      }
    } catch (e: any) {
      console.warn('[payments-sp] createPayment: purchase_return update skipped:', e?.message || e)
    }

    // Fetch and return the full created record
    try {
      const fetchQuery = `SELECT * FROM supplier_payment WHERE id = $1 AND org_id = $2`
      const fetchResult = await pool.query(fetchQuery, [paymentId, org_id])
      const createdPayment = fetchResult?.rows?.[0]

      if (!createdPayment) {
        console.warn('[payments-sp] createPayment: Payment created but could not fetch full record')
        return res.status(201).json({
          success: true,
          data: { id: paymentId },
          message: 'Payment created successfully'
        })
      }

      console.log('[payments-sp] createPayment RETURNING CREATED RECORD:', createdPayment)
      return res.status(201).json({
        success: true,
        data: createdPayment,
        message: 'Payment created successfully'
      })
    } catch (fetchError: any) {
      console.error('[payments-sp] createPayment: Error fetching created record:', fetchError.message)
      // Still return 201 since payment was created
      return res.status(201).json({
        success: true,
        data: { id: paymentId },
        message: 'Payment created successfully'
      })
    }
  } catch (error: any) {
    console.error('[payments-sp] createPayment UNEXPECTED ERROR:', {
      message: error.message,
      code: error.code,
      stack: error.stack?.split('\n').slice(0, 10),
      fullError: JSON.stringify(error, null, 2)
    })
    // Return 400 for unexpected errors, not 500
    return res.status(400).json({
      success: false,
      message: 'Payment creation failed: ' + (error.message || 'Unknown error'),
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    })
  }
}

/**
 * Express PUT /api/payments/:id - Update supplier payment
 * Uses direct UPDATE instead of stored procedure
 */
/**
 * Express PUT /api/payments/:id - Update supplier payment
 * USES STORED PROCEDURE: sp_update_supplier_payment
 */
export const updatePayment = async (req: any, res: any) => {
  try {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const { id } = req.params
    const { org_id, updated_by, ...updateData } = req.body

    // ========== VALIDATION ==========
    if (!id || !uuidRegex.test(id)) {
      console.warn('[payments-sp] updatePayment: Invalid id')
      return res.status(400).json({ success: false, message: 'Invalid payment id (must be UUID)' })
    }

    if (!org_id || !uuidRegex.test(org_id)) {
      console.warn('[payments-sp] updatePayment: Invalid org_id')
      return res.status(400).json({ success: false, message: 'Invalid org_id (must be UUID)' })
    }

    if (!updated_by || typeof updated_by !== 'string') {
      console.warn('[payments-sp] updatePayment: Missing updated_by')
      return res.status(400).json({ success: false, message: 'Missing updated_by' })
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ success: false, message: 'No fields to update' })
    }

    // ========== DATABASE CONNECTION ==========
    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] updatePayment: Database pool not initialized')
      return res.status(503).json({ success: false, message: 'Database connection unavailable' })
    }

    // ========== CALL STORED PROCEDURE ==========
    // sp_update_supplier_payment accepts optional fields, so pass only what was provided
    const query = `
      SELECT * FROM sp_update_supplier_payment(
        $1,  -- payment_id
        $2,  -- payment_date
        $3,  -- supplier_id
        $4,  -- payment_mode
        $5,  -- amount
        $6,  -- currency
        $7,  -- bank_account_id
        $8,  -- reference_cheque_no
        $9,  -- supplier_contact_no
        $10, -- memo
        $11, -- updated_by
        $12, -- org_id
        $13, -- bank_account
        $14, -- items_json
        $15, -- status
        $16, -- cheque_date
        $17, -- is_advance
        $18, -- remaining_balance
        $19, -- original_advance_id
        $20  -- fiscal_year_id (optional)
      )
    `

    // Convert items to JSON if provided
    let itemsJson = null
    if (updateData.items && Array.isArray(updateData.items) && updateData.items.length > 0) {
      console.log('[payments-sp] updatePayment: Preparing items for update:', updateData.items)
      itemsJson = JSON.stringify(updateData.items)
    }

    // ========== GENERATE DEFAULT MEMO IF NOT PROVIDED ==========
    let finalUpdateMemo = updateData.memo !== undefined && updateData.memo !== null && updateData.memo.trim() 
      ? updateData.memo.trim() 
      : null
    
    console.log('[payments-sp] updatePayment: Initial memo value:', { 
      memo: updateData.memo, 
      finalUpdateMemo, 
      isMemoEmpty: !finalUpdateMemo 
    })
    
    if (!finalUpdateMemo) {
      try {
        // When memo is cleared/empty, fetch payment details and generate default memo
        console.log('[payments-sp] updatePayment: Generating default memo')
        const fetchQuery = `
          SELECT supplier_id, payment_date FROM supplier_payment WHERE id = $1 AND org_id = $2
        `
        const paymentResult = await pool.query(fetchQuery, [id, org_id])
        const payment = paymentResult?.rows?.[0]
        
        if (payment) {
          const supplierQuery = `SELECT supplier_name FROM suppliers WHERE id = $1`
          const supplierResult = await pool.query(supplierQuery, [payment.supplier_id])
          
          console.log('[payments-sp] updatePayment: Supplier query result:', {
            found: supplierResult?.rows?.length > 0,
            supplier: supplierResult?.rows?.[0]
          })
          
          if (supplierResult?.rows?.[0]?.supplier_name) {
            const supplierName = supplierResult.rows[0].supplier_name
            const dateToUse = updateData.payment_date || payment.payment_date
            const formattedDate = new Date(dateToUse).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric'
            })
            finalUpdateMemo = `Payment for ${supplierName} - ${formattedDate}`
            console.log('[payments-sp] ✅ Generated default memo for update:', finalUpdateMemo)
          } else {
            // Fallback if supplier not found
            const dateToUse = updateData.payment_date || payment.payment_date
            const formattedDate = new Date(dateToUse).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric'
            })
            finalUpdateMemo = `Supplier Payment - ${formattedDate}`
            console.log('[payments-sp] ✅ Generated fallback memo for update:', finalUpdateMemo)
          }
        }
      } catch (memoError: any) {
        console.error('[payments-sp] ⚠️  Error generating default memo:', memoError.message)
      }
    } else {
      console.log('[payments-sp] updatePayment: User provided memo, not generating default:', finalUpdateMemo)
    }

    const params = [
      id,
      updateData.payment_date || null,
      updateData.supplier_id || null,
      updateData.payment_mode || null,
      updateData.amount || null,
      updateData.currency || null,
      updateData.bank_account_id || null,
      updateData.reference_cheque_no || null,
      updateData.supplier_contact_no || null,
      finalUpdateMemo,
      updated_by,
      org_id,
      updateData.bank_account || null,  // $13
      itemsJson,  // $14
      updateData.status || null,  // $15
      updateData.cheque_date || null,  // $16 - cheque_date
      updateData.is_advance !== undefined ? updateData.is_advance : null,  // $17
      updateData.remaining_balance !== undefined ? updateData.remaining_balance : null,  // $18
      updateData.original_advance_id || null,  // $19
      // Validate fiscal_year_id if provided
      (function() {
        if (Object.prototype.hasOwnProperty.call(updateData, 'fiscal_year_id')) {
          const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
          if (!updateData.fiscal_year_id || !uuidRegex.test(updateData.fiscal_year_id)) {
            throw new Error('Invalid fiscal_year_id format: must be a valid UUID')
          }
          return updateData.fiscal_year_id
        }
        return null
      })()
    ]

    console.log('[payments-sp] updatePayment: Calling sp_update_supplier_payment')
    console.log('[payments-sp] updatePayment PARAMS:', { id, updated_by, org_id })

    let result
    try {
      result = await pool.query(query, params)
    } catch (dbError: any) {
      console.error('[payments-sp] updatePayment DATABASE ERROR:')
      console.error('  Code:', dbError.code)
      console.error('  Message:', dbError.message)
      console.error('  Detail:', dbError.detail)
      return res.status(400).json({
        success: false,
        message: `Database error: ${dbError.message}`
      })
    }

    const spResult = result?.rows?.[0]
    if (!spResult) {
      console.error('[payments-sp] updatePayment: No response from stored procedure')
      return res.status(400).json({ success: false, message: 'No response from update operation' })
    }

    // Check stored procedure success flag
    if (!spResult.success) {
      console.warn('[payments-sp] updatePayment: SP returned success=false:', spResult.message)
      return res.status(400).json({ success: false, message: spResult.message || 'Failed to update payment' })
    }

    console.log('[payments-sp] updatePayment SUCCESS')

    // Persist fiscal_year_id on update if provided
    // If caller provided fiscal year (camelCase or snake_case), persist it
    const fiscalYearUpdate = updateData.fiscalYearId ?? updateData.fiscal_year_id ?? null
    if (fiscalYearUpdate) {
      try {
        await pool.query('UPDATE public.supplier_payment SET fiscal_year_id = $1::uuid WHERE id = $2::uuid', [fiscalYearUpdate, id])
        console.log('[payments-sp] updatePayment: fiscal_year_id persisted')
      } catch (fyErr: any) {
        console.warn('[payments-sp] updatePayment: Failed to persist fiscal_year_id:', fyErr?.message || fyErr)
      }
    }

    // ✅ NEW (SAVE only): If allocations exist, mark linked purchase returns as fully allocated.
    try {
      if (updateData.items && Array.isArray(updateData.items) && updateData.items.length > 0) {
        const ledgerIds = updateData.items
          .map((it: any) => it?.supplier_ledger_id ?? it?.supplier_ledger_invoice_id)
          .map((x: any) => parseInt(String(x), 10))
          .filter((n: number) => Number.isFinite(n))
        if (ledgerIds.length > 0) {
          const upd = await pool.query(
            `
            UPDATE purchase_return pr
            SET
              allocated_amount = COALESCE(
                NULLIF(pr.grand_total, 0),
                NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0),
                0
              )::numeric,
              balance_amount = 0::numeric
            FROM supplier_ledger sl
            WHERE sl.id = ANY($1::int[])
              AND pr.invoice_id = sl.document_id
              AND LOWER(TRIM(pr.status)) = 'posted'
            `,
            [ledgerIds]
          )
          console.log('[payments-sp] updatePayment: purchase_return rows updated:', upd?.rowCount || 0)

          const holdSync = await pool.query(
            `
            UPDATE supplier_ledger sl
            SET hold_amount = COALESCE(ph.hold_payments, 0::numeric) + COALESCE(rt.ret_total, 0::numeric)
            FROM (
              SELECT
                spi.supplier_ledger_id::int AS sl_id,
                COALESCE(SUM(spi.payment_amount::numeric), 0::numeric) AS hold_payments
              FROM supplier_payment_items spi
              INNER JOIN supplier_payment sp ON sp.id = spi.supplier_payment_id
              WHERE sp.status IN ('Draft', 'Pending')
                AND spi.supplier_ledger_id = ANY($1::int[])
              GROUP BY spi.supplier_ledger_id
            ) ph
            LEFT JOIN (
              SELECT
                sl2.id AS sl_id,
                COALESCE(SUM(
                  COALESCE(
                    NULLIF(pr.grand_total, 0),
                    NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0),
                    0
                  )::numeric
                ), 0::numeric) AS ret_total
              FROM supplier_ledger sl2
              LEFT JOIN purchase_return pr
                ON pr.invoice_id = sl2.document_id
               AND LOWER(TRIM(pr.status)) = 'posted'
              WHERE sl2.id = ANY($1::int[])
              GROUP BY sl2.id
            ) rt ON rt.sl_id = ph.sl_id
            WHERE sl.id = ph.sl_id
            `,
            [ledgerIds]
          )
          console.log('[payments-sp] updatePayment: supplier_ledger hold synced (payments+returns):', holdSync?.rowCount || 0)
        }
      }
    } catch (e: any) {
      console.warn('[payments-sp] updatePayment: purchase_return update skipped:', e?.message || e)
    }

    // Fetch and return the updated record
    const fetchQuery = `SELECT * FROM supplier_payment WHERE id = $1 AND org_id = $2`
    const fetchResult = await pool.query(fetchQuery, [id, org_id])
    const updated = fetchResult?.rows?.[0]

    return res.json({
      success: true,
      data: updated,
      message: 'Payment updated successfully'
    })
  } catch (error: any) {
    console.error('[payments-sp] updatePayment UNEXPECTED ERROR:', {
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 5)
    })
    return res.status(400).json({
      success: false,
      message: 'Payment update failed: ' + (error.message || 'Unknown error')
    })
  }
}

/**
 * Express DELETE /api/payments/:id - Delete supplier payment
 * USES STORED PROCEDURE: sp_delete_supplier_payment
 */
export const deletePayment = async (req: any, res: any) => {
  try {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const { id } = req.params
    const { org_id, updated_by } = req.body

    // ========== VALIDATION ==========
    if (!id || !uuidRegex.test(id)) {
      console.warn('[payments-sp] deletePayment: Invalid id')
      return res.status(400).json({ success: false, message: 'Invalid payment id (must be UUID)' })
    }

    if (!org_id || !uuidRegex.test(org_id)) {
      console.warn('[payments-sp] deletePayment: Invalid org_id')
      return res.status(400).json({ success: false, message: 'Invalid org_id (must be UUID)' })
    }

    if (!updated_by || typeof updated_by !== 'string') {
      console.warn('[payments-sp] deletePayment: Missing updated_by')
      return res.status(400).json({ success: false, message: 'Missing updated_by' })
    }

    // ========== DATABASE CONNECTION ==========
    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] deletePayment: Database pool not initialized')
      return res.status(503).json({ success: false, message: 'Database connection unavailable' })
    }

    console.log('[payments-sp] deletePayment: Deleting payment', id, 'from org', org_id)

    // ========== CALL STORED PROCEDURE ==========
    const query = `
      SELECT * FROM sp_delete_supplier_payment(
        $1,  -- payment_id
        $2,  -- updated_by
        $3   -- org_id
      )
    `

    const params = [id, updated_by, org_id]

    console.log('[payments-sp] deletePayment: Calling sp_delete_supplier_payment')
    console.log('[payments-sp] deletePayment PARAMS:', { id, updated_by, org_id })

    let result
    try {
      result = await pool.query(query, params)
    } catch (dbError: any) {
      console.error('[payments-sp] deletePayment DATABASE ERROR:')
      console.error('  Code:', dbError.code)
      console.error('  Message:', dbError.message)
      console.error('  Detail:', dbError.detail)
      return res.status(400).json({
        success: false,
        message: `Database error: ${dbError.message}`
      })
    }

    const spResult = result?.rows?.[0]
    if (!spResult) {
      console.error('[payments-sp] deletePayment: No response from stored procedure')
      return res.status(400).json({ success: false, message: 'No response from delete operation' })
    }

    // Check stored procedure success flag
    if (!spResult.success) {
      console.warn('[payments-sp] deletePayment: SP returned success=false:', spResult.message)
      return res.status(400).json({ success: false, message: spResult.message || 'Failed to delete payment' })
    }

    console.log('[payments-sp] deletePayment SUCCESS:', id)

    return res.json({
      success: true,
      message: 'Payment deleted successfully'
    })
  } catch (error: any) {
    console.error('[payments-sp] deletePayment UNEXPECTED ERROR:', {
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 5)
    })
    return res.status(400).json({
      success: false,
      message: 'Payment deletion failed: ' + (error.message || 'Unknown error')
    })
  }
}

/**
 * Express GET /api/payments/allocations/supplier/:supplierId
 * Fetch saved allocations for a supplier across all payments
 */
export const getSavedAllocations = async (req: any, res: any) => {
  try {
    const { supplierId } = req.params
    const { excludePaymentId } = req.query

    console.log('[payments-sp] getSavedAllocations RECEIVED:', {
      supplierId,
      excludePaymentId,
      paramsKeys: Object.keys(req.params),
      queryKeys: Object.keys(req.query)
    })

    if (!supplierId) {
      console.warn('[payments-sp] getSavedAllocations: Missing supplierId')
      return res.status(400).json({
        success: false,
        data: {},
        message: 'Missing supplierId parameter'
      })
    }

    // Convert supplierId to number
    const supplierIdNum = parseInt(supplierId, 10)
    if (isNaN(supplierIdNum)) {
      console.warn('[payments-sp] getSavedAllocations: Invalid supplierId:', supplierId)
      return res.status(400).json({
        success: false,
        data: {},
        message: 'Invalid supplierId - must be a number'
      })
    }

    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] getSavedAllocations: Database pool not initialized')
      return res.status(503).json({
        success: false,
        data: {},
        message: 'Database connection unavailable'
      })
    }

    console.log('[payments-sp] getSavedAllocations: Querying allocations for supplier:', supplierIdNum)

    // Query to get all saved allocations for this supplier
    const query = `
      SELECT spi.supplier_ledger_id, SUM(spi.payment_amount) as allocated_amount
      FROM supplier_payment_items spi
      JOIN supplier_payment sp ON sp.id = spi.supplier_payment_id
      WHERE sp.supplier_id = $1 
      AND sp.status IN ('Draft', 'Cleared')
      ${excludePaymentId ? 'AND sp.id != $2' : ''}
      GROUP BY spi.supplier_ledger_id
    `

    const params = excludePaymentId ? [supplierIdNum, excludePaymentId] : [supplierIdNum]

    console.log('[payments-sp] getSavedAllocations: Executing query with params:', params)

    let result
    try {
      result = await pool.query(query, params)
    } catch (dbError: any) {
      console.error('[payments-sp] getSavedAllocations DATABASE ERROR:', {
        code: dbError.code,
        message: dbError.message,
        detail: dbError.detail
      })
      return res.status(400).json({
        success: false,
        data: {},
        message: `Database error: ${dbError.message}`
      })
    }

    const rows = result?.rows || []
    console.log('[payments-sp] getSavedAllocations: Query returned', rows.length, 'records')
    console.log('[payments-sp] getSavedAllocations: Data:', JSON.stringify(rows, null, 2))

    // Convert to map format: { ledger_id: amount, ... }
    const allocationsMap: Record<string, number> = {}
    rows.forEach((row: any) => {
      allocationsMap[row.supplier_ledger_id] = parseFloat(row.allocated_amount || 0)
    })

    console.log('[payments-sp] getSavedAllocations SUCCESS:', allocationsMap)

    return res.json({
      success: true,
      data: allocationsMap,
      message: 'Saved allocations fetched successfully'
    })
  } catch (error: any) {
    console.error('[payments-sp] getSavedAllocations UNEXPECTED ERROR:', {
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 5)
    })
    return res.status(500).json({
      success: false,
      data: {},
      message: 'Error fetching allocations'
    })
  }
}

/**
 * Express GET /api/payments/:paymentId/items
 * Get allocated items for a specific payment
 */
export const getPaymentItemsHandler = async (req: any, res: any) => {
  try {
    const { paymentId } = req.params

    console.log('[payments-sp] getPaymentItemsHandler RECEIVED:', {
      paymentId,
      paramsKeys: Object.keys(req.params)
    })

    if (!paymentId || paymentId.trim() === '') {
      console.warn('[payments-sp] getPaymentItemsHandler: Missing paymentId')
      return res.status(400).json({
        success: false,
        data: [],
        message: 'Missing paymentId parameter'
      })
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(paymentId)) {
      console.warn('[payments-sp] getPaymentItemsHandler: Invalid paymentId format (not a UUID):', paymentId)
      return res.status(400).json({
        success: false,
        data: [],
        message: `Invalid paymentId format. Expected UUID format, got: "${paymentId}". Example: 10e3ad5d-8686-4915-b6df-133c60c4474e`
      })
    }

    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] getPaymentItemsHandler: Database pool not initialized')
      return res.status(503).json({
        success: false,
        data: [],
        message: 'Database connection unavailable'
      })
    }

    console.log('[payments-sp] getPaymentItemsHandler: Fetching items for payment:', paymentId)

    // Query to get payment items - only from supplier_payment_items
    const query = `
      SELECT spi.payment_item_id, 
             spi.supplier_ledger_id, 
             spi.payment_amount,
             spi.supplier_payment_id
      FROM supplier_payment_items spi
      WHERE spi.supplier_payment_id = $1
      ORDER BY spi.payment_item_id DESC
    `

    const params = [paymentId]

    console.log('[payments-sp] getPaymentItemsHandler: Executing query with params:', params)

    let result
    try {
      result = await pool.query(query, params)
    } catch (dbError: any) {
      console.error('[payments-sp] getPaymentItemsHandler DATABASE ERROR:', {
        code: dbError.code,
        message: dbError.message,
        detail: dbError.detail
      })
      return res.status(400).json({
        success: false,
        data: [],
        message: `Database error: ${dbError.message}`
      })
    }

    const rows = result?.rows || []
    console.log('[payments-sp] getPaymentItemsHandler: Query returned', rows.length, 'items')
    console.log('[payments-sp] getPaymentItemsHandler: Data:', JSON.stringify(rows, null, 2))

    return res.json({
      success: true,
      data: rows,
      message: 'Payment items fetched successfully'
    })
  } catch (error: any) {
    console.error('[payments-sp] getPaymentItemsHandler UNEXPECTED ERROR:', {
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 5)
    })
    return res.status(500).json({
      success: false,
      data: [],
      message: 'Error fetching payment items'
    })
  }
}

/**
 * POST /payments/:paymentId/post
 * Post a supplier payment with journal entry creation
 */
export const postPaymentHandler = async (req: any, res: any) => {
  try {
    const { paymentId } = req.params
    const body = req.body

    console.log('[payments-sp] postPaymentHandler RECEIVED:', { paymentId, org_id: body?.org_id })

    if (!body.org_id || !paymentId) {
      console.error('[payments-sp] postPaymentHandler missing fields:', { paymentId: !!paymentId, org_id: !!body?.org_id })
      return res.status(400).json({
        success: false,
        message: 'Missing required fields'
      })
    }

    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] postPaymentHandler: Database pool not initialized')
      return res.status(503).json({
        success: false,
        message: 'Database connection unavailable'
      })
    }

    console.log('[payments-sp] postPaymentHandler: Calling sp_post_supplier_payment for payment:', paymentId)

    try {
      const result = await pool.query(
        'SELECT * FROM sp_post_supplier_payment($1, $2, $3)',
        [paymentId, body.updated_by || 'system', body.org_id]
      )

      const queryResult = result.rows[0]
      console.log('[payments-sp] postPaymentHandler SP result:', queryResult)

      if (queryResult?.success) {
        return res.json({
          success: true,
          message: queryResult.message || 'Payment posted successfully'
        })
      } else {
        return res.status(400).json({
          success: false,
          message: queryResult?.message || 'Error posting payment'
        })
      }
    } catch (dbError: any) {
      console.error('[payments-sp] postPaymentHandler DATABASE ERROR:', {
        code: dbError.code,
        message: dbError.message,
        detail: dbError.detail
      })
      return res.status(400).json({
        success: false,
        message: `Database error: ${dbError.message}`
      })
    }
  } catch (error: any) {
    console.error('[payments-sp] postPaymentHandler UNEXPECTED ERROR:', error)
    return res.status(500).json({
      success: false,
      message: 'Error posting payment'
    })
  }
}

/**
 * getSupplierAdvance - GET /api/payments/advance/:supplierId
 * Fetch remaining advance balance and payment ID for a supplier in a specific business unit
 * Query params: businessUnitId (required)
 * Returns: remaining advance amount and advance payment ID for supplier in business unit
 */
export const getSupplierAdvance = async (req: any, res: any) => {
  try {
    const { supplierId } = req.params
    const { businessUnitId } = req.query

    console.log('[payments-sp] getSupplierAdvance CALLED:', { supplierId, businessUnitId })

    const supplierIdInt = parseInt(supplierId, 10)
    if (isNaN(supplierIdInt)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid supplier ID',
        data: null
      })
    }

    if (!businessUnitId) {
      return res.status(400).json({
        success: false,
        message: 'businessUnitId query parameter is required',
        data: null
      })
    }

    const pool = getPool()
    if (!pool) {
      console.error('[payments-sp] getSupplierAdvance: Database pool not initialized')
      return res.status(503).json({
        success: false,
        message: 'Database connection unavailable',
        data: null
      })
    }

    try {
      const result = await pool.query(
        `SELECT 
           id as advance_payment_id,
           COALESCE(SUM(remaining_balance) OVER(), 0) as total_advance
         FROM public.supplier_payment
         WHERE supplier_id = $1 
           AND business_unit_id = $2::uuid
           AND is_advance = TRUE
           AND status != 'Draft'
         ORDER BY created_at DESC
         LIMIT 1`,
        [supplierIdInt, businessUnitId]
      )

      if (result.rows.length === 0) {
        return res.json({
          success: true,
          message: 'No advance payment found',
          data: { advanceAmount: 0, advancePaymentId: null }
        })
      }

      const advanceAmount = parseFloat(result.rows[0]?.total_advance || '0')
      const advancePaymentId = result.rows[0]?.advance_payment_id

      console.log('[payments-sp] getSupplierAdvance Result:', { advanceAmount, advancePaymentId })

      return res.json({
        success: true,
        message: 'Advance amount fetched successfully',
        data: { advanceAmount, advancePaymentId }
      })
    } catch (dbError: any) {
      console.error('[payments-sp] getSupplierAdvance DATABASE ERROR:', {
        code: dbError.code,
        message: dbError.message,
        detail: dbError.detail
      })
      return res.status(500).json({
        success: false,
        message: `Database error: ${dbError.message}`,
        data: null
      })
    }
  } catch (error: any) {
    console.error('[payments-sp] getSupplierAdvance UNEXPECTED ERROR:', error)
    return res.status(500).json({
      success: false,
      message: 'Error fetching supplier advance amount',
      data: null
    })
  }
}


