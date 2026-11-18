/**
 * File: backend/src/finance/monthly-profit.controller.ts
 * Purpose: Monthly Profit Comparison saved worksheet (GET/PUT) via SQL functions.
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'

const database = new DatabaseService()

/**
 * GET /api/finance/monthly-profit/saved
 * Query: organization_id, business_unit_id (required); date_from, date_to; menu_id or menu_code (optional; default MN013034).
 */
export async function getMonthlyProfitSavedReport(req: Request, res: Response): Promise<void> {
  try {
    const organizationId = String(req.query.organization_id || '').trim()
    const businessUnitId = String(req.query.business_unit_id || '').trim()
    const dateFrom = String(req.query.date_from || '').trim() || null
    const dateTo = String(req.query.date_to || '').trim() || null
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
      const lookup = await database.query(`SELECT menu_id FROM public.menus WHERE menu_code = $1 LIMIT 1`, [
        rawMenuCode,
      ])
      const mid = lookup.rows?.[0]?.menu_id
      if (mid != null) menuIdParam = Number(mid)
    }

    const result = await database.query(
      `SELECT public.fn_get_monthly_profit_saved_report($1::uuid, $2::uuid, $3::date, $4::date, $5::bigint) AS payload`,
      [organizationId, businessUnitId, dateFrom, dateTo, menuIdParam]
    )
    const payload = result.rows?.[0]?.payload ?? { found: false, lines: [], grid: [] }

    res.status(200).json({
      success: true,
      data: payload,
      message: payload?.found ? 'Monthly profit comparison loaded' : 'No saved worksheet for this unit',
    })
  } catch (error: any) {
    console.error('[MonthlyProfitController] getMonthlyProfitSavedReport:', error?.message || error)
    res.status(500).json({
      success: false,
      message: `Failed to load monthly profit comparison: ${error?.message || 'Unknown error'}`,
    })
  }
}

/**
 * PUT /api/finance/monthly-profit/saved
 */
/**
 * GET /api/finance/monthly-profit/account-months
 * Live month breakdown for one account (before save).
 */
export async function getAccountAmountsByMonth(req: Request, res: Response): Promise<void> {
  try {
    const accountId = String(req.query.account_id || '').trim()
    const businessUnitId = String(req.query.business_unit_id || '').trim()
    const orgId = String(req.query.organization_id || req.query.org_id || '').trim()
    const dateFrom = String(req.query.date_from || '').trim()
    const dateTo = String(req.query.date_to || '').trim()
    const revenueStyle = String(req.query.revenue_style || 'false').toLowerCase() === 'true'

    if (!accountId || !businessUnitId || !dateFrom || !dateTo) {
      res.status(400).json({
        success: false,
        message: 'account_id, business_unit_id, date_from and date_to are required',
      })
      return
    }

    const result = await database.query(
      `SELECT public.fn_account_amounts_by_month($1::uuid, $2::uuid, $3::uuid, $4::date, $5::date, $6::boolean) AS months`,
      [accountId, businessUnitId, orgId || null, dateFrom, dateTo, revenueStyle]
    )
    const months = result.rows?.[0]?.months ?? []

    res.status(200).json({ success: true, data: { months } })
  } catch (error: any) {
    console.error('[MonthlyProfitController] getAccountAmountsByMonth:', error?.message || error)
    res.status(500).json({
      success: false,
      message: error?.message || 'Failed to fetch account month amounts',
    })
  }
}

export async function upsertMonthlyProfitSavedReport(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const result = await database.query(`SELECT public.fn_upsert_monthly_profit_saved_report($1::jsonb) AS payload`, [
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
    console.error('[MonthlyProfitController] upsertMonthlyProfitSavedReport:', error?.message || error)
    res.status(500).json({
      success: false,
      message: `Failed to save monthly profit comparison: ${error?.message || 'Unknown error'}`,
    })
  }
}
