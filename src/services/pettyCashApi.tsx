/**
 * File: src/services/pettyCashApi.ts
 * Purpose: API wrapper for Petty Cash Journal Entries (CRUD operations)
 *
 * Stores header data in journal_entries table and line details in journal_entry_lines table
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * PettyCashLinePayload - represents a line item in petty cash entry
 */
export interface PettyCashLinePayload {
  id?: string
  journalId?: string
  accountId: string
  costCenterId?: string | null
  supplierId?: string | null
  debit: number
  credit: number
  memo?: string | null
  isCleared?: boolean
  clearedDate?: string | null
  cost_center_allocations?: Array<{ hierarchy_node_id: string; amount: number }>
  costCenterAllocations?: Array<{ hierarchyNodeId: string; amount: number }>
}

/**
 * PettyCashEntryPayload - shape for petty cash journal entry
 */
export interface PettyCashEntryPayload {
  id?: string
  orgId?: string
  branchId?: string | null
  businessUnitId: string
  fiscalYearId?: string  // ✅ Fiscal year scoping
  voucherNo?: string | null
  voucherTypeId?: number  // 4 for Petty Cash
  transactionDate?: string
  referenceNo?: string | null
  description?: string | null
  status?: 'Draft' | 'Submitted' | 'Rejected' | 'Approved' | 'Posted'
  entryType?: string
  createdBy?: string | null
  createdByUserId?: string | number | null  // User ID of the logged-in user who created the entry
  lines: PettyCashLinePayload[]
  [key: string]: any
}


/**
 * getPettyCashEntries
 * Purpose: Fetch list of petty cash entries from the server
 * @param businessUnitId - optional business unit filter
 * @param status - optional status filter (Draft, Posted, Cancelled)
 * @param fiscalYearId - optional fiscal year filter for scoped queries
 */
export const getPettyCashEntries = (businessUnitId?: string, status?: string, fiscalYearId?: string) => {
  console.log('[pettyCashApi] Fetching petty cash entries')
  const params = new URLSearchParams()
  if (businessUnitId) params.set('businessUnitId', businessUnitId)
  if (status) params.set('status', status)
  if (fiscalYearId) params.set('fiscalYearId', fiscalYearId)
  const query = params.toString()
  return apiFetch(`${FINANCE_ENDPOINTS.PETTY_CASH.LIST}${query ? `?${query}` : ''}`)
}

/**
 * getPettyCashEntryById
 * Purpose: Fetch a single petty cash entry with all its lines
 * @param id - petty cash entry id
 */
export const getPettyCashEntryById = (id: string) => {
  console.log('[pettyCashApi] Fetching petty cash entry:', id)
  return apiFetch<PettyCashEntryPayload>(FINANCE_ENDPOINTS.PETTY_CASH.GET(id))
}

/**
 * savePettyCashEntry
 * Purpose: Create a new petty cash journal entry
 * Mirrors createOpeningBalance: resolves voucher from UI, repeats it in query string + body so the value is stored exactly (e.g. AA-01, PC-02).
 */
export async function savePettyCashEntry(payload: PettyCashEntryPayload): Promise<PettyCashEntryPayload> {
  console.log('[pettyCashApi] Creating petty cash entry')
  const jsonReplacer = (_key: string, value: any) => {
    if (value === '') return null
    return value
  }

  const resolvedVoucher = String(
    payload.voucherNo ||
      payload.referenceNo ||
      payload.voucher_no ||
      payload.reference_no ||
      ''
  ).trim()

  let url = FINANCE_ENDPOINTS.PETTY_CASH.CREATE
  if (resolvedVoucher) {
    const params = new URLSearchParams()
    params.set('voucherNo', resolvedVoucher)
    params.set('referenceNo', resolvedVoucher)
    url = `${url}?${params.toString()}`
  }

  const normalizedPayload: PettyCashEntryPayload = resolvedVoucher
    ? {
        ...payload,
        voucherNo: resolvedVoucher,
        referenceNo: resolvedVoucher,
        voucher_no: resolvedVoucher,
        reference_no: resolvedVoucher,
      }
    : payload

  const result = await apiFetch(url, {
    method: 'POST',
    body: JSON.stringify(normalizedPayload, jsonReplacer),
  })

  if (result && typeof result === 'object' && result !== null && 'data' in result && (result as any).data != null) {
    return (result as any).data as PettyCashEntryPayload
  }
  return result as PettyCashEntryPayload
}

/**
 * updatePettyCashEntry
 * Purpose: Update an existing petty cash entry (must be in Draft status)
 * @param id - entry id
 * @param payload - updated PettyCashEntryPayload
 */
export const updatePettyCashEntry = (
  id: string,
  payload: PettyCashEntryPayload,
): Promise<PettyCashEntryPayload> => {
  console.log('[pettyCashApi] Updating petty cash entry:', id)
  const jsonReplacer = (_key: string, value: any) => {
    if (value === '') return null
    return value
  }
  return apiFetch<PettyCashEntryPayload>(FINANCE_ENDPOINTS.PETTY_CASH.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(payload, jsonReplacer),
  })
}

/**
 * postPettyCashEntry
 * Purpose: Post a petty cash entry (change status from Submitted to Posted)
 * @param id - entry id
 * @param postedByUserId - user ID of the person posting
 */
export const postPettyCashEntry = (id: string, postedByUserId: string | null) => {
  console.log('[pettyCashApi] Posting petty cash entry:', id)
  return apiFetch(FINANCE_ENDPOINTS.PETTY_CASH.POST(id), {
    method: 'POST',
    body: JSON.stringify({ postedByUserId }),
  })
}

/**
 * deletePettyCashEntry
 * Purpose: Delete a petty cash entry (must be in Draft status)
 * @param id - entry id
 */
export async function deletePettyCashEntry(id: string): Promise<void> {
  try {
    console.log('[deletePettyCashEntry] Deleting entry:', id)
    await apiFetch(FINANCE_ENDPOINTS.PETTY_CASH.DELETE(id), { method: 'DELETE' })
    console.log('[deletePettyCashEntry] ✅ Entry deleted successfully')
  } catch (err) {
    console.error('[deletePettyCashEntry] Exception:', err)
    throw err
  }
}
