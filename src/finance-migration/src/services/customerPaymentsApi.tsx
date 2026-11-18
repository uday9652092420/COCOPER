/**
 * File: src/services/customerPaymentsApi.ts
 * Purpose: API service for Customer Payments (Receipt Vouchers) endpoints
 * Uses standardized structure with proper interfaces and error handling
 */

import { apiFetch } from './api'
import type { FiscalYearDateRange } from '@/utils/fiscalYearDateFilter'
import { appendFiscalYearQueryParams } from '@/utils/fiscalYearDateFilter'
import { AR_ENDPOINTS } from '@/constants/apiEndpoints'

export interface CustomerPayment {
  id?: string
  paymentNo?: string
  receipt_no: string
  receipt_date: string
  customer_id: string
  customer_name?: string
  business_unit_id?: string
  business_unit_name?: string
  branch_id?: string
  branch_name?: string
  payment_mode: string
  amount: number
  currency?: string
  account_id?: string
  account_name?: string
  reference_no?: string
  customer_trn?: string
  customer_contact_no?: string
  notes?: string
  allocations?: Array<{
    customer_ledger_id?: string
    invoice_no: string
    invoice_date: string
    balance_amount: number
    allocated_amount: number
  }>
  cheque_date?: string
  is_advance_payment?: boolean
  advance_amount?: number
  status?: string
  fiscal_year_id?: string
  org_id?: string
  created_by?: string
  created_at?: string
  updated_at?: string
}

export interface CreatePaymentRequest {
  receipt_no: string | null
  receipt_date: string
  customer_id: string | null
  business_unit_id: string | null
  branch_id: string | null
  payment_mode: string
  amount: number
  currency: string
  account_id: string | null
  account_name?: string | null
  reference_no?: string | null
  customer_trn?: string | null
  customer_contact_no?: string | null
  notes?: string | null
  cheque_date?: string | null
  is_advance_payment?: boolean
  advance_amount?: number
  status?: string
  fiscal_year_id?: string | null
  allocations?: Array<{
    invoice_no: string
    invoice_date: string
    balance_amount: number
    allocated_amount: number
  }>
}

export interface UpdatePaymentRequest {
  receipt_no?: string | null
  receipt_date?: string
  customer_id?: string | null
  business_unit_id?: string | null
  branch_id?: string | null
  payment_mode?: string
  amount?: number
  currency?: string
  account_id?: string | null
  account_name?: string | null
  reference_no?: string | null
  customer_trn?: string | null
  customer_contact_no?: string | null
  notes?: string | null
  cheque_date?: string | null
  is_advance_payment?: boolean
  advance_amount?: number
  status?: string
  fiscal_year_id?: string | null
  allocations?: Array<{
    invoice_no: string
    invoice_date: string
    balance_amount: number
    allocated_amount: number
  }>
}

export interface ApiResponse<T> {
  success: boolean
  data?: T
  message: string
}

/**
 * mapCustomerPaymentToPayment - Converts CustomerPayment (API response) to Payment (store format)
 * Maps snake_case fields to camelCase and renames fields as needed
 */
export function mapCustomerPaymentToPayment(cp: CustomerPayment): any {
  // Format date to YYYY-MM-DD for date input field (type="date")
  // CRITICAL: Handle timezone issues - DATE fields from PostgreSQL don't include time
  const formatDate = (dateString: string): string => {
    if (!dateString) return ''
    
    // If it's already in YYYY-MM-DD format, return as is
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      return dateString
    }
    
    // For ISO datetime strings, extract just the date part
    if (dateString.includes('T')) {
      return dateString.split('T')[0]
    }
    
    // For other formats, try to parse
    let year, month, day
    if (dateString.includes('-')) {
      [year, month, day] = dateString.split('-')
    } else if (dateString.includes('/')) {
      [month, day, year] = dateString.split('/')
    }
    
    if (year && month && day) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
    
    return dateString
  }

  return {
    id: cp.id,
    businessUnitId: cp.business_unit_id,
    businessUnitName: cp.business_unit_name,
    branchId: cp.branch_id,
    branchName: cp.branch_name,
    customerId: cp.customer_id,
    customerName: cp.customer_name,
    receiptNo: cp.receipt_no,
    date: formatDate(cp.receipt_date),
    paymentMode: cp.payment_mode,
    customerContactNo: cp.customer_contact_no,
    currency: cp.currency,
    amount: cp.amount,
    accountName: cp.account_name,
    accountId: cp.account_id,
    reference: cp.reference_no,
    chequeDate: formatDate(cp.cheque_date || ''),
    status: cp.status,
    notes: cp.notes,
    isAdvancePayment: cp.is_advance_payment || false,
    advanceAmount: cp.advance_amount || 0,
    fiscalYearId: cp.fiscal_year_id,
    allocations: cp.allocations || [],
    createdBy: cp.created_by,
    createdAt: cp.created_at,
    updatedAt: cp.updated_at
  }
}

class CustomerPaymentsApi {
  static async createPayment(
    payment: CreatePaymentRequest,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<CustomerPayment>> {
    console.log('[CustomerPaymentsApi] Creating payment')
    try {
      const requestBody = { ...payment, org_id: orgId, created_by: userId, fiscal_year_id: payment.fiscal_year_id || null }
      const responseBody = await apiFetch(AR_ENDPOINTS.PAYMENTS.CREATE, {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })
      return responseBody as ApiResponse<CustomerPayment>
    } catch (error) {
      console.error('[CustomerPaymentsApi] Create payment error:', error)
      throw error
    }
  }

  static async updatePayment(
    paymentId: string,
    updates: UpdatePaymentRequest,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<CustomerPayment>> {
    console.log('[CustomerPaymentsApi] Updating payment:', paymentId)
    try {
      const requestBody = { ...updates, org_id: orgId, updated_by: userId, fiscal_year_id: updates.fiscal_year_id || null }
      const responseBody = await apiFetch(AR_ENDPOINTS.PAYMENTS.UPDATE(paymentId), {
        method: 'PUT',
        body: JSON.stringify(requestBody)
      })
      return responseBody as ApiResponse<CustomerPayment>
    } catch (error) {
      console.error('[CustomerPaymentsApi] Update payment error:', error)
      throw error
    }
  }

  static async deletePayment(
    paymentId: string,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<null>> {
    console.log('[CustomerPaymentsApi] Deleting payment:', paymentId)
    try {
      const requestBody = { org_id: orgId, updated_by: userId }
      const responseBody = await apiFetch(AR_ENDPOINTS.PAYMENTS.DELETE(paymentId), {
        method: 'DELETE',
        body: JSON.stringify(requestBody)
      })
      return responseBody as ApiResponse<null>
    } catch (error) {
      console.error('[CustomerPaymentsApi] Delete payment error:', error)
      throw error
    }
  }

  static async getPayments(
    orgId: string,
    filters?: {
      business_unit_id?: string
      branch_id?: string
      fiscal_year_id?: string
      status?: string
      customer_id?: string
      fiscalRange?: FiscalYearDateRange | null
      excludeClosedRanges?: FiscalYearDateRange[] | null
    }
  ): Promise<ApiResponse<CustomerPayment[]>> {
    console.log('[CustomerPaymentsApi] Fetching payments', { orgId, fiscalYearId: filters?.fiscal_year_id })
    try {
      const params = new URLSearchParams({ org_id: orgId })
      if (filters?.business_unit_id) params.append('business_unit_id', filters.business_unit_id)
      if (filters?.branch_id) params.append('branch_id', filters.branch_id)
      if (filters?.fiscal_year_id) params.append('fiscal_year_id', filters.fiscal_year_id)
      if (filters?.status) params.append('status', filters.status)
      if (filters?.customer_id) params.append('customer_id', filters.customer_id)
      appendFiscalYearQueryParams(params, filters?.fiscalRange, filters?.excludeClosedRanges)
      
      const responseData = await apiFetch(`${AR_ENDPOINTS.PAYMENTS.LIST}?${params.toString()}`)
      return {
        success: responseData?.success === true,
        data: Array.isArray(responseData?.data) ? responseData.data : [],
        message: responseData?.message || 'Success'
      }
    } catch (error) {
      console.error('[CustomerPaymentsApi] Get payments error:', error)
      throw error
    }
  }

  static async getPaymentById(
    paymentId: string,
    orgId: string
  ): Promise<ApiResponse<CustomerPayment>> {
    console.log('[CustomerPaymentsApi] Fetching payment:', paymentId)
    try {
      const responseData = await apiFetch(`${AR_ENDPOINTS.PAYMENTS.GET(paymentId)}?org_id=${orgId}`)
      return {
        success: responseData?.success === true,
        data: responseData?.data || null,
        message: responseData?.message || 'Success'
      }
    } catch (error) {
      console.error('[CustomerPaymentsApi] Get payment error:', error)
      throw error
    }
  }

  static async postPayment(
    paymentId: string,
    orgId: string,
    userId: string
  ): Promise<ApiResponse<null>> {
    console.log('[CustomerPaymentsApi] Posting payment:', paymentId)
    try {
      const requestBody = { org_id: orgId, updated_by: userId }
      const responseBody = await apiFetch(`${AR_ENDPOINTS.PAYMENTS.GET(paymentId)}/post`, {
        method: 'POST',
        body: JSON.stringify(requestBody)
      })
      return responseBody as ApiResponse<null>
    } catch (error) {
      console.error('[CustomerPaymentsApi] Post payment error:', error)
      throw error
    }
  }
}

export default CustomerPaymentsApi
