/**
 * File: src/lib/organizationContext.ts
 * Purpose: Helper utilities for managing organization context throughout the app
 * 
 * Features:
 * - Get organization ID from multiple sources (URL params, localStorage, window)
 * - Set/clear organization context
 * - Check if organization is available
 * - Initialize organization on app startup
 */

/**
 * Set organization ID and optionally organization name
 * Persists to localStorage for session persistence
 */
export function setOrganizationId(orgId: string, orgName?: string): void {
  if (typeof window === 'undefined') return
  
  localStorage.setItem('currentOrgId', orgId)
  if (orgName) {
    localStorage.setItem('currentOrgName', orgName)
  }
  
  console.log('[OrgContext] Organization ID set:', orgId)
}

/**
 * Get organization ID from multiple sources with priority:
 * 1. URL query parameter (?orgId=xxx) - Highest priority
 * 2. localStorage (currentOrgId) - Middle priority
 * 3. window.currentOrgId - Lowest priority
 * 4. Default fallback
 * 
 * Returns the organization ID or empty string
 */
export function getOrganizationId(): string {
  const DEFAULT_ORG_ID = '550e8400-e29b-41d4-a716-446655440000'
  
  if (typeof window === 'undefined') return DEFAULT_ORG_ID
  
  // Helper function to validate UUID format
  const isValidUUID = (id: string): boolean => {
    const uuidRegex = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i
    return uuidRegex.test(id)
  }

  // Check URL parameters first (highest priority)
  const urlParams = new URLSearchParams(window.location.search)
  const urlOrgId = urlParams.get('orgId')
  if (urlOrgId && isValidUUID(urlOrgId)) {
    console.log('[OrgContext] Organization ID from URL:', urlOrgId)
    return urlOrgId
  }
  
  // Check localStorage second (middle priority)
  const storedOrgId = localStorage.getItem('currentOrgId')
  if (storedOrgId && isValidUUID(storedOrgId)) {
    console.log('[OrgContext] Organization ID from localStorage:', storedOrgId)
    return storedOrgId
  }
  
  // Check window object third (lower priority)
  const windowOrgId = (window as any).currentOrgId
  if (windowOrgId && isValidUUID(windowOrgId)) {
    console.log('[OrgContext] Organization ID from window:', windowOrgId)
    return windowOrgId
  }
  
  // Use default as fallback
  console.log('[OrgContext] No valid organization ID found, using default:', DEFAULT_ORG_ID)
  localStorage.setItem('currentOrgId', DEFAULT_ORG_ID)
  localStorage.setItem('currentOrgName', 'Default Organization')
  return DEFAULT_ORG_ID
}

/**
 * Get organization name from localStorage
 * Returns empty string if not found
 */
export function getOrganizationName(): string {
  if (typeof window === 'undefined') return ''
  return localStorage.getItem('currentOrgName') || ''
}

/**
 * Check if an organization context is available
 */
export function hasOrganization(): boolean {
  return getOrganizationId() !== ''
}

/**
 * Clear organization context (e.g., on logout)
 */
export function clearOrganizationId(): void {
  if (typeof window === 'undefined') return
  
  localStorage.removeItem('currentOrgId')
  localStorage.removeItem('currentOrgName')
  
  console.log('[OrgContext] Organization context cleared')
}

/**
 * Initialize organization context on app startup
 * Checks all sources and logs the result
 * Returns the organization ID if found, empty string otherwise
 */
export function initializeOrganization(): string {
  const orgId = getOrganizationId()
  
  if (orgId) {
    console.log('[OrgContext] Organization initialized:', orgId)
  } else {
    console.warn('[OrgContext] No organization context available on startup')
  }
  
  return orgId
}

/**
 * Auto-load first organization from API and set it
 * Useful when no organization ID is available
 */
import { apiFetch } from '@/services/api'
import { MASTERS_ENDPOINTS } from '@/constants/apiEndpoints'

export async function autoLoadOrganization(): Promise<string> {
  try {
    const response = await apiFetch(MASTERS_ENDPOINTS.ORGANIZATIONS.LIST)
    
    if (!response.ok) {
      console.error('[OrgContext] Failed to fetch organizations:', response.status)
      return ''
    }
    
    const data = await response.json()
    const orgs = Array.isArray(data.data) ? data.data : Array.isArray(data) ? data : []
    
    if (orgs.length > 0) {
      const firstOrg = orgs[0]
      const orgId = firstOrg.id || firstOrg.org_id
      
      if (orgId) {
        setOrganizationId(orgId, firstOrg.name || 'Organization')
        console.log('[OrgContext] Auto-loaded organization:', orgId)
        return orgId
      }
    }
    
    console.warn('[OrgContext] No organizations found in database')
    return ''
  } catch (err: any) {
    console.error('[OrgContext] Error auto-loading organization:', err?.message ?? err)
    return ''
  }
}
