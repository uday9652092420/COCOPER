/**
 * File: src/services/currenciesApi.ts
 * Purpose: API wrapper for Finance currency lookups and other master data.
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS, MASTERS_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * Currency - shape of a currency master record
 */
export interface Currency {
  id?: string
  code: string
  name: string
  symbol: string
  decimalPlaces?: number
}

/**
 * Language - shape of a language master record
 */
export interface Language {
  code: string
  name: string
  native_name?: string
  direction?: string
}

/**
 * Timezone - shape of a timezone master record
 */
export interface Timezone {
  id: number
  name: string
  offset_hours: number
}


/**
 * getCurrencies
 * Purpose: Fetch organization-scoped Finance currencies. Rejects invalid responses.
 */
export const getCurrencies = () => {
  console.log('[currenciesApi] Fetching currencies')
  return apiFetch<{ success?: boolean; data?: Currency[] }>(FINANCE_ENDPOINTS.CURRENCIES.LIST)
    .then((response) => {
      if (!response?.success || !Array.isArray(response.data)) {
        throw new Error('The Finance API returned an invalid currencies response.')
      }
      return response.data
    })
}

/**
 * getLanguages
 * Purpose: Fetch list of languages from the server. Returns empty array on failure.
 */
export const getLanguages = () => {
  console.log('[currenciesApi] Fetching languages')
  return apiFetch(MASTERS_ENDPOINTS.LANGUAGES.LIST)
}

/**
 * getTimezones
 * Purpose: Fetch list of timezones from the server. Returns empty array on failure.
 */
export const getTimezones = () => {
  console.log('[currenciesApi] Fetching timezones')
  return apiFetch(MASTERS_ENDPOINTS.TIMEZONES.LIST)
}
