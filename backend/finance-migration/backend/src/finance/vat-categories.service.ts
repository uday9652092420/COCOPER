/**
 * File: backend/src/finance/vat-categories.service.ts
 * Purpose: Business logic for VAT Categories CRUD with validation
 */

import { VATCategoriesRepository } from './vat-categories.repository.js'
import { 
  VATCategoryDto, 
  CreateVATCategoryDto, 
  UpdateVATCategoryDto 
} from './vat-categories.dto.js'

export class VATCategoriesService {
  constructor(private readonly repository: VATCategoriesRepository) {}

  /**
   * Create a new VAT category with validation
   */
  async createVatCategory(data: CreateVATCategoryDto): Promise<VATCategoryDto> {
    try {
      // Validate required fields
      if (!data.vat_name || data.vat_name.trim() === '') {
        const err = new Error('VAT name is required')
        ;(err as any).statusCode = 400
        throw err
      }
      if (!data.start_date) {
        const err = new Error('Start date is required')
        ;(err as any).statusCode = 400
        throw err
      }
      if (data.tax_percentage === null || data.tax_percentage === undefined) {
        const err = new Error('Tax percentage is required')
        ;(err as any).statusCode = 400
        throw err
      }
      if (data.tax_percentage < 0 || data.tax_percentage > 100) {
        const err = new Error('Tax percentage must be between 0 and 100')
        ;(err as any).statusCode = 400
        throw err
      }
      if (!data.account_receivable_id) {
        const err = new Error('Account receivable is required')
        ;(err as any).statusCode = 400
        throw err
      }
      if (!data.account_payable_id) {
        const err = new Error('Account payable is required')
        ;(err as any).statusCode = 400
        throw err
      }
      if (data.tax_code != null && String(data.tax_code).trim().length > 4) {
        const err = new Error('Tax code must be at most 4 characters')
        ;(err as any).statusCode = 400
        throw err
      }

      // Validate date logic
      if (data.end_date && new Date(data.end_date) < new Date(data.start_date)) {
        const err = new Error('End date cannot be before start date')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[VAT Categories Service] Creating VAT category: ${data.vat_name}`)

      const category = await this.repository.create(data)
      return category
    } catch (err: any) {
      console.error(`[VAT Categories Service] Failed to create VAT category: ${err.message}`)
      throw err
    }
  }

  /**
   * Update an existing VAT category
   */
  async updateVatCategory(id: string, data: UpdateVATCategoryDto): Promise<VATCategoryDto> {
    try {
      if (!id || id.trim() === '') {
        const err = new Error('VAT Category ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      // Validate date logic if provided
      if (data.end_date && data.start_date && new Date(data.end_date) < new Date(data.start_date)) {
        const err = new Error('End date cannot be before start date')
        ;(err as any).statusCode = 400
        throw err
      }

      // Validate tax percentage
      if (data.tax_percentage !== undefined && (data.tax_percentage < 0 || data.tax_percentage > 100)) {
        const err = new Error('Tax percentage must be between 0 and 100')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[VAT Categories Service] Updating VAT category: ${id}`)

      const category = await this.repository.update(id, data)
      return category
    } catch (err: any) {
      console.error(`[VAT Categories Service] Failed to update VAT category: ${err.message}`)
      throw err
    }
  }

  /**
   * Delete a VAT category
   */
  async deleteVatCategory(id: string): Promise<boolean> {
    try {
      if (!id || id.trim() === '') {
        const err = new Error('VAT Category ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[VAT Categories Service] Deleting VAT category: ${id}`)

      const deleted = await this.repository.delete(id)
      if (!deleted) {
        const err = new Error('VAT category not found')
        ;(err as any).statusCode = 404
        throw err
      }

      return deleted
    } catch (err: any) {
      console.error(`[VAT Categories Service] Failed to delete VAT category: ${err.message}`)
      throw err
    }
  }

  /**
   * Get all VAT categories
   */
  async getAllVatCategories(businessUnitId?: string): Promise<VATCategoryDto[]> {
    try {
      console.log(`[VAT Categories Service] Getting all VAT categories${businessUnitId ? ` for business unit: ${businessUnitId}` : ''}`)
      const categories = await this.repository.getAll(businessUnitId)
      return categories
    } catch (err: any) {
      console.error(`[VAT Categories Service] Failed to get VAT categories: ${err.message}`)
      throw err
    }
  }

  /**
   * Get a single VAT category by ID
   */
  async getVatCategoryById(id: string): Promise<VATCategoryDto> {
    try {
      if (!id || id.trim() === '') {
        const err = new Error('VAT Category ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[VAT Categories Service] Getting VAT category by ID: ${id}`)

      const category = await this.repository.getById(id)
      if (!category) {
        const err = new Error('VAT category not found')
        ;(err as any).statusCode = 404
        throw err
      }

      return category
    } catch (err: any) {
      console.error(`[VAT Categories Service] Failed to get VAT category by ID: ${err.message}`)
      throw err
    }
  }

  /**
   * Get next auto-generated VAT code
   */
  async getNextVatCode(): Promise<string> {
    try {
      console.log(`[VAT Categories Service] Getting next VAT code`)
      const code = await this.repository.getNextCode()
      return code
    } catch (err: any) {
      console.error(`[VAT Categories Service] Failed to get next VAT code: ${err.message}`)
      // Fallback to VAT001 on error
      return 'VAT001'
    }
  }
}
