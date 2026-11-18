/**
 * File: src/services/localizationApi.ts
 * Purpose: Page-scoped API wrapper for Localization settings (fetch & save).
 *
 * Notes:
 * - Uses centralized getApiBaseUrl() utility for API base URL resolution.
 * - Provides getLocalization and saveLocalization used by the Localization page.
 */

import { apiFetch } from './api'
import { LOCALIZATION_ENDPOINTS, MASTERS_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * LocalizationPayload - shape persisted to server
 */
export interface LocalizationPayload {
  defaultLanguage: string
  rtl: boolean
  dateFormat: string
  timeFormat: '12' | '24'
  firstDayOfWeek: 'mon' | 'sun'
  decimalSeparator: '.' | ','
  thousandSeparator: ',' | ' ' | '.'
  currencyPosition: 'before' | 'after'
  currencySymbol: string
  decimalPlaces: 2 | 3 | 4

  // totalDecimalPlaces: 2 | 3 | 4
}

/**
 * LanguageOption - shape of language from master data
 */
export interface LanguageOption {
  code: string
  name: string
  native_name?: string
  direction?: string
}

/**
 * buildHeaders
 * Purpose: Build JSON headers and include auth token when available.
 */
function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (typeof window !== 'undefined') {
    const token = window.localStorage.getItem('erp_token')
    if (token) headers.Authorization = `Bearer ${token}`
  }
  return headers
}

/**
 * getLocalization
 * Purpose: Fetch localization settings from the server. Returns null on failure.
 */
export const getLocalization = () => {
  console.log('[getLocalization] Fetching localization settings')
  return apiFetch(LOCALIZATION_ENDPOINTS.LIST)
}

/**
 * saveLocalization
 * Purpose: Persist localization settings to server. Returns saved payload or throws.
 * @param payload - LocalizationPayload
 */
export const saveLocalization = (payload: LocalizationPayload) => {
  console.log('[saveLocalization] Saving localization settings')
  return apiFetch(LOCALIZATION_ENDPOINTS.CREATE, { method: 'POST', body: JSON.stringify(payload) })
}

/**
 * getLanguages
 * Purpose: Fetch list of languages from master data via stored procedure.
 * Returns null on failure.
 */
export const getLanguages = () => {
  console.log('[getLanguages] Fetching languages')
  return apiFetch(MASTERS_ENDPOINTS.LANGUAGES.LIST)
}

/**
 * updateResource
 * Purpose: Update a localization resource (string) for a specific organization, menu, and language.
 * Returns the updated resource data or throws on failure.
 * @param resourceId - The resource ID to update
 * @param payload - Object with resource_key, resource_value, org_id, menu_id, language_code
 */
export const updateResource = (resourceId: string, payload: {
  resource_key: string
  resource_value: string
  org_id: string
  menu_id: number
  language_code: string
}) => {
  console.log('[updateResource] Updating resource:', resourceId)
  return apiFetch(LOCALIZATION_ENDPOINTS.RESOURCES.UPDATE(resourceId), {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}