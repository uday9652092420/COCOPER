/**
 * File: backend/src/finance/currencies.service.ts
 * Purpose: Business logic for Currency CRUD with validation
 */

import { CurrenciesRepository } from './currencies.repository.js'
import { CurrencyDto, CreateCurrencyDto, UpdateCurrencyDto } from './currencies.dto.js'

export class CurrenciesService {
  constructor(private readonly repository: CurrenciesRepository) {}

  /**
   * Create a new currency with validation
   */
  async createCurrency(data: CreateCurrencyDto): Promise<CurrencyDto> {
    try {
      // Validate required fields
      if (!data.code || data.code.trim() === '') {
        const err = new Error('Currency code is required')
        ;(err as any).statusCode = 400
        throw err
      }
      if (!data.name || data.name.trim() === '') {
        const err = new Error('Currency name is required')
        ;(err as any).statusCode = 400
        throw err
      }
      if (!data.symbol || data.symbol.trim() === '') {
        const err = new Error('Currency symbol is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Creating currency: ${data.code}`)

      // Let the stored procedure and database constraint handle duplicates
      const currency = await this.repository.create({
        ...data,
        code: data.code.toUpperCase()
      })

      return currency
    } catch (err: any) {
      console.error(`[Service] Failed to create currency: ${err.message}`)
      const msg = err?.message || ''
      if (msg.includes('already exists') || err?.code === '23505') {
        const e = new Error(msg || 'Currency code already exists')
        ;(e as any).statusCode = 409
        throw e
      }
      throw err
    }
  }

  /**
   * Update an existing currency
   */
  async updateCurrency(id: string, data: UpdateCurrencyDto): Promise<CurrencyDto> {
    try {
      if (!id || id.trim() === '') {
        const err = new Error('Currency ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Updating currency: ${id}`)

      const currency = await this.repository.update(id, data)
      return currency
    } catch (err: any) {
      console.error(`[Service] Failed to update currency: ${err.message}`)
      throw err
    }
  }

  /**
   * Delete a currency
   */
  async deleteCurrency(id: string): Promise<boolean> {
    try {
      if (!id || id.trim() === '') {
        const err = new Error('Currency ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Deleting currency: ${id}`)

      const deleted = await this.repository.delete(id)
      if (!deleted) {
        const err = new Error('Currency not found')
        ;(err as any).statusCode = 404
        throw err
      }

      return deleted
    } catch (err: any) {
      console.error(`[Service] Failed to delete currency: ${err.message}`)
      throw err
    }
  }

  /**
   * Get all currencies
   */
  async getAllCurrencies(): Promise<CurrencyDto[]> {
    try {
      console.log(`[Service] Getting all currencies`)
      const currencies = await this.repository.getAll()
      return currencies
    } catch (err: any) {
      console.error(`[Service] Failed to get currencies: ${err.message}`)
      throw err
    }
  }

  /**
   * Get a single currency by ID
   */
  async getCurrencyById(id: string): Promise<CurrencyDto> {
    try {
      if (!id || id.trim() === '') {
        const err = new Error('Currency ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Getting currency by ID: ${id}`)

      const currency = await this.repository.getByCode(id)
      if (!currency) {
        const err = new Error('Currency not found')
        ;(err as any).statusCode = 404
        throw err
      }

      return currency
    } catch (err: any) {
      console.error(`[Service] Failed to get currency by ID: ${err.message}`)
      throw err
    }
  }

  /**
   * Get next auto-generated currency code
   */
  async getNextCurrencyCode(): Promise<{ code: string }> {
    try {
      console.log(`[Service] Getting next currency code`)

      const code = await this.repository.getNextCode()
      return { code }
    } catch (err: any) {
      console.error(`[Service] Failed to get next currency code: ${err.message}`)
      // Fallback to CU001 on error
      return { code: 'CU001' }
    }
  }
}
