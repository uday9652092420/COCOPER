/**
 * File: backend/src/finance/currencies.controller.ts
 * Purpose: Express route handlers for Currency CRUD operations
 * 
 * Function naming conventions for automatic route mapping:
 * - listCurrencies => GET /
 * - getCurrency => GET /:id  
 * - createCurrency => POST /
 * - updateCurrency => PUT /:id
 * - deleteCurrency => DELETE /:id
 * 
 * Special routes:
 * - getNextCode => Manually mounted at /api/finance/currencies/next-code (see server.ts)
 *
 * Mounted at: /api/finance/currencies
 */

import express from 'express'
import { DatabaseService } from '../database/database.service.js'
import { CurrenciesRepository } from './currencies.repository.js'
import { CurrenciesService } from './currencies.service.js'

let service: CurrenciesService | null = null

/**
 * Initialize service with database connection
 */
async function getService(): Promise<CurrenciesService> {
  if (!service) {
    try {
      const db = new DatabaseService()
      const repository = new CurrenciesRepository(db)
      service = new CurrenciesService(repository)
      console.log('[Currencies Controller] Service initialized successfully')
    } catch (err: any) {
      console.error('[Currencies Controller] Failed to initialize service:', err?.message || err)
      // Rethrow the error to let the handler catch it
      throw new Error('Database service initialization failed: ' + err?.message)
    }
  }
  return service
}

/**
 * GET /api/finance/currencies - Get all currencies
 */
export const listCurrencies = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Currencies Controller] GET / - listCurrencies called')
    const svc = await getService()
    const currencies = await svc.getAllCurrencies()
    res.json({ data: currencies, status: 'success' })
  } catch (err: any) {
    console.error('[Currencies Controller] listCurrencies error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get currencies', status: 'error' })
  }
}

/**
 * GET /api/finance/currencies/next-code - Get next auto-generated code
 */
export const getNextCode = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Currencies Controller] GET /next-code')
    const svc = await getService()
    const result = await svc.getNextCurrencyCode()
    res.json({ ...result, status: 'success' })
  } catch (err: any) {
    console.error('[Currencies Controller] getNextCode error:', err?.message || err)
    res.status(500).json({ error: err?.message || 'Failed to get next code', status: 'error' })
  }
}

/**
 * GET /api/finance/currencies/:id - Get single currency
 */
export const getCurrency = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const id = req.params.id || req.query.id
    console.log(`[Currencies Controller] GET /${id}`)
    const svc = await getService()
    const currency = await svc.getCurrencyById(id as string)
    res.json({ data: currency, status: 'success' })
  } catch (err: any) {
    console.error('[Currencies Controller] getCurrency error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to get currency', status: 'error' })
  }
}

/**
 * POST /api/finance/currencies - Create currency
 */
export const createCurrency = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    console.log('[Currencies Controller] POST / - Creating:', req.body?.code)
    const svc = await getService()
    const currency = await svc.createCurrency(req.body)
    res.status(201).json({ data: currency, status: 'success' })
  } catch (err: any) {
    console.error('[Currencies Controller] createCurrency error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to create currency', status: 'error' })
  }
}

/**
 * PUT /api/finance/currencies/:id - Update currency
 */
export const updateCurrency = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const id = req.params.id || req.query.id
    console.log(`[Currencies Controller] PUT /${id}`)
    const svc = await getService()
    const currency = await svc.updateCurrency(id as string, req.body)
    res.json({ data: currency, status: 'success' })
  } catch (err: any) {
    console.error('[Currencies Controller] updateCurrency error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to update currency', status: 'error' })
  }
}

/**
 * DELETE /api/finance/currencies/:id - Delete currency
 */
export const deleteCurrency = async (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> => {
  try {
    const id = req.params.id || req.query.id
    console.log(`[Currencies Controller] DELETE /${id}`)
    const svc = await getService()
    await svc.deleteCurrency(id as string)
    res.json({ message: 'Currency deleted successfully', status: 'success' })
  } catch (err: any) {
    console.error('[Currencies Controller] deleteCurrency error:', err?.message || err)
    res.status(err?.statusCode || 500).json({ error: err?.message || 'Failed to delete currency', status: 'error' })
  }
}

// Create an Express router with all routes
const router = express.Router()

// Register all routes
router.get('/', listCurrencies)
router.get('/next-code', getNextCode)
router.get('/:id', getCurrency)
router.post('/', createCurrency)
router.put('/:id', updateCurrency)
router.delete('/:id', deleteCurrency)

// Export as default for Express mounting
export default router
