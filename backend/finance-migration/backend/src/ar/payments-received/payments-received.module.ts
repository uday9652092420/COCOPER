/**
 * File: backend/src/ar/payments-received/payments-received.module.ts
 * Purpose: NestJS module for payments-received feature with database integration.
 *
 * Notes:
 * - Imports DatabaseModule for database operations
 * - Registers PaymentsReceivedController and PaymentsReceivedService
 * - Exports PaymentsReceivedService for use in other modules
 */

import { Module } from '@nestjs/common'
import { DatabaseModule } from '../../database/database.module'
import { PaymentsReceivedController } from './payments-received.controller'
import { PaymentsReceivedService } from './payments-received.service'

@Module({
  imports: [DatabaseModule],
  controllers: [PaymentsReceivedController],
  providers: [PaymentsReceivedService],
  exports: [PaymentsReceivedService]
})
export class PaymentsReceivedModule {}