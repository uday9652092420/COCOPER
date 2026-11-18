/**
 * File: backend/src/ap/dto/update-debit-note.dto.ts
 * Purpose: DTO for updating a Debit Note (partial allowed).
 */

import { IsOptional, IsString, IsNumber, IsArray, ValidateNested, IsDateString } from 'class-validator'
import { Type } from 'class-transformer'
import { DebitNoteLineDto } from './create-debit-note.dto'

/**
 * UpdateDebitNoteDto
 * Purpose: Partial payload for updating a debit note.
 */
export class UpdateDebitNoteDto {
  @IsOptional()
  @IsString()
  supplier_id?: string

  @IsOptional()
  @IsString()
  branch_id?: string | null

  @IsOptional()
  @IsString()
  note_no?: string

  @IsOptional()
  @IsDateString()
  note_date?: string

  @IsOptional()
  @IsNumber()
  total_amount?: number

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