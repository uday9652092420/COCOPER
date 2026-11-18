/**
 * File: src/services/costCentersApi.ts
 * Purpose: Page-scoped API wrapper for Cost Centers (finance master).
 *
 * Notes:
 * - Uses centralized apiFetch() for all API calls.
 * - All endpoints defined in FINANCE_ENDPOINTS.COST_CENTERS
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * CostCenterPayload - shape persisted to server for cost centers.
 */
export interface CostCenterPayload {
  /** Optional id (server-generated for create) */
  id?: string
  /** Short code for the cost center */
  code?: string | null
  /** Human friendly name */
  name: string
  /** Optional business unit association (can be empty for global centers) */
  businessUnitId?: string | null
  /** Optional description */
  description?: string | null
  /** Creation timestamp (optional for responses) */
  createdAt?: string
  [key: string]: any
}

/**
 * getCostCenters
 * Purpose: Fetch list of cost centers from the server.
 */
export const getCostCenters = async () => {
  console.log('[CostCentersApi] Fetching cost centers')
  const result = await apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.LIST)
  return Array.isArray(result) ? result : (result?.data || [])
}

/**
 * getCostCentersByBusinessUnit
 * Purpose: Fetch cost centers filtered by business unit.
 * @param businessUnitId - business unit id to filter by
 */
export const getCostCentersByBusinessUnit = async (businessUnitId: string) => {
  console.log('[CostCentersApi] Fetching cost centers for BU:', businessUnitId)
  const queryString = `?businessUnitId=${encodeURIComponent(businessUnitId)}`
  const result = await apiFetch(`${FINANCE_ENDPOINTS.COST_CENTERS.LIST}${queryString}`)
  return Array.isArray(result) ? result : (result?.data || [])
}

/**
 * getCostCentersByBusinessUnitAndAccount
 * Purpose: Fetch cost centers linked to a chart of account within a business unit.
 */
export const getCostCentersByBusinessUnitAndAccount = async (
  businessUnitId: string,
  accountId: string,
) => {
  const params = new URLSearchParams({
    businessUnitId,
    accountId,
  })
  const result = await apiFetch(`${FINANCE_ENDPOINTS.COST_CENTERS.LIST}?${params.toString()}`)
  return Array.isArray(result) ? result : (result?.data || [])
}

/**
 * getNextCostCenterCode
 * Purpose: Get the next auto-generated cost center code (legacy fallback).
 */
export const getNextCostCenterCode = async (): Promise<string | null> => {
  console.log('[CostCentersApi] Fetching next cost center code')
  const response = await apiFetch(`${FINANCE_ENDPOINTS.COST_CENTERS.LIST}/next-code`)
  if (typeof response?.code === 'string') return response.code
  if (typeof response?.data === 'string') return response.data
  if (typeof response?.data?.code === 'string') return response.data.code
  return null
}

/**
 * getCostCenterById
 * Purpose: Fetch a single cost center by id.
 * @param id - cost center id
 */
export const getCostCenterById = (id: string) => {
  console.log('[CostCentersApi] Fetching cost center:', id)
  return apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.GET(id))
}

/**
 * saveCostCenter
 * Purpose: Create a new cost center on the server.
 * @param payload - CostCenterPayload
 */
export const saveCostCenter = (payload: CostCenterPayload) => {
  console.log('[CostCentersApi] Creating cost center:', payload)
  return apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * updateCostCenter
 * Purpose: Update an existing cost center on the server.
 * @param id - cost center id
 * @param payload - CostCenterPayload
 */
export const updateCostCenter = (id: string, payload: CostCenterPayload) => {
  console.log('[CostCentersApi] Updating cost center:', id, payload)
  return apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/**
 * deleteCostCenter
 * Purpose: Delete a cost center on the server.
 * @param id - cost center id
 */
export const deleteCostCenter = (id: string) => {
  console.log('[CostCentersApi] Deleting cost center:', id)
  return apiFetch(FINANCE_ENDPOINTS.COST_CENTERS.DELETE(id), {
    method: 'DELETE',
  })
}
