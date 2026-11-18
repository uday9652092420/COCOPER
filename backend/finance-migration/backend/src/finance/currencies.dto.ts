/**
 * File: backend/src/finance/currencies.dto.ts
 * Purpose: Data Transfer Objects for Currency CRUD operations
 */

export class CreateCurrencyDto {
  code!: string
  name!: string
  symbol!: string
  decimal_places?: number
  is_active?: boolean
}

export class UpdateCurrencyDto {
  code?: string
  name?: string
  symbol?: string
  decimal_places?: number
  is_active?: boolean
}

export interface CurrencyDto {
  code: string
  name: string
  symbol: string
  decimal_places?: number
  is_active: boolean
  created_at: string
  updated_at?: string
}

export interface CurrencyRow {
  code: string
  name: string
  symbol: string
  decimal_places?: number
  is_active: boolean
  created_at: string
  updated_at?: string
}

export interface NextCodeResponse {
  code: string
}
