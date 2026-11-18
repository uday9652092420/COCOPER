/**
 * File: backend/src/finance/account-types.controller.ts
 * Purpose: REST API endpoints to fetch account types and sub-account types
 *
 * Endpoints:
 * - GET /api/account-types - Returns all account types with ranges (from coa_template_accounts)
 * - GET /api/sub-account-types - Returns all sub account types
 */

import http from 'http'
import url from 'url'
import { AddAccountService } from './add-account.service'
import { DatabaseService } from '../database/database.service'

/**
 * AccountType definition with metadata
 */
interface AccountType {
  id: string
  name: string
  prefix: string
  start: number
  end: number
}

/**
 * SubAccountType definition
 */
interface SubAccountType {
  id: string
  name: string
  description?: string
}

/**
 * Standard sub account types used across the ERP system
 */
const SUB_ACCOUNT_TYPES: SubAccountType[] = [
  { id: 'Group', name: 'Group', description: 'Parent group account' },
  { id: 'Sub Group', name: 'Sub Group', description: 'Sub-group account' },
  { id: 'Account', name: 'Account', description: 'Leaf account' }
]

/**
 * Initialize services lazily (on first request)
 */
let addAccountService: AddAccountService | null = null

async function getAddAccountService(): Promise<AddAccountService> {
  if (!addAccountService) {
    const db = new DatabaseService()
    addAccountService = new AddAccountService(db)
  }
  return addAccountService
}

/**
 * createHandler
 * Purpose: Return a Node.js HTTP request handler for account types endpoints.
 */
/**
 * createHandler
 * Purpose: Return a Node.js HTTP request handler for account types endpoints.
 */
export function createHandler() {
  return async function handler(req: http.IncomingMessage, res: http.ServerResponse) {
    const parsed = url.parse(req.url || '', true)
    const pathname = (parsed.pathname || '').replace(/\/+$/, '')
    
    // Parse path segments
    let segments = pathname
      .split('/')
      .filter((s) => s.length > 0)

    console.log('[AccountTypesController] Received request:', req.method, pathname)
    console.log('[AccountTypesController] Parsed segments:', segments)

    // Determine which endpoint is being called and remove the prefix
    let isSubAccountTypes = false
    if (segments[0] === 'account-types') {
      segments = segments.slice(1)
      console.log('[AccountTypesController] Adjusted segments (removed account-types prefix):', segments)
    } else if (segments[0] === 'sub-account-types') {
      isSubAccountTypes = true
      segments = segments.slice(1)
      console.log('[AccountTypesController] Adjusted segments (removed sub-account-types prefix):', segments)
    }

    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

    if (req.method === 'OPTIONS') {
      res.writeHead(200)
      res.end()
      return
    }

    try {
      // GET / (segments.length === 0 after prefix removal)
      if (req.method === 'GET' && segments.length === 0) {
        if (isSubAccountTypes) {
          // Return sub-account types
          console.log('[AccountTypesController] GET /sub-account-types - Fetching sub-account types')
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({
            data: SUB_ACCOUNT_TYPES,
            status: 'success',
            message: 'Sub-account types retrieved successfully'
          }))
          return
        } else {
          // Return account types from database
          const service = await getAddAccountService()
          console.log('[AccountTypesController] GET /account-types - Fetching account types')
          
          const accountTypes = await service.getAccountTypesWithMetadata()
          console.log('[AccountTypesController] Successfully fetched', accountTypes.length, 'account types')
          
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({
            data: accountTypes,
            status: 'success',
            message: 'Account types retrieved successfully from coa_template_accounts'
          }))
          return
        }
      }

      // 404 for unknown endpoints
      console.log('[AccountTypesController] 404 - No matching route for segments:', segments)
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'Not found', status: 'error' }))
    } catch (err: any) {
      console.error('[AccountTypesController] Error:', err.message, err.stack)
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        error: err.message || 'Failed to fetch account types',
        status: 'error'
      }))
    }
  }
}

