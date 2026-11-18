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

@Controller('payments')
export class SupplierPaymentsController {
  constructor(private readonly paymentsService: SupplierPaymentsService) {}

  /**
   * GET /payments
   * List supplier payments with optional filters
   */
  @Get()
  async getPayments(
    @Query('org_id') orgId: string,
    @Query('business_unit_id') businessUnitId?: string,
    @Query('branch_id') branchId?: string,
    @Query('status') status?: string,
    @Query('limit') limit: string = '100',
    @Query('offset') offset: string = '0'
  ) {
    try {
      if (!orgId) {
        throw new HttpException('Missing required parameter: org_id', HttpStatus.BAD_REQUEST)
      }

      const payments = await this.paymentsService.getPayments(
        orgId,
        businessUnitId,
        branchId,
        status,
        parseInt(limit, 10),
        parseInt(offset, 10)
      )

      return {
        success: true,
        data: payments,
        message: 'Payments fetched successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] GET error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error fetching payments'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * GET /payments/:paymentId
   * Get a single supplier payment
   */
  @Get(':paymentId')
  async getPaymentById(
    @Param('paymentId') paymentId: string,
    @Query('org_id') orgId: string
  ) {
    try {
      if (!orgId || !paymentId) {
        throw new HttpException('Missing required parameters', HttpStatus.BAD_REQUEST)
      }

      const payment = await this.paymentsService.getPaymentById(paymentId, orgId)

      if (!payment) {
        throw new HttpException('Payment not found', HttpStatus.NOT_FOUND)
      }

      return {
        success: true,
        data: payment,
        message: 'Payment fetched successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] GET :paymentId error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error fetching payment'
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * POST /payments
   * Create a new supplier payment
   */
  @Post()
  async createPayment(@Body() payload: any) {
    try {
      if (!payload.org_id || !payload.payment_no || !payload.supplier_id) {
        throw new HttpException(
          'Missing required fields: org_id, payment_no, supplier_id',
          HttpStatus.BAD_REQUEST
        )
      }

      const result = await this.paymentsService.createPayment(payload)

      return {
        success: true,
        data: result,
        message: 'Payment created successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] POST error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error creating payment'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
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

  /**
   * POST /payments/:paymentId/post
   * Post/Clear a supplier payment
   */
  @Post(':paymentId/post')
  async postPayment(
    @Param('paymentId') paymentId: string,
    @Body() body: { org_id: string; updated_by: string }
  ) {
    try {
      if (!body.org_id || !paymentId) {
        throw new HttpException('Missing required fields', HttpStatus.BAD_REQUEST)
      }

      const result = await this.paymentsService.postPayment(paymentId, body.org_id, body.updated_by)

      return {
        success: true,
        message: 'Payment posted successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] POST /post error:', error)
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
   */
  @Post(':paymentId/void')
  async voidPayment(
    @Param('paymentId') paymentId: string,
    @Body() body: { org_id: string; updated_by: string; void_reason?: string }
  ) {
    try {
      if (!body.org_id || !paymentId) {
        throw new HttpException('Missing required fields', HttpStatus.BAD_REQUEST)
      }

      const result = await this.paymentsService.voidPayment(
        paymentId,
        body.void_reason || '',
        body.org_id,
        body.updated_by
      )

      return {
        success: true,
        message: 'Payment voided successfully'
      }
    } catch (error: any) {
      console.error('[SupplierPaymentsController] POST /void error:', error)
      throw new HttpException(
        {
          success: false,
          message: error.message || 'Error voiding payment'
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }
}
