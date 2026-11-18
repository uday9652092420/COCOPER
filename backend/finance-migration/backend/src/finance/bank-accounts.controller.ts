/**
 * File: backend/src/finance/bank-accounts.controller.ts
 * Purpose: Express route handlers for Bank & Cash Accounts CRUD operations
 * 
 * Function naming conventions for automatic route mapping:
 * - listBankAccounts => GET /
 * - getBankAccount => GET /:id  
 * - createBankAccount => POST /
 * - updateBankAccount => PUT /:id
 * - deleteBankAccount => DELETE /:id
 */

import express from 'express'
import { Pool } from 'pg'

/**
 * Bank Accounts Service
 */
class BankAccountsService {
  private pool: Pool

  constructor() {
    const connectionString =
      process.env.DATABASE_URL ||
      `postgresql://${process.env.DB_USER || 'myuser'}:${process.env.DB_PASSWORD || 'P@ssw0rd'}@${process.env.DB_HOST || '192.168.1.252'}:${process.env.DB_PORT || 5433}/${process.env.DB_NAME || 'maipro_erp'}`

    this.pool = new Pool({
      connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,  // Increased from 2000 to 5000ms for better reliability
    })

    this.pool.on('error', (err: unknown) => {
      console.error('[BankAccountsService] Unexpected error on idle client', err)
    })

    console.log('[BankAccountsService] Initializing connection pool...')
    // Initialize procedures asynchronously without blocking
    this.initializeProcedures().catch(err => {
      console.error('[BankAccountsService] Background procedure initialization error:', err.message)
      // Don't throw - let service continue running
    })
  }

  /**
   * Initialize bank account stored procedures
   */
  private async initializeProcedures() {
    try {
      const fs = await import('fs')
      const path = await import('path')
      
      // Read the FIXED procedures file
      const sqlFilePath = path.join(process.cwd(), 'BANK_ACCOUNTS_PROCEDURES_FIXED.sql')
      console.log('[BankAccountsService] Looking for procedures file at:', sqlFilePath)
      
      if (!fs.default.existsSync(sqlFilePath)) {
        console.warn('[BankAccountsService] Procedures file not found, trying alternate path...')
        // Try alternative paths
        const altPaths = [
          path.join(process.cwd(), 'backend', 'BANK_ACCOUNTS_PROCEDURES_FIXED.sql'),
          path.join(process.cwd(), '..', 'BANK_ACCOUNTS_PROCEDURES_FIXED.sql'),
          '/workspace/GulfERPPro/BANK_ACCOUNTS_PROCEDURES_FIXED.sql'
        ]
        
        let found = false
        for (const altPath of altPaths) {
          if (fs.default.existsSync(altPath)) {
            console.log('[BankAccountsService] Found procedures file at:', altPath)
            const sql = fs.default.readFileSync(altPath, 'utf8')
            const client = await this.pool.connect()
            try {
              console.log('[BankAccountsService] Executing bank account procedures...')
              await client.query(sql)
              console.log('✅ [BankAccountsService] Bank account procedures initialized successfully')
              found = true
              break
            } finally {
              client.release()
            }
          }
        }
        
        if (!found) {
          console.warn('[BankAccountsService] Procedures file not found in any expected location')
        }
        return
      }

      const sql = fs.default.readFileSync(sqlFilePath, 'utf8')
      
      const client = await this.pool.connect()
      try {
        console.log('[BankAccountsService] Executing bank account procedures from:', sqlFilePath)
        await client.query(sql)
        console.log('✅ [BankAccountsService] Bank account procedures initialized successfully')
      } finally {
        client.release()
      }
    } catch (err: any) {
      console.error('[BankAccountsService] Error initializing procedures:', err.message)
      console.error('[BankAccountsService] Stack:', err.stack)
      // Don't throw - let the service still run, procedures might already exist
    }
  }

  /**
   * Generate a v4 UUID
   */
  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0,
        v = c === 'x' ? r : (r & 0x3) | 0x8
      return v.toString(16)
    })
  }

  /**
   * Create bank account using stored procedure
   */
  async createBankAccount(payload: any, userId: string): Promise<any> {
    try {
      // CRITICAL: Never pass empty string for UUID columns
      // Convert empty string → null | keep valid UUID | keep null
      let bankName = null
      
      if (payload.bankName && payload.bankName.trim && payload.bankName.trim() !== '') {
        // Valid UUID string provided
        bankName = payload.bankName.trim()
      } else if (payload.bankName && typeof payload.bankName === 'string' && payload.bankName.length > 0) {
        // Might be a UUID without trim method
        bankName = payload.bankName
      }
      // else: leave as null (empty string, null, or undefined all become null)
      
      console.log('[BankAccountsService] Creating bank account with bankName:', bankName, '(converted from:', payload.bankName, ')')

      const result = await this.pool.query(
        `SELECT * FROM sp_create_bank_account($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          payload.orgId,
          payload.businessUnitId,
          payload.name,
          payload.accountNumber,
          bankName,
          payload.type || 'Bank',
          payload.currency || 'USD',
          payload.status || 'Active',
          userId || this.generateUUID()
        ]
      )

      console.log('[BankAccountsService] Stored procedure result:', result.rows)

      if (!result.rows || result.rows.length === 0) {
        throw new Error('No response from stored procedure')
      }

      const row = result.rows[0]
      console.log('[BankAccountsService] SP result row:', row)

      if (row.success === false) {
        throw new Error(row.message || 'Failed to create bank account')
      }

      console.log(`[BankAccountsService] Bank account created: ${row.id}`)
      return {
        id: row.id,
        message: row.message || 'Bank account created successfully',
        status: 'success'
      }
    } catch (err: any) {
      console.error('[BankAccountsService] Error creating bank account:', err.message)
      console.error('[BankAccountsService] Full error:', err)
      throw err
    }
  }

  /**
   * Get all bank accounts
   */
  async getBankAccounts(orgId?: string, businessUnitId?: string, status?: string): Promise<any[]> {
    try {
      console.log('[BankAccountsService] getBankAccounts called with params:', { orgId, businessUnitId, status })
      const result = await this.pool.query(
        `SELECT * FROM sp_get_bank_accounts($1, $2, $3)`,
        [orgId, businessUnitId, status]
      )

      console.log(`[BankAccountsService] Fetched ${result.rows.length} bank accounts`)
      console.log('[BankAccountsService] Query result columns:', result.fields ? result.fields.map((f: any) => f.name) : 'N/A')
      
      if (result.rows.length > 0) {
        console.log('[BankAccountsService] First row:', JSON.stringify(result.rows[0], null, 2))
        console.log('[BankAccountsService] First row columns:', Object.keys(result.rows[0]))
        console.log('[BankAccountsService] First row - bank_name value:', result.rows[0].bank_name)
        console.log('[BankAccountsService] First row - bank_name type:', typeof result.rows[0].bank_name)
      }
      return result.rows
    } catch (err: any) {
      console.error('[BankAccountsService] Error fetching bank accounts:', err.message)
      console.error('[BankAccountsService] Error code:', err.code)
      console.error('[BankAccountsService] Error detail:', err.detail)
      throw err
    }
  }

  /**
   * Get bank account by id
   */
  async getBankAccountById(id: string): Promise<any> {
    try {
      const result = await this.pool.query(
        `SELECT * FROM sp_get_bank_account_by_id($1)`,
        [id]
      )

      if (result.rows.length === 0) {
        throw new Error('Bank account not found')
      }

      console.log(`[BankAccountsService] Fetched bank account: ${id}`)
      return result.rows[0]
    } catch (err: any) {
      console.error('[BankAccountsService] Error fetching bank account:', err.message)
      throw err
    }
  }

  /**
   * Update bank account using stored procedure
   */
  async updateBankAccount(id: string, payload: any, userId: string): Promise<any> {
    try {
      // CRITICAL: Never pass empty string for UUID columns
      // Convert empty string → null | keep valid UUID | keep null
      let bankName = null
      
      if (payload.bankName && payload.bankName.trim && payload.bankName.trim() !== '') {
        // Valid UUID string provided
        bankName = payload.bankName.trim()
      } else if (payload.bankName && typeof payload.bankName === 'string' && payload.bankName.length > 0) {
        // Might be a UUID without trim method
        bankName = payload.bankName
      }
      // else: leave as null (empty string, null, or undefined all become null)
      
      console.log('[BankAccountsService] updateBankAccount - bankName input:', payload.bankName, '-> converted to:', bankName, '(type:', typeof bankName, ')')
      
      const result = await this.pool.query(
        `SELECT * FROM sp_update_bank_account($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          id,
          payload.name,
          payload.accountNumber,
          bankName,
          payload.type,
          payload.currency,
          payload.status,
          userId
        ]
      )

      const row = result.rows[0]
      if (!row.success) {
        throw new Error(row.message)
      }

      console.log(`[BankAccountsService] Bank account updated: ${id}`)
      return {
        id,
        message: row.message,
        status: 'success'
      }
    } catch (err: any) {
      console.error('[BankAccountsService] Error updating bank account:', err.message)
      throw err
    }
  }

  /**
   * Delete bank account using stored procedure
   */
  async deleteBankAccount(id: string): Promise<any> {
    try {
      const result = await this.pool.query(
        `SELECT * FROM sp_delete_bank_account($1)`,
        [id]
      )

      const row = result.rows[0]
      if (!row.success) {
        throw new Error(row.message)
      }

      console.log(`[BankAccountsService] Bank account deleted: ${id}`)
      return {
        id,
        message: row.message,
        status: 'success'
      }
    } catch (err: any) {
      console.error('[BankAccountsService] Error deleting bank account:', err.message)
      throw err
    }
  }
}

let service: BankAccountsService | null = null

/**
 * Initialize service with database connection
 */
async function getService(): Promise<BankAccountsService> {
  if (!service) {
    try {
      service = new BankAccountsService()
      console.log('[Bank Accounts Controller] Service initialized successfully')
    } catch (err: any) {
      console.error('[Bank Accounts Controller] Failed to initialize service:', err?.message || err)
      throw new Error('Database service initialization failed: ' + err?.message)
    }
  }
  return service
}

/**
 * GET /finance/bank-accounts - Get all bank accounts
 */
export const listBankAccounts = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Bank Accounts Controller] GET / - listBankAccounts called')
    const svc = await getService()
    const orgId = req.query.orgId as string | undefined
    const businessUnitId = req.query.businessUnitId as string | undefined
    const status = req.query.status as string | undefined
    const bankAccounts = await svc.getBankAccounts(orgId, businessUnitId, status)
    res.json({ data: bankAccounts, status: 'success' })
  } catch (err: any) {
    console.error('[Bank Accounts Controller] listBankAccounts error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get bank accounts', status: 'error' })
  }
}

/**
 * GET /finance/bank-accounts/:id - Get single bank account
 */
export const getBankAccount = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Bank Accounts Controller] GET /:id - getBankAccount called')
    const svc = await getService()
    const id = req.params.id
    const bankAccount = await svc.getBankAccountById(id)
    res.json({ data: bankAccount, status: 'success' })
  } catch (err: any) {
    console.error('[Bank Accounts Controller] getBankAccount error:', err?.message || err)
    res.status(err?.statusCode || 404).json({ error: err?.message || 'Bank account not found', status: 'error' })
  }
}

/**
 * POST /finance/bank-accounts - Create bank account
 */
export const createBankAccount = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Bank Accounts Controller] POST / - createBankAccount')
    console.log('[Bank Accounts Controller] Request body:', req.body)
    
    // Validate required fields
    if (!req.body.name || req.body.name.trim() === '') {
      res.status(400).json({ error: 'Account name is required', status: 'error' })
      return
    }
    if (!req.body.accountNumber || req.body.accountNumber.trim() === '') {
      res.status(400).json({ error: 'Account number is required', status: 'error' })
      return
    }
    
    // CRITICAL: Ensure bankName is never an empty string (NULL is OK for updates, UUID is OK, empty string is NOT OK)
    if (req.body.bankName === '') {
      console.error('[Bank Accounts Controller] CRITICAL: bankName is empty string - rejecting to prevent UUID error')
      res.status(400).json({ error: 'Bank Name (Chart Account) cannot be empty string. Please select a valid chart account.', status: 'error' })
      return
    }
    
    if (req.body.bankName && req.body.bankName.trim && req.body.bankName.trim() === '') {
      console.error('[Bank Accounts Controller] CRITICAL: bankName is whitespace-only string - converting to null')
      req.body.bankName = null
    }
    
    // For CREATE, bankName should be provided (not null)
    if (!req.body.bankName) {
      console.error('[Bank Accounts Controller] bankName is missing or null for CREATE')
      res.status(400).json({ error: 'Bank Name (Chart Account) is required', status: 'error' })
      return
    }
    
    const svc = await getService()
    const result = await svc.createBankAccount(req.body, req.body.userId || '')
    res.status(201).json({ data: result, status: 'success' })
  } catch (err: any) {
    console.error('[Bank Accounts Controller] createBankAccount error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to create bank account', status: 'error' })
  }
}

/**
 * PUT /finance/bank-accounts/:id - Update bank account
 */
export const updateBankAccount = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Bank Accounts Controller] PUT /:id - updateBankAccount')
    console.log('[Bank Accounts Controller] Request body:', req.body)
    
    // Validate required fields
    if (!req.body.name || req.body.name.trim() === '') {
      res.status(400).json({ error: 'Account name is required', status: 'error' })
      return
    }
    if (!req.body.accountNumber || req.body.accountNumber.trim() === '') {
      res.status(400).json({ error: 'Account number is required', status: 'error' })
      return
    }
    
    // CRITICAL: Ensure bankName is never an empty string (NULL is OK, UUID is OK, empty string is NOT OK)
    if (req.body.bankName === '') {
      console.error('[Bank Accounts Controller] CRITICAL: bankName is empty string - rejecting to prevent UUID error')
      res.status(400).json({ error: 'Bank Name (Chart Account) cannot be empty string. Please select a valid chart account or leave blank.', status: 'error' })
      return
    }
    
    if (req.body.bankName && req.body.bankName.trim && req.body.bankName.trim() === '') {
      console.error('[Bank Accounts Controller] CRITICAL: bankName is whitespace-only string - converting to null')
      req.body.bankName = null
    }
    
    const svc = await getService()
    const id = req.params.id
    const result = await svc.updateBankAccount(id, req.body, req.body.userId || '')
    res.json({ data: result, status: 'success' })
  } catch (err: any) {
    console.error('[Bank Accounts Controller] updateBankAccount error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to update bank account', status: 'error' })
  }
}

/**
 * DELETE /finance/bank-accounts/:id - Delete bank account
 */
export const deleteBankAccount = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Bank Accounts Controller] DELETE /:id - deleteBankAccount')
    const svc = await getService()
    const id = req.params.id
    const result = await svc.deleteBankAccount(id)
    res.json({ data: result, status: 'success' })
  } catch (err: any) {
    console.error('[Bank Accounts Controller] deleteBankAccount error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to delete bank account', status: 'error' })
  }
}

