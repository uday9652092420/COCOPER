/**
 * File: backend/src/finance/accounts-mapping.dto.ts
 * Purpose: Data Transfer Objects for Accounts Mapping
 */

export interface AccountMappingGridRow {
  account_mapping_id: number
  account_type: string
  account_code: string
  account_name: string
  account_id: string | null
}

export interface ChartOfAccountsRow {
  id: string
  code: string
  name: string
  name_en: string
  account_type: string
}

/**
 * Frontend-ready response for chart of accounts dropdown
 */
export interface ChartOfAccountsResponseRow {
  id: string
  code: string
  name: string
  type: string
}

export interface UpdateAccountMappingDto {
  account_id: string  // UUID of the account being mapped
  account_code: string
  account_name: string
  account_type: string
}
