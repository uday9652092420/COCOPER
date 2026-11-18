/**
 * File: src/hooks/useUserPermissions.ts
 * Purpose: Custom hook to fetch user-specific CRUD permissions using stored procedures
 * 
 * Key Features:
 * - Automatically gets userId and orgId from AuthContext
 * - Fetches permissions from backend (which uses stored procedures)
 * - Returns individual CRUD permissions (read, create, edit/update, delete)
 * - Caching to avoid duplicate requests
 * - User-specific: Works only for logged-in user, not affecting others
 * 
 * Usage Example:
 * const { canCreate, canEdit, canDelete, canRead, isLoading } = useUserPermissions('Roles')
 * 
 * This hook queries the permission system which uses stored procedures for all checks
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { apiConfig } from '../config/api.config'
import { getAuthHeaders } from '@/services/api'

export interface PermissionState {
  canRead: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canPost?: boolean
  canExport?: boolean
  canImport?: boolean
  canPrint?: boolean
}

export interface UseUserPermissionsReturn extends PermissionState {
  isLoading: boolean
  error: string | null
  lastChecked: number | null
  refetch: () => Promise<void>
  hasAnyPermission: boolean
}

/**
 * useUserPermissions Hook
 * @param menuName - Name of the menu/module to check permissions for (e.g., 'Roles', 'Users')
 * @returns Permission flags and refetch function
 * 
 * Example:
 * const { canCreate, canEdit, canDelete, refetch } = useUserPermissions('Roles')
 * Shows Create button only if user has create permission for this menu
 * {canCreate && <button onClick={handleCreate}>Create</button>}
 */
export function useUserPermissions(menuName: string | null): UseUserPermissionsReturn {
  const { user, organization } = useAuth()
  
  const [canRead, setCanRead] = useState(false)
  const [canCreate, setCanCreate] = useState(false)
  const [canEdit, setCanEdit] = useState(false)
  const [canDelete, setCanDelete] = useState(false)
  const [canPost, setCanPost] = useState(false)
  const [canExport, setCanExport] = useState(false)
  const [canImport, setCanImport] = useState(false)
  const [canPrint, setCanPrint] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastChecked, setLastChecked] = useState<number | null>(null)

  const abortControllerRef = useRef<AbortController | null>(null)
  const cacheRef = useRef<Map<string, any>>(new Map())

  /**
   * Check if user is admin - admin users bypass all permission checks
   */
  const isAdmin = useCallback((): boolean => {
    if (!user) return false
    const roleStr = String(user.role_name || user.role || '').toLowerCase()
    return roleStr === 'owner' || roleStr === 'admin' || roleStr === 'administrator'
  }, [user?.role, user?.role_name])

  /**
   * Build cache key to avoid duplicate requests for same user/org/menu
   */
  const getCacheKey = useCallback((): string | null => {
    if (!user?.id || !organization?.id || !menuName) {
      return null
    }
    return `${user.id}:${organization.id}:${menuName}`
  }, [user?.id, organization?.id, menuName])

  /**
   * Fetch permissions from backend using stored procedures
   * Backend endpoint: GET /api/permissions/check
   * ADMIN BYPASS: Admin users get all permissions by default
   */
  const fetchPermissions = useCallback(async () => {
    try {
      // Admin users automatically get all permissions - no need to check
      if (isAdmin()) {
        console.log('[useUserPermissions] 👑 Admin user detected - granting all permissions')
        setCanRead(true)
        setCanCreate(true)
        setCanEdit(true)
        setCanDelete(true)
        setCanPost(true)
        setCanExport(true)
        setCanImport(true)
        setCanPrint(true)
        setLastChecked(Date.now())
        setError(null)
        return
      }

      // Validate required context - if missing, user is not logged in or menu not specified
      if (!user?.id || !organization?.id || !menuName) {
        console.log('[useUserPermissions] ⚠️ Missing context', {
          userId: user?.id,
          orgId: organization?.id,
          menuName,
        })
        // Reset all permissions if context missing
        setCanRead(false)
        setCanCreate(false)
        setCanEdit(false)
        setCanDelete(false)
        setCanPost(false)
        setCanExport(false)
        setCanImport(false)
        setCanPrint(false)
        setError(null)
        return
      }

      // Check cache first to avoid redundant API calls
      const cacheKey = getCacheKey()
      if (cacheKey && cacheRef.current.has(cacheKey)) {
        const cached = cacheRef.current.get(cacheKey)
        console.log('[useUserPermissions] 📦 Using cached permissions for', menuName)
        setCanRead(cached.canRead)
        setCanCreate(cached.canCreate)
        setCanEdit(cached.canEdit)
        setCanDelete(cached.canDelete)
        setCanPost(cached.canPost)
        setCanExport(cached.canExport)
        setCanImport(cached.canImport)
        setCanPrint(cached.canPrint)
        setLastChecked(Date.now())
        return
      }

      // Cancel any previous request to prevent race conditions
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }

      abortControllerRef.current = new AbortController()
      setIsLoading(true)
      setError(null)

      console.log('[useUserPermissions] 🔍 Fetching permissions from backend', {
        userId: user.id,
        orgId: organization.id,
        menuName,
      })

      // Call backend endpoint - checks user_permissions first, then falls back to role_permissions
      // This mirrors the sidebar behavior: user-specific permissions override role-based
      const baseUrl = apiConfig.getBaseUrl()
      const url = new URL(`${baseUrl}/api/permissions/check`)
      url.searchParams.append('userId', String(user.id))
      url.searchParams.append('roleId', String(user.role))  // Added for fallback
      url.searchParams.append('roleName', String(user.role_name || ''))  // Added for admin bypass
      url.searchParams.append('orgId', String(organization.id))
      url.searchParams.append('menuName', menuName)

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
        signal: abortControllerRef.current.signal,
      })

      console.log('[useUserPermissions] Fetch response status:', response.status)

      if (!response.ok) {
        if (response.status === 404) {
          console.log('[useUserPermissions] ℹ️ API returned 404 - No permissions found for', menuName)
          setCanRead(false)
          setCanCreate(false)
          setCanEdit(false)
          setCanDelete(false)
          setCanPost(false)
          setCanExport(false)
          setCanImport(false)
          setCanPrint(false)
          return
        }
        throw new Error(`API returned ${response.status}: ${response.statusText}`)
      }

      const data = await response.json()
      console.log('[useUserPermissions] 📥 Raw API response from /api/permissions/check:', {
        success: data?.success,
        source: data?.data?.source,
        response_keys: Object.keys(data?.data || {})
      })
      console.log('[useUserPermissions] 📥 Full permissions object:', data?.data)
      
      const permissions = data?.data || data

      // Strict boolean conversion helper - converts any value to explicit boolean
      const toStrictBoolean = (val: any): boolean => {
        if (val === null || val === undefined) return false
        if (typeof val === 'boolean') return val
        if (typeof val === 'string') {
          const lower = val.toLowerCase().trim()
          // Only true if explicitly "true", "1", "yes"
          return lower === 'true' || lower === '1' || lower === 'yes'
        }
        if (typeof val === 'number') {
          return val === 1 || val === true as any
        }
        return false
      }

      // Map various possible field names from backend with strict boolean conversion
      const canReadVal = toStrictBoolean(permissions?.hasRead ?? permissions?.read)
      const canCreateVal = toStrictBoolean(permissions?.hasCreate ?? permissions?.create)
      const canEditVal = toStrictBoolean(permissions?.hasUpdate ?? permissions?.update)
      const canDeleteVal = toStrictBoolean(permissions?.hasDelete ?? permissions?.delete)
      const canPostVal = toStrictBoolean(permissions?.hasPost ?? permissions?.post)
      const canExportVal = toStrictBoolean(permissions?.hasExport ?? permissions?.export)
      const canImportVal = toStrictBoolean(permissions?.hasImport ?? permissions?.import)
      const canPrintVal = toStrictBoolean(permissions?.hasPrint ?? permissions?.print)

      console.log('[useUserPermissions] 🔄 Mapped permission values:', {
        canRead: canReadVal,
        canCreate: canCreateVal,
        canEdit: canEditVal,
        canDelete: canDeleteVal,
        SOURCE: permissions?.source || 'unknown'
      })

      // Update state based on backend response
      // Backend returns: hasRead, hasCreate, hasUpdate, hasDelete, hasPost, hasExport, hasImport, hasPrint
      setCanRead(canReadVal)
      setCanCreate(canCreateVal)
      setCanEdit(canEditVal)
      setCanDelete(canDeleteVal)
      setCanPost(canPostVal)
      setCanExport(canExportVal)
      setCanImport(canImportVal)
      setCanPrint(canPrintVal)
      setLastChecked(Date.now())

      // Cache the result
      if (cacheKey) {
        cacheRef.current.set(cacheKey, {
          canRead: canReadVal,
          canCreate: canCreateVal,
          canEdit: canEditVal,
          canDelete: canDeleteVal,
          canPost: canPostVal,
          canExport: canExportVal,
          canImport: canImportVal,
          canPrint: canPrintVal,
        })
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        console.log('[useUserPermissions] ⏸️ Request cancelled')
        return
      }

      console.error('[useUserPermissions] ❌ Error:', err?.message)
      setError(err?.message || 'Failed to fetch permissions')
      
      // Default to no access on error (security-first approach)
      setCanRead(false)
      setCanCreate(false)
      setCanEdit(false)
      setCanDelete(false)
      setCanPost(false)
      setCanExport(false)
      setCanImport(false)
      setCanPrint(false)
    } finally {
      setIsLoading(false)
    }
  }, [user?.id, user?.role, user?.role_name, organization?.id, menuName, getCacheKey, isAdmin])

  /**
   * Fetch permissions when user, org, or menu changes
   */
  useEffect(() => {
    fetchPermissions()

    return () => {
      // Cleanup: abort any ongoing request
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [fetchPermissions])

  /**
   * Manual refetch function - clears cache and re-fetches from backend
   * Use this after creating/updating/deleting items
   */
  const refetch = useCallback(async () => {
    const cacheKey = getCacheKey()
    if (cacheKey) {
      cacheRef.current.delete(cacheKey)
    }
    await fetchPermissions()
  }, [fetchPermissions, getCacheKey])

  return {
    canRead,
    canCreate,
    canEdit,
    canDelete,
    canPost,
    canExport,
    canImport,
    canPrint,
    isLoading,
    error,
    lastChecked,
    refetch,
    hasAnyPermission: canRead || canCreate || canEdit || canDelete,
  }
}
