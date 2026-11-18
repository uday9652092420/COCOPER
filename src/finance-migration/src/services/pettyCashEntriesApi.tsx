/**
 * File: src/services/pettyCashEntriesApi.ts
 * Purpose: Page-scoped API wrapper for Petty Cash Entries (CRUD + workflow helpers).
 *
 * Conventions:
 * - Uses centralized getApiBaseUrl() utility for API base URL resolution.
 * - Includes auth token from localStorage key 'erp_token' when available.
 * - Follows fetch/JSON handling consistent with other src/services files.
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'
import type { FiscalYearDateRange } from '@/utils/fiscalYearDateFilter'
import { appendFiscalYearQueryParams } from '@/utils/fiscalYearDateFilter'

/**
 * PettyCashLinePayload - single line/row in a petty cash entry
 */
export interface PettyCashLinePayload {
  /** account id or cost center referenced by the line */
  accountId?: string
  /** optional display name for the referenced account */
  accountName?: string | null
  /** line description / memo */
  description?: string | null
  /** amount for the line (positive number) */
  amount: number
  /** optional currency code */
  currency?: string | null
  [key: string]: any
}

/**
 * PettyCashPayload - shape persisted to server for a petty cash entry record.
 */
export interface PettyCashPayload {
  /** Optional id (server-generated for create) */
  id?: string
  /** Reference or document number */
  reference?: string | null
  /** Business unit / org / ledger context */
  businessUnitId?: string | null
  /** Posting date in ISO format */
  postingDate?: string | null
  /** Status (Draft / Submitted / Approved / Rejected / Posted) */
  status?: 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Posted'
  /** Lines / entries */
  lines?: PettyCashLinePayload[]
  /** Cached total amount (optional) */
  totalAmount?: number | null
  /** Optional notes */
  notes?: string | null
  /** Creation timestamp (optional for responses) */
  createdAt?: string
  [key: string]: any
}

function normalizePettyCashEntry(raw: any): PettyCashPayload {
  if (!raw || typeof raw !== 'object') return raw as PettyCashPayload

  const transactionDate = raw.transactionDate ?? raw.transaction_date ?? raw.date ?? raw.postingDate ?? null
  const businessUnitId = raw.businessUnitId ?? raw.business_unit_id ?? null
  const branchId = raw.branchId ?? raw.branch_id ?? null
  const voucherNumber = raw.voucherNo ?? raw.voucher_no ?? raw.voucherNumber ?? null
  const resolvedReference = String(
    raw.reference || raw.referenceNo || raw.reference_no || voucherNumber || ''
  ).trim()

  return {
    ...raw,
    transactionDate,
    postingDate: transactionDate,
    businessUnitId,
    branchId,
    totalAmount: raw.totalAmount ?? raw.debit ?? null,
    reference: resolvedReference || null,
    referenceNo: resolvedReference || null,
    reference_no: resolvedReference || null,
    voucherNo: voucherNumber || resolvedReference || null,
    voucher_no: voucherNumber || resolvedReference || null,
  }
}

/**
 * getPettyCashEntries
 * Purpose: Fetch list of petty cash entries from the server. Returns null on failure.
 * @param businessUnitId - optional business unit filter
 */
export const getPettyCashEntries = async (
  businessUnitId?: string,
  fiscalRange?: FiscalYearDateRange | null,
  excludeClosedRanges?: FiscalYearDateRange[] | null,
): Promise<PettyCashPayload[] | null> => {
  console.log('[pettyCashEntriesApi] Fetching petty cash entries')
  try {
    const params = new URLSearchParams()
    if (businessUnitId) params.set('businessUnitId', businessUnitId)
    params.set('sourceType', 'petty-cash')
    appendFiscalYearQueryParams(params, fiscalRange, excludeClosedRanges)
    const q = params.toString() ? `?${params.toString()}` : ''
    const url = `${FINANCE_ENDPOINTS.JOURNALS.LIST}${q}`
    const data = await apiFetch(url)
    // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
    const result = Array.isArray(data) ? data : (data?.data || [])
    return Array.isArray(result) ? result.map(normalizePettyCashEntry) : []
  } catch (err) {
    console.warn('[pettyCashEntriesApi] getPettyCashEntries error', err)
    return null
  }
}

/**
 * getPettyCashEntryById
 * Purpose: Fetch a single petty cash entry by id. Returns null on failure.
 * @param id - petty cash entry id
 */
export const getPettyCashEntryById = async (id: string): Promise<PettyCashPayload | null> => {
  console.log('[pettyCashEntriesApi] Fetching petty cash entry:', id)
  try {
    const url = FINANCE_ENDPOINTS.PETTY_CASH.GET(id)
    const data = await apiFetch(url)
    // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
    const result = data?.data || data
    return result ? normalizePettyCashEntry(result) : null
  } catch (err) {
    console.warn('[pettyCashEntriesApi] getPettyCashEntryById error', err)
    return null
  }
}

/**
 * savePettyCashEntry
 * Purpose: Create a new petty cash entry on the server. Returns saved payload or throws.
 * @param payload - PettyCashPayload
 */
export const savePettyCashEntry = async (payload: PettyCashPayload): Promise<PettyCashPayload> => {
  console.log('[pettyCashEntriesApi] Saving petty cash entry')
  const url = FINANCE_ENDPOINTS.PETTY_CASH.CREATE
  const data = await apiFetch(url, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
  const result = data?.data || data
  return result || payload
}

/**
 * updatePettyCashEntry
 * Purpose: Update an existing petty cash entry on the server. Returns updated payload or throws.
 * @param id - petty cash entry id
 * @param payload - PettyCashPayload
 */
export const updatePettyCashEntry = async (id: string, payload: PettyCashPayload): Promise<PettyCashPayload> => {
  console.log('[pettyCashEntriesApi] Updating petty cash entry:', id)
  const url = FINANCE_ENDPOINTS.PETTY_CASH.UPDATE(id)
  const data = await apiFetch(url, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
  const result = data?.data || data
  return result || payload
}

/**
 * deletePettyCashEntry
 * Purpose: Delete a petty cash entry on the server.
 * @param id - petty cash entry id
 */
export const deletePettyCashEntry = async (id: string): Promise<void> => {
  console.log('[pettyCashEntriesApi] Deleting petty cash entry:', id)
  const url = FINANCE_ENDPOINTS.PETTY_CASH.DELETE(id)
  await apiFetch(url, { method: 'DELETE' })
}

/**
 * submitPettyCashEntry
 * Purpose: Submit a petty cash entry for approval (Draft -> Submitted). Returns updated payload or throws.
 * @param id - petty cash entry id
 */
export const submitPettyCashEntry = async (id: string): Promise<PettyCashPayload> => {
  console.log('[pettyCashEntriesApi] Submitting petty cash entry:', id)
  const url = FINANCE_ENDPOINTS.PETTY_CASH.SUBMIT(id)
  const data = await apiFetch(url, { method: 'POST' })
  // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
  const result = data?.data || data
  return result || ({} as PettyCashPayload)
}

/**
 * approvePettyCashEntry
 * Purpose: Approve a submitted petty cash entry (Submitted -> Approved). Returns updated payload or throws.
 * @param id - petty cash entry id
 */
export const approvePettyCashEntry = async (id: string): Promise<PettyCashPayload> => {
  console.log('[pettyCashEntriesApi] Approving petty cash entry:', id)
  const url = FINANCE_ENDPOINTS.PETTY_CASH.APPROVE(id)
  const data = await apiFetch(url, { method: 'POST' })
  // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
  const result = data?.data || data
  return result || ({} as PettyCashPayload)
}

/**
 * rejectPettyCashEntry
 * Purpose: Reject a submitted petty cash entry (Submitted -> Rejected). Returns updated payload or throws.
 * @param id - petty cash entry id
 */
export const rejectPettyCashEntry = async (id: string): Promise<PettyCashPayload> => {
  console.log('[pettyCashEntriesApi] Rejecting petty cash entry:', id)
  const url = FINANCE_ENDPOINTS.PETTY_CASH.REJECT(id)
  const data = await apiFetch(url, { method: 'POST' })
  // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
  const result = data?.data || data
  return result || ({} as PettyCashPayload)
}
