/**
 * File: backend/src/finance/ebitda.controller.ts
 * Purpose: Persisted EBITDA worksheet (GET/PUT saved) via SQL functions.
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'

const database = new DatabaseService()

/**
 * GET /api/finance/ebitda/saved
 * Query: organization_id, business_unit_id (required); menu_id or menu_code (optional; default MN012410).
 */
export async function getEbitdaSavedReport(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = String(req.query.organization_id || '').trim()
    const businessUnitId = String(req.query.business_unit_id || '').trim()
    const rawMenuId = req.query.menu_id
    const rawMenuCode = String(req.query.menu_code || '').trim()

    if (!organizationId || !businessUnitId) {
      res.status(400).json({
        success: false,
        message: 'organization_id and business_unit_id are required',
      })
      return
    }

    let menuIdParam: number | null = null
    if (rawMenuId != null && String(rawMenuId).trim() !== '') {
      const n = parseInt(String(rawMenuId), 10)
      if (!Number.isNaN(n)) menuIdParam = n
    } else if (rawMenuCode) {
      const lookup = await database.query(`SELECT menu_id FROM public.menus WHERE menu_code = $1 LIMIT 1`, [rawMenuCode])
      const mid = lookup.rows?.[0]?.menu_id
      if (mid != null) menuIdParam = Number(mid)
    }

    const result = await database.query(
      `SELECT public.fn_get_ebitda_saved_report($1::uuid, $2::uuid, $3::bigint) AS payload`,
      [organizationId, businessUnitId, menuIdParam]
    )
    const payload = result.rows?.[0]?.payload ?? { found: false }

    res.status(200).json({
      success: true,
      data: payload,
      message: payload?.found ? 'Saved EBITDA loaded' : 'No saved EBITDA for this unit',
    })
  } catch (error: any) {
    console.error('[EbitdaController] getEbitdaSavedReport:', error?.message || error)
    res.status(500).json({
      success: false,
      message: `Failed to load saved EBITDA: ${error?.message || 'Unknown error'}`,
    })
  }
}

/**
 * PUT /api/finance/ebitda/saved
 * Body: organization_id, business_unit_id, as_of_date, interest_amount, tax_amount, currency_code?,
 * ebit, net_profit, ebitda, ebitda_margin_pct, menu_id?, menu_code?, lines[].
 */
export async function upsertEbitdaSavedReport(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const result = await database.query(`SELECT public.fn_upsert_ebitda_saved_report($1::jsonb) AS payload`, [
      JSON.stringify(body),
    ])
    const payload = result.rows?.[0]?.payload ?? { success: false, message: 'No result' }

    if (payload?.success === false) {
      res.status(400).json({
        success: false,
        message: String(payload.message || 'Upsert failed'),
      })
      return
    }

    res.status(200).json({
      success: true,
      data: payload,
      message: String(payload.message || 'Saved'),
    })
  } catch (error: any) {
    console.error('[EbitdaController] upsertEbitdaSavedReport:', error?.message || error)
    res.status(500).json({
      success: false,
      message: `Failed to save EBITDA: ${error?.message || 'Unknown error'}`,
    })
  }
}
