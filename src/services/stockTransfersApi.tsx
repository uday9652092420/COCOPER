/**
 * File: src/services/stockTransfersApi.ts
 * Purpose: Complete API service for Stock Transfers CRUD with database persistence
 */

import type {
  StockTransfer,
  CreateStockTransferRequest,
  UpdateStockTransferRequest,
} from '../types/stockTransfer.types'
import { apiFetch } from './api'

type CollectionResponse<T> = T[] | { data?: T[]; value?: T[] }

function getCollection<T>(response: CollectionResponse<T>): T[] {
  return Array.isArray(response) ? response : response.data ?? response.value ?? []
}

function getSingle<T>(response: T | { data?: T }): T | undefined {
  if (typeof response === 'object' && response !== null && 'data' in response) {
    return (response as { data?: T }).data
  }
  return response
}

/**
 * Map snake_case database fields to camelCase StockTransfer type
 */
function mapDatabaseTransfer(row: any): StockTransfer {
  return {
    id: row.id,
    orgId: row.org_id,
    businessUnitId: row.business_unit_id,
    productId: row.product_id,
    productName: row.product_name || '',
    uom: row.name || '',
    fromWarehouseId: row.from_warehouse_id,
    fromWarehouseName: row.from_warehouse_name || '',
    toWarehouseId: row.to_warehouse_id,
    toWarehouseName: row.to_warehouse_name || '',
    quantity: row.quantity || 0,
    unitCost: row.cost || 0,
    totalCost: row.total_cost || 0,
    status: row.status || 'Draft',
    remarks: row.remarks || '',
    transferNo: row.transfer_no || '',
    transferDate: row.departure_date ? new Date(row.departure_date).toISOString().split('T')[0] : '',
    departureDate: row.departure_date,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
    sourceTransferId: row.source_transfer_id || '',
    sourceTransferNo: row.source_transfer_no || ''
  }
}

/**
 * Fetch all stock transfers from database
 * Optionally filter by business unit ID
 * Screen-isolated: Uses /inventory/stock-transfers endpoint with localStorage fallback
 */
export const getAllTransfers = async (businessUnitId?: string): Promise<StockTransfer[] | null> => {
  try {
    let url = `/inventory/stock-transfers`
    if (businessUnitId) {
      url += `?businessUnitId=${encodeURIComponent(businessUnitId)}`
    }

    console.log('[StockTransfersAPI] getAllTransfers called with businessUnitId:', businessUnitId)

    const data = await apiFetch<CollectionResponse<StockTransfer>>(url)

    console.log('[StockTransfersAPI] Raw response:', data)

    if (!data) {
      console.warn('[StockTransfersAPI] Empty response')
      return []
    }

    // Normalize response (same pattern as adjustments API)
    const rawTransfers = getCollection(data)
    console.log('[StockTransfersAPI] Retrieved:', rawTransfers.length)

    const transfers = rawTransfers.map(t => {
      if (t.transfer_no || t.from_warehouse_id) {
        return mapDatabaseTransfer(t)
      }
      return t
    })

    let filtered = transfers
    if (businessUnitId) {
      filtered = transfers.filter(t => !t.businessUnitId || t.businessUnitId === businessUnitId)
    }

    // Cache like adjustments API
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('stockTransfers_cache', JSON.stringify(filtered))
    }

    return filtered
  } catch (err) {
    console.error('[StockTransfersAPI] Exception:', err)

    const cached = typeof window !== 'undefined'
      ? window.localStorage.getItem('stockTransfers_cache')
      : null

    if (cached) {
      try {
        return JSON.parse(cached)
      } catch {}
    }

    return []
  }
}

/**
 * Fetch single transfer by ID from database
 * Screen-isolated: Uses /inventory/stock-transfers endpoint
 */
export const getTransferById = async (id: string): Promise<StockTransfer | null> => {
  try {
    const url = `/inventory/stock-transfers/${id}`
    console.log('[StockTransfersAPI] Fetching transfer:', id)

    const data = await apiFetch<StockTransfer | { data?: StockTransfer }>(url)

    if (!data) {
      console.error('[StockTransfersAPI] Empty response')
      return null
    }

    console.log('[StockTransfersAPI] ✅ Retrieved transfer:', id)
    
    // Handle nested response format
    const transfer = getSingle(data)
    if (!transfer) return null
    const mapped = transfer.transfer_no ? mapDatabaseTransfer(transfer) : transfer
    return mapped
  } catch (err) {
    console.error('[StockTransfersAPI] Error:', err)
    return null
  }
}

/**
 * Create new stock transfer in database
 * Screen-isolated: Uses /inventory/stock-transfers endpoint with localStorage fallback
 */
export const createTransfer = async (
  payload: CreateStockTransferRequest,
  options: { allowLocalFallback?: boolean } = {},
): Promise<StockTransfer> => {
  console.log('[StockTransfersAPI] Creating stock transfer')
  console.log('[StockTransfersAPI] Payload:', JSON.stringify(payload, null, 2))

  try {
    const url = `/inventory/stock-transfers`

    const result = await apiFetch<StockTransfer | { data?: StockTransfer }>(url, {
      method: 'POST',
      body: JSON.stringify(payload),
    })

    // Handle nested response format from backend
    const finalResult = getSingle(result)

    if (!finalResult || !finalResult.id) {
      console.error('[StockTransfersAPI] ❌ Invalid transfer data:', finalResult)
      throw new Error('Server returned invalid transfer data - no ID in response')
    }

    const mappedTransfer = finalResult.transfer_no ? mapDatabaseTransfer(finalResult) : finalResult

    if (typeof window !== 'undefined') {
      const cached = window.localStorage.getItem('stockTransfers_cache')
      let transfers: StockTransfer[] = []
      try {
        transfers = cached ? JSON.parse(cached) : []
      } catch (e) {
        transfers = []
      }
      transfers.push(mappedTransfer)
      window.localStorage.setItem('stockTransfers_cache', JSON.stringify(transfers))
    }

    console.log('[StockTransfersAPI] ✅ Created in database:', mappedTransfer.id)
    return mappedTransfer
  } catch (err: any) {
    if (options.allowLocalFallback === false) {
      throw err
    }

    console.warn('[StockTransfersAPI] API Failed - saving to localStorage', err.message)

    // Fallback: Create local transfer with generated ID
    const localTransfer: StockTransfer = {
      id: `ST-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      ...(payload as any),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    // Save to localStorage cache
    const cached = typeof window !== 'undefined' ? window.localStorage.getItem('stockTransfers_cache') : null
    let transfers: StockTransfer[] = []
    try {
      transfers = cached ? JSON.parse(cached) : []
    } catch (e) {
      transfers = []
    }

    transfers.push(localTransfer)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('stockTransfers_cache', JSON.stringify(transfers))
    }

    console.log('[StockTransfersAPI] Created locally (localStorage):', localTransfer.id)
    return localTransfer
  }
}

/**
 * Update existing transfer in database
 * Screen-isolated: Uses /inventory/stock-transfers endpoint with localStorage fallback
 */
export const updateTransfer = async (id: string, payload: UpdateStockTransferRequest): Promise<StockTransfer> => {
  console.log('[StockTransfersAPI] Updating stock transfer:', id)
  console.log('[StockTransfersAPI] Payload:', JSON.stringify(payload, null, 2))

  try {
    const url = `/inventory/stock-transfers/${id}`

    const result = await apiFetch<StockTransfer | { data?: StockTransfer }>(url, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })

    // Handle nested response format from backend
    const finalResult = getSingle(result)

    if (!finalResult || !finalResult.id) {
      console.error('[StockTransfersAPI] ❌ Invalid transfer data:', finalResult)
      throw new Error('Server returned invalid transfer data - no ID in response')
    }

    const mappedTransfer = finalResult.transfer_no ? mapDatabaseTransfer(finalResult) : finalResult

    console.log('[StockTransfersAPI] ✅ Updated in database:', id)
    return mappedTransfer
  } catch (err: any) {
    console.warn('[StockTransfersAPI] API Failed - updating localStorage', err.message)

    // Fallback: Update in localStorage cache
    const cached = typeof window !== 'undefined' ? window.localStorage.getItem('stockTransfers_cache') : null
    let transfers: StockTransfer[] = []
    try {
      transfers = cached ? JSON.parse(cached) : []
    } catch (e) {
      transfers = []
    }

    const idx = transfers.findIndex(t => t.id === id)
    if (idx >= 0) {
      transfers[idx] = { ...transfers[idx], ...payload, updatedAt: new Date().toISOString() }
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('stockTransfers_cache', JSON.stringify(transfers))
      }
      console.log('[StockTransfersAPI] Updated locally (localStorage):', id)
      return transfers[idx]
    }

    console.error('[StockTransfersAPI] Update failed: transfer not found in cache')
    throw err
  }
}

/**
 * Delete transfer from database
 * Screen-isolated: Uses /inventory/stock-transfers endpoint with localStorage fallback
 */
export const deleteTransfer = async (id: string): Promise<void> => {
  if (!id) {
    throw new Error('ID is required for delete operation')
  }

  console.log('[StockTransfersAPI] Deleting stock transfer:', id)

  try {
    await apiFetch(`/inventory/stock-transfers/${id}`, {
      method: 'DELETE',
    })

    console.log('[StockTransfersAPI] ✅ Deleted from database:', id)
  } catch (err: any) {
    console.warn('[StockTransfersAPI] API Delete failed - trying localStorage fallback', err.message)

    // Fallback: Try to delete from localStorage cache
    if (typeof window !== 'undefined') {
      try {
        const cached = window.localStorage.getItem('stockTransfers_cache')
        if (cached) {
          let transfers = JSON.parse(cached)
          const filtered = transfers.filter((t: any) => t.id !== id)
          window.localStorage.setItem('stockTransfers_cache', JSON.stringify(filtered))
          console.log('[StockTransfersAPI] Deleted from cache successfully')
          return
        }
      } catch (cacheErr) {
        console.warn('[StockTransfersAPI] Failed to delete from cache:', cacheErr)
      }
    }

    throw err
  }
}

/**
 * ✅ Get OUT transfers by receiving warehouse (for IN mode)
 * Fetches transfers with direction='OUT' sent TO a specific warehouse
 * Filter: direction='OUT', toWarehouseId=warehouseId, status='Completed'
 * 
 * @param warehouseId - Warehouse ID (the receiving warehouse for IN mode)
 * @returns Array of completed OUT transfers sent to this warehouse
 */
export const getOutTransfersByToWarehouse = async (warehouseId: string): Promise<StockTransfer[]> => {
  try {
    if (!warehouseId) {
      console.warn('[StockTransfersAPI] getOutTransfersByToWarehouse called with empty warehouseId')
      return []
    }

    console.log('[StockTransfersAPI] Fetching completed OUT transfers sent to warehouse:', warehouseId)

    const url = `/inventory/stock-transfers?direction=OUT&toWarehouseId=${encodeURIComponent(warehouseId)}&status=Posted`
    
    const data = await apiFetch<CollectionResponse<StockTransfer>>(url)

    if (!data) {
      console.warn('[StockTransfersAPI] Empty response for OUT transfers')
      return []
    }

    // Normalize response
    const rawTransfers = getCollection(data)

    const transfers = rawTransfers.map(t => {
      if (t.transfer_no || t.from_warehouse_id) {
        return mapDatabaseTransfer(t)
      }
      return t
    })

    console.log('[StockTransfersAPI] ✅ Retrieved', transfers.length, 'completed OUT transfers for warehouse:', warehouseId)
    return transfers
  } catch (err) {
    console.error('[StockTransfersAPI] Error fetching OUT transfers:', err)
    return []
  }
}

/**
 * ✅ Execute stock transfer (perform actual inventory movements)
 * Called when user clicks "Update Stock" button
 * Changes transfer status from Submitted to Completed and performs stock movements
 * 
 * @param id - Stock transfer ID
 * @param userId - User ID performing the action
 * @returns Transfer with movement summary
 */
export const updateStock = async (
  id: string,
  userId?: string
): Promise<any> => {
  if (!id) {
    throw new Error('ID is required for stock update operation')
  }

  console.log('[StockTransfersAPI] Executing stock transfer:', id, 'by user:', userId)

  try {
    const response = await apiFetch(`/inventory/stock-transfers/${id}/update-stock`, {
      method: 'POST',
      body: JSON.stringify({
        userId: userId || ''
      })
    })

    console.log('[StockTransfersAPI] ✅ Stock transfer executed successfully:', response)
    return response
  } catch (err: any) {
    console.error('[StockTransfersAPI] ❌ Stock update failed:', err.message)
    throw err
  }
}

/**
 * ✅ NEW: Get transaction ledgers for a stock transfer
 * Fetches actual batch/serial allocations for an OUT transfer
 * Used in IN mode to display what was actually transferred
 * 
 * @param transferId - Stock transfer ID
 * @returns Array of transaction ledger entries with batch/serial details
 */
export const getTransactionLedgersForTransfer = async (
  transferId: string
): Promise<any[]> => {
  if (!transferId) {
    console.warn('[StockTransfersAPI] getTransactionLedgersForTransfer called with empty transferId')
    return []
  }

  console.log('[StockTransfersAPI] Fetching transaction ledgers for transfer:', transferId)

  try {
    const response = await apiFetch<CollectionResponse<Record<string, unknown>>>(
      `/inventory/stock-transfers/${transferId}/transaction-ledgers`,
    )

    if (!response) {
      console.warn('[StockTransfersAPI] Empty response for transaction ledgers')
      return []
    }

    // Normalize response
    const ledgers = getCollection(response)

    console.log('[StockTransfersAPI] ✅ Retrieved', ledgers.length, 'transaction ledger entries for transfer:', transferId)
    return ledgers
  } catch (err: any) {
    console.error('[StockTransfersAPI] ❌ Failed to fetch transaction ledgers:', err.message)
    return []
  }
}

/**
 * Fetch batch item details by their IDs from item_batches table
 */
export const getBatchItemsById = async (batchIds: string[]): Promise<Record<string, any>> => {
  if (!batchIds || batchIds.length === 0) {
    console.log('[StockTransfersAPI] getBatchItemsById called with empty batch IDs')
    return {}
  }

  console.log('[StockTransfersAPI] Fetching batch details for', batchIds.length, 'batch IDs:', batchIds)

  try {
    // Query backend to fetch item_batches records by their IDs
    const response = await apiFetch<CollectionResponse<Record<string, unknown>>>('/inventory/batch-items/by-ids', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: batchIds })
    })

    if (!response) {
      console.warn('[StockTransfersAPI] Empty response for batch items')
      return {}
    }

    // Normalize response and create a map
    const batches = getCollection(response)

    const batchMap: Record<string, any> = {}
    batches.forEach((batch: any) => {
      const batchId = String(batch.id ?? batch.item_batch_id ?? '')
      if (!batchId) return
      batchMap[batchId] = {
        id: batchId,
        batchNumber: batch.batch_number || batch.batchNumber,
        mfgDate: batch.mfg_date || batch.mfgDate,
        expiryDate: batch.expiry_date || batch.expiryDate,
        quantity: batch.quantity
      }
    })

    console.log('[StockTransfersAPI] ✅ Retrieved', Object.keys(batchMap).length, 'batch details')
    return batchMap
  } catch (err: any) {
    console.error('[StockTransfersAPI] ❌ Failed to fetch batch items:', err.message)
    return {}
  }
}

/**
 * Fetch serial item details by their IDs from item_serials table
 */
export const getSerialItemsById = async (serialIds: string[]): Promise<Record<string, any>> => {
  if (!serialIds || serialIds.length === 0) {
    console.log('[StockTransfersAPI] getSerialItemsById called with empty serial IDs')
    return {}
  }

  console.log('[StockTransfersAPI] Fetching serial details for', serialIds.length, 'serial IDs:', serialIds)

  try {
    // Query backend to fetch item_serials records by their IDs
    const response = await apiFetch<CollectionResponse<Record<string, unknown>>>('/inventory/serial-items/by-ids', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: serialIds })
    })

    if (!response) {
      console.warn('[StockTransfersAPI] Empty response for serial items')
      return {}
    }

    // Normalize response and create a map
    const serials = getCollection(response)

    const serialMap: Record<string, any> = {}
    serials.forEach((serial: any) => {
      const serialId = String(serial.id ?? serial.item_serial_id ?? '')
      if (!serialId) return
      serialMap[serialId] = {
        id: serialId,
        serialNumber: serial.serial_number || serial.serialNumber,
        mfgDate: serial.mfg_date || serial.mfgDate,
        warrantyDays: serial.warranty_days || serial.warrantyDays,
        quantity: serial.quantity || 1
      }
    })

    console.log('[StockTransfersAPI] ✅ Retrieved', Object.keys(serialMap).length, 'serial details')
    return serialMap
  } catch (err: any) {
    console.error('[StockTransfersAPI] ❌ Failed to fetch serial items:', err.message)
    return {}
  }
}