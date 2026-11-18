/**
 * File: backend/src/ar/receivable-summary/receivable-summary.routes.ts
 * GET /api/ar/reports/receivable-summary
 */

import { Router, Request, Response } from 'express'
import { DatabaseService } from '../../database/database.service.js'
import { ReceivableSummaryService } from './receivable-summary.service.js'

const router = Router()
const db = new DatabaseService()
const service = new ReceivableSummaryService(db)

router.get('/customer-credit-snapshot', async (req: Request, res: Response) => {
  try {
    const businessUnitId = String(req.query.businessUnitId || '')
    const customerId = String(req.query.customerId || '')

    if (!businessUnitId) {
      return res.status(400).json({ success: false, message: 'businessUnitId is required' })
    }
    if (!customerId) {
      return res.status(400).json({ success: false, message: 'customerId is required' })
    }

    const snapshot = await service.getCustomerCreditSnapshot({
      businessUnitId,
      customerId,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
    })
    if (!snapshot) {
      return res.status(404).json({ success: false, message: 'Customer not found' })
    }

    res.status(200).json({ success: true, data: snapshot })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load customer credit snapshot'
    console.error('[ReceivableSummaryRoutes] GET /customer-credit-snapshot error:', message)
    res.status(500).json({ success: false, message })
  }
})

router.get('/', async (req: Request, res: Response) => {
  try {
    const orgId = String(req.query.orgId || '')
    const businessUnitId = String(req.query.businessUnitId || '')

    if (!orgId) {
      return res.status(400).json({ success: false, message: 'orgId is required' })
    }
    if (!businessUnitId) {
      return res.status(400).json({ success: false, message: 'businessUnitId is required' })
    }

    const rows = await service.listSummary({
      orgId,
      businessUnitId,
      branchId: req.query.branchId ? String(req.query.branchId) : undefined,
      customerId: req.query.customerId ? String(req.query.customerId) : undefined,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
    })

    res.status(200).json({
      success: true,
      data: rows,
      total: rows.length,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load receivable summary'
    console.error('[ReceivableSummaryRoutes] GET / error:', message)
    res.status(500).json({ success: false, message, data: [] })
  }
})

export default router
