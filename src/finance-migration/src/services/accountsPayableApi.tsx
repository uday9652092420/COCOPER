/**
 * File: src/services/accountsPayableApi.ts
 * Purpose: Typed API client for Accounts Payable features.
 * Uses centralized endpoints from apiEndpoints.ts
 */

import { apiFetch } from './api'
import { AP_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * SupplierBillLine
 * Purpose: Individual line on a supplier bill.
 */
export interface SupplierBillLine {
  id?: string
  account_id?: string | null
  item_id?: string | null
  description?: string
  quantity?: number
  unit_price?: number
  line_total?: number
}

/**
 * SupplierBill
 * Purpose: Supplier bill header payload for create/update operations.
 */
export interface SupplierBill {
  id?: string
  supplier_id: string
  branch_id?: string | null
  invoice_no: string
  invoice_date: string /* YYYY-MM-DD */
  due_date?: string | null
  total_amount: number
  outstanding_amount?: number
  currency?: string
  status?: string
  notes?: string
  lines?: SupplierBillLine[]
}

/**
 * PaymentApplicationPayload
 * Purpose: Represents applying part of a payment to a bill.
 */
export interface PaymentApplicationPayload {
  bill_id: string
  amount_applied: number
}

/**
 * SupplierPayment
 * Purpose: Payment header payload.
 */
export interface SupplierPayment {
  id?: string
  supplier_id: string
  branch_id?: string | null
  payment_date: string /* YYYY-MM-DD */
  amount: number
  currency?: string
  payment_mode?: string
  reference?: string
  memo?: string
  applications?: PaymentApplicationPayload[] /* Optional: apply on create */
}

/**
 * DebitNoteLine & DebitNote
 * Purpose: Types for debit notes.
 */
export interface DebitNoteLine {
  id?: string
  account_id?: string | null
  description?: string
  quantity?: number
  unit_price?: number
  line_total?: number
}

export interface DebitNote {
  id?: string
  supplier_id: string
  branch_id?: string | null
  note_no: string
  note_date: string /* YYYY-MM-DD */
  total_amount: number
  currency?: string
  status?: string
  reason?: string
  lines?: DebitNoteLine[]
}

/**
 * AP_API
 * Purpose: Grouped Accounts Payable client with Bills, Payments, DebitNotes and Reports.
 */
export const AP_API = {
  bills: {
    /**
     * getBills - Fetch list of supplier bills with optional query params
     * @param params - optional query filters
     */
    getBills: (params?: { supplierId?: string; branchId?: string; status?: string; outstandingOnly?: boolean }) =>
      apiFetch(
        `${AP_ENDPOINTS.BILLS.LIST}${params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v != null).reduce((acc, [k, v]) => { acc[k] = String(v); return acc }, {} as Record<string, string>)) : ''}`
      ),

    getBill: (id: string) => apiFetch(AP_ENDPOINTS.BILLS.GET(id)),
    createBill: (payload: SupplierBill) => apiFetch(AP_ENDPOINTS.BILLS.CREATE, { method: 'POST', body: JSON.stringify(payload) }),
    updateBill: (id: string, payload: Partial<SupplierBill>) => apiFetch(AP_ENDPOINTS.BILLS.UPDATE(id), { method: 'PUT', body: JSON.stringify(payload) }),
    postBill: (id: string) => apiFetch(AP_ENDPOINTS.BILLS.POST(id), { method: 'POST' }),
    deleteBill: (id: string) => apiFetch(AP_ENDPOINTS.BILLS.DELETE(id), { method: 'DELETE' }),
    nullifyBills: (billIds: string[], reason?: string) => apiFetch(AP_ENDPOINTS.BILLS.NULLIFY, { method: 'POST', body: JSON.stringify({ billIds, reason }) })
  },

  payments: {
    getPayments: (params?: { supplierId?: string; branchId?: string }) =>
      apiFetch(`${AP_ENDPOINTS.PAYMENTS.LIST}${params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v != null).reduce((acc, [k, v]) => { acc[k] = String(v); return acc }, {} as Record<string, string>)) : ''}`),

    getPayment: (id: string) => apiFetch(AP_ENDPOINTS.PAYMENTS.GET(id)),
    createPayment: (payload: SupplierPayment) => apiFetch(AP_ENDPOINTS.PAYMENTS.CREATE, { method: 'POST', body: JSON.stringify(payload) }),
    applyPayment: (paymentId: string, applications: PaymentApplicationPayload[]) => apiFetch(`${AP_ENDPOINTS.PAYMENTS.GET(paymentId)}/apply`, { method: 'POST', body: JSON.stringify({ applications }) })
  },

  debitNotes: {
    getDebitNotes: (params?: { supplierId?: string }) =>
      apiFetch(`${AP_ENDPOINTS.DEBIT_NOTES.LIST}${params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v != null).reduce((acc, [k, v]) => { acc[k] = String(v); return acc }, {} as Record<string, string>)) : ''}`),

    getDebitNote: (id: string) => apiFetch(AP_ENDPOINTS.DEBIT_NOTES.GET(id)),
    createDebitNote: (payload: DebitNote) => apiFetch(AP_ENDPOINTS.DEBIT_NOTES.CREATE, { method: 'POST', body: JSON.stringify(payload) }),
    updateDebitNote: (id: string, payload: Partial<DebitNote>) => apiFetch(AP_ENDPOINTS.DEBIT_NOTES.UPDATE(id), { method: 'PUT', body: JSON.stringify(payload) }),
    postDebitNote: (id: string) => apiFetch(AP_ENDPOINTS.DEBIT_NOTES.POST(id), { method: 'POST' }),
    deleteDebitNote: (id: string) => apiFetch(AP_ENDPOINTS.DEBIT_NOTES.DELETE(id), { method: 'DELETE' })
  },

  reports: {
    getOpenBills: () => apiFetch(AP_ENDPOINTS.REPORTS.OPEN_BILLS),
    getAging: () => apiFetch(AP_ENDPOINTS.REPORTS.AGING),
    getAgingSummary: () => apiFetch(AP_ENDPOINTS.REPORTS.AGING_SUMMARY),
    getSupplierBalances: () => apiFetch(AP_ENDPOINTS.REPORTS.SUPPLIER_BALANCES)
  }
} as const