/**
 * File: backend/src/finance/currencies.repository.ts
 * Purpose: Repository layer for Currency CRUD using PostgreSQL stored procedures
 */

import { DatabaseService } from '../database/database.service.js'
import { CurrencyDto, CurrencyRow, CreateCurrencyDto, UpdateCurrencyDto } from './currencies.dto.js'

export class CurrenciesRepository {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Create a new currency using stored procedure
   */
  async create(data: CreateCurrencyDto): Promise<CurrencyDto> {
    try {
      console.log(`[Repository] Creating currency: ${data.code}`)

      const result = await this.db.query<CurrencyRow>(
        `SELECT code, name, symbol, decimal_places, is_active, created_at, updated_at FROM sp_create_currency($1::CHARACTER(3), $2::VARCHAR, $3::VARCHAR, $4::INTEGER, $5::BOOLEAN)`,
        [
          data.code,
          data.name,
          data.symbol,
          data.decimal_places || 2,
          data.is_active !== false
        ]
      )

      if (!result.rows.length) {
        throw new Error('Failed to create currency')
      }

      return this.mapRowToDto(result.rows[0])
    } catch (err: any) {
      console.error(`[Repository] Failed to create currency: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Update an existing currency using stored procedure
   */
  async update(code: string, data: UpdateCurrencyDto): Promise<CurrencyDto> {
    try {
      console.log(`[Repository] Updating currency: ${code}`)

      const result = await this.db.query<CurrencyRow>(
        `SELECT code, name, symbol, decimal_places, is_active, created_at, updated_at FROM sp_update_currency($1::CHARACTER(3), $2::CHARACTER(3), $3::VARCHAR, $4::VARCHAR, $5::INTEGER, $6::BOOLEAN)`,
        [
          code,
          data.code || null,
          data.name || null,
          data.symbol || null,
          data.decimal_places || null,
          data.is_active !== undefined ? data.is_active : null
        ]
      )

      if (!result.rows.length) {
        throw new Error('Currency not found')
      }

      return this.mapRowToDto(result.rows[0])
    } catch (err: any) {
      console.error(`[Repository] Failed to update currency: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Delete a currency using stored procedure
   */
  async delete(code: string): Promise<boolean> {
    try {
      console.log(`[Repository] Deleting currency: ${code}`)

      const result = await this.db.query<{ sp_delete_currency: boolean }>(
        `SELECT sp_delete_currency($1::CHARACTER(3)) as sp_delete_currency`,
        [code]
      )

      return result.rows[0]?.sp_delete_currency || false
    } catch (err: any) {
      console.error(`[Repository] Failed to delete currency: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Get all currencies using stored procedure
   */
  async getAll(): Promise<CurrencyDto[]> {
    try {
      console.log(`[Repository] Getting all currencies`)

      const result = await this.db.query<CurrencyRow>(
        `SELECT code, name, symbol, decimal_places, is_active, created_at, updated_at FROM sp_get_currencies()`
      )

      return result.rows.map(row => this.mapRowToDto(row))
    } catch (err: any) {
      console.error(`[Repository] Failed to get currencies: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Get a single currency by code using stored procedure
   */
  async getByCode(code: string): Promise<CurrencyDto | null> {
    try {
      console.log(`[Repository] Getting currency by code: ${code}`)

      const result = await this.db.query<CurrencyRow>(
        `SELECT code, name, symbol, decimal_places, is_active, created_at, updated_at FROM sp_get_currency_by_code($1::CHARACTER(3))`,
        [code]
      )

      if (!result.rows.length) {
        return null
      }

      return this.mapRowToDto(result.rows[0])
    } catch (err: any) {
      console.error(`[Repository] Failed to get currency by code: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Get next auto-generated currency code
   */
  async getNextCode(): Promise<string> {
    try {
      console.log(`[Repository] Getting next currency code`)

      const result = await this.db.query<{ code: string }>(
        `SELECT sp_get_next_currency_code() as code`
      )

      return result.rows[0]?.code || 'CU001'
    } catch (err: any) {
      console.error(`[Repository] Failed to get next currency code: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Map database row to DTO
   */
  private mapRowToDto(row: CurrencyRow): CurrencyDto {
    return {
      code: row.code,
      name: row.name,
      symbol: row.symbol,
      decimal_places: row.decimal_places,
      is_active: row.is_active,
      created_at: row.created_at,
      updated_at: row.updated_at
    }
  }
}
