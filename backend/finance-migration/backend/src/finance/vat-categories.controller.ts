/**
 * File: backend/src/finance/vat-categories.controller.ts
 * Purpose: Express route handlers for VAT Categories CRUD operations
 * 
 * Function naming conventions for automatic route mapping:
 * - listVatCategories => GET /
 * - getVatCategory => GET /:id  
 * - createVatCategory => POST /
 * - updateVatCategory => PUT /:id
 * - deleteVatCategory => DELETE /:id
 * 
 * Special routes:
 * - getNextCode => Manually mounted at /api/finance/vat-categories/next-code (see server.ts)
 *
 * Mounted at: /api/finance/vat-categories
 */

import express from 'express'
import { DatabaseService } from '../database/database.service.js'
import { VATCategoriesRepository } from './vat-categories.repository.js'
import { VATCategoriesService } from './vat-categories.service.js'

let service: VATCategoriesService | null = null

/**
 * Initialize service with database connection
 */
async function getService(): Promise<VATCategoriesService> {
  if (!service) {
    try {
      const db = new DatabaseService()
      const repository = new VATCategoriesRepository(db)
      service = new VATCategoriesService(repository)
      console.log('[VAT Categories Controller] Service initialized successfully')
    } catch (err: any) {
      console.error('[VAT Categories Controller] Failed to initialize service:', err?.message || err)
      throw new Error('Database service initialization failed: ' + err?.message)
    }
  }
  return service
}

/**
 * GET /api/finance/vat-categories - Get all VAT categories
 */
export const listVatCategories = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const businessUnitId = req.query.business_unit_id as string | undefined
    console.log('[VAT Categories Controller] GET / - listVatCategories called' + (businessUnitId ? ` with business_unit_id: ${businessUnitId}` : ''))
    const svc = await getService()
    const categories = await svc.getAllVatCategories(businessUnitId)
    res.json({ data: categories, status: 'success' })
  } catch (err: any) {
    console.error('[VAT Categories Controller] listVatCategories error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get VAT categories', status: 'error' })
  }
}

/**
 * GET /api/finance/vat-categories/next-code - Get next auto-generated code
 */
export const getNextCode = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[VAT Categories Controller] GET /next-code')
    const svc = await getService()
    const code = await svc.getNextVatCode()
    res.json({ code, status: 'success' })
  } catch (err: any) {
    console.error('[VAT Categories Controller] getNextCode error:', err?.message || err)
    res.status(500).json({ error: err?.message || 'Failed to get next code', status: 'error' })
  }
}

/**
 * GET /api/finance/vat-categories/:id - Get single VAT category
 */
export const getVatCategory = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const id = req.params.id || req.query.id
    console.log(`[VAT Categories Controller] GET /${id}`)
    const svc = await getService()
    const category = await svc.getVatCategoryById(id as string)
    res.json({ data: category, status: 'success' })
  } catch (err: any) {
    console.error('[VAT Categories Controller] getVatCategory error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get VAT category', status: 'error' })
  }
}

/**
 * POST /api/finance/vat-categories - Create VAT category
 */
export const createVatCategory = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[VAT Categories Controller] POST / - Creating:', req.body?.vat_name)
    const svc = await getService()
    const category = await svc.createVatCategory(req.body)
    res.status(201).json({ data: category, status: 'success' })
  } catch (err: any) {
    console.error('[VAT Categories Controller] createVatCategory error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to create VAT category', status: 'error' })
  }
}

/**
 * PUT /api/finance/vat-categories/:id - Update VAT category
 */
export const updateVatCategory = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const id = req.params.id || req.query.id
    console.log(`[VAT Categories Controller] PUT /${id}`)
    const svc = await getService()
    const category = await svc.updateVatCategory(id as string, req.body)
    res.json({ data: category, status: 'success' })
  } catch (err: any) {
    console.error('[VAT Categories Controller] updateVatCategory error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to update VAT category', status: 'error' })
  }
}

/**
 * DELETE /api/finance/vat-categories/:id - Delete VAT category
 */
export const deleteVatCategory = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const id = req.params.id || req.query.id
    console.log(`[VAT Categories Controller] DELETE /${id}`)
    const svc = await getService()
    await svc.deleteVatCategory(id as string)
    res.json({ message: 'VAT category deleted successfully', status: 'success' })
  } catch (err: any) {
    console.error('[VAT Categories Controller] deleteVatCategory error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to delete VAT category', status: 'error' })
  }
}

export default {
  listVatCategories,
  getNextCode,
  getVatCategory,
  createVatCategory,
  updateVatCategory,
  deleteVatCategory,
}
