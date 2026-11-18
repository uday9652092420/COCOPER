/**
 * File: src/services/orgSettingsApi.ts
 * Purpose: Page-scoped API wrapper for Organization Settings (fetch & save).
 *
 * Notes:
 * - Uses window.__API_BASE__ or '/api' as BASE_URL similar to other services.
 * - Provides getOrgSettings and saveOrgSettings used by the OrganizationSettings page.
 */

import { apiFetch } from './api'

interface ResourceRecord {
  screen_name?: string
  menu_id?: string | number
  resource_key?: string
  resource_value?: string
}

type ResourceResponse = ResourceRecord[] | { data?: ResourceRecord[] }

function getResourceRecords(response: ResourceResponse): ResourceRecord[] {
  return Array.isArray(response) ? response : response.data ?? []
}

export interface OrgSettingsPayload {
  orgId?: string
  numberOfOrganizations: number
  numberOfBusinessUnits: number
  numberOfBranches: number
  baseCurrency: string
  defaultLanguage?: string
  timeZone?: string
  timeZoneOffsetHours?: number
  dateFormat?: string
  costCenterType?: 'first_level' | 'second_level' | 'third_level'
  allowSalesBeyondCreditLimit?: boolean
  workflowEmailEnabled?: boolean
  workflowEmailBusinessUnit?: string
  workflowEmailBusinessUnitId?: string
  workflowEmailSmtpHost?: string
  workflowEmailSmtpPort?: number
  workflowEmailSmtpUser?: string
  workflowEmailSmtpPass?: string
  workflowEmailFrom?: string
  hasWorkflowEmailPassword?: boolean
}



/**
 * getOrgSettings
 * Purpose: Fetch organization settings for a specific organization or default settings.
 * If orgId is provided, fetches org-specific settings.
 * If orgId is not provided, fetches default/current settings.
 * Returns null on failure.
 * @param orgId - Organization UUID (optional). If not provided, fetches default settings.
 */
export const getOrgSettings = async (orgId?: string): Promise<OrgSettingsPayload | null> => {
  try {
    let url = `/settings/organization`
    if (orgId) {
      url += `?orgId=${encodeURIComponent(orgId)}`
    }
    
    console.log('[orgSettingsApi] Fetching org settings from:', url)
    const data = await apiFetch<OrgSettingsPayload | { data?: OrgSettingsPayload }>(url)
    
    if (data) {
      console.log('[orgSettingsApi] ✓ Org settings loaded successfully')
      return ('data' in data ? data.data : data) ?? null
    }
    return null
  } catch (err: any) {
    console.warn('[orgSettingsApi] getOrgSettings error:', err?.message || err)
    return null
  }
}

/**
 * saveOrgSettings
 * Purpose: Persist organization settings to server. Returns saved payload or throws.
 * @param payload - OrgSettingsPayload
 */
export const saveOrgSettings = async (payload: OrgSettingsPayload): Promise<OrgSettingsPayload> => {
  try {
    const url = `/settings/organization`
    console.log('[orgSettingsApi] Saving org settings to:', url)
    const data = await apiFetch<OrgSettingsPayload>(url, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    console.log('[orgSettingsApi] \u2713 Settings saved successfully')
    return data || payload
  } catch (err: any) {
    console.error('[orgSettingsApi] Error saving settings:', err?.message || err)
    throw err
  }
}

/**
 * getResourceLabel
 * Purpose: Fetch a resource label by key from the resources table.
 * @param key - resource key (screen_name) e.g., 'numberOfOrganizations'
 * @param businessUnitId - business unit ID (optional, defaults to all)
 * @returns The menu name (label) for this key, or null if not found
 */
export const getResourceLabel = async (key: string, businessUnitId?: string): Promise<string | null> => {
  try {
    let url = `/resources`
    const params = new URLSearchParams()
    
    if (businessUnitId) {
      params.append('business_unit_id', businessUnitId)
    }
    
    if (params.toString()) {
      url += '?' + params.toString()
    }
    
    console.log('[getResourceLabel] Fetching from:', url)
    const data = await apiFetch<ResourceResponse>(url)
    const resources = getResourceRecords(data)
    
    // Find resource by screen_name (key)
    const resource = resources.find((r: any) => r.screen_name === key)
    
    if (resource && resource.menu_id) {
      console.log('[getResourceLabel] ✓ Found resource:', key)
      return resource.menu_id == null ? null : String(resource.menu_id)
    }
    
    return null
  } catch (err: any) {
    console.warn('[getResourceLabel] Error:', err?.message || err)
    return null
  }
}

/**
 * getResourcesByOrgAndMenu
 * Purpose: Fetch all resources for a specific org, language, and menu_id
 * @param orgId - Organization ID (UUID)
 * @param languageCode - Language code (e.g., 'en', 'ar')
 * @param menuId - Menu ID (e.g., 200 for Organization Settings)
 * @returns Record<string, string> - Map of resource_key -> resource_value
 */
export const getResourcesByOrgAndMenu = async (
  orgId: string,
  languageCode: string,
  menuId: number
): Promise<Record<string, string>> => {
  try {
    const params = new URLSearchParams({
      org_id: orgId,
      language_code: languageCode,
      menu_id: menuId.toString()
    })
    
    const url = `/resources?${params.toString()}`
    console.log('[getResourcesByOrgAndMenu] Fetching from:', url)
    
    const data = await apiFetch<ResourceResponse>(url)
    const resources = getResourceRecords(data)
    
    // Convert array to key-value map
    const resourceMap: Record<string, string> = {}
    resources.forEach((resource: any) => {
      if (resource.resource_key && resource.resource_value) {
        resourceMap[resource.resource_key] = resource.resource_value
      }
    })
    
    console.log('[getResourcesByOrgAndMenu] ✓ Loaded', Object.keys(resourceMap).length, 'resources')
    return resourceMap
  } catch (err: any) {
    console.warn('[getResourcesByOrgAndMenu] Error:', err?.message || err)
    return {}
  }
}

/**
 * getResourcesAsArray
 * Purpose: Fetch resources as an array for ResourcesPage grid display
 * Falls back to default resources if org-specific resources not found
 * @param orgId - Organization ID (UUID)
 * @param languageCode - Language code (e.g., 'en', 'ar')
 * @param menuId - Menu ID (optional, specific screen/menu)
 * @returns Array of resource records
 */
export const getResourcesAsArray = async (
  orgId: string,
  languageCode: string,
  menuId?: number
): Promise<any[]> => {
  try {
    const params = new URLSearchParams({
      org_id: orgId,
      language_code: languageCode,
    })
    
    if (menuId !== undefined) {
      params.append('menu_id', menuId.toString())
    }
    
    const url = `/resources?${params.toString()}`
    console.log('[getResourcesAsArray] Fetching org-specific resources from:', url)
    
    const data = await apiFetch<ResourceResponse>(url)
    const resources = getResourceRecords(data)
    
    console.log('[getResourcesAsArray] ✓ Loaded', resources.length, 'org-specific resources')
    return resources
  } catch (err: any) {
    console.warn('[getResourcesAsArray] No org-specific resources found, will use defaults -', err?.message || err)
    return []
  }
}

/**
 * getDefaultResources
 * Purpose: Fetch default resources from resources_meta table (when org has no specific resources)
 * @param languageCode - Language code (e.g., 'en', 'ar')
 * @param menuId - Menu ID (optional, specific screen/menu)
 * @returns Array of default resource records
 */
export const getDefaultResources = async (
  languageCode: string,
  menuId?: number
): Promise<any[]> => {
  try {
    const params = new URLSearchParams({ language_code: languageCode })
    if (menuId !== undefined) {
      params.append('menu_id', menuId.toString())
    }
    
    const url = `/resources/default?${params.toString()}`
    console.log('[getDefaultResources] Fetching from:', url)
    
    const data = await apiFetch<ResourceResponse>(url)
    const resources = getResourceRecords(data)
    
    console.log('[getDefaultResources] ✓ Loaded', resources.length, 'default resources for language:', languageCode)
    
    return resources
  } catch (err: any) {
    console.warn('[getDefaultResources] Error:', err?.message || err)
    return []
  }
}

function resourcesRowsToMap(rows: any[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const r of rows) {
    if (r?.resource_key != null) {
      map[String(r.resource_key)] = String(r.resource_value ?? '')
    }
  }
  return map
}

/**
 * Load resource_key → resource_value for one screen (menu_id).
 * Uses org-specific `resources` first, then `resources_meta` defaults, then English meta fallback.
 */
export async function getResourcesMapForScreen(
  orgId: string | undefined | null,
  languageCode: string,
  menuId: number
): Promise<Record<string, string>> {
  const lang = languageCode || 'en'
  let rows: any[] = []
  if (orgId) {
    rows = await getResourcesAsArray(String(orgId), lang, menuId)
  }
  if (!rows.length) {
    rows = await getDefaultResources(lang, menuId)
  }
  if (!rows.length && lang !== 'en') {
    rows = await getDefaultResources('en', menuId)
  }
  return resourcesRowsToMap(rows)
}