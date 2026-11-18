/**
 * File: backend/src/ap/dto/apply-payment.dto.ts
 * Purpose: DTO for applying an existing payment to multiple bills.
 */

import { IsArray, ValidateNested, IsString, IsNumber } from 'class-validator'
import { Type } from 'class-transformer'

/**
 * ApplyItemDto
 * Purpose: Individual application item for applying payment to a bill.
 */
export class ApplyItemDto {
  @IsString()
  bill_id!: string

  @IsNumber()
  amount_applied!: number
}

/**
 * ApplyPaymentDto
 * Purpose: Request body for POST /ap/payments/:id/apply
 */
export class ApplyPaymentDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ApplyItemDto)
  applications!: ApplyItemDto[]
}
