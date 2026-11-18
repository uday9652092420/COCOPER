/**
 * File: backend/src/finance/accounts-mapping.service.ts
 * Purpose: Business logic for Accounts Mapping operations
 */

import { AccountsMappingRepository } from './accounts-mapping.repository.js'
import { AccountMappingGridRow, ChartOfAccountsRow, ChartOfAccountsResponseRow, UpdateAccountMappingDto } from './accounts-mapping.dto.js'

export class AccountsMappingService {
  constructor(private readonly repository: AccountsMappingRepository) {}

  /**
   * Get account mapping grid data for a business unit
   */
  async getAccountsMappingGrid(businessUnitId: string): Promise<AccountMappingGridRow[]> {
    try {
      if (!businessUnitId || businessUnitId.trim() === '') {
        const err = new Error('Business Unit ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Fetching account mappings for BU: ${businessUnitId}`)

      const mappings = await this.repository.getAccountsMappingGrid(businessUnitId)
      
      console.log(`[Service] ✅ Retrieved ${mappings.length} account mappings`)
      
      if (mappings.length === 0) {
        console.warn(`[Service] ⚠️  NO DATA FOUND - Diagnostic Steps:`)
        console.warn(`  `)
        console.warn(`  1. Check if account_mappings table has data:`)
        console.warn(`     psql -f check-data-exists.sql`)
        console.warn(`  `)
        console.warn(`  2. Check if data exists for this specific BU:`)
        console.warn(`     psql -f diagnose-no-data.sql`)
        console.warn(`  `)
        console.warn(`  3. If no data exists, insert sample data:`)
        console.warn(`     psql -f insert-test-data.sql`)
        console.warn(`  `)
        console.warn(`  Business Unit ID: ${businessUnitId}`)
      }
      
      return mappings
    } catch (err: any) {
      console.error(`[Service] ❌ Failed to fetch account mappings:`)
      console.error(`  Error: ${err.message}`)
      
      // Check for specific database errors
      if (err.message?.includes('function') && err.message?.includes('does not exist')) {
        const fnErr = new Error('❌ The fn_get_accounts_mapping_grid function does not exist.\n\nPlease run:\npsql -f fn_get_accounts_mapping_grid.sql')
        ;(fnErr as any).statusCode = 500
        throw fnErr
      }
      
      if (err.message?.includes('relation') && err.message?.includes('does not exist')) {
        const tableErr = new Error('❌ The account_mappings table does not exist in the database')
        ;(tableErr as any).statusCode = 500
        throw tableErr
      }
      
      throw err
    }
  }

  /**
   * Get all chart of accounts for dropdown
   * Maps database fields to frontend-expected format
   */
  async saveAccountMapping(businessUnitId: string, accountMappingId: number, accountId: string): Promise<{accountId: string}> {
    try {
      if (!businessUnitId || businessUnitId.trim() === '') {
        const err = new Error('Business Unit ID is required')
        ;(err as any).statusCode = 400
        throw err
      }
      
      if (!accountMappingId) {
        const err = new Error('Account Mapping ID is required')
        ;(err as any).statusCode = 400
        throw err
      }
      
      if (!accountId || accountId.trim() === '') {
        const err = new Error('Account ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Saving account mapping: BU=${businessUnitId}, MappingID=${accountMappingId}, AccountID=${accountId}`)

      const result = await this.repository.saveAccountMapping(businessUnitId, accountMappingId, accountId)
      
      console.log(`[Service] ✅ Account mapping saved successfully`)
      
      return result
    } catch (err: any) {
      console.error(`[Service] ❌ Failed to save account mapping:`)
      console.error(`  Error: ${err.message}`)
      
      throw err
    }
  }

  /**
   * Get all chart of accounts for dropdown
   * Maps database fields to frontend-expected format
   */
  async getChartOfAccounts(): Promise<ChartOfAccountsResponseRow[]> {
    try {
      console.log(`[Service] Fetching chart of accounts`)

      const accounts = await this.repository.getChartOfAccounts()
      
      console.log(`[Service] Retrieved ${accounts.length} accounts`)
      
      // Transform database response to frontend format
      const transformed = accounts.map(acc => ({
        code: acc.code,
        name: acc.name_en || acc.name,  // Prefer name_en, fallback to name
        type: acc.account_type
      })) as ChartOfAccountsResponseRow[]
      
      return transformed
    } catch (err: any) {
      console.error(`[Service] Failed to fetch chart of accounts:`)
      console.error(`  Error: ${err.message}`)
      
      // Check for specific database errors
      if (err.message?.includes('relation') && err.message?.includes('does not exist')) {
        const tableErr = new Error('The chart_of_accounts table does not exist in the database')
        ;(tableErr as any).statusCode = 500
        throw tableErr
      }
      
      throw err
    }
  }

  /**
   * Get chart of accounts filtered by business unit
   * Only returns accounts where group = false
   * Ordered by account_mapping_id
   */
  async getChartOfAccountsByBusinessUnit(businessUnitId: string): Promise<ChartOfAccountsResponseRow[]> {
    try {
      if (!businessUnitId || businessUnitId.trim() === '') {
        const err = new Error('Business Unit ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Fetching chart of accounts for BU: ${businessUnitId}`)

      const accounts = await this.repository.getChartOfAccountsByBusinessUnit(businessUnitId)
      
      console.log(`[Service] ✅ Retrieved ${accounts.length} accounts`)
      
      if (accounts.length === 0) {
        console.warn(`[Service] ⚠️  NO DROPDOWN DATA - The account_mappings table may be empty for BU: ${businessUnitId}`)
        console.warn(`  Run diagnostic: psql -f check-data-exists.sql`)
      }
      
      // Transform database response to frontend format
      const transformed = accounts.map(acc => ({
        id: acc.id,
        code: acc.code,
        name: acc.name_en || acc.name,  // Prefer name_en, fallback to name
        type: acc.account_type
      })) as ChartOfAccountsResponseRow[]
      
      return transformed
    } catch (err: any) {
      console.error(`[Service] Failed to fetch chart of accounts by business unit:`)
      console.error(`  Error: ${err.message}`)
      
      // Check for specific database errors
      if (err.message?.includes('fn_get_accounts_dropdown') && err.message?.includes('does not exist')) {
        const fnErr = new Error('The fn_get_accounts_dropdown function does not exist. Please create it: psql -f fn_get_accounts_dropdown.sql')
        ;(fnErr as any).statusCode = 500
        throw fnErr
      }
      
      if (err.message?.includes('relation') && err.message?.includes('does not exist')) {
        const tableErr = new Error('The chart_of_accounts or account_mappings table does not exist in the database')
        ;(tableErr as any).statusCode = 500
        throw tableErr
      }
      
      throw err
    }
  }

  /**
   * Update account mapping
   */
  async updateAccountMapping(
    businessUnitId: string,
    accountCode: string,
    data: UpdateAccountMappingDto
  ): Promise<void> {
    try {
      // Validate required fields
      if (!businessUnitId || businessUnitId.trim() === '') {
        const err = new Error('Business Unit ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      if (!accountCode || accountCode.trim() === '') {
        const err = new Error('Account Code is required')
        ;(err as any).statusCode = 400
        throw err
      }

      if (!data.account_id || data.account_id.trim() === '') {
        const err = new Error('Account ID is required')
        ;(err as any).statusCode = 400
        throw err
      }

      if (!data.account_code || data.account_code.trim() === '') {
        const err = new Error('New Account Code is required')
        ;(err as any).statusCode = 400
        throw err
      }

      if (!data.account_name || data.account_name.trim() === '') {
        const err = new Error('Account Name is required')
        ;(err as any).statusCode = 400
        throw err
      }

      if (!data.account_type || data.account_type.trim() === '') {
        const err = new Error('Account Type is required')
        ;(err as any).statusCode = 400
        throw err
      }

      console.log(`[Service] Updating account mapping: ${accountCode} for BU: ${businessUnitId}`)

      await this.repository.updateAccountMapping(businessUnitId, accountCode, data)
      
      console.log(`[Service] Account mapping updated successfully`)
    } catch (err: any) {
      console.error(`[Service] Failed to update account mapping:`)
      console.error(`  Error: ${err.message}`)
      
      // Check for specific database errors
      if (err.message?.includes('function') && err.message?.includes('does not exist')) {
        const fnErr = new Error('The fn_update_account_mapping function does not exist. Please create it: psql -f fn_update_accounts_mapping.sql')
        ;(fnErr as any).statusCode = 500
        throw fnErr
      }
      
      if (err.message?.includes('not found')) {
        const notFoundErr = new Error(err.message)
        ;(notFoundErr as any).statusCode = 404
        throw notFoundErr
      }

      if (err.message?.includes('relation') && err.message?.includes('does not exist')) {
        const tableErr = new Error('The account_mappings or chart_of_accounts table does not exist in the database')
        ;(tableErr as any).statusCode = 500
        throw tableErr
      }
      
      throw err
    }
  }
}
