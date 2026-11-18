/**
 * File: backend/src/finance/finance-coa.controller.ts
 * Purpose: Express-based HTTP handler for Chart of Accounts GET endpoint
 *
 * Routes:
 * - GET /api/finance/chart-of-accounts - Get all chart of accounts
 * - GET /api/finance/coa/account-types-dropdown - Get account types from database
 */

import http from 'http'
import url from 'url'
import { Pool } from 'pg'
import { AddAccountService } from './add-account.service'
import { DatabaseService } from '../database/database.service'

/**
 * Helper: Parse URL path segments
 */
function getPathSegments(pathname: string): string[] {
  return pathname
    .split('/')
    .filter((s) => s.length > 0)
}

/**
 * Send JSON response
 */
function sendJson(res: http.ServerResponse, data: any, statusCode: number = 200) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

/**
 * Send error response
 */
function sendError(res: http.ServerResponse, message: string, statusCode: number = 500) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ error: message, status: 'error' }))
}

/**
 * Finance COA Service - handles chart of accounts queries
 */
export class FinanceCoaService {
  private pool: Pool

  constructor() {
    const connectionString =
      process.env.DATABASE_URL ||
      `postgresql://${process.env.DB_USER || 'myuser'}:${process.env.DB_PASSWORD || 'P@ssw0rd'}@${process.env.DB_HOST || '192.168.1.252'}:${process.env.DB_PORT || 5433}/${process.env.DB_NAME || 'maipro_erp'}`

    this.pool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,  // INCREASED: Was 2000ms, now 5000ms to allow more time for connection establishment
    })

    this.pool.on('error', (err: unknown) => {
      console.error('[FinanceCoaService] Unexpected error on idle client', err)
    })

    console.log('[FinanceCoaService] Initializing connection pool...')
  }

  /**
   * Get chart of accounts by business unit
   */
  async getChartOfAccountsByBU(businessUnitId?: string): Promise<any[]> {
    try {
      let query = `
        SELECT 
          coa.id,
          coa.org_id as "orgId",
          coa.business_unit_id as "businessUnitId",
          bu.name as "businessUnitName",
          coa.code,
          coa.name_en as "nameEn",
          coa.name_ar as "nameAr",
          coa.account_type as "accountType",
          coa.parent_id as "parentId",
          coa.is_group as "isGroup",
          coa.is_active as "isActive",
          coa.normal_balance as "normalBalance",
          coa.is_cloned_from_template as "isClonedFromTemplate",
          coa.created_at as "createdAt",
          coa.updated_at as "updatedAt"
        FROM chart_of_accounts coa
        LEFT JOIN business_units bu ON coa.business_unit_id = bu.id
        WHERE 1 = 1
      `
      
      const params: any[] = []

      if (businessUnitId) {
        query += ` AND coa.business_unit_id = $${params.length + 1}`
        params.push(businessUnitId)
      }

      query += ` ORDER BY coa.is_active DESC, coa.code ASC`

      const result = await this.pool.query(query, params)
      console.log(`[FinanceCoaService] Fetched ${result.rows.length} chart of accounts`)
      return result.rows
    } catch (err: any) {
      console.error('[FinanceCoaService] Error fetching chart of accounts:', err.message)
      throw err
    }
  }

  /**
   * Get leaf accounts (is_group = false) - for GL Account dropdown
   */
  async getLeafAccounts(businessUnitId?: string): Promise<any[]> {
    try {
      let query = `
        SELECT 
          coa.id,
          coa.code,
          coa.name_en as "nameEn",
          coa.name_ar as "nameAr",
          coa.account_type as "accountType",
          coa.is_group as "isGroup"
        FROM chart_of_accounts coa
        WHERE coa.is_active = true AND coa.is_group = false
      `
      
      const params: any[] = []

      if (businessUnitId) {
        query += ` AND coa.business_unit_id = $${params.length + 1}`
        params.push(businessUnitId)
      }

      query += ` ORDER BY coa.code ASC`

      const result = await this.pool.query(query, params)
      console.log(`[FinanceCoaService] Fetched ${result.rows.length} leaf accounts (is_group = false)`)
      return result.rows
    } catch (err: any) {
      console.error('[FinanceCoaService] Error fetching leaf accounts:', err.message)
      throw err
    }
  }

  /**
   * Get Cash & Bank posting accounts (AS1110 group, is_group = false)
   * Query-level filtering: BU → AS1110 group → posting accounts
   */
  async getCashBankPostingAccounts(businessUnitId: string): Promise<any[]> {
    try {
      // Query Cash & Bank posting accounts under either "Cash on Hand" or "Bank Accounts" parent groups
      // More robust than hardcoding code='AS1110' which may vary between organizations
      const query = `
        SELECT 
          coa.id,
          coa.code,
          coa.name_en as "nameEn",
          coa.name_ar as "nameAr",
          coa.account_type as "accountType",
          coa.parent_id as "parentId",
          coa.is_group as "isGroup",
          parent.code as "parentCode",
          parent.name_en as "parentNameEn"
        FROM chart_of_accounts coa
        INNER JOIN chart_of_accounts parent ON coa.parent_id = parent.id
        WHERE coa.is_active = true 
          AND coa.is_group = false
          AND parent.is_group = true
          AND (parent.name_en IN ('Cash on Hand', 'Bank Accounts') OR parent.code IN ('AS1010', 'AS1020', 'AS1110'))
          AND coa.business_unit_id = $1
        ORDER BY coa.code
      `
      
      const result = await this.pool.query(query, [businessUnitId])
      console.log(`[FinanceCoaService] Fetched ${result.rows.length} Cash & Bank posting accounts for BU ${businessUnitId}`)
      if (result.rows.length > 0) {
        console.log(`[FinanceCoaService] First account parent: ${result.rows[0].parentNameEn} (${result.rows[0].parentCode})`)
      }
      return result.rows
    } catch (err: any) {
      console.error('[FinanceCoaService] Error fetching Cash & Bank posting accounts:', err.message)
      throw err
    }
  }

  /**
   * Get Accounts Payable (AP) posting accounts for a business unit
   * Traverses nested hierarchy: finds 'Accounts Payable' root and gets all leaf accounts at any depth
   * Uses recursive CTE to handle multi-level sub-groups
   */
  async getAccountsPayablePostingAccounts(businessUnitId: string): Promise<any[]> {
    try {
      let query = `
        WITH RECURSIVE ap_hierarchy AS (
          -- Base case: Find the Accounts Payable root group
          SELECT 
            id,
            code,
            name_en,
            name_ar,
            parent_id,
            is_group,
            business_unit_id,
            0 as depth
          FROM chart_of_accounts
          WHERE name_en = 'Accounts Payable'
            AND is_group = true
            AND is_active = true
            AND business_unit_id = $1
          
          UNION ALL
          
          -- Recursive case: Get all children at any depth
          SELECT 
            coa.id,
            coa.code,
            coa.name_en,
            coa.name_ar,
            coa.parent_id,
            coa.is_group,
            coa.business_unit_id,
            hierarchy.depth + 1
          FROM chart_of_accounts coa
          INNER JOIN ap_hierarchy hierarchy ON coa.parent_id = hierarchy.id
          WHERE coa.is_active = true
            AND coa.business_unit_id = $1
            AND hierarchy.depth < 10  -- Safety limit to prevent infinite recursion
        )
        SELECT 
          id,
          code,
          name_en as "nameEn",
          name_ar as "nameAr",
          is_group as "isGroup"
        FROM ap_hierarchy
        WHERE is_group = false  -- Only leaf accounts (actual posting accounts)
        ORDER BY code
      `
      
      const result = await this.pool.query(query, [businessUnitId])
      console.log(`[FinanceCoaService] Fetched ${result.rows.length} Accounts Payable posting accounts (including nested sub-groups) for BU ${businessUnitId}`)
      return result.rows
    } catch (err: any) {
      console.error('[FinanceCoaService] Error fetching Accounts Payable posting accounts:', err.message)
      throw err
    }
  }

  /**
   * Get Accounts Receivable (AR) posting accounts for a business unit
   * Traverses nested hierarchy: finds 'Account Receivable' root and gets all leaf accounts at any depth
   * Uses recursive CTE to handle multi-level sub-groups
   */
  async getAccountsReceivablePostingAccounts(businessUnitId: string): Promise<any[]> {
    try {
      let query = `
        WITH RECURSIVE ar_hierarchy AS (
          -- Base case: Find the Account Receivable root group
          SELECT 
            id,
            code,
            name_en,
            name_ar,
            parent_id,
            is_group,
            business_unit_id,
            0 as depth
          FROM chart_of_accounts
          WHERE name_en = 'Account Receivable'
            AND is_group = true
            AND is_active = true
            AND business_unit_id = $1
          
          UNION ALL
          
          -- Recursive case: Get all children at any depth
          SELECT 
            coa.id,
            coa.code,
            coa.name_en,
            coa.name_ar,
            coa.parent_id,
            coa.is_group,
            coa.business_unit_id,
            hierarchy.depth + 1
          FROM chart_of_accounts coa
          INNER JOIN ar_hierarchy hierarchy ON coa.parent_id = hierarchy.id
          WHERE coa.is_active = true
            AND coa.business_unit_id = $1
            AND hierarchy.depth < 10  -- Safety limit to prevent infinite recursion
        )
        SELECT 
          id,
          code,
          name_en as "nameEn",
          name_ar as "nameAr",
          is_group as "isGroup"
        FROM ar_hierarchy
        WHERE is_group = false  -- Only leaf accounts (actual posting accounts)
        ORDER BY code
      `
      
      const result = await this.pool.query(query, [businessUnitId])
      console.log(`[FinanceCoaService] Fetched ${result.rows.length} Accounts Receivable posting accounts (including nested sub-groups) for BU ${businessUnitId}`)
      return result.rows
    } catch (err: any) {
      console.error('[FinanceCoaService] Error fetching Accounts Receivable posting accounts:', err.message)
      throw err
    }
  }

  /**
   * Get Cash on Hand posting accounts for a business unit
   * Used by POS Terminal setup to populate cash account dropdown
   * Filters: non-group accounts under "Cash on Hand" parent, for specific business unit
   */
  async getCashOnHandAccounts(businessUnitId: string): Promise<any[]> {
    try {
      const query = `
        SELECT 
          coa.id,
          coa.code,
          coa.name_en as "nameEn",
          coa.name_ar as "nameAr",
          coa.account_type as "accountType",
          coa.parent_id as "parentId",
          coa.is_group as "isGroup",
          parent.code as "parentCode",
          parent.name_en as "parentNameEn"
        FROM chart_of_accounts coa
        INNER JOIN chart_of_accounts parent ON coa.parent_id = parent.id
        WHERE coa.is_active = true 
          AND coa.is_group = false
          AND parent.name_en = 'Cash on Hand'
          AND parent.is_group = true
          AND coa.business_unit_id = $1
        ORDER BY coa.code
      `
      
      const result = await this.pool.query(query, [businessUnitId])
      console.log(`[FinanceCoaService] Fetched ${result.rows.length} Cash on Hand posting accounts for BU ${businessUnitId}`)
      return result.rows
    } catch (err: any) {
      console.error('[FinanceCoaService] Error fetching Cash on Hand posting accounts:', err.message)
      throw err
    }
  }

  /**
   * Get the last existing account number for reference
   * Based on business unit, account type, and sub account type
   * Helps users see the latest account number sequence for reference
   */
  async getLastAccountNumber(
    businessUnitId: string,
    accountType: string,
    subAccountType: 'Group' | 'Sub Group' | 'Account',
    orgId: string,
    parentAccountId?: string
  ): Promise<any | null> {
    try {
      // Derive WHERE clause based on sub_account_type
      let whereClause = `
        WHERE coa.org_id = $1
          AND coa.business_unit_id = $2
          AND coa.account_type = $3
          AND coa.is_active = true
      `
      
      const params: any[] = [orgId, businessUnitId, accountType]
      
      if (subAccountType === 'Group') {
        whereClause += ` AND coa.is_group = true AND coa.parent_id IS NULL`
      } else if (subAccountType === 'Sub Group') {
        whereClause += ` AND coa.is_group = true AND coa.parent_id IS NOT NULL`
        // If parent account ID provided, filter by it
        if (parentAccountId) {
          whereClause += ` AND coa.parent_id = $4`
          params.push(parentAccountId)
        }
      } else if (subAccountType === 'Account') {
        whereClause += ` AND coa.is_group = false`
        // If parent account ID provided, filter by it
        if (parentAccountId) {
          whereClause += ` AND coa.parent_id = $4`
          params.push(parentAccountId)
        }
      }
      
      let query = `
        SELECT 
          coa.id,
          coa.code,
          coa.name_en,
          coa.name_ar,
          coa.account_type,
          coa.is_group,
          coa.parent_id,
          coa.created_at
        FROM chart_of_accounts coa
        ${whereClause}
        ORDER BY coa.code DESC
        LIMIT 1
      `
      
      const result = await this.pool.query(query, params)
      
      if (result.rows.length === 0) {
        console.log(`[FinanceCoaService] No last account found for BU ${businessUnitId}, type ${accountType}, subType ${subAccountType}, parentId ${parentAccountId || 'none'}`)
        return null
      }
      
      const lastAccount = result.rows[0]
      console.log(`[FinanceCoaService] Found last account: ${lastAccount.code} for BU ${businessUnitId}`)
      return lastAccount
    } catch (err: any) {
      console.error('[FinanceCoaService] Error fetching last account number:', err.message)
      throw err
    }
  }
}

/**
 * Express handler for Finance COA routes
 */
const service = new FinanceCoaService()
const database = new DatabaseService()
const addAccountService = new AddAccountService(database)

export default function financeCoaHandler(req: http.IncomingMessage, res: http.ServerResponse) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Org-Id')

  if (req.method === 'OPTIONS') {
    res.writeHead(200)
    res.end()
    return
  }

  const parsed = url.parse(req.url || '', true)
  const pathname = parsed.pathname || ''
  let segments = getPathSegments(pathname)

  console.log('[FinanceCoaHandler] Received request:', req.method, pathname)
  console.log('[FinanceCoaHandler] Parsed segments:', segments)

  // Remove the /finance prefix if present
  if (segments[0] === 'finance') {
    segments = segments.slice(1)
    console.log('[FinanceCoaHandler] Adjusted segments (removed prefix):', segments)
  }

  try {
    // GET /api/finance/chart-of-accounts
    if (req.method === 'GET' && segments[0] === 'chart-of-accounts' && segments.length === 1) {
      const businessUnitId = parsed.query.businessUnitId as string | undefined
      
      service
        .getChartOfAccountsByBU(businessUnitId)
        .then((accounts) => {
          console.log('[FinanceCoaHandler] Successfully fetched accounts')
          sendJson(res, { data: accounts, status: 'success' })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error:', err.message)
          sendError(res, err.message || 'Failed to fetch chart of accounts', 500)
        })
      return
    }

    // GET /api/finance/cash-bank-accounts - Get Cash & Bank posting accounts (AS1110)
    if (req.method === 'GET' && segments[0] === 'cash-bank-accounts' && segments.length === 1) {
      const businessUnitId = parsed.query.businessUnitId as string | undefined
      
      if (!businessUnitId) {
        sendError(res, 'businessUnitId query parameter is required', 400)
        return
      }
      
      service
        .getCashBankPostingAccounts(businessUnitId)
        .then((accounts) => {
          console.log('[FinanceCoaHandler] Successfully fetched Cash & Bank posting accounts')
          sendJson(res, { data: accounts, status: 'success' })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error:', err.message)
          sendError(res, err.message || 'Failed to fetch Cash & Bank accounts', 500)
        })
      return
    }

    // GET /api/finance/ap-accounts - Get Accounts Payable posting accounts (AS2110)
    if (req.method === 'GET' && segments[0] === 'ap-accounts' && segments.length === 1) {
      const businessUnitId = parsed.query.businessUnitId as string | undefined
      
      if (!businessUnitId) {
        sendError(res, 'businessUnitId query parameter is required', 400)
        return
      }
      
      service
        .getAccountsPayablePostingAccounts(businessUnitId)
        .then((accounts) => {
          console.log('[FinanceCoaHandler] Successfully fetched Accounts Payable posting accounts')
          sendJson(res, { data: accounts, status: 'success' })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error:', err.message)
          sendError(res, err.message || 'Failed to fetch Accounts Payable accounts', 500)
        })
      return
    }

    // GET /api/finance/ar-accounts - Get Accounts Receivable posting accounts (AS1120)
    if (req.method === 'GET' && segments[0] === 'ar-accounts' && segments.length === 1) {
      const businessUnitId = parsed.query.businessUnitId as string | undefined
      
      if (!businessUnitId) {
        sendError(res, 'businessUnitId query parameter is required', 400)
        return
      }
      
      service
        .getAccountsReceivablePostingAccounts(businessUnitId)
        .then((accounts) => {
          // Map to expected format: id, code, name_en, account_type
          const mappedAccounts = accounts.map((acc: any) => ({
            id: acc.id,
            code: acc.code,
            name_en: acc.nameEn,
            account_type: acc.accountType
          }))
          console.log('[FinanceCoaHandler] Successfully fetched Accounts Receivable posting accounts:', mappedAccounts.length)
          sendJson(res, { data: mappedAccounts, status: 'success' })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error:', err.message)
          sendError(res, err.message || 'Failed to fetch Accounts Receivable accounts', 500)
        })
      return
    }

    // GET /api/finance/cash-on-hand-accounts - Get Cash on Hand posting accounts for POS Terminal
    if (req.method === 'GET' && segments[0] === 'cash-on-hand-accounts' && segments.length === 1) {
      const businessUnitId = parsed.query.businessUnitId as string | undefined
      
      if (!businessUnitId) {
        sendError(res, 'businessUnitId query parameter is required', 400)
        return
      }
      
      service
        .getCashOnHandAccounts(businessUnitId)
        .then((accounts) => {
          console.log('[FinanceCoaHandler] Successfully fetched Cash on Hand posting accounts:', accounts.length)
          sendJson(res, { data: accounts, status: 'success' })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error:', err.message)
          sendError(res, err.message || 'Failed to fetch Cash on Hand accounts', 500)
        })
      return
    }

    // GET /api/finance/accounts - Get all GL accounts for dropdowns
    if (req.method === 'GET' && segments[0] === 'accounts' && segments.length === 1) {
      console.log('[FinanceCoaHandler] GET /api/finance/accounts')
      const orgId = parsed.query.org_id as string | undefined
      
      service
        .getChartOfAccountsByBU(undefined)
        .then((accounts) => {
          // Map to expected format: id, code, name_en, account_type
          const mappedAccounts = accounts.map((acc: any) => ({
            id: acc.id,
            code: acc.code,
            name_en: acc.nameEn,
            account_type: acc.accountType
          }))
          console.log('[FinanceCoaHandler] Successfully fetched GL accounts')
          sendJson(res, { data: mappedAccounts, status: 'success' })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error:', err.message)
          sendError(res, err.message || 'Failed to fetch GL accounts', 500)
        })
      return
    }

    // GET /api/finance/leaf-accounts - Get leaf accounts (is_group = false) for Customer GL Account dropdown
    if (req.method === 'GET' && segments[0] === 'leaf-accounts' && segments.length === 1) {
      console.log('[FinanceCoaHandler] GET /api/finance/leaf-accounts')
      const orgId = parsed.query.org_id as string | undefined
      console.log('[FinanceCoaHandler] orgId query param:', orgId)
      
      service
        .getLeafAccounts(orgId)
        .then((accounts) => {
          // Map to expected format: id, code, name_en, account_type
          const mappedAccounts = accounts.map((acc: any) => ({
            id: acc.id,
            code: acc.code,
            name_en: acc.nameEn,
            account_type: acc.accountType
          }))
          console.log('[FinanceCoaHandler] Successfully fetched leaf accounts:', mappedAccounts.length, 'for orgId:', orgId)
          sendJson(res, { data: mappedAccounts, status: 'success' })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error:', err.message)
          sendError(res, err.message || 'Failed to fetch leaf accounts', 500)
        })
      return
    }

    // GET /api/finance/coa/account-types-dropdown
    if (req.method === 'GET' && segments[0] === 'coa' && segments[1] === 'account-types-dropdown' && segments.length === 2) {
      console.log('[FinanceCoaHandler] GET /api/finance/coa/account-types-dropdown')
      
      addAccountService
        .getAccountTypesWithMetadata()
        .then((accountTypes) => {
          console.log('[FinanceCoaHandler] Successfully fetched account types')
          sendJson(res, {
            status: 'success',
            data: accountTypes,
            message: 'Account types retrieved successfully from coa_template_accounts'
          })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error fetching account types:', err.message)
          sendError(res, err.message || 'Failed to fetch account types', 500)
        })
      return
    }

    // GET /api/finance/coa/parent-accounts - Get parent accounts for dropdown
    if (req.method === 'GET' && segments[0] === 'coa' && segments[1] === 'parent-accounts' && segments.length === 2) {
      console.log('[FinanceCoaHandler] GET /api/finance/coa/parent-accounts')
      
      const orgId = parsed.query.org_id as string
      const businessUnitId = parsed.query.business_unit_id as string
      const accountType = parsed.query.account_type as string
      const subAccountType = parsed.query.sub_account_type as string

      console.log('[FinanceCoaHandler] Query params:', { orgId, businessUnitId, accountType, subAccountType })

      // Validate required parameters
      if (!orgId || !businessUnitId || !accountType || !subAccountType) {
        console.error('[FinanceCoaHandler] Missing required query parameters')
        sendError(res, 'Missing required query parameters: org_id, business_unit_id, account_type, sub_account_type', 400)
        return
      }

      // Validate sub_account_type
      if (!['Group', 'Sub Group', 'Account'].includes(subAccountType)) {
        console.error('[FinanceCoaHandler] Invalid sub_account_type:', subAccountType)
        sendError(res, 'Invalid sub_account_type. Must be: Group, Sub Group, or Account', 400)
        return
      }

      addAccountService
        .getParentAccountsForDropdown(orgId, businessUnitId, accountType, subAccountType as 'Group' | 'Sub Group' | 'Account')
        .then((parentAccounts) => {
          console.log('[FinanceCoaHandler] Successfully fetched parent accounts:', parentAccounts.length)
          sendJson(res, {
            status: 'success',
            data: parentAccounts,
            count: parentAccounts.length,
            message: `${parentAccounts.length} parent accounts retrieved successfully`
          })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error fetching parent accounts:', err.message)
          sendError(res, err.message || 'Failed to fetch parent accounts', 500)
        })
      return
    }

    // GET /api/finance/coa/last-account - Get the last existing account number for reference
    if (req.method === 'GET' && segments[0] === 'coa' && segments[1] === 'last-account' && segments.length === 2) {
      console.log('[FinanceCoaHandler] GET /api/finance/coa/last-account')
      
      const orgId = parsed.query.org_id as string
      const businessUnitId = parsed.query.business_unit_id as string
      const accountType = parsed.query.account_type as string
      const subAccountType = parsed.query.sub_account_type as string

      console.log('[FinanceCoaHandler] Query params:', { orgId, businessUnitId, accountType, subAccountType })

      // Validate required parameters
      if (!orgId || !businessUnitId || !accountType || !subAccountType) {
        console.error('[FinanceCoaHandler] Missing required query parameters for last account')
        sendError(res, 'Missing required query parameters: org_id, business_unit_id, account_type, sub_account_type', 400)
        return
      }

      // Validate sub_account_type
      if (!['Group', 'Sub Group', 'Account'].includes(subAccountType)) {
        console.error('[FinanceCoaHandler] Invalid sub_account_type:', subAccountType)
        sendError(res, 'Invalid sub_account_type. Must be: Group, Sub Group, or Account', 400)
        return
      }

      // Get optional parent account ID
      const parentAccountId = parsed.query.parent_account_id as string | undefined
      console.log('[FinanceCoaHandler] Fetching last account with params:', { businessUnitId, accountType, subAccountType, parentAccountId })

      service
        .getLastAccountNumber(businessUnitId, accountType, subAccountType as 'Group' | 'Sub Group' | 'Account', orgId, parentAccountId)
        .then((lastAccount) => {
          if (!lastAccount) {
            console.log('[FinanceCoaHandler] No last account found')
            sendJson(res, {
              status: 'success',
              data: null,
              message: 'No existing account found for this combination'
            })
            return
          }
          console.log('[FinanceCoaHandler] Successfully fetched last account:', lastAccount.code)
          sendJson(res, {
            status: 'success',
            data: lastAccount,
            message: 'Last account retrieved successfully'
          })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error fetching last account:', err.message)
          sendError(res, err.message || 'Failed to fetch last account', 500)
        })
      return
    }

    // GET /api/finance/coa/accounts/:id - Get single account for editing
    if (req.method === 'GET' && segments[0] === 'coa' && segments[1] === 'accounts' && segments.length === 3) {
      const accountId = segments[2]
      console.log('[FinanceCoaHandler] GET /coa/accounts/:id - Fetching account:', accountId)
      
      // Get org_id from headers (set by frontend)
      const orgId = (req.headers['x-org-id'] || req.headers['X-Org-Id'] || '') as string
      
      if (!orgId) {
        console.error('[FinanceCoaHandler] Missing org_id in headers')
        sendError(res, 'Missing organization ID in request headers', 400)
        return
      }
      
      addAccountService
        .getAccountForEdit(accountId, orgId)
        .then((account) => {
          if (!account) {
            console.warn('[FinanceCoaHandler] Account not found:', accountId)
            sendError(res, 'Account not found', 404)
            return
          }
          console.log('[FinanceCoaHandler] Successfully fetched account:', accountId)
          sendJson(res, {
            status: 'success',
            data: account,
            message: 'Account retrieved successfully'
          })
        })
        .catch((err: any) => {
          console.error('[FinanceCoaHandler] Error fetching account:', err.message)
          sendError(res, err.message || 'Failed to fetch account', 500)
        })
      return
    }

    // POST /api/finance/coa/accounts - Add new account
    if (req.method === 'POST' && segments[0] === 'coa' && segments[1] === 'accounts' && segments.length === 2) {
      console.log('[FinanceCoaHandler] POST /api/finance/coa/accounts - Adding new account')
      
      // Use Express-parsed body which is available in req.body
      // The express.json() middleware has already parsed the JSON body before this handler is called
      const onEnd = async () => {
        try {
          // Get the payload from Express-parsed body
          // The req object here is the Express Request object, not a raw Node.js stream
          const expressReq = req as any
          let payload = expressReq.body || {}
          
          console.log('[FinanceCoaHandler] Express parsed body:', payload)
          console.log('[FinanceCoaHandler] Request payload keys:', Object.keys(payload))
          
          let parsedPayload = payload
          if (typeof payload === 'string') {
            try {
              parsedPayload = JSON.parse(payload)
            } catch (parseErr) {
              console.error('[FinanceCoaHandler] Failed to parse payload:', parseErr)
              parsedPayload = {}
            }
          }
          
          if (!parsedPayload) {
            console.warn('[FinanceCoaHandler] No body received!')
            payload = {}
          }
          
          console.log('[FinanceCoaHandler] Parsed payload:', JSON.stringify(payload))
          
          // Call the add account service
          console.log('[FinanceCoaHandler] Calling addAccountService.addAccount...')
          const result = await addAccountService.addAccount(payload)
          
          console.log('[FinanceCoaHandler] Service result:', JSON.stringify(result))
          
          if (!result.success) {
            console.error('[FinanceCoaHandler] Add account failed:', result.message)
            // Return validation errors in a structured format
            sendJson(res, {
              status: 'error',
              message: result.message,
              errors: result.errors || [],
              errorCode: 'ACCOUNT_CREATION_FAILED',
              // Also parse errors into field-level errors for frontend
              fieldErrors: (result.errors || []).reduce((acc: any, errStr: string) => {
                const match = errStr.match(/^([^:]+):\s*(.*)$/)
                if (match) {
                  acc[match[1]] = match[2]
                }
                return acc
              }, {})
            }, 400)
            return
          }
          
          console.log('[FinanceCoaHandler] Account created successfully:', result.code)
          sendJson(res, {
            status: 'success',
            statusCode: 201,
            data: {
              account_id: result.account_id,
              code: result.code,
              message: result.message
            }
          }, 201)
        } catch (err: any) {
          console.error('[FinanceCoaHandler] Error handling POST /coa/accounts:', err.message)
          console.error('[FinanceCoaHandler] Stack trace:', err.stack)
          sendError(res, err.message || 'Failed to create account', 500)
        }
      }
      
      // Call onEnd immediately since Express has already parsed the body
      console.log('[FinanceCoaHandler] Calling onEnd immediately (Express already parsed body)')
      onEnd().catch((err: any) => {
        console.error('[FinanceCoaHandler] Error in onEnd:', err)
        sendError(res, err.message || 'Failed to create account', 500)
      })
      return
    }

    // PUT /api/finance/coa/accounts/:id - Update account
    if (req.method === 'PUT' && segments[0] === 'coa' && segments[1] === 'accounts' && segments.length === 3) {
      const accountId = segments[2]
      console.log('[FinanceCoaHandler] PUT /coa/accounts/:id - Updating account:', accountId)
      
      const onEnd = async () => {
        try {
          const expressReq = req as any
          let payload = expressReq.body || {}
          
          console.log('[FinanceCoaHandler] Express parsed body:', payload)
          
          let parsedPayload = payload
          if (typeof payload === 'string') {
            try {
              parsedPayload = JSON.parse(payload)
            } catch (parseErr) {
              console.error('[FinanceCoaHandler] Failed to parse payload:', parseErr)
              parsedPayload = {}
            }
          }
          
          console.log('[FinanceCoaHandler] Parsed payload for edit:', JSON.stringify(parsedPayload))
          
          // Call the edit account service
          console.log('[FinanceCoaHandler] Calling addAccountService.editAccount...')
          // Only pass hierarchy fields when explicitly included in the request body.
          // Omitting parent_id (e.g. status-only toggle) must NOT clear parent_id in the DB.
          const parentIdValue = Object.prototype.hasOwnProperty.call(parsedPayload, 'parent_id')
            ? (parsedPayload.parent_id || null)
            : undefined
          const accountNumberValue = Object.prototype.hasOwnProperty.call(parsedPayload, 'account_number')
            ? parsedPayload.account_number
            : undefined
          const accountTypeValue = Object.prototype.hasOwnProperty.call(parsedPayload, 'account_type')
            ? parsedPayload.account_type
            : undefined
          const subAccountTypeValue = Object.prototype.hasOwnProperty.call(parsedPayload, 'sub_account_type')
            ? parsedPayload.sub_account_type
            : undefined
          
          console.log('[FinanceCoaHandler] About to call editAccount with:', {
            parentId: parentIdValue,
            accountNumber: accountNumberValue,
            accountType: accountTypeValue,
            subAccountType: subAccountTypeValue
          })
          
          const result = await addAccountService.editAccount(
            accountId,
            parsedPayload.org_id,
            parsedPayload.business_unit_id,
            parsedPayload.name_en,
            parsedPayload.name_ar || undefined,
            parsedPayload.is_active !== false,
            parsedPayload.currency_code || 'USD',
            parsedPayload.description || undefined,
            parentIdValue,
            accountNumberValue,
            accountTypeValue,
            subAccountTypeValue
          )
          
          console.log('[FinanceCoaHandler] Service result:', JSON.stringify(result))
          
          if (!result.success) {
            console.error('[FinanceCoaHandler] Edit account failed:', result.message)
            sendJson(res, {
              status: 'error',
              message: result.message,
              errors: [result.message],
              errorCode: 'ACCOUNT_UPDATE_FAILED',
              fieldErrors: { general: result.message }
            }, 400)
            return
          }
          
          console.log('[FinanceCoaHandler] Account updated successfully:', result.code)
          sendJson(res, {
            status: 'success',
            statusCode: 200,
            data: {
              account_id: result.account_id,
              code: result.code,
              message: result.message
            }
          }, 200)
        } catch (err: any) {
          console.error('[FinanceCoaHandler] Error handling PUT /coa/accounts/:id:', err.message)
          console.error('[FinanceCoaHandler] Stack trace:', err.stack)
          sendError(res, err.message || 'Failed to update account', 500)
        }
      }
      
      console.log('[FinanceCoaHandler] Calling onEnd immediately for PUT request')
      onEnd().catch((err: any) => {
        console.error('[FinanceCoaHandler] Error in onEnd:', err)
        sendError(res, err.message || 'Failed to update account', 500)
      })
      return
    }

    // DELETE /api/finance/coa/accounts/:id - Delete account
    if (req.method === 'DELETE' && segments[0] === 'coa' && segments[1] === 'accounts' && segments.length === 3) {
      const accountId = segments[2]
      console.log('[FinanceCoaHandler] DELETE /coa/accounts/:id - Deleting account:', accountId)
      
      // Get org_id from headers (set by frontend)
      const orgId = (req.headers['x-org-id'] || req.headers['X-Org-Id'] || '') as string
      
      if (!orgId) {
        console.error('[FinanceCoaHandler] Missing org_id in headers')
        sendError(res, 'Missing organization ID in request headers', 400)
        return
      }

      const onEnd = async () => {
        try {
          // Get the business_unit_id from request body
          const expressReq = req as any
          let payload = expressReq.body || {}
          
          console.log('[FinanceCoaHandler] DELETE body payload:', JSON.stringify(payload))
          console.log('[FinanceCoaHandler] DELETE expressReq.body:', JSON.stringify(expressReq.body))
          
          let businessUnitId = payload.business_unit_id

          // If business_unit_id not in body, fetch it from the account
          if (!businessUnitId) {
            console.log('[FinanceCoaHandler] business_unit_id not in body, fetching from account...')
            const accountQuery = `
              SELECT business_unit_id 
              FROM chart_of_accounts 
              WHERE id = $1 AND org_id = $2
            `
            const accountResult = await (addAccountService as any).database.query(accountQuery, [accountId, orgId])
            if (accountResult.rows.length > 0) {
              businessUnitId = accountResult.rows[0].business_unit_id
              console.log('[FinanceCoaHandler] Retrieved business_unit_id from account:', businessUnitId)
            }
          }

          if (!businessUnitId) {
            console.error('[FinanceCoaHandler] Missing business_unit_id in body or account')
            sendError(res, 'Missing business_unit_id', 400)
            return
          }

          console.log('[FinanceCoaHandler] Calling addAccountService.deleteAccount...')
          const result = await addAccountService.deleteAccount(accountId, orgId, businessUnitId)
          
          console.log('[FinanceCoaHandler] Service result:', JSON.stringify(result))
          
          if (!result.success) {
            console.error('[FinanceCoaHandler] Delete account failed:', result.message)
            sendError(res, result.message || 'Failed to delete account', 400)
            return
          }

          console.log('[FinanceCoaHandler] Account deleted successfully:', result.code)
          sendJson(res, {
            status: 'success',
            message: result.message,
            data: {
              account_id: accountId,
              code: result.code
            }
          }, 200)
        } catch (err: any) {
          console.error('[FinanceCoaHandler] Error handling DELETE /coa/accounts/:id:', err.message)
          console.error('[FinanceCoaHandler] Stack trace:', err.stack)
          sendError(res, err.message || 'Failed to delete account', 500)
        }
      }
      
      console.log('[FinanceCoaHandler] Calling onEnd immediately for DELETE request')
      onEnd().catch((err: any) => {
        console.error('[FinanceCoaHandler] Error in onEnd:', err)
        sendError(res, err.message || 'Failed to delete account', 500)
      })
      return
    }

    // POST /api/finance/opening-balance - Create opening balance entry
    if (req.method === 'POST' && segments[0] === 'opening-balance' && segments.length === 1) {
      console.log('[FinanceCoaHandler] POST /opening-balance - Creating opening balance entry')
      
      const onEnd = async () => {
        try {
          const expressReq = req as any
          const rawBody = expressReq.body
          let payload: any = rawBody || {}
          if (typeof payload === 'string') {
            try {
              payload = JSON.parse(payload)
            } catch {
              payload = {}
            }
          }
          if (payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object') {
            payload = payload.data
          }
          const deepVoucherNo = (() => {
            const candidates: any[] = []
            if (payload && typeof payload === 'object') {
              candidates.push(payload)
              if (payload.data && typeof payload.data === 'object') candidates.push(payload.data)
              if (payload.payload && typeof payload.payload === 'object') candidates.push(payload.payload)
              if (payload.body && typeof payload.body === 'object') candidates.push(payload.body)
            }
            for (const item of candidates) {
              const value = String(item?.voucherNo || item?.voucher_no || item?.voucher_number || '').trim()
              if (value) return value
            }
            return ''
          })()
          const headerVoucherNo = String(
            (req.headers['x-voucher-no'] as string) ||
            (req.headers['x-voucher-number'] as string) ||
            ''
          ).trim()
          const originalUrl = String((expressReq as any).originalUrl || req.url || '')
          const parsedOriginal = url.parse(originalUrl, true)
          const rawReqUrl = String((req as any).originalUrl || (req as any).url || '')
          const rawExpressUrl = String((expressReq as any).url || '')
          const queryAliasVoucherNo = String(
            (expressReq.query as any)?.voucher_no ||
            (expressReq.query as any)?.voucher_number ||
            (parsed.query as any)?.voucher_no ||
            (parsed.query as any)?.voucher_number ||
            (parsedOriginal.query as any)?.voucher_no ||
            (parsedOriginal.query as any)?.voucher_number ||
            ''
          ).trim()
          const rawUrlVoucherNo = (() => {
            const source = `${originalUrl}&${rawReqUrl}&${rawExpressUrl}`
            const match = source.match(/[?&](voucherNo|voucher_no|voucher_number)=([^&]+)/i)
            const encoded = match?.[2] || ''
            if (!encoded) return ''
            try {
              return decodeURIComponent(encoded).trim()
            } catch {
              return String(encoded).trim()
            }
          })()
          const refererVoucherNo = (() => {
            const source = String((req.headers['referer'] as string) || '')
            const match = source.match(/[?&](voucherNo|voucher_no|voucher_number)=([^&]+)/i)
            const encoded = match?.[2] || ''
            if (!encoded) return ''
            if (!match?.[1]) return ''
            try {
              return decodeURIComponent(encoded).trim()
            } catch {
              return String(encoded).trim()
            }
          })()
          const queryVoucherNo = String(
            (
              expressReq.query?.voucherNo ||
              parsed.query?.voucherNo ||
              (parsedOriginal.query?.voucherNo as string) ||
              queryAliasVoucherNo ||
              rawUrlVoucherNo ||
              refererVoucherNo ||
              ''
            ) as string
          ).trim()
          const bodyVoucherNo = String(payload.voucherNo || payload.voucher_no || payload.voucher_number || '').trim()
          const requestedVoucherNo = String(bodyVoucherNo || deepVoucherNo || queryVoucherNo || headerVoucherNo || '').trim()
          
          console.log('[FinanceCoaHandler] Opening balance payload:', JSON.stringify(payload))
          console.log('[FinanceCoaHandler] Voucher resolution:', {
            bodyVoucherNo,
            queryVoucherNo,
            headerVoucherNo,
            requestedVoucherNo
          })
          
          // Validate required fields
          if (!payload.orgId) throw new Error('Organization ID is required')
          if (!payload.businessUnitId) throw new Error('Business Unit ID is required')
          if (!payload.transactionDate) throw new Error('Transaction date is required')
          if (!requestedVoucherNo) {
            throw new Error('Voucher number from frontend document sequencing is required')
          }
          if (!payload.lines || payload.lines.length === 0) {
            throw new Error('At least one journal line is required')
          }

          // Convert lines to JSONB format
          const linesJson = JSON.stringify(payload.lines)

          // Call stored procedure (8-parameter signature) using UI voucher directly
          const result = await database.query(
            `SELECT * FROM sp_create_opening_balance(
              $1::UUID,
              $2::UUID,
              $3::UUID,
              $4::DATE,
              $5::TEXT,
              $6::UUID,
              $7::JSONB,
              $8::VARCHAR
            )`,
            [
              payload.orgId,
              payload.businessUnitId,
              payload.branchId || null,
              payload.transactionDate,
              payload.remarks || 'Opening Balance Entry',
              payload.createdBy || null,
              linesJson,
              requestedVoucherNo
            ]
          )

          if (!result.rows || result.rows.length === 0) {
            throw new Error('Failed to create opening balance')
          }

          const response = result.rows[0]
          const dbVoucher = String(response.voucher_number || response.voucher_no || '').trim()
          if (dbVoucher && dbVoucher !== requestedVoucherNo) {
            throw new Error(`Voucher mismatch: UI sent "${requestedVoucherNo}" but DB generated "${dbVoucher}"`)
          }
          const openingBalanceId = response.opening_balance_id || response.id || null

          // Check if stored procedure returned an error
          if (!response.success || response.opening_balance_id === null) {
            sendError(res, response.message || 'Failed to create opening balance', 400)
            return
          }

          console.log('[FinanceCoaHandler] Opening balance created successfully:', {
            openingBalanceId,
            voucherNo: requestedVoucherNo
          })

          sendJson(res, {
            id: openingBalanceId,
            opening_balance_id: openingBalanceId,
            journalId: openingBalanceId,
            journal_id: openingBalanceId,
            voucherNo: requestedVoucherNo,
            voucher_no: requestedVoucherNo,
            voucher_number: requestedVoucherNo,
            totalDebit: response.total_debit,
            total_debit: response.total_debit,
            totalCredit: response.total_credit,
            total_credit: response.total_credit,
            status: response.status,
            message: response.message
          }, 200)
        } catch (err: any) {
          console.error('[FinanceCoaHandler] Error creating opening balance:', err.message)
          const errorMsg = (err instanceof Error ? err.message : String(err)) || 'Failed to create opening balance'
          sendError(res, errorMsg, 400)
        }
      }

      console.log('[FinanceCoaHandler] Processing POST /opening-balance')
      onEnd().catch((err: any) => {
        console.error('[FinanceCoaHandler] Error in onEnd:', err)
        sendError(res, err.message || 'Failed to create opening balance', 500)
      })
      return
    }

    // 404 for unknown routes
    sendError(res, 'Not Found', 404)
  } catch (err: any) {
    console.error('[FinanceCoaHandler] Unhandled error:', err)
    sendError(res, err.message || 'Internal Server Error', 500)
  }
}
