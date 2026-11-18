/**
 * File: src/services/customerAdvanceApi.ts
 * Purpose: Fetch customer available advance balance for a business unit.
 */

import { apiFetch } from './api'

export const customerAdvanceApi = {
  async getCustomerAdvanceAmount(
    customerId: string,
    businessUnitId: string,
    orgId?: string
  ): Promise<{ amount: number }> {
    try {
      const qs = new URLSearchParams({ businessUnitId })
      if (orgId) qs.append('orgId', orgId)
      const response: any = await apiFetch(`/api/ar/payments/advance/${customerId}?${qs.toString()}`)

      if (response?.success && response?.data) {
        return { amount: Number(response.data.advanceAmount || 0) }
      }
      return { amount: 0 }
    } catch (err) {
      console.error('[customerAdvanceApi] Error fetching advance amount:', err)
      return { amount: 0 }
    }
  }
}

