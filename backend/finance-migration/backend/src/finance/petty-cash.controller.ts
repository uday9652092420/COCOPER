/**
 * File: backend/src/finance/petty-cash.controller.ts
 * Purpose: Express controller for Petty Cash CRUD operations
 * 
 * Endpoints:
 * - GET  /api/finance/petty-cash - list petty cash entries
 * - POST /api/finance/petty-cash - create new petty cash entry
 * - GET  /api/finance/petty-cash/:id - get specific petty cash entry with lines
 * - PUT  /api/finance/petty-cash/:id - update a petty cash entry
 * - DELETE /api/finance/petty-cash/:id - delete a petty cash entry
 * - POST /api/finance/petty-cash/:id/post - mark as posted
 */

import express, { Request, Response } from 'express'
import { PettyCashService } from './petty-cash.service'
import { parseExcludeClosedRanges } from './fiscal-year-filter.util.js'

let pettyCashService: PettyCashService | null = null

/**
 * Get or initialize service
 */
function getService(): PettyCashService {
  if (!pettyCashService) {
    try {
      // PettyCashService creates its own database pool, so pass a minimal object
      const emptyDbService = {} as any
      pettyCashService = new PettyCashService(emptyDbService)
      console.log('[PettyCashController] Service initialized successfully')
    } catch (err: any) {
      console.error('[PettyCashController] Failed to initialize service:', err.message)
      throw err
    }
  }
  return pettyCashService
}

/**
 * GET /api/finance/petty-cash - List petty cash entries
 */
export async function getPettyCashEntries(req: Request, res: Response): Promise<void> {
  try {
    const { businessUnitId, status, limit } = req.query
    const dateFrom = (req.query.dateFrom || req.query.date_from) as string | undefined
    const dateTo = (req.query.dateTo || req.query.date_to) as string | undefined
    const fiscalYearId = (req.query.fiscalYearId || req.query.fiscal_year_id) as string | undefined
    const excludeClosedRanges = parseExcludeClosedRanges(req.query.exclude_closed_ranges)
    const service = getService()
    console.log('[GET /api/finance/petty-cash] Fetching entries:', { businessUnitId, status, fiscalYearId, limit, dateFrom, dateTo })
    const entries = await service.getPettyCashEntries(
      businessUnitId as string | undefined,
      status as string | undefined,
      Number(limit) || 50,
      dateFrom,
      dateTo,
      excludeClosedRanges.length ? excludeClosedRanges : undefined,
      fiscalYearId,
    )
    res.json(entries)
  } catch (err: any) {
    console.error('[GET /api/finance/petty-cash] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/petty-cash - Create new petty cash entry
 */
export async function createPettyCashEntry(req: Request, res: Response): Promise<void> {
  try {
    const service = getService()
    // Same as Opening Balance: voucher can be sent in query (?voucherNo=) so it is never dropped by proxies/body parsing.
    const fromQuery = String(
      (req.query.voucherNo as string) || (req.query.referenceNo as string) || ''
    ).trim()
    const body = req.body && typeof req.body === 'object' ? { ...req.body } : {}
    const mergedVoucher = String(
      fromQuery ||
        body.voucherNo ||
        body.referenceNo ||
        (body as any).voucher_no ||
        (body as any).reference_no ||
        ''
    ).trim()
    if (mergedVoucher) {
      ;(body as any).voucherNo = mergedVoucher
      ;(body as any).referenceNo = mergedVoucher
      ;(body as any).voucher_no = mergedVoucher
      ;(body as any).reference_no = mergedVoucher
    }

    console.log('[POST /api/finance/petty-cash] 📥 Request received')
    console.log('[POST /api/finance/petty-cash] org_id:', body.orgId)
    console.log('[POST /api/finance/petty-cash] business_unit_id:', body.businessUnitId)
    console.log('[POST /api/finance/petty-cash] voucher (merged):', mergedVoucher || '(none)')
    console.log('[POST /api/finance/petty-cash] created_by_user_id:', body.createdByUserId)
    console.log('[POST /api/finance/petty-cash] transaction_date:', body.transactionDate)
    console.log('[POST /api/finance/petty-cash] lines count:', body.lines?.length ?? 0)

    const entry = await service.createPettyCashEntry(body)
    console.log('[POST /api/finance/petty-cash] ✅ Petty cash entry created:', entry.id)
    res.setHeader('x-petty-cash-handler', 'petty-cash.controller:createPettyCashEntry')
    res.setHeader('x-petty-cash-merged-voucher', mergedVoucher || '')
    res.status(201).json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/petty-cash] ❌ Error:', err.message)
    res.setHeader('x-petty-cash-handler', 'petty-cash.controller:createPettyCashEntry')
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/petty-cash/:id - Get specific petty cash entry with lines
 */
export async function getPettyCashEntryById(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    console.log('[GET /api/finance/petty-cash/:id] Fetching entry:', id)
    const service = getService()
    const entry = await service.getPettyCashEntryById(id)
    console.log('[GET /api/finance/petty-cash/:id] ✅ Found entry with', entry.lines?.length || 0, 'lines')
    res.json(entry)
  } catch (err: any) {
    console.error('[GET /api/finance/petty-cash/:id] ❌ Error:', err.message)
    res.status(404).json({ error: err.message })
  }
}

/**
 * PUT /api/finance/petty-cash/:id - Update petty cash entry
 */
export async function updatePettyCashEntry(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    const service = getService()
    console.log('[PUT /api/finance/petty-cash/:id] Updating entry:', id)
    const entry = await service.updatePettyCashEntry(id, req.body)
    console.log('[PUT /api/finance/petty-cash/:id] ✅ Entry updated')
    res.json(entry)
  } catch (err: any) {
    console.error('[PUT /api/finance/petty-cash/:id] ❌ Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * DELETE /api/finance/petty-cash/:id - Delete petty cash entry
 */
export async function deletePettyCashEntry(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    const service = getService()
    console.log('[DELETE /api/finance/petty-cash/:id] Deleting entry:', id)
    await service.deletePettyCashEntry(id)
    console.log('[DELETE /api/finance/petty-cash/:id] ✅ Entry deleted')
    res.json({ success: true, message: 'Petty cash entry deleted' })
  } catch (err: any) {
    console.error('[DELETE /api/finance/petty-cash/:id] ❌ Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/petty-cash/:id/post - Post/finalize petty cash entry
 */
export async function postPettyCashEntry(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    const { postedByUserId } = req.body as { postedByUserId?: string }
    const service = getService()
    console.log('[POST /api/finance/petty-cash/:id/post] Posting entry:', id, 'by user:', postedByUserId)
    const entry = await service.postPettyCashEntry(id, postedByUserId)
    console.log('[POST /api/finance/petty-cash/:id/post] ✅ Entry posted')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/petty-cash/:id/post] ❌ Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}


