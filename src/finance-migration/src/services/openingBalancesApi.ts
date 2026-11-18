/**
 * File: src/services/openingBalancesApi.ts
 * Purpose: Page-scoped API wrapper for Opening Balances (CRUD + helpers).
 *
 * Conventions:
 * - Uses centralized getApiBaseUrl() utility for API base URL resolution.
 * - Includes auth token from localStorage key 'erp_token' when available.
 * - Follows the same fetch/JSON handling used across src/services.
 */

import { apiFetch } from './api'

/**
 * OpeningBalanceLinePayload - single line/row in an opening balance record
 */
export interface OpeningBalanceLinePayload {
  /** product/account id or reference (depends on domain) */
  referenceId: string
  /** display name for the referenced entity (optional, useful for UI) */
  referenceName?: string | null
  /** debit amount (if applicable) */
  debit?: number | null
  /** credit amount (if applicable) */
  credit?: number | null
  /** currency code (optional) */
  currency?: string | null
  [key: string]: any
}

/**
 * OpeningBalancePayload - shape persisted to server for an opening balance record.
 */
export interface OpeningBalancePayload {
  /** Optional id (server-generated for create) */
  id?: string
  /** Reference number or document id */
  reference?: string | null
  /** Business unit / org / ledger context */
  businessUnitId?: string | null
  /** Posting date in ISO format */
  postingDate?: string | null
  /** Status (Draft / Posted / Cancelled) */
  status?: 'Draft' | 'Posted' | 'Cancelled'
  /** Lines / entries */
  lines?: OpeningBalanceLinePayload[]
  /** Optional notes */
  notes?: string | null
  /** Creation timestamp (optional for responses) */
  createdAt?: string
  [key: string]: any
}

/**
 * getOpeningBalances
 * Purpose: Fetch list of opening balances from the server. Returns null on failure.
 * @param businessUnitId - optional business unit filter
 */
export const getOpeningBalances = async (businessUnitId?: string, fiscalYearId?: string | null): Promise<OpeningBalancePayload[] | null> => {
  console.log('[openingBalancesApi] Fetching opening balances')
  try {
    const params = new URLSearchParams()
    if (businessUnitId) params.append('businessUnitId', businessUnitId)
    if (fiscalYearId) params.append('fiscalYearId', fiscalYearId)
    const url = `/api/finance/opening-balance?${params.toString()}`
    const res = await apiFetch(url)
    const txt = await res.text().catch(() => '')
    return txt ? JSON.parse(txt) : []
  } catch (err) {
    console.warn('[openingBalancesApi] getOpeningBalances error', err)
    return null
  }
}

/**
 * getOpeningBalanceById
 * Purpose: Fetch a single opening balance by id. Returns null on failure.
 * @param id - opening balance id
 */
export const getOpeningBalanceById = async (id: string): Promise<OpeningBalancePayload | null> => {
  console.log('[openingBalancesApi] Fetching opening balance:', id)
  try {
    const url = `/api/finance/opening-balance/${encodeURIComponent(id)}`
    const res = await apiFetch(url)
    const txt = await res.text().catch(() => '')
    return txt ? JSON.parse(txt) : null
  } catch (err) {
    console.warn('[openingBalancesApi] getOpeningBalanceById error', err)
    return null
  }
}

/**
 * saveOpeningBalance
 * Purpose: Create a new opening balance on the server. Returns saved payload or throws.
 * @param payload - OpeningBalancePayload
 */
export const saveOpeningBalance = async (payload: OpeningBalancePayload): Promise<OpeningBalancePayload> => {
  console.log('[openingBalancesApi] Saving opening balance')
  const url = `/api/finance/opening-balance`
  const res = await apiFetch(url, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const txt = await res.text().catch(() => '')
  return txt ? JSON.parse(txt) : payload
}

/**
 * updateOpeningBalance
 * Purpose: Update an existing opening balance on the server. Returns updated payload or throws.
 * @param id - opening balance id
 * @param payload - OpeningBalancePayload
 */
export const updateOpeningBalance = async (id: string, payload: OpeningBalancePayload): Promise<OpeningBalancePayload> => {
  console.log('[openingBalancesApi] Updating opening balance:', id)
  const url = `/api/finance/opening-balance/${encodeURIComponent(id)}`
  const res = await apiFetch(url, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
  const txt = await res.text().catch(() => '')
  return txt ? JSON.parse(txt) : payload
}

/**
 * deleteOpeningBalance
 * Purpose: Delete an opening balance on the server.
 * @param id - opening balance id
 */
export const deleteOpeningBalance = async (id: string): Promise<void> => {
  console.log('[openingBalancesApi] Deleting opening balance:', id)
  const url = `/api/finance/opening-balance/${encodeURIComponent(id)}`
  await apiFetch(url, { method: 'DELETE' })
}
