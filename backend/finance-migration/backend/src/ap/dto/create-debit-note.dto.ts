/**
 * File: backend/src/ap/dto/create-debit-note.dto.ts
 * Purpose: DTOs for creating a Debit Note (supplier credit) payload.
 */

import { IsString, IsOptional, IsNumber, IsArray, ValidateNested, IsDateString } from 'class-validator'
import { Type } from 'class-transformer'

/**
 * DebitNoteLineDto
 * Purpose: Line-level payload for a debit note (item/account line).
 */
export class DebitNoteLineDto {
  @IsOptional()
  @IsString()
  id?: string

  @IsOptional()
  @IsString()
  account_id?: string | null

  @IsOptional()
  @IsString()
  item_id?: string | null

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsNumber()
  quantity?: number

  @IsOptional()
  @IsNumber()
  unit_price?: number

  @IsOptional()
  @IsNumber()
  line_total?: number
}

/**
 * CreateDebitNoteDto
 * Purpose: Payload when creating a new debit note (credit from supplier).
 */
export class CreateDebitNoteDto {
  @IsString()
  supplier_id!: string

  @IsOptional()
  @IsString()
  branch_id?: string | null

  @IsString()
  note_no!: string

  @IsDateString()
  note_date!: string

  @IsNumber()
  total_amount!: number

  @IsOptional()
  @IsString()
  currency?: string

  @IsOptional()
  @IsString()
  status?: string

  @IsOptional()
  @IsString()
  reason?: string

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DebitNoteLineDto)
  lines?: DebitNoteLineDto[]
}