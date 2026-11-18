/**
 * POST /api/finance/year-close — close fiscal year and post opening journal.
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'
import { YearCloseService } from './year-close.service.js'

const db = new DatabaseService()
const service = new YearCloseService(db)

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Express may join duplicate X-User-Id headers as "uuid, uuid". */
function getUserId(req: Request): string | null {
  const raw =
    (req.headers['x-user-id'] as string) || (req.body?.created_by as string) || null
  if (!raw) return null
  const first = String(raw).split(',')[0].trim()
  return UUID_RE.test(first) ? first : null
}

export async function closeAccountingYear(req: Request, res: Response): Promise<void> {
  try {
    const orgId = (req.body?.org_id || req.query?.org_id) as string
    const closingFyId = req.body?.closing_fiscal_year_id as string
    const openingFyId = req.body?.opening_fiscal_year_id as string

    if (!orgId || !closingFyId || !openingFyId) {
      res.status(400).json({
        success: false,
        message: 'org_id, closing_fiscal_year_id, and opening_fiscal_year_id are required',
      })
      return
    }

    const result = await service.closeAccountingYear({
      org_id: orgId,
      closing_fiscal_year_id: closingFyId,
      opening_fiscal_year_id: openingFyId,
      remarks: req.body?.remarks,
      created_by: getUserId(req) ?? undefined,
    })

    res.status(200).json({
      success: true,
      data: result,
      message: 'Accounting year closed successfully',
    })
  } catch (err: any) {
    console.error('[YearCloseController] Error:', err.message)
    res.status(500).json({
      success: false,
      message: err.message || 'Failed to close accounting year',
    })
  }
}
