/**
 * File: backend/src/finance/vat-categories.repository.ts
 * Purpose: Repository layer for VAT Categories CRUD using PostgreSQL stored procedures
 */

import { DatabaseService } from '../database/database.service.js'
import {
  VATCategoryDto,
  CreateVATCategoryDto,
  UpdateVATCategoryDto,
} from './vat-categories.dto.js'

export class VATCategoriesRepository {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Create a new VAT category using stored procedure
   */
  async create(data: CreateVATCategoryDto): Promise<VATCategoryDto> {
    try {
      console.log(`[VAT Categories Repository] Creating VAT category: ${data.vat_name}`)

      const result = await this.db.query<any>(
        `SELECT * FROM fn_create_vat_category($1::VARCHAR, $2::DATE, $3::DATE, $4::TEXT, $5::NUMERIC, $6::UUID, $7::UUID, $8::VARCHAR, $9::UUID, $10::VARCHAR, $11::VARCHAR, $12::UUID, $13::VARCHAR)`,
        [
          data.vat_name,
          data.start_date,
          data.end_date || null,
          data.description || null,
          data.tax_percentage,
          data.account_receivable_id || null,
          data.account_payable_id || null,
          data.status || 'Active',
          data.created_by || null,
          data.vat_name_ar || null,
          data.vat_code || null,
          data.business_unit_id || null,
          data.tax_code || null,
        ]
      )

      if (!result.rows.length) {
        throw new Error('Failed to create VAT category')
      }

      return this.mapRowToDto(result.rows[0])
    } catch (err: any) {
      console.error(`[VAT Categories Repository] Failed to create VAT category: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Update an existing VAT category using stored procedure
   */
  async update(id: string, data: UpdateVATCategoryDto): Promise<VATCategoryDto> {
    try {
      console.log(`[VAT Categories Repository] Updating VAT category: ${id}`)

      const result = await this.db.query<any>(
        `SELECT * FROM fn_update_vat_category($1::UUID, $2::VARCHAR, $3::DATE, $4::DATE, $5::TEXT, $6::NUMERIC, $7::UUID, $8::UUID, $9::VARCHAR, $10::UUID, $11::UUID, $12::VARCHAR)`,
        [
          id,
          data.vat_name || null,
          data.start_date || null,
          data.end_date || null,
          data.description || null,
          data.tax_percentage ,
          data.account_receivable_id || null,
          data.account_payable_id || null,
          data.status || null,
          data.modified_by || null,
          data.business_unit_id || null,
          data.vat_name_ar !== undefined ? data.vat_name_ar : null,
        ]
      )

      if (!result.rows.length) {
        throw new Error('VAT category not found')
      }

      return this.mapRowToDto(result.rows[0])
    } catch (err: any) {
      console.error(`[VAT Categories Repository] Failed to update VAT category: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Delete a VAT category using stored procedure
   */
  async delete(id: string): Promise<boolean> {
    try {
      console.log(`[VAT Categories Repository] Deleting VAT category: ${id}`)

      const result = await this.db.query<{ fn_delete_vat_category: boolean }>(
        `SELECT fn_delete_vat_category($1::UUID) as fn_delete_vat_category`,
        [id]
      )

      return result.rows[0]?.fn_delete_vat_category || false
    } catch (err: any) {
      console.error(`[VAT Categories Repository] Failed to delete VAT category: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Get all VAT categories using stored procedure
   */
  async getAll(businessUnitId?: string): Promise<VATCategoryDto[]> {
    try {
      console.log(`[VAT Categories Repository] Getting all VAT categories${businessUnitId ? ` for business unit: ${businessUnitId}` : ''}`)

      const result = await this.db.query<any>(
        `SELECT * FROM fn_get_vat_categories($1::UUID)`,
        [businessUnitId || null]
      )

      return result.rows.map((row) => this.mapRowToDto(row))
    } catch (err: any) {
      console.error(`[VAT Categories Repository] Failed to get VAT categories: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Get a single VAT category by ID using stored procedure
   */
  async getById(id: string): Promise<VATCategoryDto | null> {
    try {
      console.log(`[VAT Categories Repository] Getting VAT category by ID: ${id}`)

      const result = await this.db.query<any>(
        `SELECT * FROM fn_get_vat_category_by_id($1::UUID)`,
        [id]
      )

      if (!result.rows.length) {
        return null
      }

      return this.mapRowToDto(result.rows[0])
    } catch (err: any) {
      console.error(`[VAT Categories Repository] Failed to get VAT category by ID: ${err?.message || err}`)
      throw err
    }
  }

  /**
   * Get next auto-generated VAT code
   */
  async getNextCode(): Promise<string> {
    try {
      console.log(`[VAT Categories Repository] Getting next VAT code`)

      const result = await this.db.query<{ fn_get_next_vat_code: string }>(
        `SELECT fn_get_next_vat_code() as fn_get_next_vat_code`
      )

      return result.rows[0]?.fn_get_next_vat_code || 'VAT001'
    } catch (err: any) {
      console.error(`[VAT Categories Repository] Failed to get next VAT code: ${err?.message || err}`)
      // Fallback to VAT001
      return 'VAT001'
    }
  }

  /**
   * Map database row to DTO
   */
  private mapRowToDto(row: any): VATCategoryDto {
    // Helper function to normalize dates to YYYY-MM-DD format
    const normalizeDate = (dateValue: any): string | undefined => {
      if (!dateValue) return undefined
      
      // If already a string in YYYY-MM-DD format, return as-is
      if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
        return dateValue
      }
      
      // If it's a Date object, convert to YYYY-MM-DD
      if (dateValue instanceof Date) {
        const year = dateValue.getFullYear()
        const month = String(dateValue.getMonth() + 1).padStart(2, '0')
        const day = String(dateValue.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
      }
      
      // If it's a string, extract the date part (before T or space)
      if (typeof dateValue === 'string') {
        const datePart = dateValue.split('T')[0].split(' ')[0]
        if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
          return datePart
        }
      }
      
      return undefined
    }

    return {
      id: row.id,
      vat_code: row.vat_code,
      vat_name: row.vat_name,
      vat_name_ar: row.vat_name_ar || undefined,
      start_date: normalizeDate(row.start_date),
      end_date: normalizeDate(row.end_date),
      description: row.description,
      tax_percentage: row.tax_percentage,
      tax_code: row.tax_code || undefined,
      account_receivable_id: row.account_receivable_id,
      account_receivable_name: row.account_receivable_name,
      account_payable_id: row.account_payable_id,
      account_payable_name: row.account_payable_name,
      business_unit_id: row.business_unit_id,
      business_unit_name: row.business_unit_name,
      status: row.status,
      created_at: row.created_at,
      modified_at: row.modified_at,
    }
  }
}
