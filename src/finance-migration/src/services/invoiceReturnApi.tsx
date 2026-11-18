/**
 * File: src/services/invoiceReturnApi.ts
 * Purpose: API service for fetching purchase return amounts for invoices
 * Used in PaymentModal to display return amounts and calculate invoice balances
 */

import { apiFetch } from './api'

/**
 * InvoiceReturnApi - Service for invoice return operations
 */
export const invoiceReturnApi = {
  /**
   * getInvoiceReturnAmount - Fetch total return amount for a specific invoice
   * @param invoiceLedgerId - Supplier ledger invoice ID (not purchase_invoice.id)
   * @param businessUnitId - Business unit UUID (for context)
   * @returns Total return amount for that invoice
   */
  async getInvoiceReturnAmount(invoiceLedgerId: number): Promise<number> {
    try {
      const response = await apiFetch(
        `/api/finance/invoice/${invoiceLedgerId}/return-amount`
      )
      
      // Response format: { success, data, returnAmount, message }
      if (response && response.returnAmount !== undefined && response.returnAmount !== null) {
        // Handle both string and number types
        const returnAmount = typeof response.returnAmount === 'string' 
          ? parseFloat(response.returnAmount)
          : response.returnAmount
        return isNaN(returnAmount) ? 0 : returnAmount
      }
      
      // Fallback to data property
      if (typeof response.data === 'number') {
        return response.data
      }
      if (typeof response.data === 'string') {
        const parsed = parseFloat(response.data)
        return isNaN(parsed) ? 0 : parsed
      }
      
      console.warn('[invoiceReturnApi] Invalid return amount response:', response)
      return 0
    } catch (err) {
      console.error('[invoiceReturnApi] Error fetching invoice return amount:', err)
      return 0
    }
  }
}
