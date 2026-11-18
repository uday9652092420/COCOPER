/**
 * File: src/hooks/useAccountTypes.ts
 * Purpose: Custom React hook to fetch and cache account types and sub-account types
 */

import { useState, useEffect } from 'react'
import { fetchAccountTypes, fetchSubAccountTypes } from '../services/accountTypesApi'
import type { AccountTypeOption, SubAccountTypeOption } from '../services/accountTypesApi'

export interface UseAccountTypesResult {
  accountTypes: AccountTypeOption[]
  subAccountTypes: SubAccountTypeOption[]
  loading: boolean
  error: string | null
}

/**
 * useAccountTypes - Hook to fetch account types and sub-account types
 * Uses caching to avoid redundant API calls
 */
export function useAccountTypes(): UseAccountTypesResult {
  const [accountTypes, setAccountTypes] = useState<AccountTypeOption[]>([])
  const [subAccountTypes, setSubAccountTypes] = useState<SubAccountTypeOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    console.log('[useAccountTypes] Hook mounted, starting to fetch data...')
    let isMounted = true

    const loadTypes = async () => {
      try {
        console.log('[useAccountTypes] loadTypes called, setting loading=true')
        setLoading(true)
        setError(null)

        // Fetch both in parallel
        console.log('[useAccountTypes] Calling fetchAccountTypes and fetchSubAccountTypes...')
        const [types, subTypes] = await Promise.all([
          fetchAccountTypes(),
          fetchSubAccountTypes()
        ])

        console.log('[useAccountTypes] Got results - types:', types, 'subTypes:', subTypes)

        if (isMounted) {
          setAccountTypes(types)
          setSubAccountTypes(subTypes)
          console.log('[useAccountTypes] State updated successfully')
        }
      } catch (err) {
        console.error('[useAccountTypes] Error in loadTypes:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load account types')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
          console.log('[useAccountTypes] Loading complete')
        }
      }
    }

    loadTypes()

    return () => {
      isMounted = false
    }
  }, [])

  return {
    accountTypes,
    subAccountTypes,
    loading,
    error
  }
}
