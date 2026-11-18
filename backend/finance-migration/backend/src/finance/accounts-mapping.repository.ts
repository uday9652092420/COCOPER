/**
 * File: backend/src/finance/accounts-mapping.repository.ts
 * Purpose: Repository layer for Accounts Mapping database operations
 */

import { DatabaseService } from '../database/database.service.js'
import { AccountMappingGridRow, ChartOfAccountsRow, UpdateAccountMappingDto } from './accounts-mapping.dto.js'

export class AccountsMappingRepository {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Get account mapping grid data for a business unit
   * Uses the fn_get_accounts_mapping_grid PostgreSQL function
   * Returns: account_mapping_id, account_type, account_code, account_name, account_id
   */
  async getAccountsMappingGrid(businessUnitId: string): Promise<AccountMappingGridRow[]> {
    try {
      console.log(`[Repository] Fetching account mappings for BU: ${businessUnitId}`)

      const result = await this.db.query<AccountMappingGridRow>(
        `SELECT account_mapping_id, account_type, account_code, account_name, account_id
         FROM fn_get_accounts_mapping_grid($1::uuid)`,
        [businessUnitId]
      )

      console.log(`[Repository] Function query successful, rows returned: ${result?.rows?.length || 0}`)
      
      // Log sample data if available
      if (result?.rows && result.rows.length > 0) {
        console.log(`[Repository] Sample data:`, JSON.stringify(result.rows.slice(0, 3), null, 2))
      } else {
        console.log(`[Repository] ⚠️  No data returned from function for BU: ${businessUnitId}`)
      }
      
      return result?.rows || []
    } catch (err: any) {
      console.error(`[Repository] ❌ Failed to fetch account mappings:`)
      console.error(`  Message: ${err?.message || err}`)
      console.error(`  Code: ${err?.code || 'unknown'}`)
      console.error(`  Full Error:`, JSON.stringify(err, null, 2))
      
      // Provide helpful error message
      if (err?.message?.includes('does not exist')) {
        if (err?.message?.includes('fn_get_accounts_mapping_grid')) {
          const newErr = new Error('❌ Function fn_get_accounts_mapping_grid does not exist.\n\nRun: psql -f fn_get_accounts_mapping_grid.sql')
          ;(newErr as any).statusCode = 500
          throw newErr
        } else if (err?.message?.includes('account_mappings')) {
          const tableErr = new Error('❌ Table account_mappings does not exist')
          ;(tableErr as any).statusCode = 500
          throw tableErr
        }
      }
      
      throw err
    }
  }

  /**
   * Get all chart of accounts for dropdown
   */
  async getChartOfAccounts(): Promise<ChartOfAccountsRow[]> {
    try {
      console.log(`[Repository] Fetching chart of accounts`)

      // More defensive query - handle both name_ar and name variations
      const result = await this.db.query<any>(
        `SELECT 
          id,
          code,
          COALESCE(name_en, name_ar, '') as name_en,
          COALESCE(name_ar, name_en, '') as name,
          account_type
         FROM chart_of_accounts
         WHERE is_active = true
         ORDER BY code ASC`,
        []
      )

      // Map to expected format
      const mapped: ChartOfAccountsRow[] = result?.rows?.map((row: any) => ({
        id: row.id,
        code: row.code,
        name: row.name || row.name_en || '',
        name_en: row.name_en || '',
        account_type: row.account_type
      })) || []

      console.log(`[Repository] Chart of accounts query successful, rows returned: ${mapped.length}`)
      return mapped
    } catch (err: any) {
      console.error(`[Repository] Failed to fetch chart of accounts:`)
      console.error(`  Message: ${err?.message || err}`)
      console.error(`  Code: ${err?.code || 'unknown'}`)
      
      // If it's a column error, try alternate query
      if (err?.message?.includes('column') || err?.code === '42703') {
        console.error(`[Repository] Trying alternate column names...`)
        try {
          const altResult = await this.db.query<any>(
            `SELECT id, code, account_type FROM chart_of_accounts WHERE is_active = true ORDER BY code ASC`,
            []
          )
          
          return altResult?.rows?.map((row: any) => ({
            id: row.id,
            code: row.code,
            name: row.code,
            name_en: row.code,
            account_type: row.account_type
          })) || []
        } catch (altErr: any) {
          console.error(`[Repository] Alternate query also failed: ${altErr.message}`)
          throw err
        }
      }
      
      throw err
    }
  }

  /**
   * Get chart of accounts filtered by business unit
   * Uses the fn_get_accounts_dropdown PostgreSQL function
   * Returns all active non-group accounts available for selection
   * Function returns: id (UUID), label (code || ' - ' || name_en)
   */
  private mapDropdownRow(row: Record<string, unknown>): ChartOfAccountsRow | null {
    const id = String(row.id ?? row.account_id ?? '').trim()
    if (!id) return null

    if (row.label) {
      const labelParts = String(row.label).split(' - ')
      const code = labelParts[0]?.trim() || ''
      const name = labelParts[1]?.trim() || labelParts[0]?.trim() || ''
      return { id, code, name, name_en: name, account_type: '' }
    }

    const code = String(row.code ?? row.account_code ?? '').trim()
    const name = String(row.name ?? row.account_name ?? row.name_en ?? code).trim()
    return { id, code, name, name_en: name, account_type: '' }
  }

  private async fetchCoaLeafAccounts(businessUnitId: string): Promise<ChartOfAccountsRow[]> {
    const result = await this.db.query<any>(
      `SELECT id, code, name_en
       FROM public.chart_of_accounts
       WHERE business_unit_id = $1::uuid
         AND COALESCE(is_group, FALSE) = FALSE
         AND COALESCE(is_active, TRUE) = TRUE
       ORDER BY code ASC`,
      [businessUnitId],
    )
    return (result?.rows ?? []).map((row: any) => ({
      id: String(row.id),
      code: String(row.code ?? '').trim(),
      name: String(row.name_en ?? row.code ?? '').trim(),
      name_en: String(row.name_en ?? '').trim(),
      account_type: '',
    }))
  }

  async getChartOfAccountsByBusinessUnit(businessUnitId: string): Promise<ChartOfAccountsRow[]> {
    try {
      console.log(`[Repository] Fetching chart of accounts for BU: ${businessUnitId}`)

      try {
        const result = await this.db.query<any>(
          `SELECT * FROM fn_get_accounts_dropdown($1::uuid)`,
          [businessUnitId],
        )
        const mapped = (result?.rows ?? [])
          .map((row: any) => this.mapDropdownRow(row))
          .filter((r): r is ChartOfAccountsRow => r !== null)

        if (mapped.length > 0) {
          console.log(`[Repository] fn_get_accounts_dropdown returned ${mapped.length} accounts`)
          return mapped
        }
        console.log(`[Repository] fn_get_accounts_dropdown empty for BU ${businessUnitId}, using COA fallback`)
      } catch (fnErr: any) {
        console.warn(
          `[Repository] fn_get_accounts_dropdown failed (${fnErr?.message || fnErr}), using COA fallback`,
        )
      }

      const fallback = await this.fetchCoaLeafAccounts(businessUnitId)
      console.log(`[Repository] COA leaf fallback returned ${fallback.length} accounts`)
      return fallback
    } catch (err: any) {
      console.error(`[Repository] ❌ Failed to fetch chart of accounts by business unit:`)
      console.error(`  Message: ${err?.message || err}`)
      console.error(`  Code: ${err?.code || 'unknown'}`)
      console.error(`  Full Error:`, JSON.stringify(err, null, 2))
      
      if (err?.message?.includes('does not exist')) {
        if (err?.message?.includes('fn_get_accounts_dropdown')) {
          const fnErr = new Error('❌ Function fn_get_accounts_dropdown does not exist.\n\nRun: psql -f fn_get_accounts_dropdown.sql')
          ;(fnErr as any).statusCode = 500
          throw fnErr
        } else if (err?.message?.includes('chart_of_accounts')) {
          const tableErr = new Error('❌ Table chart_of_accounts does not exist')
          ;(tableErr as any).statusCode = 500
          throw tableErr
        }
      }
      
      throw err
    }
  }

  /**
   * Save account mapping using accountMappingId and accountId
   * Simple direct UPDATE to account_mappings table
   */
  async saveAccountMapping(
    businessUnitId: string,
    accountMappingId: number,
    accountId: string
  ): Promise<{accountId: string}> {
    try {
      console.log(`[Repository] Saving account mapping: BU=${businessUnitId}, MappingID=${accountMappingId}, AccountID=${accountId}`)

      const result = await this.db.query<{ account_id: string }>(
        `UPDATE account_mappings
         SET account_id = $1::uuid
         WHERE business_unit_id = $2::uuid
           AND account_mapping_id = $3
         RETURNING account_id`,
        [accountId, businessUnitId, accountMappingId]
      )

      if (!result?.rows?.[0]) {
        console.error(`[Repository] ❌ No row found to update with BU=${businessUnitId}, MappingID=${accountMappingId}`)
        throw new Error(`Mapping row not found for BU: ${businessUnitId}, Mapping ID: ${accountMappingId}`)
      }

      console.log(`[Repository] ✅ Save successful, returned account_id:`, result.rows[0].account_id)
      
      return {
        accountId: result.rows[0].account_id
      }
    } catch (err: any) {
      console.error(`[Repository] ❌ Failed to save account mapping:`)
      console.error(`  Message: ${err?.message || err}`)
      console.error(`  BU: ${businessUnitId}`)
      console.error(`  Mapping ID: ${accountMappingId}`)
      console.error(`  Account ID: ${accountId}`)
      
      throw err
    }
  }

  /**
   * Update account mapping - legacy method
   */
  async updateAccountMapping(
    businessUnitId: string,
    accountCode: string,
    data: UpdateAccountMappingDto
  ): Promise<void> {
    try {
      console.log(`[Repository] Updating account mapping: ${accountCode} for BU: ${businessUnitId}`)
      console.log(`[Repository] Received data:`, JSON.stringify(data, null, 2))

      // Step 1: Get the account_mapping_id for the current account code
      const mappingResult = await this.db.query<{ account_mapping_id: number }>(
        `SELECT am.account_mapping_id 
         FROM account_mappings am
         WHERE am.business_unit_id = $1::uuid 
           AND am.account_code = $2
         LIMIT 1`,
        [businessUnitId, accountCode]
      )

      if (!mappingResult?.rows?.[0]) {
        throw new Error(`Account mapping not found for code: ${accountCode}`)
      }

      const accountMappingId = mappingResult.rows[0].account_mapping_id
      console.log(`[Repository] ✅ Found account_mapping_id: ${accountMappingId} for code: ${accountCode}`)
      console.log(`[Repository] Account ID to save:`, data.account_id)
      
      // Validate account_id is not null/empty
      if (!data.account_id || data.account_id.trim() === '') {
        const errorMsg = `[Repository] ❌ account_id is missing or empty! Cannot update without account_id`
        console.error(errorMsg)
        throw new Error(errorMsg)
      }

      // Step 2: Call the PostgreSQL function to update the mapping
      // The function will directly set account_id from the provided UUID
      const updateResult = await this.db.query<{ success: boolean; message: string }>(
        `SELECT success, message FROM fn_update_account_mapping_by_id($1::uuid, $2::integer, $3::uuid)`,
        [businessUnitId, accountMappingId, data.account_id]
      )

      const result = updateResult?.rows?.[0]
      
      console.log(`[Repository] Database function returned:`, JSON.stringify(result, null, 2))
      
      if (!result?.success) {
        const errorMsg = `Update failed: ${result?.message || 'Unknown error'}`
        console.error(`[Repository] ❌ ${errorMsg}`)
        throw new Error(errorMsg)
      }

      console.log(`[Repository] ✅ Account mapping updated successfully`)
      console.log(`[Repository]   Message: ${result.message}`)
      console.log(`[Repository]   BU: ${businessUnitId}`)
      console.log(`[Repository]   Mapping ID: ${accountMappingId}`)
      console.log(`[Repository]   New Account Code: ${data.account_code}`)
      console.log(`[Repository]   New Account Name: ${data.account_name}`)
    } catch (err: any) {
      console.error(`[Repository] Failed to update account mapping:`)
      console.error(`  Message: ${err?.message || err}`)
      
      // Check for specific function errors
      if (err?.message?.includes('does not exist')) {
        const fnErr = new Error('The fn_update_account_mapping_by_id function does not exist. Please create it: psql -f fn_update_account_mapping_by_id.sql')
        ;(fnErr as any).statusCode = 500
        throw fnErr
      }
      
      throw err
    }
  }
}
