/**
 * File: src/services/currencyCrudApi.ts
 * Purpose: Frontend API client for Currencies CRUD operations using stored procedures
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * CurrencyPayload - shape persisted to server for currencies
 */
export interface CurrencyPayload {
  id?: string
  code: string
  name: string
  symbol: string
  decimal_places?: number
  isactive: boolean
  createdAt?: string
}



/**
 * mapCurrency - Convert database response (is_active) to TypeScript interface (isactive)
 */
function mapCurrency(raw: any): CurrencyPayload {
  return {
    id: String(raw.id ?? ''),
    code: raw.code,
    name: raw.name,
    symbol: raw.symbol,
    decimal_places: raw.decimalPlaces ?? raw.decimal_places,
    isactive: raw.isActive ?? raw.is_active ?? raw.isactive ?? false,
    createdAt: raw.created_at || raw.createdAt
  }
}

/**
 * mapPayload - Convert TypeScript interface (isactive) to database format (is_active)
 */
function mapPayload(payload: CurrencyPayload): any {
  return {
    code: payload.code,
    name: payload.name,
    symbol: payload.symbol,
    decimal_places: payload.decimal_places,
    is_active: payload.isactive,
    createdAt: payload.createdAt
  }
}

/**
 * getCurrencies
 * Purpose: Fetch list of currencies from the server. Returns null on failure.
 * Uses the organization-scoped Finance currencies endpoint.
 */
export const getCurrencies = async (): Promise<CurrencyPayload[]> => {
  console.log('[currencyCrudApi] Fetching currencies')
  const response = await apiFetch(FINANCE_ENDPOINTS.CURRENCIES.LIST)
  const rows = response?.data || response || []
  return Array.isArray(rows) ? rows.map(mapCurrency) : []
}

/**
 * getCurrencyById
 * Purpose: Fetch a single currency by id. Returns null on failure.
 * @param id - currency id
 */
export const getCurrencyById = (id: string) => {
  console.log('[currencyCrudApi] Fetching currency:', id)
  return apiFetch(FINANCE_ENDPOINTS.CURRENCIES.GET(id))
}

/**
 * getNextCurrencyCode
 * Purpose: Get the next auto-generated currency code (CU001, CU002, etc.)
 * Returns null on failure.
 */
export const getNextCurrencyCode = () => {
  console.log('[currencyCrudApi] Fetching next currency code')
  return apiFetch(FINANCE_ENDPOINTS.CURRENCIES.NEXT_CODE)
}

/**
 * saveCurrency
 * Purpose: Create a new currency on the server using stored procedure. Returns saved payload or throws.
 * @param payload - CurrencyPayload
 */
export const saveCurrency = (payload: CurrencyPayload) => {
  console.log('[currencyCrudApi] Saving currency')
  return apiFetch(FINANCE_ENDPOINTS.CURRENCIES.CREATE, {
    method: 'POST',
    body: JSON.stringify(mapPayload(payload)),
  })
}

/**
 * updateCurrency
 * Purpose: Update an existing currency on the server using stored procedure. Returns updated payload or throws.
 * @param code - currency code (3 characters)
 * @param payload - CurrencyPayload (partial)
 */
export const updateCurrency = (code: string, payload: Partial<CurrencyPayload>) => {
  console.log('[currencyCrudApi] Updating currency:', code)
  return apiFetch(FINANCE_ENDPOINTS.CURRENCIES.UPDATE(code), {
    method: 'PUT',
    body: JSON.stringify({
      name: payload.name,
      symbol: payload.symbol,
      decimal_places: payload.decimal_places,
      is_active: payload.isactive,
    }),
  })
}

/**
 * deleteCurrency
 * Purpose: Delete a currency on the server using stored procedure.
 * @param code - currency code (3 characters)
 */
export const deleteCurrency = (code: string) => {
  console.log('[currencyCrudApi] Deleting currency:', code)
  return apiFetch(FINANCE_ENDPOINTS.CURRENCIES.DELETE(code), {
    method: 'DELETE',
  })
}
