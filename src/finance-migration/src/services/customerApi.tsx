/**
 * File: src/services/customerApi.ts
 * Purpose: API client for customer CRUD operations
 */

import { apiFetch } from './api'
import { SALES_ENDPOINTS } from '@/constants/apiEndpoints'

export interface CustomerPayload {
  code: string
  orgId?: string
  name: string
  nameAr?: string
  group?: string
  contact?: string
  email?: string
  balance?: number
  businessUnitId?: string
  addressLine1?: string
  addressLine2?: string
  city?: string
  state?: string
  postalCode?: string
  buildingNo?: string
  street?: string
  streetAr?: string
  district?: string
  districtAr?: string
  country?: string
  vatNumber?: string
  idType?: string
  glAccountId?: string
  paymentTerm?: string
  currency?: string
  phone?: string
  isDirectSales?: boolean
  isActive?: boolean
  blockSales?: boolean
  creditLimit?: number
}

/**
 * Customer interface for API responses (includes id and timestamps)
 */
export interface Customer extends CustomerPayload {
  id: string
  createdAt?: string
  updatedAt?: string
}

/**
 * Create customer
 */
export const createCustomer = (payload: CustomerPayload) => {
  console.log('[customerApi] Creating customer:', payload)
  return apiFetch(SALES_ENDPOINTS.CUSTOMERS.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload)
  })
}

/**
 * Update customer
 */
export const updateCustomer = (id: string, payload: CustomerPayload) => {
  console.log('[customerApi] Updating customer:', id, payload)
  return apiFetch(SALES_ENDPOINTS.CUSTOMERS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(payload)
  })
}

/**
 * Delete customer
 */
export const deleteCustomer = (id: string) => {
  console.log('[customerApi] Deleting customer:', id)
  return apiFetch(SALES_ENDPOINTS.CUSTOMERS.DELETE(id), {
    method: 'DELETE'
  })
}

/**
 * mapCustomer - Convert snake_case database fields to camelCase
 */
function mapCustomer(raw: any): any {
  console.log('[customerApi] ========== MAPPING CUSTOMER START ==========')
  console.log('[customerApi] Raw API Response Keys:', Object.keys(raw))
  console.log('[customerApi] Raw name:', raw.name)
  console.log('[customerApi] Raw name_ar:', raw.name_ar)
  console.log('[customerApi] Raw street:', raw.street)
  console.log('[customerApi] Raw street_ar:', raw.street_ar)
  console.log('[customerApi] Raw district:', raw.district)
  console.log('[customerApi] Raw district_ar:', raw.district_ar)
  console.log('[customerApi] Full Raw Object:', JSON.stringify(raw, null, 2))
  
  const mapped = {
    id: raw.id,
    code: raw.code,
    name: raw.name,
    nameAr: raw.name_ar,
    group: raw.group,
    contact: raw.contact,
    email: raw.email,
    balance: raw.balance,
    businessUnitId: raw.business_unit_id,
    addressLine1: raw.address_line1,
    addressLine2: raw.address_line2,
    city: raw.city,
    state: raw.state,
    postalCode: raw.postal_code,
    buildingNo: raw.building_no,
    street: raw.street,
    streetAr: raw.street_ar,
    district: raw.district,
    districtAr: raw.district_ar,
    country: raw.country,
    vatNumber: raw.vat_number,
    idType: raw.id_type,
    glAccountId: raw.gl_account_id,
    paymentTerm: raw.payment_term,
    currency: raw.currency,
    phone: raw.phone,
    isDirectSales: raw.is_direct_sales,
    isActive: raw.is_active ?? raw.isActive ?? true,
    blockSales: raw.block_sales ?? raw.blockSales ?? false,
    creditLimit: raw.credit_limit ?? raw.creditLimit ?? 0,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  }
  
  console.log('[customerApi] Mapped nameAr:', mapped.nameAr)
  console.log('[customerApi] Mapped streetAr:', mapped.streetAr)
  console.log('[customerApi] Mapped districtAr:', mapped.districtAr)
  console.log('[customerApi] ========== MAPPING CUSTOMER END ==========')
  
  return mapped
}

export interface CustomerListQueryOptions {
  page?: number
  pageSize?: number
  search?: string
  searchField?: 'all' | 'name' | 'contact' | 'email'
}

export interface CustomerPagedResponse {
  status?: string
  message?: string
  data: unknown[]
  pagination?: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

/**
 * Get all customers, optionally filtered by business unit and direct sales status
 */
export const getCustomers = async (
  businessUnitId?: string,
  isDirectSales?: boolean,
  options?: CustomerListQueryOptions,
) => {
  let logMsg = '[customerApi] Fetching all customers'
  if (businessUnitId) logMsg += ` for business unit: ${businessUnitId}`
  if (isDirectSales !== undefined) logMsg += ` with isDirectSales: ${isDirectSales}`
  console.log(logMsg)

  const params = new URLSearchParams()
  if (businessUnitId) params.append('businessUnitId', businessUnitId)
  if (isDirectSales !== undefined) params.append('isDirectSales', String(isDirectSales))
  if (options?.page != null) params.append('page', String(options.page))
  if (options?.pageSize != null) params.append('pageSize', String(options.pageSize))
  if (options?.search?.trim()) params.append('search', options.search.trim())
  if (options?.searchField) params.append('searchField', options.searchField)

  const url = params.toString()
    ? `${SALES_ENDPOINTS.CUSTOMERS.LIST}?${params.toString()}`
    : SALES_ENDPOINTS.CUSTOMERS.LIST

  const response = await apiFetch(url)
  if (options?.page != null && response && typeof response === 'object' && Array.isArray((response as CustomerPagedResponse).data)) {
    const paged = response as CustomerPagedResponse
    return {
      data: paged.data.map(mapCustomer),
      pagination: paged.pagination,
    }
  }
  if (Array.isArray(response)) {
    return response.map(mapCustomer)
  }
  if (response?.data && Array.isArray(response.data)) {
    return response.data.map(mapCustomer)
  }
  return response
}

/**
 * Get single customer by ID
 */
export const getCustomer = async (id: string) => {
  console.log('[customerApi] Fetching customer:', id)
  const response = await apiFetch(SALES_ENDPOINTS.CUSTOMERS.GET(id))
  if (response && typeof response === 'object') {
    return mapCustomer(response)
  }
  return response
}
