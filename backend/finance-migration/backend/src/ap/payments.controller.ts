/**
 * File: backend/src/ap/payments.controller.ts
 * Purpose: REST controller for Supplier Payments API routes.
 *
 * Routes:
 *  - GET   /ap/payments
 *  - GET   /ap/payments/:id
 *  - POST  /ap/payments
 *  - POST  /ap/payments/:id/apply
 */

import { Controller, Get, Post, Body, Param, Query, HttpCode, Logger } from '@nestjs/common'
import { PaymentsService } from './payments.service'
import { CreatePaymentDto } from './dto/create-payment.dto'
import { ApplyPaymentDto } from './dto/apply-payment.dto'

/**
 * PaymentsController
 * Purpose: Define HTTP endpoints for payments CRUD and actions.
 */
@Controller('payments')
export class PaymentsController {
  private logger = new Logger(PaymentsController.name)

  constructor(private readonly paymentsService: PaymentsService) {}

  /**
   * list - GET /api/payments
   * Optional query params: supplierId, branchId, startDate, endDate
   */
  @Get()
  async list(@Query() query: any) {
    return this.paymentsService.getPayments(query)
  }

  /**
   * getSupplierAdvance - GET /api/payments/advance/:supplierId
   * MUST be before @Get(':id') to prevent catch-all route from matching first
   * Query params: businessUnitId (required)
   * Returns: remaining advance amount for supplier in business unit
   */
  @Get('advance/:supplierId')
  async getSupplierAdvance(@Param('supplierId') supplierId: string, @Query('businessUnitId') businessUnitId: string) {
    const supplierIdInt = parseInt(supplierId, 10)
    if (isNaN(supplierIdInt)) {
      return {
        success: false,
        message: 'Invalid supplier ID',
        data: null
      }
    }

    try {
      const advanceAmount = await this.paymentsService.getSupplierAdvanceAmount(supplierIdInt, businessUnitId)
      return {
        success: true,
        message: 'Advance amount fetched successfully',
        data: { advanceAmount }
      }
    } catch (err) {
      this.logger.error('[getSupplierAdvance] Error:', err instanceof Error ? err.message : err)
      return {
        success: false,
        message: 'Failed to fetch advance amount',
        data: null
      }
    }
  }

  /**
   * getOne - GET /api/payments/:id
   */
  @Get(':id')
  async getOne(@Param('id') id: string) {
    return this.paymentsService.getPayment(id)
  }

  /**
   * create - POST /api/payments
   * Accepts payment creation request and calls service to insert via stored procedure
   * Accepts any body without DTO validation - returns HTTP 200 always
   */
  @Post()
  @HttpCode(200)
  async create(@Body() payload: any) {
    this.logger.log('[create] Raw payload received:', payload)
    this.logger.log('[create] Payload.items:', payload.items)
    this.logger.log('[create] Payload keys:', Object.keys(payload))
    this.logger.log('[create] Full JSON:', JSON.stringify(payload, null, 2))
    try {
      const result = await this.paymentsService.createPayment(payload)
      this.logger.log('[create] Service returned:', result)
      return result
    } catch (err) {
      this.logger.error('[create] Unhandled error:', err instanceof Error ? err.message : err)
      return {
        success: false,
        message: `Server error: ${err instanceof Error ? err.message : 'Unknown error'}`,
        data: null
      }
    }
  }

  /**
   * apply - POST /ap/payments/:id/apply
   * Body: { applications: [ { bill_id, amount_applied }, ... ] }
   */
  @Post(':id/apply')
  @HttpCode(200)
  async applyPayment(@Param('id') id: string, @Body() body: ApplyPaymentDto) {
    return this.paymentsService.applyPayment(id, body.applications)
  }
}
