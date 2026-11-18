/**
 * File: src/services/customerLedgerApi.ts
 * Purpose: API service to fetch customer ledger invoices for allocations in Receipt Voucher
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface CustomerInvoice {
  id: string
  customer_id: string
  customer_name: string
  document_id: string
  invoice_no: string
  invoice_date: string
  due_date: string
  invoice_amount: number
  return_amount: number
  balance_amount: number
  currency: string
  invoice_status: string
  business_unit_id: string
  branch_id: string
  posting_date: string
}

export interface ApiResponse<T> {
  success: boolean
  data: T
  count?: number
  message: string
}

export const CustomerLedgerApi = {
  /**
   * Get unpaid invoices for a customer
   * @param orgId - Organization ID (required)
   * @param customerId - UUID of the customer
   * @param businessUnitId - Optional UUID of business unit
   * @param branchId - Optional UUID of branch
   */
  async getCustomerInvoices(
    orgId: string,
    customerId?: string,
    businessUnitId?: string,
    branchId?: string
  ): Promise<ApiResponse<CustomerInvoice[]>> {
    console.log('[CustomerLedgerApi] Fetching customer invoices', { orgId })
    try {
      const params = new URLSearchParams({ org_id: orgId })
      if (customerId) params.append('customer_id', customerId)
      if (businessUnitId) params.append('business_unit_id', businessUnitId)
      if (branchId) params.append('branch_id', branchId)

      const responseData = await apiFetch(`${FINANCE_ENDPOINTS.CUSTOMER_LEDGER.LIST}?${params.toString()}`)
      return {
        success: responseData?.success === true,
        data: Array.isArray(responseData?.data) ? responseData.data : [],
        message: responseData?.message || 'Success'
      }
    } catch (error) {
      console.error('[CustomerLedgerApi] Get customer invoices error:', error)
      throw error
    }
  },

  /**
   * Get customer invoice with balance information
   * Useful for displaying in allocation table
   */
  async getAvailableInvoices(
    orgId: string,
    customerId: string,
    businessUnitId?: string,
    branchId?: string
  ): Promise<{
    invoiceNo: string
    invoiceDate: string
    invoiceAmount: number
    returnAmount: number
    balance: number
    applyAmount: number
  }[]> {
    try {
      const response = await this.getCustomerInvoices(
        orgId,
        customerId,
        businessUnitId,
        branchId
      )

      const invoices = Array.isArray(response.data) ? response.data : []

      return invoices.map((inv: CustomerInvoice) => ({
        invoiceNo: inv.invoice_no,
        invoiceDate: inv.invoice_date,
        invoiceAmount: inv.invoice_amount,
        returnAmount: inv.return_amount || 0,
        balance: inv.balance_amount,
        applyAmount: 0 // Default: user will set this
      }))
    } catch (error: any) {
      console.error('[CustomerLedgerApi] Error getting available invoices:', error.message)
      return []
    }
  }
}
