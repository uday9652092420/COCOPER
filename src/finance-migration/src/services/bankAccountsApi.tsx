/**
 * File: src/services/bankAccountsApi.ts
 * Purpose: Page-scoped API wrapper for Bank & Cash Accounts (BankAccount) master data.
 *
 * Notes:
 * - Uses apiFetch for centralized API requests
 * - Mirrors conventions used by other page-scoped services in the project.
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * BankAccountPayload - shape persisted to server for bank / cash / card accounts.
 */
export interface BankAccountPayload {
  /** Optional id (server-generated for create) */
  id?: string
  /** Friendly name for the account */
  name: string
  /** Account number or masked representation */
  accountNumber?: string | null
  /** Bank name or 'N/A' for cash */
  bankName?: string | null
  /** Type of account */
  type?: 'Bank' | 'Cash' | 'Credit Card'
  /** Currency code, currently INR for Finance accounts. */
  currency?: string | null
  /** Current balance (optional on create) */
  balance?: number
  /** Active/Inactive status */
  status?: 'Active' | 'Inactive'
  /** Creation timestamp (optional for responses) */
  createdAt?: string
  [key: string]: any
}

function responseRows<T>(response: unknown): T[] {
  const data = response && typeof response === 'object' && 'data' in response
    ? (response as { data: unknown }).data
    : response
  if (!Array.isArray(data)) {
    throw new Error('The Finance API returned an invalid bank accounts response.')
  }
  return data as T[]
}

/**
 * getBankAccounts
 * Purpose: Fetch bank & cash accounts scoped by the authenticated organization header.
 */
export const getBankAccounts = async (orgId?: string): Promise<BankAccountPayload[]> => {
  console.log('[getBankAccounts] Fetching bank accounts', { orgId })
  const query = orgId
    ? `?organizationId=${encodeURIComponent(orgId)}`
    : ''
  const response = await apiFetch(`${FINANCE_ENDPOINTS.BANK_ACCOUNTS.LIST}${query}`)
  return responseRows<BankAccountPayload>(response)
}

/**
 * getBankAccountById
 * Purpose: Fetch a single bank account by id. Returns null on failure.
 * @param id - bank account id
 */
export const getBankAccountById = async (id: string): Promise<BankAccountPayload | null> => {
  console.log('[getBankAccountById] Fetching bank account:', id)
  const response = await apiFetch(FINANCE_ENDPOINTS.BANK_ACCOUNTS.GET(id))
  return response?.data || null
}

/**
 * saveBankAccount
 * Purpose: Create a new bank account on the server. Returns saved payload or throws.
 * @param payload - BankAccountPayload
 */
export const saveBankAccount = (payload: BankAccountPayload) => {
  console.log('[bankAccountsApi.saveBankAccount] Creating new bank account:', payload)
  return apiFetch(FINANCE_ENDPOINTS.BANK_ACCOUNTS.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * updateBankAccount
 * Purpose: Update an existing bank account on the server. Returns updated payload or throws.
 * @param id - bank account id
 * @param payload - BankAccountPayload
 */
export const updateBankAccount = (id: string, payload: BankAccountPayload) => {
  console.log('[bankAccountsApi.updateBankAccount] Updating bank account:', id, payload)
  return apiFetch(FINANCE_ENDPOINTS.BANK_ACCOUNTS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/**
 * deleteBankAccount
 * Purpose: Delete a bank account on the server.
 * @param id - bank account id
 */
export const deleteBankAccount = (id: string) => {
  console.log('[bankAccountsApi.deleteBankAccount] Deleting bank account:', id)
  return apiFetch(FINANCE_ENDPOINTS.BANK_ACCOUNTS.DELETE(id), {
    method: 'DELETE',
  })
}
