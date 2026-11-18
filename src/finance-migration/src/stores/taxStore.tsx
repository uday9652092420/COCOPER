/**
 * File: src/stores/taxStore.ts
 * Purpose: Manage Tax Summary report data and state
 * Fetches sales and purchase tax aggregates from backend
 */

import { create } from 'zustand'
import { getTaxSummary, TaxSummaryData, TaxSummaryEntry } from '@/services/taxSummaryApi'

export interface TaxState {
  // Data
  salesTaxSummary: TaxSummaryEntry[]
  totalTaxableSales: number
  totalSalesTax: number

  // State
  loading: boolean
  error: string | null

  // Filters
  dateFrom: string | null
  dateTo: string | null
  selectedBusinessUnitId: string | null

  // Methods
  fetchTaxSummary: (
    orgId: string,
    businessUnitId?: string,
    dateFrom?: string,
    dateTo?: string,
    transactionType?: 'B2B' | 'B2C'
  ) => Promise<void>
  setDateRange: (from: string | null, to: string | null) => void
  setBusinessUnitFilter: (businessUnitId: string | null) => void
  clearFilters: () => void
  reset: () => void
}

export const useTaxStore = create<TaxState>((set, get) => ({
  // Initial state
  salesTaxSummary: [],
  totalTaxableSales: 0,
  totalSalesTax: 0,

  loading: false,
  error: null,

  dateFrom: null,
  dateTo: null,
  selectedBusinessUnitId: null,

  // Fetch tax summary data
  fetchTaxSummary: async (orgId, businessUnitId, dateFrom, dateTo, transactionType = 'B2B') => {
    if (!orgId) {
      console.error('[useTaxStore] Organization ID is required')
      set({ error: 'Organization ID is required' })
      return
    }

    set({ loading: true, error: null })

    try {
      console.log('[useTaxStore] Fetching tax summary...', { orgId, businessUnitId, dateFrom, dateTo })

      const response = await getTaxSummary(orgId, {
        businessUnitId,
        dateFrom,
        dateTo,
        transactionType
      })

      if (!response.success) {
        throw new Error('Failed to fetch tax summary')
      }

      const data: TaxSummaryData = response.data

      set({
        salesTaxSummary: data.sales_summary,
        totalTaxableSales: data.total_taxable_sales,
        totalSalesTax: data.total_sales_tax,
        loading: false,
        error: null
      })

      console.log('[useTaxStore] ✅ Tax summary fetched successfully')
    } catch (error: any) {
      console.error('[useTaxStore] ❌ Error fetching tax summary:', error.message)
      set({
        loading: false,
        error: error.message || 'Failed to fetch tax summary'
      })
    }
  },

  // Set date range filter
  setDateRange: (from: string | null, to: string | null) => {
    console.log('[useTaxStore] Setting date range:', { from, to })
    set({ dateFrom: from, dateTo: to })
  },

  // Set business unit filter
  setBusinessUnitFilter: (businessUnitId: string | null) => {
    console.log('[useTaxStore] Setting business unit filter:', businessUnitId)
    set({ selectedBusinessUnitId: businessUnitId })
  },

  // Clear all filters
  clearFilters: () => {
    console.log('[useTaxStore] Clearing all filters')
    set({
      dateFrom: null,
      dateTo: null,
      selectedBusinessUnitId: null
    })
  },

  // Reset store to initial state
  reset: () => {
    console.log('[useTaxStore] Resetting store')
    set({
      salesTaxSummary: [],
      totalTaxableSales: 0,
      totalSalesTax: 0,
      loading: false,
      error: null,
      dateFrom: null,
      dateTo: null,
      selectedBusinessUnitId: null
    })
  }
}))

