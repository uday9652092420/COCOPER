/**
 * File: src/services/chartOfAccountsApi.ts
 * Purpose: Page-scoped API wrapper for Chart of Accounts (COA) - provides typed CRUD helpers and small utilities.
 *
 * Conventions:
 * - Uses centralized apiFetch() from api.ts for all API calls.
 * - Reads accounts from the authenticated organization's Finance account API.
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'
import { useAuthStore } from '@/store/authStore'
import { ACCOUNT_RANGES } from '../stores/chartOfAccountsStore'

interface FinanceAccount {
  id: string
  code: string
  name: string
  accountType: string
  subType: string
  parentId: string | null
  description?: string
  isActive: boolean
  isClonedFromTemplate?: boolean
}

function assertFinanceOrganization(organizationId?: string): void {
  const { user, selectedOrganizationId } = useAuthStore.getState()
  const activeOrganizationId = selectedOrganizationId ?? user?.organizationId
  if (!activeOrganizationId) {
    throw new Error('An authenticated COCOPER organization is required for Finance.')
  }
  if (organizationId && organizationId !== activeOrganizationId) {
    throw new Error('Finance organization context does not match the authenticated organization.')
  }
}

async function getFinanceAccounts(organizationId?: string): Promise<FinanceAccount[]> {
  assertFinanceOrganization(organizationId)
  const response = await apiFetch<{ success?: boolean; data?: FinanceAccount[] }>(
    FINANCE_ENDPOINTS.ACCOUNTS.LIST,
  )
  if (!response?.success || !Array.isArray(response.data)) {
    throw new Error('The Finance API returned an invalid accounts response.')
  }
  return response.data
}

/**
 * ChartOfAccountPayload - shape persisted to server for a chart of account record.
 */
export interface ChartOfAccountPayload {
  /** Optional id (server-generated for create) */
  id?: string
  /** Organization id this account belongs to */
  orgId?: string | null
  /** Account code (unique within org) */
  code: string
  /** English name */
  nameEn: string
  /** Account type eg. Asset | Liability | Equity | Revenue | Expense */
  accountType?: string | null
  /** Parent account id for hierarchy */
  parentId?: string | null
  /** If true, account is a group (cannot post) */
  isGroup?: boolean
  /** Active flag */
  isActive?: boolean
  /** Optional currency code */
  currencyCode?: string | null
  /** Creation timestamp (optional for responses) */
  createdAt?: string
  [key: string]: any
}

/**
 * AccountTreeNode - hierarchical representation returned by tree endpoints
 */
export interface AccountTreeNode extends ChartOfAccountPayload {
  /** Child nodes in tree */
  children?: AccountTreeNode[]
}

function toChartOfAccountPayload(account: FinanceAccount): ChartOfAccountPayload {
  return {
    id: account.id,
    code: account.code,
    name: account.name,
    nameEn: account.name,
    accountType: account.accountType,
    subType: account.subType,
    parentId: account.parentId,
    description: account.description,
    isActive: account.isActive,
    isClonedFromTemplate: account.isClonedFromTemplate,
    isGroup: account.subType === 'Group' || account.subType === 'Sub Group',
  }
}

export const updateFinanceChartAccount = (
  id: string,
  organizationId: string,
  payload: {
    code: string
    name: string
    accountType: string
    subType: string
    parentId: string | null
    description: string
    isActive: boolean
  },
) => {
  assertFinanceOrganization(organizationId)
  return apiFetch(FINANCE_ENDPOINTS.ACCOUNTS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify({ ...payload, organizationId }),
  })
}

export const deleteFinanceChartAccount = (id: string, organizationId: string) => {
  assertFinanceOrganization(organizationId)
  return apiFetch(FINANCE_ENDPOINTS.ACCOUNTS.DELETE(id), {
    method: 'DELETE',
    body: JSON.stringify({ organizationId }),
  })
}

/**
 * getChartOfAccounts
 * Purpose: Fetch the authenticated organization's Finance accounts.
 * @param businessUnitId - organization ID used by the legacy Business Unit field
 */
export const getChartOfAccounts = async (businessUnitId?: string) => {
  console.log('[ChartOfAccountsApi] Fetching chart of accounts', businessUnitId ? `for businessUnitId: ${businessUnitId}` : '')
  const returnValue = (await getFinanceAccounts(businessUnitId)).map(toChartOfAccountPayload)
  console.log('[ChartOfAccountsApi] Returning:', returnValue.length, 'accounts')
  return returnValue
}

/**
 * getChartOfAccountsByBusinessUnit
 * Purpose: Fetch active leaf/posting accounts for a budget account selector.
 * @param businessUnitId - organization ID used by the legacy Business Unit field
 */
export const getChartOfAccountsByBusinessUnit = async (businessUnitId: string) => {
  const accounts = await getFinanceAccounts(businessUnitId)
  const parentIds = new Set(accounts.flatMap((account) => account.parentId ? [account.parentId] : []))
  return accounts.filter((account) =>
    account.isActive &&
    account.subType === 'Account' &&
    !parentIds.has(account.id),
  )
}

/**
 * getCashBankPostingAccounts - Fetch posting accounts under Cash & Bank sub-group.
 * @param businessUnitId - organization ID used by the legacy Business Unit field
 */
export const getCashBankPostingAccounts = async (businessUnitId: string) => {
  console.log('[ChartOfAccountsApi] Fetching posting accounts for organization:', businessUnitId)
  const accounts = await getFinanceAccounts(businessUnitId)
  const parentIds = new Set(accounts.flatMap((account) => account.parentId ? [account.parentId] : []))
  const accountsById = new Map(accounts.map((account) => [account.id, account]))

  const isUnderBankAccountsGroup = (account: FinanceAccount) => {
    let parentId = account.parentId
    const visited = new Set<string>()

    while (parentId && !visited.has(parentId)) {
      visited.add(parentId)
      const parent = accountsById.get(parentId)
      if (!parent) return false
      if (
        parent.accountType === 'Assets' &&
        /bank accounts/i.test(`${parent.name} ${parent.description ?? ''}`)
      ) {
        return true
      }
      parentId = parent.parentId
    }

    return false
  }

  const returnValue = accounts.filter((account) =>
    account.isActive &&
    account.accountType === 'Assets' &&
    account.subType === 'Account' &&
    !parentIds.has(account.id) &&
    (
      /cash|bank/i.test(`${account.name} ${account.description ?? ''}`) ||
      isUnderBankAccountsGroup(account)
    ))
  console.log('[ChartOfAccountsApi] Returning:', returnValue.length, 'posting accounts')
  return returnValue
}

/**
 * getAccountsPayablePostingAccounts - Fetch posting accounts under Accounts Payable group.
 * @param businessUnitId - organization ID used by the legacy Business Unit field
 */
export const getAccountsPayablePostingAccounts = async (businessUnitId: string) => {
  console.log('[ChartOfAccountsApi] Fetching AP accounts for businessUnitId:', businessUnitId)
  const accounts = await getFinanceAccounts(businessUnitId)
  const parentIds = new Set(accounts.flatMap((account) => account.parentId ? [account.parentId] : []))
  return accounts.filter((account) =>
    account.isActive &&
    account.accountType === 'Liabilities' &&
    account.subType === 'Account' &&
    !parentIds.has(account.id) &&
    /accounts payable|payables|trade creditors/i.test(`${account.name} ${account.description ?? ''}`),
  )
}

/**
 * getAccountById - Fetch a single COA record by id.
 * @param id - account id
 */
export const getAccountById = (id: string) => {
  console.log('[ChartOfAccountsApi] Fetching account by id:', id)
  return apiFetch(FINANCE_ENDPOINTS.CHART_OF_ACCOUNTS.GET(id))
}

/**
 * saveAccount - Create a new COA record.
 * @param payload - ChartOfAccountPayload
 */
export const saveAccount = (payload: ChartOfAccountPayload) => {
  console.log('[ChartOfAccountsApi] Saving new account:', payload)
  return apiFetch(FINANCE_ENDPOINTS.COA_ACCOUNTS.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * updateAccount - Update an existing COA record.
 * @param id - account id
 * @param payload - ChartOfAccountPayload
 */
export const updateAccount = (id: string, payload: ChartOfAccountPayload) => {
  console.log('[ChartOfAccountsApi] Updating account:', id, payload)
  return apiFetch(FINANCE_ENDPOINTS.COA_ACCOUNTS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/**
 * deleteAccount - Delete a COA record.
 * @param id - account id
 */
export const deleteAccount = (id: string) => {
  console.log('[ChartOfAccountsApi] Deleting account:', id)
  return apiFetch(FINANCE_ENDPOINTS.COA_ACCOUNTS.DELETE(id), {
    method: 'DELETE',
  })
}

/**
 * getAccountByIdForEdit - Fetch a single account by ID for edit mode
 * @param accountId - account id
 * @param orgId - organization id (for security)
 */
export const getAccountByIdForEdit = async (accountId: string, orgId: string) => {
  console.log('[ChartOfAccountsApi] Fetching account for edit:', accountId, 'with orgId:', orgId)
  if (!accountId) {
    console.error('[ChartOfAccountsApi] ❌ ERROR: accountId is empty!')
    throw new Error('Account ID is required')
  }
  if (!orgId) {
    console.warn('[ChartOfAccountsApi] ⚠️ WARNING: orgId is empty, request may fail')
  }
  const options = orgId ? { headers: { 'X-Org-Id': orgId } } : {}
  console.log('[ChartOfAccountsApi] Request options:', options)
  const response = await apiFetch(FINANCE_ENDPOINTS.COA_ACCOUNTS.GET(accountId), options)
  console.log('[ChartOfAccountsApi] Response from server:', response)
  return response?.data || response
}

/**
 * getAccountTree - Fetch hierarchical COA tree for display.
 * @param orgId - optional org id filter
 */
export const getAccountTree = (orgId?: string) => {
  console.log('[ChartOfAccountsApi] Fetching account tree', orgId ? `for orgId: ${orgId}` : '')
  const endpoint = orgId
    ? `${FINANCE_ENDPOINTS.CHART_OF_ACCOUNTS.TREE}?orgId=${encodeURIComponent(orgId)}`
    : FINANCE_ENDPOINTS.CHART_OF_ACCOUNTS.TREE
  return apiFetch(endpoint)
}

/**
 * getNextAccountCode - Get the next available account code.
 * @param parentId - optional parent account id to derive next child code
 */
export const getNextAccountCode = (parentId?: string) => {
  console.log('[ChartOfAccountsApi] Getting next account code', parentId ? `for parentId: ${parentId}` : '')
  const endpoint = parentId
    ? `${FINANCE_ENDPOINTS.CHART_OF_ACCOUNTS.NEXT_CODE}?parentId=${encodeURIComponent(parentId)}`
    : FINANCE_ENDPOINTS.CHART_OF_ACCOUNTS.NEXT_CODE
  return apiFetch(endpoint)
}

/**
 * addNewAccount - See implementation below (after getNextAccountCode)

/**
 * AddAccountRequest - payload for creating a new account via POST /api/finance/coa/accounts
 */
export interface AddAccountRequest {
  org_id: string
  business_unit_id: string
  account_type: string
  sub_account_type: 'Group' | 'Sub Group' | 'Account'
  account_number: number
  name_en: string
  description?: string
  parent_id?: string | null
  is_active?: boolean
  currency_code?: string
}

/**
 * AddAccountResponse - response from POST /api/finance/coa/accounts
 */
export interface AddAccountResponse {
  success: boolean
  data: {
    id: string
    code: string
    name: string
    accountType: string
    subType: string
    parentId: string | null
  }
}

/**
 * addNewAccount
 * Purpose: Create a new Chart of Accounts entry via backend API with full validation
 * POST /api/finance/coa/accounts
 * 
 * @param payload - AddAccountRequest with all required fields
 * @returns Promise with the created account data
 * @throws Error if creation fails
 */
export const addNewAccount = (payload: AddAccountRequest) => {
  assertFinanceOrganization(payload.org_id)
  console.log('[ChartOfAccountsApi] Creating new account:', payload)
  return apiFetch(FINANCE_ENDPOINTS.COA_ACCOUNTS.CREATE, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * EditAccountRequest - payload for updating an account via PUT /finance/coa/accounts/:id
 */
export interface EditAccountRequest {
  org_id: string
  business_unit_id: string
  account_type?: string
  sub_account_type?: 'Group' | 'Sub Group' | 'Account'
  name_en: string
  description?: string
  is_active?: boolean
  currency_code?: string
  parent_id?: string | null
  account_number?: number
}

/**
 * EditAccountResponse - response from PUT /finance/coa/accounts/:id
 */
export interface EditAccountResponse {
  status: string
  statusCode: number
  data: {
    account_id: string
    code: string
    message: string
  }
}

/**
 * editAccount
 * Purpose: Update an existing Chart of Accounts entry via backend API
 * PUT /finance/coa/accounts/:id
 *
 * Allowed updates: name_en, is_active, currency_code
 * Immutable fields: code, account_type, sub_account_type, hierarchy
 *
 * @param accountId - Account UUID to update
 * @param payload - EditAccountRequest with fields to update
 * @returns Promise with the updated account data
 * @throws Error if update fails
 */
export const editAccount = (accountId: string, payload: EditAccountRequest) => {
  console.log('[ChartOfAccountsApi] Editing account:', accountId, payload)
  return apiFetch(FINANCE_ENDPOINTS.COA_ACCOUNTS.UPDATE(accountId), {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

/**
 * toggleAccountActiveStatus - Update only is_active (and required identifiers).
 * Do not send parent_id / hierarchy fields so the backend preserves parent links.
 */
export const toggleAccountActiveStatus = (
  accountId: string,
  payload: Pick<EditAccountRequest, 'org_id' | 'business_unit_id' | 'name_en' | 'is_active'>
) => {
  return editAccount(accountId, payload)
}

/**
 * deleteChartOfAccount
 * Purpose: Delete an existing Chart of Accounts entry via backend API
 * DELETE /finance/coa/accounts/:id
 *
 * Only allows deletion of newly created accounts without:
 * - Child accounts (sub-accounts)
 * - Associated transactions
 *
 * @param accountId - Account UUID to delete
 * @param businessUnitId - Business Unit ID
 * @param orgId - Organization ID (for security)
 * @returns Promise with deletion result
 * @throws Error if deletion fails
 */
export const deleteChartOfAccount = (accountId: string, businessUnitId: string, orgId: string) => {
  console.log('[ChartOfAccountsApi] Deleting account:', accountId, 'businessUnitId:', businessUnitId, 'orgId:', orgId)

  return apiFetch(FINANCE_ENDPOINTS.COA_ACCOUNTS.DELETE(accountId), {
    method: 'DELETE',
    headers: orgId ? { 'X-Org-Id': orgId } : {},
    body: JSON.stringify({ business_unit_id: businessUnitId }),
  })
}

/**
 * getParentAccountsForDropdown
 * Purpose: Fetch parent accounts for dropdown filtering based on hierarchy rules
 * GET /api/finance/coa/parent-accounts
 *
 * When sub_account_type is 'Sub Group':
 * - Returns Group accounts and existing Sub Groups with a valid Group ancestor
 *
 * When sub_account_type is 'Account':
 * - Returns Sub Group accounts with a valid Group ancestor
 *
 * @param orgId - Organization ID
 * @param businessUnitId - Business Unit ID
 * @param accountType - Account type (Assets, Liabilities, etc.)
 * @param subAccountType - Sub account type (Sub Group or Account)
 * @returns Promise with array of parent accounts
 * @throws Error if fetch fails
 */

/**
 * ParentAccountForDropdown - represents a parent account for dropdown selection
 */
export interface ParentAccountForDropdown {
  id: string
  code: string
  name_en: string
  account_type: string
  sub_account_type: 'Group' | 'Sub Group'
  is_group: boolean
  parent_id?: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isParentAccountForDropdown(value: unknown): value is ParentAccountForDropdown {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' &&
    typeof value.code === 'string' &&
    typeof value.name_en === 'string' &&
    typeof value.account_type === 'string' &&
    (value.sub_account_type === 'Group' || value.sub_account_type === 'Sub Group') &&
    value.is_group === true &&
    (value.parent_id === undefined || value.parent_id === null || typeof value.parent_id === 'string')
}

export const getParentAccountsForDropdown = async (
  orgId: string,
  businessUnitId: string,
  accountType: string,
  subAccountType: 'Sub Group' | 'Account'
): Promise<ParentAccountForDropdown[]> => {
  try {
    assertFinanceOrganization(orgId)
    console.log('[ChartOfAccountsApi] Getting parent accounts:', { orgId, businessUnitId, accountType, subAccountType })
    
    const params = new URLSearchParams({
      businessUnitId,
      accountType,
      subType: subAccountType,
    })
    
    const response: unknown = await apiFetch(`${FINANCE_ENDPOINTS.COA_ACCOUNTS.PARENT_ACCOUNTS}?${params.toString()}`)
    
    console.log('[ChartOfAccountsApi] Parent accounts response:', response)
    
    if (!isRecord(response) || response.success !== true || !Array.isArray(response.data)) {
      throw new Error('Parent accounts API returned an invalid response.')
    }

    const parentAccounts: ParentAccountForDropdown[] = []
    for (const account of response.data) {
      if (!isParentAccountForDropdown(account)) {
        throw new Error('Parent accounts API returned an invalid account option.')
      }

      const expectedParentLevel = account.account_type === accountType &&
        (subAccountType === 'Sub Group'
          ? (account.sub_account_type === 'Group' &&
              (account.parent_id === null || account.parent_id === undefined)) ||
            (account.sub_account_type === 'Sub Group' &&
              typeof account.parent_id === 'string' &&
              account.parent_id.length > 0)
          : account.sub_account_type === 'Sub Group' &&
            typeof account.parent_id === 'string' &&
            account.parent_id.length > 0)
      if (!expectedParentLevel) {
        throw new Error('Parent accounts API returned an invalid account option.')
      }
      parentAccounts.push(account)
    }
    return parentAccounts
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error fetching parent accounts'
    console.error('[ChartOfAccountsApi] Error fetching parent accounts:', msg)
    throw err
  }
}

/**
 * LastAccountResponse - represents the last account info for reference
 */
export interface LastAccountResponse {
  code?: string
  name_en?: string
  account_number?: number
}

/**
 * getLastAccountNumber - Fetch the last existing account number for reference
 * Based on business unit, account type, and sub account type
 * 
 * @param orgId - Organization ID
 * @param businessUnitId - Business Unit ID
 * @param accountType - Account type (Assets, Liabilities, etc.)
 * @param subAccountType - Sub account type (Group, Sub Group, or Account)
 * @param parentAccountId - Optional parent account ID (for Sub Group/Account filtering)
 * @returns Promise with last account info
 * @throws Error if fetch fails
 */
export const getLastAccountNumber = async (
  orgId: string,
  businessUnitId: string,
  accountType: string,
  subAccountType: 'Group' | 'Sub Group' | 'Account',
  parentAccountId?: string
): Promise<LastAccountResponse | null> => {
  try {
    console.log('[ChartOfAccountsApi] Getting last account number:', { orgId, businessUnitId, accountType, subAccountType, parentAccountId })
    const accounts = await getFinanceAccounts(orgId)
    const range = Object.entries(ACCOUNT_RANGES).find(([type]) => type === accountType)?.[1]
    if (!range) return null

    const matches = accounts
      .filter((account) =>
        account.accountType === accountType &&
        account.subType === subAccountType &&
        (!parentAccountId || account.parentId === parentAccountId),
      )
      .map((account) => ({
        account,
        accountNumber: Number(account.code.slice(range.prefix.length)),
      }))
      .filter((item) => Number.isInteger(item.accountNumber))
      .sort((left, right) => right.accountNumber - left.accountNumber)

    const lastAccount = matches[0]
    return lastAccount
      ? { code: lastAccount.account.code, name_en: lastAccount.account.name, account_number: lastAccount.accountNumber }
      : null
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error fetching last account'
    console.error('[ChartOfAccountsApi] Error fetching last account:', msg)
    // Return null instead of throwing so the UI doesn't break
    return null
  }
}

/**
 * getIncomeAccounts - Fetch Income type accounts for Account Receivable dropdown.
 * Filters: account_type='Income', business_unit_id=<id>, is_active=true
 * @param businessUnitId - business unit id
 */
export const getIncomeAccounts = async (businessUnitId: string) => {
  console.log('[ChartOfAccountsApi] Fetching income accounts for businessUnitId:', businessUnitId)
  const response = await apiFetch(
    `/api/finance/income-accounts?businessUnitId=${encodeURIComponent(businessUnitId)}`,
  )
  return Array.isArray(response) ? response : (response?.data || [])
}

/**
 * getExpenseAccounts - Fetch Expenses type accounts for Account Payable dropdown.
 * Filters: account_type='Expenses', business_unit_id=<id>, is_active=true
 * @param businessUnitId - business unit id
 */
export const getExpenseAccounts = async (businessUnitId: string) => {
  console.log('[ChartOfAccountsApi] Fetching expense accounts for businessUnitId:', businessUnitId)
  const response = await apiFetch(
    `/api/finance/expense-accounts?businessUnitId=${encodeURIComponent(businessUnitId)}`,
  )
  return Array.isArray(response) ? response : (response?.data || [])
}
