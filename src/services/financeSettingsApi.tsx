/**
 * File: src/services/financeSettingsApi.ts
 * Purpose: Page-scoped API wrapper for Finance Settings (fetch & save).
 *
 * Notes:
 * - Uses centralized apiFetch() wrapper for API calls.
 * - Uses FINANCE_ENDPOINTS from apiEndpoints.ts for URLs.
 * - Provides getFinanceSettings and saveFinanceSettings used by the FinanceSettings page.
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface FinanceSettingsPayload {
  /** Fiscal years and their periods */
  fiscalYears?: any[]
  /** Reserved for future settings (tax rules, fiscal period defaults, etc.) */
  [key: string]: any
}

type FinanceSettingsResponse =
  | FinanceSettingsPayload
  | { data?: FinanceSettingsPayload }

function getSettingsPayload(response: FinanceSettingsResponse): FinanceSettingsPayload | undefined {
  if ('fiscalYears' in response) return response
  return response.data
}

/**
 * getOrgId
 * Purpose: Get organization ID from localStorage or return undefined
 */
function getOrgId(): string | undefined {
  if (typeof window !== 'undefined') {
    return window.localStorage.getItem('current_org_id') || undefined
  }
  return undefined
}

/**
 * getFinanceSettings
 * Purpose: Fetch finance settings (including fiscal years) from the server. Returns null on failure.
 * @param orgId - Optional organization ID. If not provided, tries to get from localStorage.
 */
export const getFinanceSettings = async (orgId?: string): Promise<FinanceSettingsPayload | null> => {
  try {
    const finalOrgId = orgId || getOrgId()
    if (!finalOrgId) {
      console.warn('[financeSettingsApi] getFinanceSettings: No organization ID found')
      return null
    }
    const url = `${FINANCE_ENDPOINTS.SETTINGS.GET}?orgId=${finalOrgId}`
    console.log('[financeSettingsApi] Fetching finance settings for org:', finalOrgId)
    
    const data = await apiFetch<FinanceSettingsResponse>(url)
    
    console.log('[financeSettingsApi] Full API response:', data)
    
    // apiFetch returns already-parsed JSON
    const settings = getSettingsPayload(data)
    if (settings?.fiscalYears) {
      console.log('[financeSettingsApi] Extracted', settings.fiscalYears.length, 'fiscal years')
      return { fiscalYears: settings.fiscalYears }
    }
    
    console.warn('[financeSettingsApi] No fiscal years in response:', data)
    return null
  } catch (err) {
    console.error('[financeSettingsApi] getFinanceSettings error:', err)
    return null
  }
}

/**
 * saveFinanceSettings
 * Purpose: Persist finance settings to server. Returns saved payload or throws.
 * @param payload - FinanceSettingsPayload
 */
export const saveFinanceSettings = async (payload: FinanceSettingsPayload): Promise<FinanceSettingsPayload> => {
  const orgId = getOrgId()
  if (!orgId) {
    throw new Error('No organization ID found. Cannot save finance settings.')
  }
  
  const url = `${FINANCE_ENDPOINTS.SETTINGS.SAVE}?orgId=${orgId}`
  const payloadWithOrg = { ...payload, orgId }
  
  console.log('[financeSettingsApi] Saving finance settings')
  
  const data = await apiFetch<FinanceSettingsResponse>(url, {
    method: 'POST',
    body: JSON.stringify(payloadWithOrg),
  })
  
  console.log('[financeSettingsApi] Save response:', data)

  // apiFetch returns already-parsed JSON
  const settings = getSettingsPayload(data)
  if (settings?.fiscalYears) {
    return { fiscalYears: settings.fiscalYears }
  }

  return payload
}

/**
 * checkDateOverlap
 * Purpose: Check if a date range overlaps with existing fiscal periods for a business unit
 * @param businessUnitId - Business Unit ID (can be null for all BUs)
 * @param startDate - Start date (YYYY-MM-DD)
 * @param endDate - End date (YYYY-MM-DD)
 * @returns { overlaps: boolean, message: string }
 */
export const checkDateOverlap = async (
  businessUnitId: string | null,
  startDate: string,
  endDate: string
): Promise<{ overlaps: boolean; message: string } | null> => {
  const orgId = getOrgId()
  if (!orgId) {
    console.warn('[financeSettingsApi] checkDateOverlap: No organization ID found')
    return null
  }

  console.log('[financeSettingsApi] Checking date overlap for:', {
    businessUnitId,
    startDate,
    endDate,
  })

  try {
    const data = await apiFetch<{ data?: { overlaps: boolean; message: string } }>(
      FINANCE_ENDPOINTS.CHECK_DATE_OVERLAP,
      {
      method: 'POST',
      body: JSON.stringify({
        orgId,
        businessUnitId,
        startDate,
        endDate,
      }),
      },
    )

    console.log('[financeSettingsApi] checkDateOverlap response:', data)

    if (data?.data) {
      return data.data
    }

    console.warn('[financeSettingsApi] checkDateOverlap: No data in response:', data)
    return null
  } catch (err) {
    console.error('[financeSettingsApi] checkDateOverlap error:', err)
    return null
  }
}
