/**
 * File: backend/src/finance/cost-centers.controller.ts
 * Purpose: Express route handlers for Cost Centers CRUD operations
 * 
 * Function naming conventions for automatic route mapping:
 * - listCostCenters => GET /
 * - getCostCenter => GET /:id  
 * - createCostCenter => POST /
 * - updateCostCenter => PUT /:id
 * - deleteCostCenter => DELETE /:id
 * 
 * Special routes:
 * - getNextCode => Manually mounted at /finance/cost-centers/next-code (see server.ts)
 * - getBusinessUnits => Manually mounted at /finance/business-units (see server.ts)
 */

import express from 'express'
import { DatabaseService } from '../database/database.service.js'
import { CostCentersRepository } from './cost-centers.repository.js'
import { CostCentersService } from './cost-centers.service.js'

let service: CostCentersService | null = null

/**
 * Initialize service with database connection
 */
async function getService(): Promise<CostCentersService> {
  if (!service) {
    try {
      const db = new DatabaseService()
      const repository = new CostCentersRepository(db)
      service = new CostCentersService(repository, db)
      console.log('[Cost Centers Controller] Service initialized successfully')
    } catch (err: any) {
      console.error('[Cost Centers Controller] Failed to initialize service:', err?.message || err)
      throw new Error('Database service initialization failed: ' + err?.message)
    }
  }
  return service
}

/**
 * GET /finance/cost-centers - Get all cost centers or filtered by businessUnitId
 */
export const listCostCenters = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Cost Centers Controller] GET / - listCostCenters called')
    const { businessUnitId, accountId } = req.query
    const svc = await getService()
    
    let costCenters
    if (
      businessUnitId &&
      typeof businessUnitId === 'string' &&
      accountId &&
      typeof accountId === 'string'
    ) {
      console.log('[Cost Centers Controller] Filtering by BU + account:', businessUnitId, accountId)
      costCenters = await svc.getCostCentersByBusinessUnitAndAccount(businessUnitId, accountId)
      console.log(`[Cost Centers Controller] ✓ Returned ${costCenters?.length || 0} cost centers for BU+account`)
    } else if (businessUnitId && typeof businessUnitId === 'string') {
      console.log('[Cost Centers Controller] Filtering by businessUnitId:', businessUnitId)
      costCenters = await svc.getCostCentersByBusinessUnit(businessUnitId)
      console.log(`[Cost Centers Controller] ✓ Returned ${costCenters?.length || 0} cost centers for BU: ${businessUnitId}`)
    } else {
      console.log('[Cost Centers Controller] Fetching all cost centers')
      costCenters = await svc.getAllCostCenters()
      console.log(`[Cost Centers Controller] ✓ Returned ${costCenters?.length || 0} total cost centers`)
    }
    
    res.json({ data: costCenters, status: 'success' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] listCostCenters error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get cost centers', status: 'error' })
  }
}

/**
 * GET /finance/cost-centers/next-code - Get next auto-generated code
 */
export const getNextCode = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Cost Centers Controller] GET /next-code')
    const svc = await getService()
    const result = await svc.getNextCostCenterCode()
    res.json({ ...result, status: 'success' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] getNextCode error:', err?.message || err)
    res.status(500).json({ error: err?.message || 'Failed to get next code', status: 'error' })
  }
}

/**
 * GET /finance/business-units - Get business units for dropdown
 */
export const getBusinessUnits = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Cost Centers Controller] GET /business-units')
    const svc = await getService()
    const businessUnits = await svc.getBusinessUnits()
    res.json({ data: businessUnits, status: 'success' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] getBusinessUnits error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get business units', status: 'error' })
  }
}

/**
 * GET /finance/opening-balance/business-units - Get business units for Opening Balance approver user
 * Returns only BUs where user has approval permissions
 */
export const getOpeningBalanceBusinessUnits = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Cost Centers Controller] GET /opening-balance/business-units')
    const userId = (req.query['x-user-id'] as string) || (req.headers['x-user-id'] as string)
    
    if (!userId) {
      res.status(400).json({ error: 'User ID is required', status: 'error' })
      return
    }
    
    const svc = await getService()
    const businessUnits = await svc.getOpeningBalanceBusinessUnitsForUser(userId)
    res.json({ data: businessUnits, status: 'success' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] getOpeningBalanceBusinessUnits error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get business units', status: 'error' })
  }
}

/**
 * GET /finance/cost-centers/:id - Get single cost center
 */
export const getCostCenter = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const { id } = req.params as { id: string }
    console.log('[Cost Centers Controller] GET /:id -', id)
    const svc = await getService()
    const costCenter = await svc.getCostCenterById(id)
    res.json({ data: costCenter, status: 'success' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] getCostCenter error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get cost center', status: 'error' })
  }
}

/**
 * POST /finance/cost-centers - Create new cost center
 */
export const createCostCenter = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Cost Centers Controller] POST / - createCostCenter')
    const svc = await getService()
    const result = await svc.createCostCenter(req.body)
    res.status(201).json({ data: result, status: 'success' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] createCostCenter error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to create cost center', status: 'error' })
  }
}

/**
 * PUT /finance/cost-centers/:id - Update cost center
 */
export const updateCostCenter = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const { id } = req.params as { id: string }
    console.log('[Cost Centers Controller] PUT /:id -', id)
    const svc = await getService()
    const result = await svc.updateCostCenter(id, req.body)
    res.json({ data: result, status: 'success' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] updateCostCenter error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to update cost center', status: 'error' })
  }
}

/**
 * DELETE /finance/cost-centers/:id - Delete cost center
 */
export const deleteCostCenter = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const { id } = req.params as { id: string }
    console.log('[Cost Centers Controller] DELETE /:id -', id)
    const svc = await getService()
    await svc.deleteCostCenter(id)
    res.json({ status: 'success', message: 'Cost center deleted' })
  } catch (err: any) {
    console.error('[Cost Centers Controller] deleteCostCenter error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to delete cost center', status: 'error' })
  }
}

// Mount only CRUD handlers automatically; getNextCode/getBusinessUnits are mounted manually in server.ts
export default {
  listCostCenters,
  getCostCenter,
  createCostCenter,
  updateCostCenter,
  deleteCostCenter,
}
