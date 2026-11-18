/**
 * File: src/services/supplierAdvanceApi.ts  
 * Purpose: API service for fetching and managing supplier advance payments
 */

import { apiFetch } from './api'

/**
 * SupplierAdvanceApi - Service for advance payment operations
 */
export const supplierAdvanceApi = {
  /**
   * getSupplierAdvanceAmount
   * Fetch remaining advance balance and payment ID for a supplier in a specific business unit
   * @param supplierId - Supplier ID (integer)
   * @param businessUnitId - Business unit UUID
   * @returns Object with remaining advance amount and advance payment ID
   */
  async getSupplierAdvanceAmount(supplierId: number, businessUnitId: string): Promise<{ amount: number; paymentId: string | null }> {
    try {
      const response = await apiFetch(
        `/api/payments/advance/${supplierId}?businessUnitId=${businessUnitId}`
      )
      
      if (response.success && response.data) {
        return { 
          amount: response.data.advanceAmount || 0,
          paymentId: response.data.advancePaymentId || null
        }
      }
      
      console.warn('[supplierAdvanceApi] Failed to fetch advance amount:', response.message)
      return { amount: 0, paymentId: null }
    } catch (err) {
      console.error('[supplierAdvanceApi] Error fetching advance amount:', err)
      return { amount: 0, paymentId: null }
    }
  }
}
