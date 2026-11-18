/**
 * File: backend/src/ar/payments-received/payments-received.controller.ts
 * Purpose: NestJS HTTP controller exposing payments-received endpoints with direct database queries.
 *
 * Notes:
 * - Uses @Controller, @Get, @Post, @Put, @Delete decorators for NestJS routing
 * - Mounted under /ar/payments prefix
 * - Injects PaymentsReceivedService for database operations
 */

import { Controller, Get, Post, Put, Delete, Body, Param, Query, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { CreatePaymentReceivedDto } from './dto/create-payment-received.dto'
import { UpdatePaymentReceivedDto } from './dto/update-payment-received.dto'
import { PaymentsReceivedService } from './payments-received.service'

@Controller('ar/payments')
export class PaymentsReceivedController {
  private readonly logger = new Logger(PaymentsReceivedController.name)

  constructor(private readonly service: PaymentsReceivedService) {}

  /**
   * @Get()
   * Purpose: Get list of all payments from database
   */
  @Get()
  async findAll(@Query('search') search?: string) {
    try {
      this.logger.log('========== GET /ar/payments START ==========')
      this.logger.log(`Search query: ${search || 'none'}`)

      const data = await this.service.findAll({ search })

      this.logger.log(`Found ${data.length} payments`)
      this.logger.log('========== GET /ar/payments SUCCESS ==========')

      return data
    } catch (error: any) {
      this.logger.error('========== GET /ar/payments FAILED ==========')
      this.logger.error('Error:', error.message)
      throw new HttpException(
        { message: error.message || 'Failed to fetch payments' },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * @Get(':id')
   * Purpose: Get single payment by id from database
   */
  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      this.logger.log(`========== GET /ar/payments/${id} START ==========`)

      const item = await this.service.findOne(id)

      if (!item) {
        this.logger.warn(`Payment not found: ${id}`)
        throw new HttpException({ message: 'Payment not found' }, HttpStatus.NOT_FOUND)
      }

      this.logger.log('========== GET /ar/payments/:id SUCCESS ==========')
      return item
    } catch (error: any) {
      this.logger.error('========== GET /ar/payments/:id FAILED ==========')
      this.logger.error('Error:', error.message)

      if (error.status === HttpStatus.NOT_FOUND) throw error

      throw new HttpException(
        { message: error.message || 'Failed to fetch payment' },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * @Post()
   * Purpose: Create a new payment with allocations in database
   */
  @Post()
  async create(@Body() payload: any) {
    try {
      this.logger.log('========== POST /ar/payments START ==========')
      this.logger.log('Request body:', JSON.stringify(payload, null, 2))

      const created = await this.service.create(payload)

      this.logger.log('========== POST /ar/payments SUCCESS ==========')
      return created
    } catch (error: any) {
      this.logger.error('========== POST /ar/payments FAILED ==========')
      this.logger.error('Error Message:', error.message)
      this.logger.error('Error:', error)

      if (error.status) throw error

      throw new HttpException(
        { message: error.message || 'Failed to create payment' },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * @Put(':id')
   * Purpose: Update an existing payment
   */
  @Put(':id')
  async update(@Param('id') id: string, @Body() payload: UpdatePaymentReceivedDto) {
    try {
      this.logger.log(`========== PUT /ar/payments/${id} START ==========`)
      this.logger.log('Request body:', JSON.stringify(payload, null, 2))

      const updated = await this.service.update(id, payload)

      if (!updated) {
        this.logger.warn(`Payment not found: ${id}`)
        throw new HttpException({ message: 'Payment not found' }, HttpStatus.NOT_FOUND)
      }

      this.logger.log('========== PUT /ar/payments/:id SUCCESS ==========')
      return updated
    } catch (error: any) {
      this.logger.error('========== PUT /ar/payments/:id FAILED ==========')
      this.logger.error('Error:', error.message)

      if (error.status) throw error

      throw new HttpException(
        { message: error.message || 'Failed to update payment' },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }

  /**
   * @Delete(':id')
   * Purpose: Delete a payment (soft delete)
   */
  @Delete(':id')
  async remove(@Param('id') id: string) {
    try {
      this.logger.log(`========== DELETE /ar/payments/${id} START ==========`)

      const deleted = await this.service.remove(id)

      if (!deleted) {
        this.logger.warn(`Payment not found: ${id}`)
        throw new HttpException({ message: 'Payment not found' }, HttpStatus.NOT_FOUND)
      }

      this.logger.log('========== DELETE /ar/payments/:id SUCCESS ==========')
      return { message: 'Payment deleted successfully' }
    } catch (error: any) {
      this.logger.error('========== DELETE /ar/payments/:id FAILED ==========')
      this.logger.error('Error:', error.message)

      if (error.status) throw error

      throw new HttpException(
        { message: error.message || 'Failed to delete payment' },
        HttpStatus.INTERNAL_SERVER_ERROR
      )
    }
  }
}