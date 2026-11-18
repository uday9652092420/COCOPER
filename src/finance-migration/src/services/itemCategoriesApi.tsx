/**
 * File: src/services/itemCategoriesApi.ts
 * Purpose: Frontend HTTP client for Item Category operations
 * 
 * Provides type-safe API calls to backend stored procedures:
 * - GET /item-categories (list)
 * - GET /item-categories/:id (single)
 * - POST /item-categories (create)
 * - PUT /item-categories/:id (update)
 * - DELETE /item-categories/:id (delete)
 */

import { apiFetch } from './api'
import { INVENTORY_ENDPOINTS } from '@/constants/apiEndpoints'

export interface ItemCategoryDto {
  id: string
  orgId: string
  businessUnitId?: string | null
  nameEn: string
  nameAr?: string | null
  code?: string | null
  parentId?: string | null
  createdAt: Date
}

export interface CreateItemCategoryPayload {
  orgId: string
  fiscalYearId?: string | undefined
  businessUnitId: string
  nameEn: string
  nameAr?: string | null
  code?: string | null
  parentId?: string | null
}

export interface UpdateItemCategoryPayload {
  nameEn?: string
  nameAr?: string | null
  code?: string | null
  parentId?: string | null
}

export interface ItemCategoryListFilter {
  parentId?: string | null
  search?: string
}

/**
 * List categories for a business unit (filtered by org + business unit)
 */
export const listItemCategories = async (
  orgId: string,
  businessUnitId?: string,
  filter?: ItemCategoryListFilter
): Promise<ItemCategoryDto[]> => {
  console.log('[itemCategoriesApi] Listing item categories', { orgId, businessUnitId })
  try {
    const params = new URLSearchParams({ orgId })
    
    // Add businessUnitId if provided for more granular filtering
    if (businessUnitId) {
      params.append('businessUnitId', businessUnitId)
    }
    
    if (filter?.parentId !== undefined) {
      params.append('parentId', filter.parentId || '')
    }
    if (filter?.search) {
      params.append('search', filter.search)
    }

    const result = await apiFetch(`${INVENTORY_ENDPOINTS.ITEM_CATEGORIES.LIST}?${params}`)
    return result?.data || []
  } catch (err: any) {
    console.error('[itemCategoriesApi] listItemCategories failed:', err)
    throw new Error(err.message || 'Failed to list categories')
  }
}

/**
 * Get a single category
 */
export const getItemCategory = async (
  id: string,
  orgId: string
): Promise<ItemCategoryDto | null> => {
  console.log('[itemCategoriesApi] Getting item category:', id)
  try {
    const result = await apiFetch(`${INVENTORY_ENDPOINTS.ITEM_CATEGORIES.GET(id)}?orgId=${orgId}`)
    return result?.data || null
  } catch (err: any) {
    console.error('[itemCategoriesApi] getItemCategory failed:', err)
    throw new Error(err.message || 'Failed to get category')
  }
}

/**
 * Create a new category
 */
export const createItemCategory = async (payload: CreateItemCategoryPayload): Promise<ItemCategoryDto> => {
  console.log('[itemCategoriesApi] Creating item category')
  try {
    const result = await apiFetch(INVENTORY_ENDPOINTS.ITEM_CATEGORIES.CREATE, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    return result?.data
  } catch (err: any) {
    console.error('[itemCategoriesApi] createItemCategory failed:', err)
    throw new Error(err.message || 'Failed to create category')
  }
}

/**
 * Update a category
 */
export const updateItemCategoryApi = async (
  id: string,
  orgId: string,
  payload: UpdateItemCategoryPayload
): Promise<ItemCategoryDto> => {
  console.log('[itemCategoriesApi] Updating item category:', id)
  try {
    const result = await apiFetch(`${INVENTORY_ENDPOINTS.ITEM_CATEGORIES.UPDATE(id)}?orgId=${orgId}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    })
    return result?.data
  } catch (err: any) {
    console.error('[itemCategoriesApi] updateItemCategoryApi failed:', err)
    throw new Error(err.message || 'Failed to update category')
  }
}

/**
 * Delete a category
 */
export const deleteItemCategoryApi = async (id: string, orgId: string): Promise<void> => {
  console.log('[itemCategoriesApi] Deleting item category:', id)
  try {
    await apiFetch(`${INVENTORY_ENDPOINTS.ITEM_CATEGORIES.DELETE(id)}?orgId=${orgId}`, {
      method: 'DELETE'
    })
  } catch (err: any) {
    console.error('[itemCategoriesApi] deleteItemCategoryApi failed:', err)
    throw new Error(err.message || 'Failed to delete category')
  }
}

/**
 * Get all categories (flattened, for parent category dropdown)
 */
export async function listAllItemCategories(orgId: string): Promise<ItemCategoryDto[]> {
  try {
    const result = await apiFetch(`${INVENTORY_ENDPOINTS.ITEM_CATEGORIES.LIST}?orgId=${encodeURIComponent(orgId)}`)
    return result?.data || []
  } catch (err: any) {
    console.error('[itemCategoriesApi] listAllItemCategories failed:', err)
    throw new Error(err.message || 'Failed to list all categories')
  }
}

// Aliases for consistency with other APIs (if needed)
export const updateItemCategory = updateItemCategoryApi
export const deleteItemCategory = deleteItemCategoryApi