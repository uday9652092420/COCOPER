/**
 * File: backend/src/finance/cash-flow.controller.ts
 * Purpose: Lightweight endpoints for Cash Flow Statement screen.
 */

import { Request, Response } from 'express'
import { DatabaseService } from '../database/database.service.js'

const database = new DatabaseService()

/**
 * GET /api/finance/cash-flow/account-net
 * Query:
 * - account_id (uuid) [required]
 * - business_unit_id (uuid) [required]
 * - date_to (YYYY-MM-DD) [required]
 * - org_id (uuid) [optional]
 *
 * Returns: net_amount = SUM(debit) - SUM(credit) for posted journals up to date_to.
 */
export async function getCashFlowAccountNet(req: Request, res: Response): Promise<void> {
  try {
    const accountId = String(req.query.account_id || '').trim()
    const businessUnitId = String(req.query.business_unit_id || '').trim()
    const dateTo = String(req.query.date_to || '').trim()
    const orgId = String(req.query.org_id || '').trim()

    if (!accountId || !businessUnitId || !dateTo) {
      res.status(400).json({
        success: false,
        data: { net_amount: 0 },
        message: 'account_id, business_unit_id and date_to are required',
      })
      return
    }

    const params: any[] = [accountId, businessUnitId, dateTo]
    const orgCond = orgId ? ` AND je.org_id = $4::uuid` : ''
    if (orgId) params.push(orgId)

    const sql = `
      SELECT
        (
          COALESCE(SUM(COALESCE(jel.debit, 0)::numeric), 0::numeric)
          - COALESCE(SUM(COALESCE(jel.credit, 0)::numeric), 0::numeric)
        )::numeric(18,4) AS net_amount
      FROM journal_entry_lines jel
      INNER JOIN journal_entries je ON je.id = jel.journal_id
      WHERE jel.account_id = $1::uuid
        AND je.business_unit_id = $2::uuid
        AND je.transaction_date <= $3::date
        ${orgCond}
        AND LOWER(COALESCE(je.status, '')) = 'posted'
    `

    const result = await database.query(sql, params)
    const netAmount = Number(result.rows?.[0]?.net_amount || 0)

    res.status(200).json({
      success: true,
      data: { net_amount: netAmount },
      message: 'Account net amount fetched',
    })
  } catch (error: any) {
    console.error('[CashFlowController] Error:', error?.message || error)
    res.status(500).json({
      success: false,
      data: { net_amount: 0 },
      message: `Failed to fetch cash flow net amount: ${error?.message || 'Unknown error'}`,
    })
  }
}

/**
 * GET /api/finance/cash-flow/opening-cash-balance
 * Query:
 * - business_unit_id (uuid) [required]
 * - date_to (YYYY-MM-DD) [required]
 * - org_id (uuid) [optional]
 *
 * Resolves the mapped "Cash Account" for the BU from account_mappings,
 * then returns net_amount = SUM(debit) - SUM(credit) up to date_to.
 */
export async function getOpeningCashBalance(req: Request, res: Response): Promise<void> {
  try {
    const businessUnitId = String(req.query.business_unit_id || '').trim()
    const dateTo = String(req.query.date_to || '').trim()
    const orgId = String(req.query.org_id || '').trim()

    if (!businessUnitId || !dateTo) {
      res.status(400).json({
        success: false,
        data: { account_id: null, net_amount: 0 },
        message: 'business_unit_id and date_to are required',
      })
      return
    }

    // Resolve Cash A/c account for the BU:
    // 1) Prefer mapping grid (Accounts Mapping screen source)
    // 2) Fallback to chart_of_accounts name/code match ("Cash A/c")
    const mapRes = await database.query(
      `
        SELECT account_id
        FROM fn_get_accounts_mapping_grid($1::uuid)
        WHERE account_id IS NOT NULL
          AND LOWER(TRIM(account_type)) IN ('cash account', 'Cash A/C', 'cash a/c account', 'cash account a/c')
        ORDER BY
          CASE
            WHEN LOWER(TRIM(account_type)) IN ('cash a/c', 'cash account') THEN 0
            WHEN LOWER(TRIM(account_type)) IN ('cash a/c account', 'cash account a/c') THEN 1
            ELSE 2
          END
        LIMIT 1
      `,
      [businessUnitId]
    )

    let accountId = mapRes.rows?.[0]?.account_id ? String(mapRes.rows[0].account_id) : ''

    if (!accountId) {
      const coaParams: any[] = [businessUnitId]
      const coaOrgCond = orgId ? ` AND coa.org_id = $2::uuid` : ''
      if (orgId) coaParams.push(orgId)

      const coaRes = await database.query(
        `
          SELECT coa.id
          FROM chart_of_accounts coa
          WHERE coa.business_unit_id = $1::uuid
            ${coaOrgCond}
            AND COALESCE(coa.is_group, FALSE) = FALSE
            AND COALESCE(coa.is_active, TRUE) = TRUE
            AND (
              LOWER(COALESCE(coa.name_en, '')) LIKE '%Cash A/C%'
              OR LOWER(COALESCE(coa.name_ar, '')) LIKE '%cash a/c%'
              OR LOWER(COALESCE(coa.name_en, '')) LIKE '%cash a/c%'
              OR LOWER(COALESCE(coa.name_en, '')) LIKE '%cash%'
              OR LOWER(COALESCE(coa.code, '')) LIKE '%cash%'
            )
          ORDER BY
            CASE
              WHEN LOWER(COALESCE(coa.name_en, '')) LIKE '%cash a/c%' THEN 0
              WHEN LOWER(COALESCE(coa.name_en, '')) LIKE '%cash%' THEN 1
              ELSE 2
            END,
            coa.code ASC
          LIMIT 1
        `,
        coaParams
      )
      accountId = coaRes.rows?.[0]?.id ? String(coaRes.rows[0].id) : ''
    }

    if (!accountId) {
      res.status(200).json({
        success: true,
        data: { account_id: null, net_amount: 0 },
        message: 'No Cash Account mapping found for business unit',
      })
      return
    }

    const params: any[] = [accountId, businessUnitId, dateTo]
    const orgCond = orgId ? ` AND je.org_id = $4::uuid` : ''
    if (orgId) params.push(orgId)

    const sql = `
      SELECT
        (
          COALESCE(SUM(COALESCE(jel.debit, 0)::numeric), 0::numeric)
          - COALESCE(SUM(COALESCE(jel.credit, 0)::numeric), 0::numeric)
        )::numeric(18,4) AS net_amount
      FROM journal_entry_lines jel
      INNER JOIN journal_entries je ON je.id = jel.journal_id
      WHERE jel.account_id = $1::uuid
        AND je.business_unit_id = $2::uuid
        AND je.transaction_date <= $3::date
        ${orgCond}
        AND LOWER(COALESCE(je.status, '')) = 'posted'
    `

    const result = await database.query(sql, params)
    const netAmount = Number(result.rows?.[0]?.net_amount || 0)

    res.status(200).json({
      success: true,
      data: { account_id: accountId, net_amount: netAmount },
      message: 'Opening cash balance fetched',
    })
  } catch (error: any) {
    console.error('[CashFlowController] Opening cash balance error:', error?.message || error)
    res.status(500).json({
      success: false,
      data: { account_id: null, net_amount: 0 },
      message: `Failed to fetch opening cash balance: ${error?.message || 'Unknown error'}`,
    })
  }
}

/**
 * GET /api/finance/cash-flow/saved
 * Query: organization_id, business_unit_id (required); menu_id or menu_code (optional; default Cash Flow MN012403 in DB).
 * Returns payload from fn_get_cash_flow_saved_report (found, report, lines).
 */
export async function getCashFlowSavedReport(req: Request, res: Response): Promise<void> {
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
      `SELECT public.fn_get_cash_flow_saved_report($1::uuid, $2::uuid, $3::bigint) AS payload`,
      [organizationId, businessUnitId, menuIdParam]
    )
    const payload = result.rows?.[0]?.payload ?? { found: false }

    res.status(200).json({
      success: true,
      data: payload,
      message: payload?.found ? 'Saved cash flow loaded' : 'No saved cash flow for this unit',
    })
  } catch (error: any) {
    console.error('[CashFlowController] getCashFlowSavedReport:', error?.message || error)
    res.status(500).json({
      success: false,
      message: `Failed to load saved cash flow: ${error?.message || 'Unknown error'}`,
    })
  }
}

/**
 * PUT /api/finance/cash-flow/saved
 * Body: JSON passed to fn_upsert_cash_flow_saved_report (organization_id, business_unit_id,
 * as_of_date, opening_cash_balance, closing_cash_balance, net_cash_increase, currency_code?,
 * menu_id or menu_code optional for section master; lines[] with section_code; lines may set menu_id/menu_code per row).
 */
export async function upsertCashFlowSavedReport(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const result = await database.query(`SELECT public.fn_upsert_cash_flow_saved_report($1::jsonb) AS payload`, [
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
    console.error('[CashFlowController] upsertCashFlowSavedReport:', error?.message || error)
    res.status(500).json({
      success: false,
      message: `Failed to save cash flow: ${error?.message || 'Unknown error'}`,
    })
  }
}
