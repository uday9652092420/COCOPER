/**
 * File: src/services/supplierPaymentApi.ts
 * Purpose: API service for supplier_payment table operations
 * Uses stored procedures for all CRUD operations
 */

import { apiFetch } from './api'
import { SUPPLIER_PAYMENTS_ENDPOINTS } from '@/constants/apiEndpoints'
import type { FiscalYearDateRange } from '@/utils/fiscalYearDateFilter'
import { appendFiscalYearQueryParams } from '@/utils/fiscalYearDateFilter'

export interface SupplierPayment {
  id: string
  payment_no: string
  payment_date: string  // Now returned as TEXT 'YYYY-MM-DD' from backend
  supplier_id: string
  supplier_name: string
  business_unit_id: string
  business_unit_name: string
  branch_id: string
  branch_name: string
  payment_mode: 'Bank Transfer' | 'Cheque' | 'Cash'
  amount: number
  currency: string
  status: 'Draft' | 'Pending' | 'Cleared' | 'Void'
  bank_account_id: string
  bank_account_name: string
  reference_cheque_no: string
  supplier_contact_no: string
  chequedate?: string  // Now returned as TEXT 'YYYY-MM-DD' from backend
  memo: string
  is_advance?: boolean
  remaining_balance?: number
  original_advance_id?: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface CreatePaymentRequest {
  payment_no: string
  payment_date: string
  supplier_id: string
  business_unit_id: string
  branch_id: string
  payment_mode: string
  amount: number
  currency: string
  bank_account_id: string
  bank_account?: string
  reference_cheque_no: string
  supplier_contact_no: string
  memo: string
  fiscal_year_id?: string | null
  items?: Array<{
    supplier_ledger_invoice_id: string
    allocated_amount: number
  }>
}

export interface UpdatePaymentRequest {
  payment_date?: string
  supplier_id?: string
  payment_mode?: string
  status?: string
  amount?: number
  currency?: string
  bank_account_id?: string
  bank_account?: string
  reference_cheque_no?: string
  supplier_contact_no?: string
  memo?: string
  fiscal_year_id?: string | null
  is_advance?: boolean
  remaining_balance?: number
  original_advance_id?: string
  items?: Array<{
    supplier_ledger_invoice_id: string | number
    allocated_amount: number
  }>
}

export interface ApiResponse<T> {
  success: boolean
  data?: T
  message: string
}

/**
 * mapSupplierPaymentToPayment - Converts SupplierPayment (API response) to Payment (store format)
 * Maps snake_case fields to camelCase and renames fields as needed
 */
export function mapSupplierPaymentToPayment(sp: SupplierPayment): any {
  // Format date to YYYY-MM-DD for date input field (type="date")
  // CRITICAL: Handle timezone issues - DATE fields from PostgreSQL don't include time
  // When parsed as UTC midnight, they can shift by timezone offset
  // Solution: Parse the date string directly without timezone conversion
  const formatDate = (dateString: string): string => {
    if (!dateString) return ''
    
    // If it's already in YYYY-MM-DD format, return as is
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      console.log('[formatDate] Already formatted, returning:', dateString)
      return dateString
    }
    
    // For ISO datetime strings (YYYY-MM-DDTHH:MM:SS or with timezone)
    // Extract just the date part (YYYY-MM-DD) without parsing as Date
    if (dateString.includes('T')) {
      const datePart = dateString.split('T')[0]
      console.log('[formatDate] ISO string extracted date part:', { input: dateString, output: datePart })
      return datePart
    }
    
    // For other formats, try to parse but handle carefully
    // Split by common separators
    let year, month, day
    if (dateString.includes('-')) {
      [year, month, day] = dateString.split('-')
    } else if (dateString.includes('/')) {
      [month, day, year] = dateString.split('/') // MM/DD/YYYY format
    }
    
    if (year && month && day) {
      const formatted = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      console.log('[formatDate] Parsed and formatted:', { input: dateString, output: formatted })
      return formatted
    }
    
    console.warn('[formatDate] Could not parse date:', dateString)
    return dateString
  }

  console.log('[mapSupplierPaymentToPayment] Date mapping:', {
    paymentDate: sp.payment_date,
    mappedDate: formatDate(sp.payment_date),
    chequedate: sp.chequedate,
    mappedChequeDate: formatDate(sp.chequedate || '')
  })

  return {
    id: sp.id,
    businessUnitId: sp.business_unit_id,
    branchId: sp.branch_id,
    supplierId: sp.supplier_id,
    supplierName: sp.supplier_name,
    paymentNo: sp.payment_no,
    date: formatDate(sp.payment_date),
    paymentMode: sp.payment_mode,
    supplierContactNo: sp.supplier_contact_no,
    currency: sp.currency,
    amount: sp.amount,
    accountName: sp.bank_account_name,
    accountId: sp.bank_account_id,
    reference: sp.reference_cheque_no,
    chequeDate: formatDate(sp.chequedate || ''),
    status: sp.status,
    memo: sp.memo,
    isAdvancePayment: sp.is_advance || false,
    remainingBalance: sp.remaining_balance || 0,
    originalAdvanceId: sp.original_advance_id || ''
  }
}

class SupplierPaymentApi {
  static async createPayment(
    payment: CreatePaymentRequest,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<{ payment_id: string }>> {
    console.log('[SupplierPaymentApi] Creating payment')
    try {
      const requestBody = { ...payment, org_id: orgId, created_by: userId }
      const responseBody = await apiFetch(SUPPLIER_PAYMENTS_ENDPOINTS.CREATE, {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })
      return responseBody as ApiResponse<{ payment_id: string }>
    } catch (error) {
      console.error('[SupplierPaymentApi] Create payment error:', error)
      throw error
    }
  }

  static async updatePayment(
    paymentId: string,
    updates: UpdatePaymentRequest,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<null>> {
    console.log('[SupplierPaymentApi] Updating payment:', paymentId)
    try {
      const responseBody = await apiFetch(SUPPLIER_PAYMENTS_ENDPOINTS.UPDATE(paymentId), {
        method: 'PUT',
        body: JSON.stringify({ ...updates, org_id: orgId, updated_by: userId })
      })
      return responseBody as ApiResponse<null>
    } catch (error) {
      console.error('[SupplierPaymentApi] Update payment error:', error)
      throw error
    }
  }

  static async deletePayment(
    paymentId: string,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<null>> {
    console.log('[SupplierPaymentApi] Deleting payment:', paymentId)
    try {
      const responseBody = await apiFetch(SUPPLIER_PAYMENTS_ENDPOINTS.DELETE(paymentId), {
        method: 'DELETE',
        body: JSON.stringify({ org_id: orgId, updated_by: userId })
      })
      return responseBody as ApiResponse<null>
    } catch (error) {
      console.error('[SupplierPaymentApi] Delete payment error:', error)
      throw error
    }
  }

  static async postPayment(
    paymentId: string,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<null>> {
    console.log('[SupplierPaymentApi] Posting payment:', paymentId)
    try {
      const responseBody = await apiFetch(SUPPLIER_PAYMENTS_ENDPOINTS.POST(paymentId), {
        method: 'POST',
        body: JSON.stringify({ org_id: orgId, updated_by: userId })
      })
      return responseBody as ApiResponse<null>
    } catch (error) {
      console.error('[SupplierPaymentApi] Post payment error:', error)
      throw error
    }
  }

  static async voidPayment(
    paymentId: string,
    voidReason: string,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<null>> {
    console.log('[SupplierPaymentApi] Voiding payment:', paymentId)
    try {
      const responseBody = await apiFetch(SUPPLIER_PAYMENTS_ENDPOINTS.VOID(paymentId), {
        method: 'POST',
        body: JSON.stringify({ void_reason: voidReason, org_id: orgId, updated_by: userId })
      })
      return responseBody as ApiResponse<null>
    } catch (error) {
      console.error('[SupplierPaymentApi] Void payment error:', error)
      throw error
    }
  }

  static async getPayments(
    orgId: string,
    filters?: {
      business_unit_id?: string
      branch_id?: string
      status?: string
      supplier_id?: string
      fiscalRange?: FiscalYearDateRange | null
      excludeClosedRanges?: FiscalYearDateRange[] | null
      fiscalYearId?: string | null
    }
  ): Promise<ApiResponse<SupplierPayment[]>> {
    console.log('[SupplierPaymentApi] Fetching payments', { orgId })
    try {
      const params = new URLSearchParams({ org_id: orgId })
      if (filters?.business_unit_id) params.append('business_unit_id', filters.business_unit_id)
      if (filters?.branch_id) params.append('branch_id', filters.branch_id)
      if (filters?.status) params.append('status', filters.status)
      if (filters?.supplier_id) params.append('supplier_id', filters.supplier_id)
      if (filters?.fiscalYearId) params.append('fiscal_year_id', filters.fiscalYearId)
      appendFiscalYearQueryParams(params, filters?.fiscalRange, filters?.excludeClosedRanges)
      
      const responseData = await apiFetch<ApiResponse<SupplierPayment[]>>(
        `${SUPPLIER_PAYMENTS_ENDPOINTS.LIST}?${params.toString()}`,
      )
      return {
        success: responseData?.success === true,
        data: Array.isArray(responseData?.data) ? responseData.data : [],
        message: responseData?.message || 'Success'
      }
    } catch (error) {
      console.error('[SupplierPaymentApi] Get payments error:', error)
      throw error
    }
  }

  static async getPaymentById(
    paymentId: string,
    orgId: string
  ): Promise<ApiResponse<SupplierPayment>> {
    console.log('[SupplierPaymentApi] Fetching payment:', paymentId)
    try {
      const responseData = await apiFetch<ApiResponse<SupplierPayment>>(
        `${SUPPLIER_PAYMENTS_ENDPOINTS.GET(paymentId)}?org_id=${orgId}`,
      )
      
      // Detailed logging of what came back from the API
      if (responseData?.data) {
        console.log('[SupplierPaymentApi] 🔍 Raw API Response contains:', {
          bank_account_id: responseData.data.bank_account_id,
          bank_account_name: responseData.data.bank_account_name,
          payment_no: responseData.data.payment_no,
          is_advance: responseData.data.is_advance,
          remaining_balance: responseData.data.remaining_balance,
          original_advance_id: responseData.data.original_advance_id,
          hasAllBankFields: {
            bank_account_id: 'bank_account_id' in responseData.data,
            bank_account_name: 'bank_account_name' in responseData.data
          },
          hasAdvanceFields: {
            is_advance: 'is_advance' in responseData.data,
            remaining_balance: 'remaining_balance' in responseData.data,
            original_advance_id: 'original_advance_id' in responseData.data
          }
        })
      }
      
      return {
        success: responseData?.success === true,
        data: responseData?.data,
        message: responseData?.message || 'Success'
      }
    } catch (error) {
      console.error('[SupplierPaymentApi] Get payment by ID error:', error)
      throw error
    }
  }

  static async getPaymentItems(
    paymentId: string
  ): Promise<ApiResponse<Array<{ supplier_ledger_id: number; allocated_amount?: number; payment_amount?: number }>>> {
    console.log('[SupplierPaymentApi] Fetching payment items:', paymentId)
    try {
      const result = await apiFetch<ApiResponse<Array<{
        supplier_ledger_id: number
        allocated_amount?: number
        payment_amount?: number
      }>>>(SUPPLIER_PAYMENTS_ENDPOINTS.ITEMS(paymentId))
      if (!result) {
        return { success: true, data: [], message: 'No items found' }
      }
      return result as ApiResponse<Array<{ supplier_ledger_id: number; allocated_amount?: number; payment_amount?: number }>>
    } catch (error) {
      console.error('[SupplierPaymentApi] Get payment items error:', error)
      return { success: true, data: [], message: 'No items found' }
    }
  }

  static async getSavedAllocationsForSupplier(
    supplierId: string,
    excludePaymentId?: string
  ): Promise<ApiResponse<Record<string, number>>> {
    console.log('[SupplierPaymentApi] Fetching allocations for supplier:', supplierId)
    try {
      let url = SUPPLIER_PAYMENTS_ENDPOINTS.ALLOCATIONS(supplierId)
      if (excludePaymentId) url += `?excludePaymentId=${excludePaymentId}`
      
      const result = await apiFetch(url)
      if (!result) {
        return { success: true, data: {}, message: 'No allocations found' }
      }
      return result as ApiResponse<Record<string, number>>
    } catch (error) {
      console.error('[SupplierPaymentApi] Get saved allocations error:', error)
      return { success: true, data: {}, message: 'No allocations found' }
    }
  }
}

export const supplierPaymentApi = SupplierPaymentApi
