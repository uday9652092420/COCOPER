/**
 * File: src/services/accountTypesApi.ts
 * Purpose: API service to fetch Account Types and Sub Account Types from backend
 *
 * Provides methods to:
 * - Fetch account types (Assets, Liabilities, Equity, etc.)
 * - Fetch sub account types (Group, Sub Group, Account)
 */

import { apiFetch } from './api'
import { SYSTEM_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * AccountTypeOption - shape of an account type from API
 */
export interface AccountTypeOption {
  id: string
  name: string
  prefix: string
  start: number
  end: number
}

/**
 * SubAccountTypeOption - shape of a sub account type from API
 */
export interface SubAccountTypeOption {
  id: string
  name: string
  description?: string
}

/**
 * Fetch all account types from the backend
 * GET /account-types
 */
export const fetchAccountTypes = async () => {
  console.log('[AccountTypesApi.fetchAccountTypes] 📥 Fetching all account types')
  const data = await apiFetch(SYSTEM_ENDPOINTS.ACCOUNT_TYPES.LIST)
  // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
  const result = Array.isArray(data) ? data : (data?.data || [])
  return result
}

/**
 * Fetch all sub account types from the backend
 * GET /sub-account-types
 */
export const fetchSubAccountTypes = async () => {
  console.log('[AccountTypesApi.fetchSubAccountTypes] 📥 Fetching all sub account types')
  const data = await apiFetch(SYSTEM_ENDPOINTS.SUB_ACCOUNT_TYPES.LIST)
  // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
  const result = Array.isArray(data) ? data : (data?.data || [])
  return result
}
