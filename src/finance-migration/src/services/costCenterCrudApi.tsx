/**
 * File: src/services/costCenterCrudApi.ts
 * Purpose: Frontend API client for Cost Centers CRUD operations using stored procedures
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface CostCenterHierarchyNode {
  id?: string
  parent_id?: string | null
  name: string
  sort_order?: number
}

/**
 * CostCenter - Cost Center interface
 */
export interface CostCenter {
  id?: string
  org_id: string
  code: string
  name: string
  name_arabic?: string
  business_unit_id?: string
  business_unit_name?: string
  description?: string
  account_type?: 'expense' | 'income' | 'both' | string
  account_ids?: string[]
  expense_account_ids?: string[]
  income_account_ids?: string[]
  hierarchy_nodes?: CostCenterHierarchyNode[]
  is_active: boolean
  createdAt?: string
}

/**
 * BusinessUnit - Business unit interface for dropdown
 */
export interface BusinessUnit {
  id: string
  name: string
  code?: string
  org_id?: string
}



/**
 * getCostCenters - Fetch list of cost centers from the server
 */
export const getCostCenters = async (): Promise<CostCenter[]> => {
  console.log('[CostCenterCrudApi] Fetching all cost centers')
  const response = await apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.LIST)
  return response?.data || []
}

/**
 * getCostCenterById - Fetch a single cost center by id
 */
export const getCostCenterById = async (id: string): Promise<CostCenter | null> => {
  console.log('[CostCenterCrudApi] Fetching cost center by id:', id)
  const response = await apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.GET(id))
  const data = response?.data
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    return data as CostCenter
  }
  return null
}

/**
 * getNextCostCenterCode - Get the next auto-generated cost center code
 */
export const getNextCostCenterCode = async () => {
  console.log('[CostCenterCrudApi] Getting next cost center code')
  const response = await apiFetch(`${FINANCE_ENDPOINTS.COST_CENTERS.LIST}/next-code`)
  return response?.data || response?.code || null
}

/**
 * getBusinessUnits - Fetch list of business units for dropdown
 */
export const getBusinessUnits = async (): Promise<BusinessUnit[]> => {
  console.log('[CostCenterCrudApi] Fetching business units')
  const response = await apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.BUSINESS_UNITS)
  return response?.data || []
}

/**
 * saveCostCenter - Create a new cost center
 */
export const saveCostCenter = (payload: CostCenter) => {
  console.log('[CostCenterCrudApi] Saving new cost center:', payload)
  return apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * updateCostCenter - Update an existing cost center
 */
export const updateCostCenter = (id: string, payload: Partial<CostCenter>) => {
  console.log('[CostCenterCrudApi] Updating cost center:', id, payload)
  return apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/**
 * deleteCostCenter - Delete a cost center
 */
export const deleteCostCenter = (id: string) => {
  console.log('[CostCenterCrudApi] Deleting cost center:', id)
  return apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.DELETE(id), {
    method: 'DELETE',
  })
}
