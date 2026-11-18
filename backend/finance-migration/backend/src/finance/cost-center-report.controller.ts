/**
 * File: backend/src/finance/cost-center-report.controller.ts
 * GET /api/finance/cost-center-report
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'
import { CostCenterReportService } from './cost-center-report.service.js'

let service: CostCenterReportService | null = null

function getService(): CostCenterReportService {
  if (!service) {
    service = new CostCenterReportService(new DatabaseService())
  }
  return service
}

export async function getCostCenterReport(req: Request, res: Response): Promise<void> {
  try {
    const orgId = String(req.query.org_id || req.query.organization_id || '').trim()
    const businessUnitId = String(req.query.business_unit_id || '').trim()
    const dateFrom = String(req.query.date_from || '').trim()
    const dateTo = String(req.query.date_to || '').trim()
    const accountId = String(req.query.account_id || '').trim() || undefined
    const costCenterId = String(req.query.cost_center_id || '').trim() || undefined
    const level1NodeId =
      String(req.query.level1_node_id || req.query.level_1_node_id || '').trim() || undefined

    if (!orgId) {
      res.status(400).json({ success: false, message: 'org_id is required' })
      return
    }
    if (!businessUnitId || !dateFrom || !dateTo) {
      res.status(400).json({
        success: false,
        message: 'business_unit_id, date_from and date_to are required',
      })
      return
    }

    const result = await getService().getReport(orgId, {
      businessUnitId,
      dateFrom,
      dateTo,
      accountId,
      costCenterId,
      level1NodeId,
    })

    res.status(200).json(result)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch cost center report'
    console.error('[CostCenterReportController] getCostCenterReport:', message)
    res.status(500).json({ success: false, message })
  }
}
