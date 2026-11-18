/**
 * File: src/services/taxSummaryApi.ts
 * Purpose: API wrapper for Tax Summary report data fetching
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface TaxSummaryEntry {
  id: string
  vat_code: string
  tax_name: string
  tax_rate: number
  tax_type: string
  taxable_amount: number
  tax_amount: number
}

export interface TaxSummaryData {
  sales_summary: TaxSummaryEntry[]
  total_taxable_sales: number
  total_sales_tax: number
}

export interface TaxSummaryResponse {
  success: boolean
  data: TaxSummaryData
}

/**
 * getTaxSummary
 * Purpose: Fetch Tax Summary entries for a specific organization
 * Aggregates sales and purchase tax by rate/category
 * @param orgId - Organization ID (required)
 * @param filters - Optional filters (businessUnitId, dateFrom, dateTo)
 */
export const getTaxSummary = async (
  orgId: string,
  filters?: {
    businessUnitId?: string
    dateFrom?: string
    dateTo?: string
    transactionType?: 'B2B' | 'B2C'
  }
): Promise<TaxSummaryResponse> => {
  if (!orgId) throw new Error('An organization is required to load the tax summary.')

  const params = new URLSearchParams()
  if (filters?.dateFrom) params.set('from', filters.dateFrom)
  if (filters?.dateTo) params.set('to', filters.dateTo)
  const query = params.size ? `?${params.toString()}` : ''
  const response = await apiFetch<{
    success: boolean
    data: Array<{
      taxCode: string
      taxName: string
      taxRate: string | number
      taxableAmount: string | number
      taxAmount: string | number
    }>
  }>(`${FINANCE_ENDPOINTS.TAX_SUMMARY.LIST}${query}`)

  if (!response?.success || !Array.isArray(response.data)) {
    throw new Error('The Finance API returned an invalid tax summary response.')
  }

  const salesSummary = response.data.map((row) => ({
    id: row.taxCode,
    vat_code: row.taxCode,
    tax_name: row.taxName,
    tax_rate: Number(row.taxRate),
    tax_type: filters?.transactionType ?? 'B2B',
    taxable_amount: Number(row.taxableAmount),
    tax_amount: Number(row.taxAmount),
  }))

  return {
    success: true,
    data: {
      sales_summary: salesSummary,
      total_taxable_sales: salesSummary.reduce((total, row) => total + row.taxable_amount, 0),
      total_sales_tax: salesSummary.reduce((total, row) => total + row.tax_amount, 0),
    },
  }
}
