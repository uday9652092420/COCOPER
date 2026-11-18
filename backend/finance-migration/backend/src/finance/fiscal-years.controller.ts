/**
 * File: backend/src/finance/fiscal-years.controller.ts
 * Purpose: Express-compatible handlers for Fiscal Years and Accounting Periods
 * 
 * Note: Exports individual handler functions (following sales-returns pattern)
 * Uses FiscalYearsService for all database operations
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'
import { FiscalYearsService } from './fiscal-years.service.js'

// Initialize database and service once at module level (following sales-returns pattern)
const db = new DatabaseService()
const service = new FiscalYearsService(db)

/**
 * Helper: Extract orgId from request
 */
function getOrgIdFromRequest(req: Request): string {
  return (req.query.orgId || req.body?.orgId) as string
}

/**
 * Helper: Extract userId from request (for created_by/updated_by)
 */
function getUserIdFromRequest(req: Request): string | null {
  return (req.query.userId || req.body?.userId || req.headers['x-user-id']) as string | null
}

/**
 * POST /api/settings/finance
 * Save/update entire finance settings including fiscal years and periods
 */
export async function saveFinanceSettings(req: Request, res: Response) {
  try {
    console.log('\n')
    console.log('═'.repeat(80))
    console.log('[FiscalYearsController.saveFinanceSettings] 🔄 REQUEST RECEIVED')
    console.log('═'.repeat(80))

    const orgId = getOrgIdFromRequest(req)
    const userId = getUserIdFromRequest(req)
    const { fiscalYears } = req.body

    console.log('[FiscalYearsController.saveFinanceSettings] orgId:', orgId)
    console.log('[FiscalYearsController.saveFinanceSettings] userId:', userId)
    console.log('[FiscalYearsController.saveFinanceSettings] fiscalYears type:', typeof fiscalYears)
    console.log('[FiscalYearsController.saveFinanceSettings] fiscalYears is Array:', Array.isArray(fiscalYears))
    console.log('[FiscalYearsController.saveFinanceSettings] fiscalYears count:', fiscalYears?.length || 0)
    console.log('[FiscalYearsController.saveFinanceSettings] Full body:', JSON.stringify(req.body, null, 2))
    
    if (fiscalYears && Array.isArray(fiscalYears) && fiscalYears.length > 0) {
      console.log('[FiscalYearsController.saveFinanceSettings] First FY item:', JSON.stringify(fiscalYears[0], null, 2))
    }

    if (!orgId) {
      console.error('[FiscalYearsController.saveFinanceSettings] ❌ Missing orgId')
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Organization ID is required',
      })
    }

    if (!Array.isArray(fiscalYears)) {
      console.error('[FiscalYearsController.saveFinanceSettings] ❌ fiscalYears is not an array')
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'fiscalYears must be an array',
      })
    }

    console.log('[FiscalYearsController.saveFinanceSettings] ✓ Validation passed, calling service...')

    const savedFiscalYears = await service.saveFinanceSettings(orgId, fiscalYears, userId)

    console.log('[FiscalYearsController.saveFinanceSettings] ✓ Service returned:', {
      savedCount: savedFiscalYears.length,
      ids: savedFiscalYears.map((fy: any) => fy.id)
    })

    console.log('═'.repeat(80))
    console.log('[FiscalYearsController.saveFinanceSettings] ✅ SUCCESS')
    console.log('═'.repeat(80))
    console.log('\n')

    return res.json({
      status: 'success',
      statusCode: 200,
      data: {
        fiscalYears: savedFiscalYears,
      },
    })
  } catch (error: any) {
    console.error('═'.repeat(80))
    console.error('[FiscalYearsController.saveFinanceSettings] ❌ ERROR')
    console.error('═'.repeat(80))
    console.error('[FiscalYearsController.saveFinanceSettings] Error message:', error.message)
    console.error('[FiscalYearsController.saveFinanceSettings] Error stack:', error.stack)
    console.error('[FiscalYearsController.saveFinanceSettings] Error object:', error)
    console.error('═'.repeat(80))
    console.error('\n')

    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to save finance settings',
      error: error.message
    })
  }
}

/**
 * GET /api/settings/finance
 * Fetch fiscal years and periods for an organization
 */
export async function getFinanceSettings(req: Request, res: Response) {
  try {
    console.log('\n')
    console.log('═'.repeat(80))
    console.log('[FiscalYearsController.getFinanceSettings] 🔄 GET REQUEST RECEIVED')
    console.log('═'.repeat(80))

    const orgId = getOrgIdFromRequest(req)

    console.log('[FiscalYearsController.getFinanceSettings] orgId:', orgId)

    if (!orgId) {
      console.error('[FiscalYearsController.getFinanceSettings] ❌ Missing orgId')
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Organization ID is required',
      })
    }

    console.log('[FiscalYearsController.getFinanceSettings] ✓ Calling service to fetch FYs...')

    const fiscalYears = await service.listFiscalYearsWithPeriods(orgId)

    console.log('[FiscalYearsController.getFinanceSettings] ✓ Retrieved', fiscalYears.length, 'fiscal years')
    fiscalYears.forEach((fy: any, idx: number) => {
      console.log(`  [${idx}] FY: ${fy.name}, Periods: ${fy.periods?.length || 0}`)
    })

    console.log('═'.repeat(80))
    console.log('[FiscalYearsController.getFinanceSettings] ✅ SUCCESS')
    console.log('═'.repeat(80))
    console.log('\n')

    return res.json({
      status: 'success',
      statusCode: 200,
      data: {
        fiscalYears,
      },
    })
  } catch (error: any) {
    console.error('═'.repeat(80))
    console.error('[FiscalYearsController.getFinanceSettings] ❌ ERROR')
    console.error('═'.repeat(80))
    console.error('[FiscalYearsController.getFinanceSettings] Error message:', error.message)
    console.error('[FiscalYearsController.getFinanceSettings] Error stack:', error.stack)
    console.error('═'.repeat(80))
    console.error('\n')

    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to fetch finance settings',
      error: error.message
    })
  }
}

/**
 * POST /api/finance/fiscal-years
 * Create a new fiscal year
 */
export async function createFiscalYear(req: Request, res: Response) {
  try {
    const orgId = getOrgIdFromRequest(req)
    const userId = getUserIdFromRequest(req)
    const { year_label, start_date, end_date, business_unit_id, business_unit_name, periods } = req.body

    if (!orgId) {
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Organization ID is required',
      })
    }

    console.log('[FiscalYearsController] POST /fiscal-years', { orgId, year_label })

    const createdFy = await service.createFiscalYear(
      orgId,
      year_label,
      start_date,
      end_date,
      business_unit_id || null,
      business_unit_name || null,
      userId
    )

    const createdPeriods = []
    if (Array.isArray(periods)) {
      for (const p of periods) {
        const periodData = await service.createAccountingPeriod(
          createdFy.id,
          p.period_name,
          p.start_date,
          p.end_date,
          p.status || 'Open'
        )
        createdPeriods.push(periodData)
      }
    }

    return res.status(201).json({
      status: 'success',
      statusCode: 201,
      data: {
        ...createdFy,
        periods: createdPeriods,
      },
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] POST /fiscal-years error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to create fiscal year',
    })
  }
}

/**
 * GET /api/finance/fiscal-years
 * List all fiscal years for an organization
 */
export async function listFiscalYears(req: Request, res: Response) {
  try {
    const orgId = getOrgIdFromRequest(req)

    if (!orgId) {
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Organization ID is required',
      })
    }

    console.log('[FiscalYearsController] GET /fiscal-years', { orgId })

    const fiscalYears = await service.listFiscalYears(orgId)

    return res.json({
      status: 'success',
      statusCode: 200,
      data: fiscalYears,
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] GET /fiscal-years error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to list fiscal years',
    })
  }
}

/**
 * GET /api/finance/fiscal-years/:id
 * Get a specific fiscal year with its periods
 */
export async function getFiscalYear(req: Request, res: Response) {
  try {
    const { id } = req.params

    console.log('[FiscalYearsController] GET /fiscal-years/:id', { id })

    const fiscalYear = await service.getFiscalYear(id)

    if (!fiscalYear) {
      return res.status(404).json({
        status: 'error',
        statusCode: 404,
        message: 'Fiscal year not found',
      })
    }

    return res.json({
      status: 'success',
      statusCode: 200,
      data: fiscalYear,
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] GET /fiscal-years/:id error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to get fiscal year',
    })
  }
}

/**
 * PATCH /api/finance/fiscal-years/:id
 * Update a fiscal year
 */
export async function updateFiscalYear(req: Request, res: Response) {
  try {
    const { id } = req.params
    const userId = getUserIdFromRequest(req)
    const { year_label, start_date, end_date, business_unit_id, business_unit_name, is_closed } = req.body

    console.log('[FiscalYearsController] PATCH /fiscal-years/:id', { id })

    const updatedFy = await service.updateFiscalYear(
      id,
      year_label,
      start_date,
      end_date,
      business_unit_id || null,
      business_unit_name || null,
      is_closed,
      userId
    )

    if (!updatedFy) {
      return res.status(404).json({
        status: 'error',
        statusCode: 404,
        message: 'Fiscal year not found',
      })
    }

    return res.json({
      status: 'success',
      statusCode: 200,
      data: updatedFy,
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] PATCH /fiscal-years/:id error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to update fiscal year',
    })
  }
}

/**
 * DELETE /api/finance/fiscal-years/:id
 * Delete a fiscal year
 */
export async function deleteFiscalYear(req: Request, res: Response) {
  try {
    const { id } = req.params

    console.log('[FiscalYearsController] DELETE /fiscal-years/:id', { id })

    const deleted = await service.deleteFiscalYear(id)

    if (!deleted) {
      return res.status(404).json({
        status: 'error',
        statusCode: 404,
        message: 'Fiscal year not found',
      })
    }

    return res.json({
      status: 'success',
      statusCode: 200,
      message: 'Fiscal year deleted',
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] DELETE /fiscal-years/:id error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to delete fiscal year',
    })
  }
}

/**
 * POST /api/finance/fiscal-years/:id/periods
 * Create period for fiscal year
 */
export async function createAccountingPeriod(req: Request, res: Response) {
  try {
    const { id } = req.params
    const { period_name, start_date, end_date, status } = req.body

    // Validate status is either 'Open' or 'Locked'
    if (status && !['Open', 'Locked'].includes(status)) {
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Status must be either "Open" or "Locked"',
      })
    }

    console.log('[FiscalYearsController] POST /fiscal-years/:id/periods', { id, period_name })

    const period = await service.createAccountingPeriod(
      id,
      period_name,
      start_date,
      end_date,
      (status as 'Open' | 'Locked') || 'Open'
    )

    return res.status(201).json({
      status: 'success',
      statusCode: 201,
      data: period,
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] POST /fiscal-years/:id/periods error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to create period',
    })
  }
}

/**
 * PATCH /api/finance/fiscal-years/:fy_id/periods/:period_id
 * Update a period (status: Open/Locked only)
 */
export async function updateAccountingPeriod(req: Request, res: Response) {
  try {
    const { period_id } = req.params
    const { period_name, start_date, end_date, status } = req.body

    // Validate status is either 'Open' or 'Locked'
    if (status && !['Open', 'Locked'].includes(status)) {
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Status must be either "Open" or "Locked"',
      })
    }

    console.log('[FiscalYearsController] PATCH /periods/:period_id', { period_id })

    const updatedPeriod = await service.updateAccountingPeriod(
      period_id,
      period_name,
      start_date,
      end_date,
      status as 'Open' | 'Locked'
    )

    if (!updatedPeriod) {
      return res.status(404).json({
        status: 'error',
        statusCode: 404,
        message: 'Period not found',
      })
    }

    return res.json({
      status: 'success',
      statusCode: 200,
      data: updatedPeriod,
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] PATCH /periods/:period_id error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to update period',
    })
  }
}

/**
 * POST /api/finance/check-date-overlap
 * Check if a date range overlaps with existing fiscal periods for a business unit
 */
export async function checkDateOverlap(req: Request, res: Response) {
  try {
    console.log('[FiscalYearsController.checkDateOverlap] 🔄 REQUEST RECEIVED')

    const orgId = getOrgIdFromRequest(req)
    const { businessUnitId, startDate, endDate } = req.body

    console.log('[FiscalYearsController.checkDateOverlap] Parameters:', {
      orgId,
      businessUnitId,
      startDate,
      endDate
    })

    if (!orgId) {
      console.error('[FiscalYearsController.checkDateOverlap] ❌ Missing orgId')
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Organization ID is required',
      })
    }

    if (!startDate || !endDate) {
      console.error('[FiscalYearsController.checkDateOverlap] ❌ Missing dates')
      return res.status(400).json({
        status: 'error',
        statusCode: 400,
        message: 'Start and end dates are required',
      })
    }

    const result = await service.checkDateOverlap(orgId, businessUnitId || null, startDate, endDate)

    console.log('[FiscalYearsController.checkDateOverlap] ✅ Check completed:', result)

    return res.json({
      status: 'success',
      statusCode: 200,
      data: result,
    })
  } catch (error: any) {
    console.error('[FiscalYearsController.checkDateOverlap] ❌ ERROR:', error.message)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to check date overlap',
    })
  }
}

/**
 * DELETE /api/finance/fiscal-years/:fy_id/periods/:period_id
 * Delete a period
 */
export async function deleteAccountingPeriod(req: Request, res: Response) {
  try {
    const { period_id } = req.params

    console.log('[FiscalYearsController] DELETE /periods/:period_id', { period_id })

    const deleted = await service.deleteAccountingPeriod(period_id)

    if (!deleted) {
      return res.status(404).json({
        status: 'error',
        statusCode: 404,
        message: 'Period not found',
      })
    }

    return res.json({
      status: 'success',
      statusCode: 200,
      message: 'Period deleted',
    })
  } catch (error: any) {
    console.error('[FiscalYearsController] DELETE /periods/:period_id error:', error)
    res.status(500).json({
      status: 'error',
      statusCode: 500,
      message: error.message || 'Failed to delete period',
    })
  }
}
