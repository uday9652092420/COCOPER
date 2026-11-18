/**
 * File: src/services/procurementApi.ts
 * Purpose: 100% database-driven supplier API client (production-safe)
 * All operations are direct HTTP calls to /procurement/suppliers backend API
 */

import { apiFetch } from './api'
import { useAuthStore } from '@/store/authStore'

/**
 * SupplierContact interface - Contact person for a supplier
 */
export interface SupplierContact {
  id?: number
  supplier_id?: number
  name: string
  role?: string
  phone?: string
  email?: string
  created_at?: string
}

/**
 * Supplier interface - matches backend SupplierEntity
 */
export interface Supplier {
  id?: string | number
  name: string
  code: string
  orgId?: string
  businessUnitId?: string
  trn_number?: string | null
  cr_number?: string | null
  contact?: string
  email?: string
  phone?: string
  payment_terms?: string
  currency?: string
  gl_account?: string
  account_id?: string | null
  status?: 'Active' | 'Inactive'
  contacts?: SupplierContact[]
}

/**
 * procurementApi - Direct HTTP API client (no fallback, 100% database-driven)
 */
export const procurementApi = {
  /**
   * getSuppliers - Fetch list of suppliers with org/bu filtering
   * @param orgId - Organization ID (required)
   * @param businessUnitId - Business Unit ID (required)
   * @param filters - Optional status filter and search term
   * @returns Supplier array from database
   */
  async getSuppliers(
    orgId: string,
    businessUnitId: string,
    filters?: { status?: string; search?: string },
    limit = 500,
    offset = 0,
  ): Promise<Supplier[]> {
    console.log('[procurementApi] Fetching suppliers', { orgId, businessUnitId, limit, offset })
    const { user, selectedOrganizationId } = useAuthStore.getState()
    const activeOrganizationId = selectedOrganizationId ?? user?.organizationId
    if (!activeOrganizationId) {
      throw new Error('An authenticated COCOPER organization is required to load suppliers.')
    }
    if (orgId !== activeOrganizationId || businessUnitId !== activeOrganizationId) {
      throw new Error('Finance supplier context does not match the authenticated organization.')
    }

    const response = await apiFetch<{ success?: boolean; data?: Supplier[] }>('/api/suppliers', {
      headers: { 'x-organization-id': activeOrganizationId },
    })
    if (!response?.success || !Array.isArray(response.data)) {
      throw new Error('The COCOPER API returned an invalid suppliers response.')
    }

    const searchTerm = filters?.search?.trim().toLowerCase()
    return response.data
      .filter((supplier) =>
        (!filters?.status || supplier.status?.toLowerCase() === filters.status.toLowerCase()) &&
        (!searchTerm || `${supplier.name} ${supplier.code} ${supplier.contact ?? ''}`.toLowerCase().includes(searchTerm)),
      )
      .slice(offset, offset + limit)
  },

  /**
   * getSupplier - Fetch single supplier by ID with org/bu validation
   * @param id - Supplier ID
   * @param orgId - Organization ID (required)
   * @param businessUnitId - Business Unit ID (required)
   * @returns Supplier object or null if not found
   */
  async getSupplier(id: number, orgId: string, businessUnitId: string): Promise<Supplier | null> {
    console.log('[procurementApi] Fetching supplier:', id)
    try {
      const url = `${PROCUREMENT_ENDPOINTS.SUPPLIERS.GET(String(id))}?orgId=${encodeURIComponent(orgId)}&businessUnitId=${encodeURIComponent(businessUnitId)}`
      const data = await apiFetch(url)
      return data
    } catch (err) {
      console.error('[procurementApi] getSupplier failed:', err)
      throw err
    }
  },

  /**
   * createSupplier - Create new supplier in database with org/bu assignment
   * @param orgId - Organization ID (required)
   * @param businessUnitId - Business Unit ID (required)
   * @param payload - Supplier data (without ID)
   * @returns Created supplier with ID assigned
   */
  async createSupplier(orgId: string, businessUnitId: string, payload: Omit<Supplier, 'id'>): Promise<Supplier> {
    console.log('[procurementApi] Creating supplier')
    try {
      const body = {
        ...payload,
        orgId,
        businessUnitId
      }
      
      const data = await apiFetch(PROCUREMENT_ENDPOINTS.SUPPLIERS.CREATE, {
        method: 'POST',
        body: JSON.stringify(body)
      })
      return data
    } catch (err) {
      console.error('[procurementApi] createSupplier failed:', err)
      throw err
    }
  },

  /**
   * updateSupplier - Update existing supplier with org/bu validation
   * @param id - Supplier ID
   * @param orgId - Organization ID (required)
   * @param businessUnitId - Business Unit ID (required)
   * @param payload - Partial supplier data to update
   * @returns Updated supplier object
   */
  async updateSupplier(id: number, orgId: string, businessUnitId: string, payload: Partial<Supplier>): Promise<Supplier> {
    console.log('[procurementApi] Updating supplier:', id)
    try {
      const url = `${PROCUREMENT_ENDPOINTS.SUPPLIERS.UPDATE(String(id))}?orgId=${encodeURIComponent(orgId)}&businessUnitId=${encodeURIComponent(businessUnitId)}`
      const data = await apiFetch(url, {
        method: 'PUT',
        body: JSON.stringify(payload)
      })
      return data
    } catch (err) {
      console.error('[procurementApi] updateSupplier failed:', err)
      throw err
    }
  },

  /**
   * saveSupplier - Create or update supplier (upsert pattern) with org/bu assignment
   * @param orgId - Organization ID (required)
   * @param businessUnitId - Business Unit ID (required)
   * @param payload - Supplier data with optional ID
   * @returns Saved supplier
   */
  async saveSupplier(orgId: string, businessUnitId: string, payload: Supplier): Promise<Supplier> {
    console.log('[procurementApi] Saving supplier', { id: payload.id })
    if (payload.id) {
      return this.updateSupplier(payload.id, orgId, businessUnitId, payload)
    } else {
      return this.createSupplier(orgId, businessUnitId, payload)
    }
  },

  /**
   * deleteSupplier - Delete or deactivate supplier with org/bu validation
   * - If supplier has active references (PO, Invoice): soft deletes (deactivates)
   * - Otherwise: hard delete
   * @param id - Supplier ID
   * @param orgId - Organization ID (required)
   * @param businessUnitId - Business Unit ID (required)
   */
  async deleteSupplier(id: number, orgId: string, businessUnitId: string): Promise<void> {
    console.log('[procurementApi] Deleting supplier:', id)
    try {
      const url = `/procurement/suppliers/${id}?orgId=${encodeURIComponent(orgId)}&businessUnitId=${encodeURIComponent(businessUnitId)}`
      await apiFetch(url, {
        method: 'DELETE'
      })
    } catch (err) {
      console.error('[procurementApi] deleteSupplier failed:', err)
      throw err
    }
  },

  /**
   * getSupplierStats - Get supplier count statistics
   * @returns Stats with active, inactive, and total counts
   */
  async getSupplierStats(): Promise<{ active: number; inactive: number; total: number }> {
    console.log('[procurementApi] Fetching supplier stats')
    try {
      const data = await apiFetch(PROCUREMENT_ENDPOINTS.SUPPLIERS.STATS)
      return data
    } catch (err) {
      console.error('[procurementApi] getSupplierStats failed:', err)
      return { active: 0, inactive: 0, total: 0 }
    }
  }
}