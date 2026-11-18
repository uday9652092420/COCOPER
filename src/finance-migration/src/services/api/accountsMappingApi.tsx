import { apiFetch } from '../api'

export interface AccountMappingGridRow {
  account_mapping_id: string
  account_type: string
  account_code: string
  account_name: string
  account_id: string | null
}

export interface AvailableAccount {
  id: string
  code: string
  name: string
  type: string
}

function responseData<T>(response: unknown, label: string): T[] {
  const data = response && typeof response === 'object' && 'data' in response
    ? (response as { data: unknown }).data
    : response
  if (!Array.isArray(data)) {
    throw new Error(`The Finance API returned an invalid ${label} response.`)
  }
  return data as T[]
}

export async function getAccountsMappingGrid(businessUnitId: string): Promise<AccountMappingGridRow[]> {
  const response = await apiFetch(`/api/finance/account-mappings/grid/${encodeURIComponent(businessUnitId)}`)
  return responseData<AccountMappingGridRow>(response, 'Business Unit account mappings')
}

export async function saveAccountMapping(payload: {
  businessUnitId: string
  accountMappingId: string
  accountId: string
}): Promise<{ success: boolean; accountId: string }> {
  if (!/^\d+$/.test(payload.accountMappingId)) {
    throw new Error('The selected account mapping is invalid.')
  }
  const response = await apiFetch<{ success?: boolean; data?: { accountId?: string } }>(
    `/api/finance/account-mappings/${encodeURIComponent(payload.businessUnitId)}/${encodeURIComponent(payload.accountMappingId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ accountId: payload.accountId }),
    },
  )
  if (!response?.success || !response.data?.accountId) {
    throw new Error('The Finance API returned an invalid account mapping response.')
  }
  return {
    success: true,
    accountId: response.data.accountId,
  }
}

export async function getAvailableAccounts(businessUnitId: string): Promise<AvailableAccount[]> {
  const response = await apiFetch(
    `/api/finance/account-mappings/accounts/${encodeURIComponent(businessUnitId)}`,
  )
  return responseData<AvailableAccount>(response, 'Business Unit posting accounts')
}
