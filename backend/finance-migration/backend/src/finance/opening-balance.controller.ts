/**
 * File: backend/src/finance/opening-balance.controller.ts
 * Purpose: Express controller for Opening Balance CRUD operations
 * 
 * Endpoints:
 * - POST /api/finance/opening-balance - create new opening balance entry
 * - GET  /api/finance/opening-balance - list opening balance entries
 * - GET  /api/finance/opening-balance/:id - get specific opening balance
 */

import express, { Request, Response } from 'express'
import { OpeningBalanceService } from './opening-balance.service.js'
import { parseExcludeClosedRanges } from './fiscal-year-filter.util.js'

let openingBalanceService: OpeningBalanceService | null = null

/**
 * Get or initialize service
 */
function getService(): OpeningBalanceService {
  if (!openingBalanceService) {
    openingBalanceService = new OpeningBalanceService()
  }
  return openingBalanceService
}

const EITHER_DEBIT_OR_CREDIT_CONSTRAINT = 'check_either_debit_or_credit'
const EITHER_DEBIT_OR_CREDIT_MESSAGE =
  'Each row must have an amount in either Debit or Credit, not both.'

function getSubmittedLines(body: any): any[] {
  const payload =
    body && typeof body === 'object' && body.data && typeof body.data === 'object'
      ? body.data
      : body
  return Array.isArray(payload?.lines) ? payload.lines : []
}

function getInvalidOpeningBalanceLineIndexes(lines: any[]): number[] {
  return lines.flatMap((line, index) => {
    const debit = Number(line?.debit ?? 0)
    const credit = Number(line?.credit ?? 0)
    const hasExactlyOnePositiveAmount =
      (debit > 0 && credit === 0) || (credit > 0 && debit === 0)
    return hasExactlyOnePositiveAmount ? [] : [index]
  })
}

function sendOpeningBalanceError(
  res: Response,
  error: any,
  operation: string,
  lines: any[] = [],
): void {
  const code = String(error?.code || '')
  const constraint = String(error?.constraint || '').toLowerCase()
  const errorMessage = String(error?.message || '').toLowerCase()
  const isDebitCreditConstraint =
    constraint === EITHER_DEBIT_OR_CREDIT_CONSTRAINT ||
    (code === '23514' && errorMessage.includes(EITHER_DEBIT_OR_CREDIT_CONSTRAINT)) ||
    errorMessage.includes(EITHER_DEBIT_OR_CREDIT_CONSTRAINT)

  console.error(`[${operation}]`, error)

  if (isDebitCreditConstraint) {
    res.status(422).json({
      success: false,
      error: EITHER_DEBIT_OR_CREDIT_MESSAGE,
      message: EITHER_DEBIT_OR_CREDIT_MESSAGE,
      fields: ['debit', 'credit'],
      rowIndices: getInvalidOpeningBalanceLineIndexes(lines),
      status: 'error',
    })
    return
  }

  const safeMessage = `Failed to ${operation}.`
  res.status(500).json({
    success: false,
    error: safeMessage,
    message: safeMessage,
    status: 'error',
  })
}

/**
 * POST /api/finance/opening-balance - Create opening balance entry
 */
export async function createOpeningBalance(req: Request, res: Response): Promise<void> {
  try {
    const service = getService()
    const rawBody: any = req.body
    const payload =
      rawBody && typeof rawBody === 'object' && rawBody.data && typeof rawBody.data === 'object'
        ? rawBody.data
        : rawBody
    console.log('[POST /api/finance/opening-balance] Creating opening balance:', {
      orgId: payload?.orgId,
      businessUnitId: payload?.businessUnitId,
      linesCount: payload?.lines?.length
    })
    
    const { orgId, businessUnitId, transactionDate, lines, createdBy, remarks, branchId, fiscalYearId } = payload || {}
    const deepVoucherNo = (() => {
      const candidates: any[] = []
      if (payload && typeof payload === 'object') {
        candidates.push(payload)
        if ((payload as any).data && typeof (payload as any).data === 'object') candidates.push((payload as any).data)
        if ((payload as any).payload && typeof (payload as any).payload === 'object') candidates.push((payload as any).payload)
        if ((payload as any).body && typeof (payload as any).body === 'object') candidates.push((payload as any).body)
      }
      for (const item of candidates) {
        const value = String(item?.voucherNo || item?.voucher_no || item?.voucher_number || '').trim()
        if (value) return value
      }
      return ''
    })()
    const headerVoucherNo = String(req.headers['x-voucher-no'] || req.headers['x-voucher-number'] || '').trim()
    const originalUrl = String((req as any).originalUrl || req.url || '')
    const rawUrlVoucherNo = (() => {
      const match = originalUrl.match(/[?&](voucherNo|voucher_no|voucher_number)=([^&]+)/i)
      const encoded = match?.[2] || ''
      if (!encoded) return ''
      try {
        return decodeURIComponent(encoded).trim()
      } catch {
        return String(encoded).trim()
      }
    })()
    const queryVoucherNo = String(
      (req.query?.voucherNo as string) ||
        (req.query?.voucher_no as string) ||
        (req.query?.voucher_number as string) ||
        rawUrlVoucherNo ||
        ''
    ).trim()
    const voucherNo = String(
      payload?.voucherNo ||
        payload?.voucher_no ||
        payload?.voucher_number ||
        deepVoucherNo ||
        queryVoucherNo ||
        headerVoucherNo ||
        ''
    ).trim()
    
    // Validate required fields
    if (!orgId || !businessUnitId || !transactionDate || !lines || lines.length === 0) {
      res.status(400).json({ 
        error: 'orgId, businessUnitId, transactionDate, and lines are required',
        received: { orgId, businessUnitId, transactionDate, linesCount: lines?.length }
      })
      return
    }

    const entry = await service.createOpeningBalance({
      orgId,
      businessUnitId,
      transactionDate,
      lines,
      createdBy,
      remarks,
      branchId,
      fiscalYearId: fiscalYearId || payload.fiscal_year_id || undefined
    })

    console.log('[POST /api/finance/opening-balance] ✅ Opening balance saved successfully, entry ID:', entry.id)
    res.status(201).json({ data: entry, status: 'success' })
  } catch (err: any) {
    sendOpeningBalanceError(
      res,
      err,
      'create opening balance',
      getSubmittedLines(req.body),
    )
  }
}

/**
 * GET /api/finance/opening-balance - List opening balance entries
 */
export async function listOpeningBalances(req: Request, res: Response): Promise<void> {
  try {
    const { businessUnitId, limit = 50, offset = 0, accountCode, accountName, fiscalYearId } = req.query
    const dateFrom = (req.query.dateFrom || req.query.date_from) as string | undefined
    const dateTo = (req.query.dateTo || req.query.date_to) as string | undefined
    const excludeClosedRanges = parseExcludeClosedRanges(req.query.exclude_closed_ranges)
    
    // ✅ IMPORTANT: Log all parameters including fiscal_year_id for debugging
    const resolvedFiscalYearId = (fiscalYearId as string) || (req.query?.fiscal_year_id as string) || undefined
    console.log('[GET /api/finance/opening-balance] Listing opening balances', {
      businessUnitId,
      accountCode,
      accountName,
      dateFrom,
      dateTo,
      fiscalYearId,
      fiscal_year_id: req.query?.fiscal_year_id,
      resolvedFiscalYearId,
      queryParams: JSON.stringify(req.query),
    })
    
    const service = getService()
    const entries = await service.listOpeningBalances(
      businessUnitId as string,
      Number(limit),
      Number(offset),
      accountCode as string,
      accountName as string,
      dateFrom,
      dateTo,
      excludeClosedRanges.length ? excludeClosedRanges : undefined,
      resolvedFiscalYearId,
    )

    console.log('[GET /api/finance/opening-balance] ✅ Found', entries.length, 'opening balance entries', {
      businessUnitId,
      resolvedFiscalYearId,
    })
    res.json({ data: entries, status: 'success' })
  } catch (err: any) {
    sendOpeningBalanceError(res, err, 'fetch opening balances')
  }
}

/**
 * GET /api/finance/opening-balance/:id - Get specific opening balance
 */
export async function getOpeningBalance(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params
    console.log('[GET /api/finance/opening-balance/:id] Fetching opening balance with ID:', id)
    
    const service = getService()
    const entry = await service.getOpeningBalanceById(String(id))

    if (!entry) {
      res.status(404).json({ error: 'Opening balance not found', status: 'error' })
      return
    }

    console.log('[GET /api/finance/opening-balance/:id] ✅ Found entry with', entry.lines?.length || 0, 'lines')
    res.json({ data: entry, status: 'success' })
  } catch (err: any) {
    sendOpeningBalanceError(res, err, 'fetch opening balance')
  }
}

/**
 * PUT /api/finance/opening-balance/:id - Update opening balance entry
 */
export async function updateOpeningBalance(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params
    const { lines, remarks, updatedBy } = req.body
    console.log('[PUT /api/finance/opening-balance/:id] Updating opening balance:', {
      id,
      linesCount: lines?.length
    })
    
    // Validate required fields
    if (!lines || lines.length === 0) {
      res.status(400).json({ 
        error: 'lines are required',
        received: { linesCount: lines?.length }
      })
      return
    }

    const service = getService()
    const entry = await service.updateOpeningBalance(String(id), {
      lines,
      remarks,
      updatedBy
    })

    console.log('[PUT /api/finance/opening-balance/:id] ✅ Opening balance updated successfully, entry ID:', id)
    res.status(200).json({ data: entry, status: 'success' })
  } catch (err: any) {
    sendOpeningBalanceError(
      res,
      err,
      'update opening balance',
      getSubmittedLines(req.body),
    )
  }
}

/**
 * POST /api/finance/opening-balance/:id/post - Post opening balance to journal_entries
 */
export async function postOpeningBalance(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params
    const payload = req.body
    console.log('[POST /api/finance/opening-balance/:id/post] Posting opening balance:', {
      id,
      voucherNo: payload.voucher_no
    })
    
    // Validate required fields
    if (!payload.org_id || !payload.voucher_no) {
      res.status(400).json({ 
        error: 'org_id and voucher_no are required',
        status: 'error'
      })
      return
    }

    const service = getService()
    const result = await service.postOpeningBalance(String(id), payload)

    console.log('[POST /api/finance/opening-balance/:id/post] ✅ Opening balance posted successfully')
    res.status(200).json({ data: result, status: 'success' })
  } catch (err: any) {
    sendOpeningBalanceError(res, err, 'post opening balance')
  }
}

/**
 * DELETE /api/finance/opening-balance/:id - Delete opening balance entry
 */
export async function deleteOpeningBalance(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params
    console.log('[DELETE /api/finance/opening-balance/:id] Deleting opening balance:', id)
    
    const service = getService()
    const result = await service.deleteOpeningBalance(String(id))

    console.log('[DELETE /api/finance/opening-balance/:id] ✅ Opening balance deleted successfully')
    res.status(200).json({ data: result, status: 'success' })
  } catch (err: any) {
    sendOpeningBalanceError(res, err, 'delete opening balance')
  }
}

/**
 * Export controller functions
 */
export default {
  createOpeningBalance,
  listOpeningBalances,
  getOpeningBalance,
  updateOpeningBalance,
  postOpeningBalance,
  deleteOpeningBalance
}
