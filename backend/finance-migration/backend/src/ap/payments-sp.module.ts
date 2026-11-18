/**
 * File: backend/src/ap/payments-sp.module.ts
 * Purpose: NestJS module for Supplier Payments feature
 */

import { Module } from '@nestjs/common'
import { DatabaseModule } from '../database/database.module'
import { SupplierPaymentsController } from './payments-sp.controller'
import { SupplierPaymentsService } from './payments-sp.service'

@Module({
  imports: [DatabaseModule],
  controllers: [SupplierPaymentsController],
  providers: [SupplierPaymentsService],
  exports: [SupplierPaymentsService]
})
export class SupplierPaymentsModule {}

