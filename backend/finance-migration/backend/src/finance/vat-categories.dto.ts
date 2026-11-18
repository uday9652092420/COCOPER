/**
 * File: backend/src/finance/vat-categories.dto.ts
 * Purpose: Data Transfer Objects (DTOs) for VAT Categories
 */

export interface VATCategoryDto {
  id: string
  vat_code: string
  vat_name: string
  vat_name_ar?: string
  start_date: string
  end_date?: string
  description?: string
  tax_percentage: number
  tax_code?: string
  account_receivable_id?: string
  account_receivable_name?: string
  account_payable_id?: string
  account_payable_name?: string
  business_unit_id?: string
  business_unit_name?: string
  status: 'Active' | 'Inactive'
  created_at?: string
  modified_at?: string
}

export interface CreateVATCategoryDto {
  vat_name: string
  vat_name_ar?: string
  start_date: string
  end_date?: string
  description?: string
  tax_percentage: number
  account_receivable_id: string
  account_payable_id: string
  business_unit_id?: string
  status?: 'Active' | 'Inactive'
  created_by?: string
  vat_code?: string  // Optional: use existing code when creating new version
  tax_code?: string  // ZATCA/e-invoice tax category code (max 4 chars); copied on versioning
}

export interface UpdateVATCategoryDto {
  vat_name?: string
  vat_name_ar?: string
  start_date?: string
  end_date?: string
  description?: string
  tax_percentage?: number
  account_receivable_id?: string
  account_payable_id?: string
  business_unit_id?: string
  status?: 'Active' | 'Inactive'
  modified_by?: string
}
