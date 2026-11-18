/**
 * File: src/services/suppliersApi.ts
 * Purpose: Frontend API client for Suppliers CRUD operations and data loading
 *
 * Provides methods to:
 * - Fetch all suppliers
 * - Fetch active suppliers
 * - Fetch supplier by ID
 * - Create, update, delete suppliers
 */

import { apiFetch } from './api'
import { MASTERS_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * SupplierPayload - shape of a supplier from API
 */
export interface SupplierPayload {
  id: string
  code?: string
  name: string
  name_ar?: string
  email?: string
  phone?: string
  address?: string
  city?: string
  country?: string
  is_active?: boolean
  created_at?: string
  updated_at?: string
}

/**
 * Fetch all suppliers
 */
export const getSuppliers = () => {
  console.log('[suppliersApi.getSuppliers] 📥 Fetching all suppliers')
  return apiFetch(MASTERS_ENDPOINTS.SUPPLIERS.LIST)
}

/**
 * Fetch active suppliers only
 */
export const getActiveSuppliers = () => {
  console.log('[suppliersApi.getActiveSuppliers] 📥 Fetching active suppliers')
  return apiFetch(MASTERS_ENDPOINTS.SUPPLIERS.ACTIVE)
}

/**
 * Fetch single supplier by ID
 */
export const getSupplierById = (id: string) => {
  console.log('[suppliersApi.getSupplierById] 📥 Fetching supplier:', id)
  return apiFetch(MASTERS_ENDPOINTS.SUPPLIERS.GET(id))
}

/**
 * Save a new supplier
 */
export const saveSupplier = (payload: SupplierPayload) => {
  console.log('[suppliersApi.saveSupplier] 📤 Creating new supplier')
  return apiFetch(MASTERS_ENDPOINTS.SUPPLIERS.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * Update an existing supplier
 */
export const updateSupplier = (id: string, payload: Partial<SupplierPayload>) => {
  console.log('[suppliersApi.updateSupplier] 📤 Updating supplier:', id)
  return apiFetch(MASTERS_ENDPOINTS.SUPPLIERS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/**
 * Delete a supplier
 */
export const deleteSupplier = (id: string) => {
  console.log('[suppliersApi.deleteSupplier] 📤 Deleting supplier:', id)
  return apiFetch(MASTERS_ENDPOINTS.SUPPLIERS.DELETE(id), {
    method: 'DELETE',
  })
}
