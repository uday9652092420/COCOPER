/**
 * File: backend/src/finance/journal-entries.controller.ts
 * Purpose: Express controller for journal entries CRUD operations
 * 
 * Endpoints:
 * - GET  /api/finance/journal-entries - list recent journal entries
 * - POST /api/finance/journal-entries - create new journal entry with lines
 * - GET  /api/finance/journal-entries/:id - get specific journal entry with lines
 * - PUT  /api/finance/journal-entries/:id - update a journal entry
 * - DELETE /api/finance/journal-entries/:id - delete a journal entry
 * - POST /api/finance/journal-entries/:id/post - mark as posted
 */

import express, { Request, Response } from 'express'
import { JournalEntriesService } from './journal-entries.service'
import { JOURNAL_LINE_ACCOUNT_REQUIRED_MESSAGE } from './journal-entries.repository'
import { parseExcludeClosedRanges } from './fiscal-year-filter.util.js'
import { DatabaseService } from '../database/database.service'

let journalEntriesService: JournalEntriesService | null = null

const getJournalEntryErrorStatus = (err: any): number =>
  err?.message === JOURNAL_LINE_ACCOUNT_REQUIRED_MESSAGE ? 400 : 500

/**
 * Get or initialize service
 */
function getService(): JournalEntriesService {
  if (!journalEntriesService) {
    // Create a real DatabaseService instance
    const dbService = new DatabaseService()
    journalEntriesService = new JournalEntriesService(dbService)
    console.log('[JournalEntriesController] Service initialized with DatabaseService')
  }
  return journalEntriesService
}

/**
 * GET /api/finance/journal-entries - List journal entries with filters
 */
export async function getJournalEntries(req: Request, res: Response): Promise<void> {
  try {
    const limit = Number(req.query.limit) || 10
    const offset = Number(req.query.offset) || 0
    const orgId = (req.query.org_id ?? req.query.orgId) as string | undefined
    const supplierId = req.query.supplier_id as string | undefined
    const customerId = req.query.customer_id as string | undefined
    const businessUnitId = (req.query.business_unit_id ?? req.query.businessUnitId) as string | undefined
    const branchId = (req.query.branch_id ?? req.query.branchId) as string | undefined
    const fiscalYearId = (req.query.fiscal_year_id ?? req.query.fiscalYearId) as string | undefined
    const dateFrom = req.query.date_from as string | undefined
    const dateTo = req.query.date_to as string | undefined
    const excludeClosedRanges = parseExcludeClosedRanges(req.query.exclude_closed_ranges)
    const accountId = req.query.account_id as string | undefined
    const excludeDraftPettyCash = req.query.exclude_draft_petty_cash === 'true'
    
    console.log('[GET /api/finance/journal-entries] 📥 Filters:', {
      orgId,
      supplierId,
      customerId,
      businessUnitId,
      branchId,
      fiscalYearId,
      dateFrom,
      dateTo,
      accountId,
      excludeDraftPettyCash,
      limit,
      offset
    })
    
    const service = getService()
    const entries = await service.getJournalEntries(limit, offset, {
      orgId,
      supplierId,
      customerId,
      businessUnitId,
      branchId,
      fiscalYearId,
      dateFrom,
      dateTo,
      accountId,
      excludeClosedRanges: excludeClosedRanges.length ? excludeClosedRanges : undefined,
      excludeDraftPettyCash,
    })
    res.json(entries)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries - Create new journal entry with lines
 */
export async function createJournalEntry(req: Request, res: Response): Promise<void> {
  try {
    req.body.fiscal_year_id = req.body.fiscal_year_id ?? req.body.fiscalYearId ?? req.body.fiscalYear?.id ?? null

    const service = getService()
    console.log('[POST /api/finance/journal-entries] 📥 Request received')
    console.log('[POST /api/finance/journal-entries] voucher_no:', req.body.voucher_no)
    console.log('[POST /api/finance/journal-entries] org_id:', req.body.org_id)
    console.log('[POST /api/finance/journal-entries] business_unit_id:', req.body.business_unit_id)
    console.log('[POST /api/finance/journal-entries] fiscal_year_id:', req.body.fiscal_year_id)
    console.log('[POST /api/finance/journal-entries] voucher_type_id:', req.body.voucher_type_id)  // ✅ Log voucher_type_id
    console.log('[POST /api/finance/journal-entries] entry_type:', req.body.entry_type)
    console.log('[POST /api/finance/journal-entries] branch_id:', req.body.branch_id)
    console.log('[POST /api/finance/journal-entries] Creating journal entry:', req.body.voucher_no)
    
    const entry = await service.createJournalEntry(req.body)
    console.log('[POST /api/finance/journal-entries] ✅ Journal entry saved successfully')
    res.status(201).json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries] ❌ Error:', err.message)
    res.status(getJournalEntryErrorStatus(err)).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/:id - Get specific journal entry with lines
 */
export async function getJournalEntryById(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    console.log('[GET /api/finance/journal-entries/:id] Fetching journal entry with ID:', id)
    const service = getService()
    const entry = await service.getJournalEntryById(id)

    console.log('[GET /api/finance/journal-entries/:id] ✅ Found entry:', entry.id, entry.voucher_no)
    console.log('[GET /api/finance/journal-entries/:id] Found', entry.lines?.length || 0, 'lines')

    res.json(entry)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/:id] ❌ Error:', err.message)
    res.status(404).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/:id/post - Mark as posted
 */
export async function postJournalEntry(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    const service = getService()
    console.log('[POST /api/finance/journal-entries/:id/post] Posting entry:', id)
    const entry = await service.postJournalEntry(id)

    console.log('[POST /api/finance/journal-entries/:id/post] ✅ Entry posted successfully')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/:id/post] Error:', err.message)
    res.status(getJournalEntryErrorStatus(err)).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview - Preview vouchers by transaction ID
 */
export async function previewVouchers(req: Request, res: Response): Promise<void> {
  try {
    const { transactionId } = req.query
    console.log('[GET /api/finance/journal-entries/preview] Preview vouchers - transactionId:', transactionId)
    
    if (!transactionId) {
      res.status(400).json({ error: 'transactionId is required' })
      return
    }

    const service = getService()
    const result = await service.previewVouchers(String(transactionId))

    console.log('[GET /api/finance/journal-entries/preview] ✅ Preview result:', result)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview-sales-returns - Preview vouchers for sales returns by transaction ID
 */
export async function previewVouchersSalesReturns(req: Request, res: Response): Promise<void> {
  try {
    const { transactionId } = req.query
    console.log('[GET /api/finance/journal-entries/preview-sales-returns] Preview vouchers sales returns - transactionId:', transactionId)
    
    if (!transactionId) {
      res.status(400).json({ error: 'transactionId is required' })
      return
    }

    const service = getService()
    const result = await service.previewVouchersSalesReturns(String(transactionId))

    console.log('[GET /api/finance/journal-entries/preview-sales-returns] ✅ Preview result:', result)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-sales-returns] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/create-or-update - Create or update journal entry based on voucher_no
 */
export async function createOrUpdateJournalEntry(req: Request, res: Response): Promise<void> {
  try {
    const service = getService()
    console.log('[POST /api/finance/journal-entries/create-or-update] Creating or updating journal entry:', {
      voucher_no: req.body.voucher_no,
      transaction_date: req.body.transaction_date,
      entry_type: req.body.entry_type,
      status: req.body.status,
      transaction_id: req.body.transaction_id ?? null,
    })
    // Normalize fiscal_year_id so downstream layers receive it consistently
    req.body.fiscal_year_id = req.body.fiscal_year_id ?? req.body.fiscalYearId ?? (req.body.fiscalYear && req.body.fiscalYear.id) ?? null
    // Optional source document id (e.g. sales invoice); other screens may omit
    req.body.transaction_id = req.body.transaction_id ?? req.body.transactionId ?? null
    console.log('[POST /api/finance/journal-entries/create-or-update] fiscal_year_id:', req.body.fiscal_year_id)
    console.log('[POST /api/finance/journal-entries/create-or-update] transaction_id:', req.body.transaction_id)

    const entry = await service.createOrUpdateJournalEntry(req.body)
    console.log('[POST /api/finance/journal-entries/create-or-update] ✅ Journal entry created/updated successfully with date:', entry.transaction_date)
    res.status(201).json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/create-or-update] Error:',err.message)
    res.status(getJournalEntryErrorStatus(err)).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/sales-posting - Post sales invoice (post journal entry and mark invoice Posted)
 */
export async function postSalesInvoice(req: Request, res: Response): Promise<void> {
  try {
    const { journal_entry_id, sales_invoice_id } = req.body
    
    if (!journal_entry_id || !sales_invoice_id) {
      res.status(400).json({ error: 'journal_entry_id and sales_invoice_id are required' })
      return
    }

    const service = getService()
    console.log('[POST /api/finance/journal-entries/sales-posting] Posting journal entry:', journal_entry_id, 'for sales invoice:', sales_invoice_id)
    const entry = await service.postSalesInvoice(journal_entry_id, sales_invoice_id)
    console.log('[POST /api/finance/journal-entries/sales-posting] ✅ Journal entry posted for sales invoice')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/sales-posting] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/sales-returns-posting - Post sales return (post journal entry and mark return Posted)
 */
export async function postSalesReturn(req: Request, res: Response): Promise<void> {
  try {
    const { journal_entry_id, sales_return_id } = req.body
    
    if (!journal_entry_id || !sales_return_id) {
      res.status(400).json({ error: 'journal_entry_id and sales_return_id are required' })
      return
    }

    const service = getService()
    console.log('[POST /api/finance/journal-entries/sales-returns-posting] Posting journal entry:', journal_entry_id, 'for sales return:', sales_return_id)
    const entry = await service.postSalesReturn(journal_entry_id, sales_return_id)
    console.log('[POST /api/finance/journal-entries/sales-returns-posting] ✅ Journal entry posted for sales return')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/sales-returns-posting] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview-purchase-invoice - Preview vouchers for purchase invoice by transaction ID
 */
export async function previewVouchersPurchaseInvoice(req: Request, res: Response): Promise<void> {
  try {
    const { transactionId } = req.query
    console.log('[GET /api/finance/journal-entries/preview-purchase-invoice] Preview vouchers purchase invoice - transactionId:', transactionId)
    
    if (!transactionId) {
      res.status(400).json({ error: 'transactionId is required' })
      return
    }

    const service = getService()
    const result = await service.previewVouchersPurchaseInvoice(Number(transactionId))

    console.log('[GET /api/finance/journal-entries/preview-purchase-invoice] ✅ Preview result:', result)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-purchase-invoice] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/purchase-posting - Post journal entry for purchase invoice (no stock update)
 */
export async function postPurchaseInvoice(req: Request, res: Response): Promise<void> {
  try {
    const { journal_entry_id, purchase_invoice_id } = req.body
    
    if (!journal_entry_id || !purchase_invoice_id) {
      res.status(400).json({ error: 'journal_entry_id and purchase_invoice_id are required' })
      return
    }

    const service = getService()
    console.log('[POST /api/finance/journal-entries/purchase-posting] Posting journal entry:', journal_entry_id, 'with purchase invoice:', purchase_invoice_id)
    const entry = await service.postPurchaseInvoice(journal_entry_id, Number(purchase_invoice_id))
    console.log('[POST /api/finance/journal-entries/purchase-posting] ✅ Journal entry posted for purchase invoice')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/purchase-posting] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview-purchase-return - Preview vouchers for purchase return
 */
export async function previewVouchersPurchaseReturn(req: Request, res: Response): Promise<void> {
  try {
    const { transaction_id } = req.query
    const service = getService()
    console.log('[GET /api/finance/journal-entries/preview-purchase-return] Previewing vouchers for purchase return:', transaction_id)
    
    if (!transaction_id) {
      res.status(400).json({ error: 'transaction_id is required' })
      return
    }

    const preview = await service.previewVouchersPurchaseReturn(Number(transaction_id))
    console.log('[GET /api/finance/journal-entries/preview-purchase-return] ✅ Vouchers previewed')
    res.json(preview)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-purchase-return] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview-stock-transfer - Preview vouchers by transaction ID
 */
export async function previewVouchersStockTransfer(req: Request, res: Response): Promise<void> {
  try {
    const { transactionId } = req.query
    console.log('[GET /api/finance/journal-entries/preview-stock-transfer] Preview vouchers stock transfer- transactionId:', transactionId)
    
    if (!transactionId) {
      res.status(400).json({ error: 'transactionId is required' })
      return
    }

    const service = getService()
    const result = await service.previewVouchersStockTransfer(String(transactionId))

    console.log('[GET /api/finance/journal-entries/preview-stock-transfer] ✅ Preview result:', result)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-stock-transfer] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview-stock-transfer-receivable - Preview vouchers for stock transfer IN mode (receivable)
 */
export async function previewVouchersStockTransferReceivable(req: Request, res: Response): Promise<void> {
  try {
    const { transactionId } = req.query
    console.log('[GET /api/finance/journal-entries/preview-stock-transfer-receivable] Preview vouchers stock transfer receivable - transactionId:', transactionId)
    
    if (!transactionId) {
      res.status(400).json({ error: 'transactionId is required' })
      return
    }

    const service = getService()
    const result = await service.previewVouchersStockTransferReceivable(String(transactionId))

    console.log('[GET /api/finance/journal-entries/preview-stock-transfer-receivable] ✅ Preview result:', result)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-stock-transfer-receivable] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/purchase-return-posting - Post purchase return vouchers
 */
export async function postPurchaseReturn(req: Request, res: Response): Promise<void> {
  try {
    const { journal_entry_id, purchase_return_id } = req.body

    if (!journal_entry_id || !purchase_return_id) {
      res.status(400).json({ error: 'journal_entry_id and purchase_return_id are required' })
      return
    }

    const service = getService()
    console.log('[POST /api/finance/journal-entries/purchase-return-posting] Posting journal entry:', journal_entry_id, 'with purchase return:', purchase_return_id)
    const entry = await service.postPurchaseReturn(journal_entry_id, Number(purchase_return_id))
    console.log('[POST /api/finance/journal-entries/purchase-return-posting] ✅ Journal entry posted for purchase return')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/purchase-return-posting] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview-pos-sales - Preview vouchers for POS checkout
 */
export async function previewVouchersPosSales(req: Request, res: Response): Promise<void> {
  try {
    const { transactionId } = req.query
    console.log('[GET /api/finance/journal-entries/preview-pos-sales] Preview POS vouchers - transactionId:', transactionId)

    if (!transactionId) {
      res.status(400).json({ error: 'transactionId is required' })
      return
    }

    const service = getService()
    const result = await service.previewVouchersPosSales(String(transactionId))

    console.log('[GET /api/finance/journal-entries/preview-pos-sales] Preview result:', result)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-pos-sales] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/pos-posting - Post journal entry for POS checkout sale
 */
export async function postPosSales(req: Request, res: Response): Promise<void> {
  try {
    const { journal_entry_id, pos_checkout_id } = req.body

    if (!journal_entry_id || !pos_checkout_id) {
      res.status(400).json({ error: 'journal_entry_id and pos_checkout_id are required' })
      return
    }

    const service = getService()
    console.log('[POST /api/finance/journal-entries/pos-posting] Posting journal entry:', journal_entry_id, 'for POS checkout:', pos_checkout_id)
    const entry = await service.postPosSales(journal_entry_id, pos_checkout_id)
    console.log('[POST /api/finance/journal-entries/pos-posting] Journal entry posted for POS checkout')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/pos-posting] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * GET /api/finance/journal-entries/preview-pos-sales-returns - Preview vouchers for POS sales return
 */
export async function previewVouchersPosSalesReturns(req: Request, res: Response): Promise<void> {
  try {
    const { transactionId } = req.query
    console.log('[GET /api/finance/journal-entries/preview-pos-sales-returns] Preview POS sales return vouchers - transactionId:', transactionId)

    if (!transactionId) {
      res.status(400).json({ error: 'transactionId is required' })
      return
    }

    const service = getService()
    const result = await service.previewVouchersPosSalesReturns(String(transactionId))

    console.log('[GET /api/finance/journal-entries/preview-pos-sales-returns] Preview result:', result)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-pos-sales-returns] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/pos-sales-return-posting - Post journal entry for POS sales return
 */
export async function postPosSalesReturn(req: Request, res: Response): Promise<void> {
  try {
    const { journal_entry_id, pos_sales_return_id } = req.body

    if (!journal_entry_id || !pos_sales_return_id) {
      res.status(400).json({ error: 'journal_entry_id and pos_sales_return_id are required' })
      return
    }

    const service = getService()
    console.log('[POST /api/finance/journal-entries/pos-sales-return-posting] Posting journal entry:', journal_entry_id, 'for POS sales return:', pos_sales_return_id)
    const entry = await service.postPosSalesReturn(journal_entry_id, pos_sales_return_id)
    console.log('[POST /api/finance/journal-entries/pos-sales-return-posting] Journal entry posted for POS sales return')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/pos-sales-return-posting] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/stock-transfer-posting - Post stock transfer vouchers
 */
export async function postStockTransfer(req: Request, res: Response): Promise<void> {
  try {
    const { journal_entry_id, stock_transfer_id } = req.body

    if (!journal_entry_id || !stock_transfer_id) {
      res.status(400).json({ error: 'journal_entry_id and stock_transfer_id are required' })
      return
    }

    const service = getService()
    console.log('[POST /api/finance/journal-entries/stock-transfer-posting] Posting journal entry:', journal_entry_id, 'with stock transfer:', stock_transfer_id)
    const entry = await service.postStockTransfer(journal_entry_id, stock_transfer_id)
    console.log('[POST /api/finance/journal-entries/stock-transfer-posting] ✅ Journal entry posted for stock transfer')
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/stock-transfer-posting] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

export async function previewVouchersInventoryAdjustment(req: Request, res: Response): Promise<void> {
  try {
    const adjustmentId = String(req.query.transactionId || '')
    const orgId = String(req.header('x-org-id') || '').trim()
    if (!adjustmentId || !orgId) {
      res.status(400).json({ error: 'transactionId and X-Org-Id are required' })
      return
    }
    const result = await getService().previewVouchersInventoryAdjustment(adjustmentId, orgId)
    res.json(result)
  } catch (err: any) {
    console.error('[GET /api/finance/journal-entries/preview-inventory-adjustment] Error:', err.message)
    res.status(400).json({ error: err.message })
  }
}

export async function postInventoryAdjustment(req: Request, res: Response): Promise<void> {
  try {
    const adjustmentId = String(req.body?.adjustment_id || '')
    const orgId = String(req.header('x-org-id') || '').trim()
    if (!adjustmentId || !orgId) {
      res.status(400).json({ error: 'adjustment_id and X-Org-Id are required' })
      return
    }
    const userId = (req as any).userId || req.headers['x-user-id']
    const entry = await getService().postInventoryAdjustment(adjustmentId, String(userId || ''), orgId)
    res.json(entry)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/inventory-adjustment-posting] Error:', err.message)
    res.status(400).json({ error: err.message })
  }
}

/**
 * PUT /api/finance/journal-entries/:id - Update journal entry
 */
export async function updateJournalEntry(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    req.body.fiscal_year_id = req.body.fiscal_year_id ?? req.body.fiscalYearId ?? req.body.fiscalYear?.id ?? null

    const service = getService()
    const entry = await service.updateJournalEntry(id, req.body)
    res.json(entry)
  } catch (err: any) {
    console.error('[PUT /api/finance/journal-entries/:id] Error:', err.message)
    res.status(getJournalEntryErrorStatus(err)).json({ error: err.message })
  }
}

/**
 * DELETE /api/finance/journal-entries/:id - Delete journal entry
 */
export async function deleteJournalEntry(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params as { id: string }
    const service = getService()
    await service.deleteJournalEntry(id)
    res.status(204).send()
  } catch (err: any) {
    console.error('[DELETE /api/finance/journal-entries/:id] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * POST /api/finance/journal-entries/resolve-account-parties
 * Body: { accountIds: string[], org_id?: string, business_unit_id?: string }
 * Returns: Record<accountId, { name: string, partyType: 'customer' | 'supplier' }>
 */
export async function resolveAccountParties(req: Request, res: Response): Promise<void> {
  try {
    const accountIds = req.body?.accountIds
    const org_id = req.body?.org_id as string | undefined
    const business_unit_id = req.body?.business_unit_id as string | undefined
    if (!Array.isArray(accountIds)) {
      res.status(400).json({ error: 'accountIds must be an array' })
      return
    }
    const service = getService()
    const map = await service.resolveAccountPartyNames(accountIds, org_id ?? null, business_unit_id ?? null)
    res.json(map)
  } catch (err: any) {
    console.error('[POST /api/finance/journal-entries/resolve-account-parties]', err.message)
    res.status(500).json({ error: err.message })
  }
}

/**
 * Export Express routes
 */
export function createJournalEntriesRoutes(router: express.Router): void {
  router.get('/journal-entries', getJournalEntries)
  router.post('/journal-entries', createJournalEntry)
  router.post('/journal-entries/resolve-account-parties', resolveAccountParties)
  router.get('/journal-entries/:id', getJournalEntryById)
  router.put('/journal-entries/:id', updateJournalEntry)
  router.delete('/journal-entries/:id', deleteJournalEntry)
  router.post('/journal-entries/:id/post', postJournalEntry)
}

export default {
  getJournalEntries,
  createJournalEntry,
  createOrUpdateJournalEntry,
  postSalesInvoice,
  postSalesReturn,
  previewVouchers,
  previewVouchersSalesReturns,
  previewVouchersPurchaseInvoice,
  postPurchaseInvoice,
  previewVouchersPurchaseReturn,
  postPurchaseReturn,
  postStockTransfer,
  previewVouchersStockTransfer,
  previewVouchersStockTransferReceivable,
  previewVouchersPosSales,
  postPosSales,
  previewVouchersPosSalesReturns,
  postPosSalesReturn,
  getJournalEntryById,
  updateJournalEntry,
  deleteJournalEntry,
  postJournalEntry,
  resolveAccountParties,
  createJournalEntriesRoutes
}