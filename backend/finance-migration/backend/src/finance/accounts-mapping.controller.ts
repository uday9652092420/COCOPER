/**
 * File: backend/src/finance/accounts-mapping.controller.ts
 * Purpose: Express route handlers for Accounts Mapping operations
 * 
 * Routes mounted at: /api/finance/accounts-mapping
 */

import express from 'express'
import { DatabaseService } from '../database/database.service.js'
import { AccountsMappingRepository } from './accounts-mapping.repository.js'
import { AccountsMappingService } from './accounts-mapping.service.js'

let service: AccountsMappingService | null = null

/**
 * Initialize service with database connection
 */
async function getService(): Promise<AccountsMappingService> {
  if (!service) {
    try {
      const db = new DatabaseService()
      const repository = new AccountsMappingRepository(db)
      service = new AccountsMappingService(repository)
      console.log('[Accounts Mapping Controller] Service initialized successfully')
    } catch (err: any) {
      console.error('[Accounts Mapping Controller] Failed to initialize service:', err?.message || err)
      throw new Error('Database service initialization failed: ' + err?.message)
    }
  }
  return service
}

/**
 * GET /api/finance/accounts-mapping/grid/:businessUnitId
 * Get account mapping grid data for a business unit
 */
export const getAccountsMappingGrid = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const { businessUnitId } = req.params

    console.log(`[Controller] GET /grid/:${businessUnitId}`)

    if (!businessUnitId) {
      console.error('[Controller] Missing businessUnitId parameter')
      return res.status(400).json({
        error: 'Missing businessUnitId parameter',
        status: 'error'
      })
    }

    const svc = await getService()
    const data = await svc.getAccountsMappingGrid(businessUnitId as string)

    console.log(`[Controller] Returning ${data.length} mappings`)
    res.status(200).json(data)
  } catch (err: any) {
    console.error('[Controller] Error fetching account mappings:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to fetch account mappings'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      error: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}

/**
 * GET /api/finance/chart-of-accounts/:businessUnitId
 * Get chart of accounts filtered by business unit (where group = false)
 * Ordered by account_mapping_id
 */
export const getChartOfAccountsByBusinessUnit = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const { businessUnitId } = req.params

    console.log(`[Controller] GET /chart-of-accounts/${businessUnitId}`)

    if (!businessUnitId) {
      console.error('[Controller] Missing businessUnitId parameter')
      return res.status(400).json({
        error: 'Missing businessUnitId parameter',
        status: 'error'
      })
    }

    const svc = await getService()
    const data = await svc.getChartOfAccountsByBusinessUnit(businessUnitId as string)

    console.log(`[Controller] Returning ${data.length} accounts for BU: ${businessUnitId}`)
    res.status(200).json(data)
  } catch (err: any) {
    console.error('[Controller] Error fetching chart of accounts by business unit:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to fetch chart of accounts'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      error: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}

/**
export const getChartOfAccounts = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    console.log(`[Controller] GET /chart-of-accounts`)

    const svc = await getService()
    const data = await svc.getChartOfAccounts()

    console.log(`[Controller] Returning ${data.length} accounts`)
    res.status(200).json(data)
  } catch (err: any) {
    console.error('[Controller] Error fetching chart of accounts:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to fetch chart of accounts'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      error: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}

/**
 * POST /api/finance/accounts-mapping/save
 * Save account mapping using accountMappingId
 * Payload: { businessUnitId, accountMappingId, accountId }
 */
export const saveAccountMapping = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const { businessUnitId, accountMappingId, accountId } = req.body

    console.log(`[Controller] POST /save`)
    console.log(`[Controller] Request body:`, JSON.stringify({ businessUnitId, accountMappingId, accountId }, null, 2))

    if (!businessUnitId || !accountMappingId || !accountId) {
      console.error('[Controller] Missing required fields:', { businessUnitId: !!businessUnitId, accountMappingId: !!accountMappingId, accountId: !!accountId })
      return res.status(400).json({
        message: 'Missing required fields: businessUnitId, accountMappingId, accountId',
        status: 'error'
      })
    }

    const svc = await getService()
    const result = await svc.saveAccountMapping(businessUnitId, accountMappingId, accountId)

    console.log('[Controller] ✅ Account mapping saved successfully')
    res.status(200).json({
      success: true,
      accountId: result.accountId,
      status: 'success',
      message: 'Account mapping saved successfully'
    })
  } catch (err: any) {
    console.error('[Controller] Error saving account mapping:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to save account mapping'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      message: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}

/**
 * PUT /api/finance/accounts-mapping/:businessUnitId/:accountCode
 * Update account mapping
 */
export const updateAccountMapping = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const { businessUnitId, accountCode } = req.params
    const data = req.body

    console.log(`[Controller] PUT /${businessUnitId}/${accountCode}`)
    console.log(`[Controller] Request body:`, JSON.stringify(data, null, 2))

    if (!businessUnitId || !accountCode) {
      console.error('[Controller] Missing required parameters')
      return res.status(400).json({
        error: 'Missing businessUnitId or accountCode parameter',
        status: 'error'
      })
    }

    const svc = await getService()
    await svc.updateAccountMapping(businessUnitId as string, accountCode as string, data)

    console.log('[Controller] Account mapping updated successfully')
    res.status(200).json({ message: 'Account mapping updated successfully', status: 'success' })
  } catch (err: any) {
    console.error('[Controller] Error updating account mapping:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to update account mapping'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      error: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}

/**
 * GET /api/finance/income-accounts
 * Get Income type accounts from chart_of_accounts for Account Receivable dropdown
 * Query params: businessUnitId (required)
 * Filters: account_type='Income', business_unit_id=<id>, is_active=true
 */
export const getIncomeAccounts = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const { businessUnitId } = req.query

    console.log('[Controller] GET /income-accounts with businessUnitId:', businessUnitId)

    if (!businessUnitId) {
      console.error('[Controller] Missing businessUnitId query parameter')
      return res.status(400).json({
        error: 'Missing businessUnitId query parameter',
        status: 'error'
      })
    }

    const db = new DatabaseService()
    const query = `
      SELECT 
        id,
        code,
        name_en as "nameEn",
        name_ar as "nameAr",
        account_type as "accountType",
        is_active as "isActive",
        business_unit_id as "businessUnitId"
      FROM chart_of_accounts
      WHERE account_type = 'Income'
        AND business_unit_id = $1
        AND is_active = true
        AND is_group = false
      ORDER BY code ASC
    `

    const result = await db.query(query, [businessUnitId])
    console.log('[Controller] Returned', result.rows.length, 'Income accounts for BU:', businessUnitId)
    
    res.status(200).json({ data: result.rows, status: 'success' })
  } catch (err: any) {
    console.error('[Controller] Error fetching income accounts:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to fetch income accounts'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      error: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}

/**
 * GET /api/finance/expense-accounts
 * Get Expenses type accounts from chart_of_accounts for Account Payable dropdown
 * Query params: businessUnitId (required)
 * Filters: account_type='Expenses', business_unit_id=<id>, is_active=true
 */
export const getExpenseAccounts = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const { businessUnitId } = req.query

    console.log('[Controller] GET /expense-accounts with businessUnitId:', businessUnitId)

    if (!businessUnitId) {
      console.error('[Controller] Missing businessUnitId query parameter')
      return res.status(400).json({
        error: 'Missing businessUnitId query parameter',
        status: 'error'
      })
    }

    const db = new DatabaseService()
    const query = `
      SELECT 
        id,
        code,
        name_en as "nameEn",
        name_ar as "nameAr",
        account_type as "accountType",
        is_active as "isActive",
        business_unit_id as "businessUnitId"
      FROM chart_of_accounts
      WHERE account_type = 'Expenses'
        AND business_unit_id = $1
        AND is_active = true
        AND is_group = false
      ORDER BY code ASC
    `

    const result = await db.query(query, [businessUnitId])
    console.log('[Controller] Returned', result.rows.length, 'Expense accounts for BU:', businessUnitId)
    
    res.status(200).json({ data: result.rows, status: 'success' })
  } catch (err: any) {
    console.error('[Controller] Error fetching expense accounts:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to fetch expense accounts'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      error: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}

/**
 * GET /api/finance/cash-and-bank-accounts
 * Get Cash and Bank accounts using recursive query to get all children of "Cash and Bank" group
 * Used for POS Master -> Payment Method modal -> GL Accounts dropdown
 * Query params: businessUnitId (optional)
 * Filters: parent_id matches "Cash and Bank" group, is_group=false (leaf accounts only), is_active=true
 */
export const getCashAndBankAccounts = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  try {
    const { businessUnitId } = req.query

    console.log('[Controller] GET /cash-and-bank-accounts with businessUnitId:', businessUnitId || 'ALL')

    const db = new DatabaseService()
    
    const query = `
      WITH RECURSIVE cash_bank_hierarchy AS (
        -- Base case: Find the Cash and Bank root group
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
        WHERE name_en = 'Cash and Bank'
          AND is_group = true
          AND is_active = true
          ${businessUnitId ? 'AND business_unit_id = $1' : ''}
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
        INNER JOIN cash_bank_hierarchy hierarchy ON coa.parent_id = hierarchy.id
        WHERE coa.is_active = true
          ${businessUnitId ? 'AND coa.business_unit_id = $1' : ''}
          AND hierarchy.depth < 10  -- Safety limit to prevent infinite recursion
      )
      SELECT 
        id,
        code,
        name_en as "nameEn",
        name_ar as "nameAr",
        is_group as "isGroup"
      FROM cash_bank_hierarchy
      WHERE is_group = false  -- Only leaf accounts (actual posting accounts)
      ORDER BY code ASC
    `

    const result = businessUnitId 
      ? await db.query(query, [businessUnitId])
      : await db.query(query)
    
    console.log('[Controller] Returned', result.rows.length, 'Cash and Bank leaf accounts', businessUnitId ? `for BU: ${businessUnitId}` : '')
    
    res.status(200).json({ data: result.rows, status: 'success' })
  } catch (err: any) {
    console.error('[Controller] Error fetching cash and bank accounts:')
    console.error(`  Error message: ${err?.message || err}`)
    console.error(`  Error stack:`, err?.stack)
    
    const statusCode = (err as any).statusCode || 500
    const errorMessage = err?.message || 'Failed to fetch cash and bank accounts'
    
    console.error(`[Controller] Returning status ${statusCode}: ${errorMessage}`)
    
    res.status(statusCode).json({
      error: errorMessage,
      status: 'error',
      ...(process.env.NODE_ENV === 'development' && { details: err?.stack })
    })
  }
}
