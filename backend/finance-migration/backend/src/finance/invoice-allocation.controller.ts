/**
 * Invoice allocation: debits = open invoices (ledger balance > 0);
 * credits = advance payments, supplier posted purchase returns (linked to open PINV), journal lines (voucher_type_id=2).
 * Ledger credit-note rows are not loaded into `credits` (not shown on the allocation credits / advances grid).
 */
import type { Request, Response } from 'express'
import { randomUUID } from 'crypto'
import { DatabaseService } from '../database/database.service.js'

const database = new DatabaseService()

const CL_OPEN = `(COALESCE(cl.balance_amount, GREATEST(0,
  COALESCE(cl.amount, 0) - COALESCE(cl.paid_amount, 0) - COALESCE(cl.hold_amount, 0)
)) > 0)`

const SL_OPEN = `(COALESCE(sl.balance_amount, GREATEST(0,
  COALESCE(sl.amount, 0) - COALESCE(sl.paid_amount, 0)
)) > 0)`

export type AccountType = 'Customer' | 'Supplier'

export interface AllocationRow {
  id: string
  invoiceNo: string
  invoiceDate: string
  invoiceAmount: number
  allocatedAmount: number
  balanceAmount: number
  currency: string
  documentKind: 'invoice' | 'advance' | 'credit_note' | 'journal_adjustment' | 'purchase_return' | 'sales_return'
  allocationSide: 'debit' | 'credit'
}

export interface InvoiceAllocationRequestBody {
  orgId?: string
  businessUnitId: string
  accountType: AccountType
  partyId: string
  unpaidOnly?: boolean
  overdueOnly?: boolean
  advances?: boolean
  partiallyAllocated?: boolean
  creditNotes?: boolean
  journalAdjustments?: boolean
}

/** Request flags may be real booleans or string "true"/"false" from proxies; never use Boolean(s) on strings. */
function reqBool(v: unknown): boolean {
  if (v === true || v === 1) return true
  if (v === false || v === 0 || v == null) return false
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase()
    return s === 'true' || s === '1' || s === 'yes'
  }
  return false
}

export interface SaveInvoiceAllocationRequestBody {
  orgId: string
  businessUnitId: string
  accountType: AccountType
  partyId: string
  targetDebitId: string
  targetDebitIds?: string[]
  allocations: Array<{ creditId: string; applyAmount: number }>
}

function parseCreditId(
  raw: string
): { kind: 'advance' | 'purchase_return' | 'sales_return' | 'customer_advance' | 'journal_line' | 'unknown'; id: string } {
  const s = String(raw || '').trim()
  if (s.startsWith('sp-')) return { kind: 'advance', id: s.slice(3).trim() }
  if (s.startsWith('pr-')) return { kind: 'purchase_return', id: s.slice(3).trim() }
  if (s.startsWith('cp-')) return { kind: 'customer_advance', id: s.slice(3).trim() }
  if (s.startsWith('sr-')) return { kind: 'sales_return', id: s.slice(3).trim() }
  if (s.startsWith('jel-')) return { kind: 'journal_line', id: s.slice(4).trim() }
  return { kind: 'unknown', id: s }
}

function parseTargetId(raw: string):
  | { kind: 'supplier_ledger'; id: number }
  | { kind: 'journal_entry_line'; id: string }
  | { kind: 'unknown' } {
  const s = String(raw || '').trim()
  if (s.startsWith('jel-')) return { kind: 'journal_entry_line', id: s.slice(4).trim() }
  const n = parseInt(s, 10)
  if (!Number.isNaN(n)) return { kind: 'supplier_ledger', id: n }
  return { kind: 'unknown' }
}

function parseCustomerTargetId(raw: string):
  | { kind: 'customer_ledger'; id: string }
  | { kind: 'journal_entry_line'; id: string }
  | { kind: 'unknown' } {
  const s = String(raw || '').trim()
  if (s.startsWith('jel-')) return { kind: 'journal_entry_line', id: s.slice(4).trim() }
  // customer_ledger id can be integer or uuid across deployments; keep as text.
  return s ? { kind: 'customer_ledger', id: s } : { kind: 'unknown' }
}

/**
 * When Advances / Credit notes / Journal adjustments are all unchecked, treat as "no narrowing":
 * load every credit channel. When any is explicitly checked true, load only checked channels.
 *
 * Exception: **unpaidOnly**, **partiallyAllocated**, or **overdueOnly** means "invoice rows only" for the workspace —
 * do not load advances/returns (or journals) unless those filters are explicitly checked.
 */
function anyCreditChannelChecked(body: InvoiceAllocationRequestBody): boolean {
  return reqBool(body.advances) || reqBool(body.creditNotes) || reqBool(body.journalAdjustments)
}

function invoiceOnlyCreditWorkspace(body: InvoiceAllocationRequestBody): boolean {
  return (
    reqBool(body.unpaidOnly) ||
    reqBool(body.partiallyAllocated) ||
    reqBool(body.overdueOnly)
  )
}

/** Journal adjustments checked without Advances: invoices and payment/return credits are omitted; only JE lines (voucher_type_id=2) appear. */
function journalAdjustmentExclusiveWorkspace(body: InvoiceAllocationRequestBody): boolean {
  return reqBool(body.journalAdjustments) && !reqBool(body.advances)
}

/**
 * Supplier AP: hide open PINVs on the credits/invoice-side grid when **only** Advances **or** **only** Credit Notes
 * is checked (isolated channel). Checking **both** together loads PINVs for allocation against advances/CN context.
 * (Journal-without-advances is handled by journalAdjustmentExclusiveWorkspace.)
 */
function supplierIsolatedAdvancesOrCreditNotesHidesPurchaseInvoices(body: InvoiceAllocationRequestBody): boolean {
  const adv = reqBool(body.advances)
  const cn = reqBool(body.creditNotes)
  const je = reqBool(body.journalAdjustments)
  if (adv && cn) return false
  if (adv && !cn && !je) return true
  if (cn && !adv && !je) return true
  return false
}

function includeAdvanceCredits(body: InvoiceAllocationRequestBody): boolean {
  const anyChecked = anyCreditChannelChecked(body)
  if (invoiceOnlyCreditWorkspace(body) && !anyChecked) return false
  if (!anyChecked) return true
  return reqBool(body.advances)
}

function includeJournalCredits(body: InvoiceAllocationRequestBody): boolean {
  const anyChecked = anyCreditChannelChecked(body)
  if (invoiceOnlyCreditWorkspace(body) && !anyChecked) return false
  if (!anyChecked) return true
  return reqBool(body.journalAdjustments)
}

/** Customer AR: Credit Notes checked alone → show only Sales Returns (no invoices on debit grid, no advances). */
function customerCreditNotesSalesReturnOnlyWorkspace(body: InvoiceAllocationRequestBody): boolean {
  return reqBool(body.creditNotes) && !reqBool(body.advances) && !reqBool(body.journalAdjustments)
}

/** Customer AR: Advances checked alone → show only advance receipts (no invoices on debit grid, no sales returns). */
function customerAdvancesOnlyWorkspace(body: InvoiceAllocationRequestBody): boolean {
  return reqBool(body.advances) && !reqBool(body.creditNotes) && !reqBool(body.journalAdjustments)
}

function mapRow(p: Omit<AllocationRow, 'allocationSide'> & { allocationSide?: 'debit' | 'credit' }): AllocationRow {
  return {
    ...p,
    allocationSide: p.allocationSide ?? 'credit',
    currency: p.currency || 'SAR',
  }
}

async function fetchCustomerDebits(body: InvoiceAllocationRequestBody): Promise<AllocationRow[]> {
  const customerId = body.partyId
  const buId = body.businessUnitId
  const overdueOnly = reqBool(body.overdueOnly)
  const unpaidOnly = reqBool(body.unpaidOnly)
  const partiallyAllocated = reqBool(body.partiallyAllocated)

  // Unpaid only: paid=0 AND hold=0
  // Partially allocated: balance>0 AND (paid>0 OR hold>0)
  // If both checked: show both sets (no narrowing by paid/hold).
  const paidHoldCond =
    unpaidOnly && partiallyAllocated
      ? ''
      : unpaidOnly
        ? ` AND COALESCE(cl.paid_amount, 0) = 0 AND COALESCE(cl.hold_amount, 0) = 0 `
        : partiallyAllocated
          ? ` AND (COALESCE(cl.paid_amount, 0) > 0 OR COALESCE(cl.hold_amount, 0) > 0) `
          : ''

  let sql = `
    SELECT
      cl.id::text AS id,
      COALESCE(si.invoice_no, '') AS invoice_no,
      COALESCE(si.date, cl.posting_date)::date AS invoice_date,
      cl.amount::numeric AS invoice_amount,
      COALESCE(cl.paid_amount, 0)::numeric AS allocated_amount,
      COALESCE(cl.balance_amount, GREATEST(0,
        COALESCE(cl.amount, 0) - COALESCE(cl.paid_amount, 0) - COALESCE(cl.hold_amount, 0)
      ))::numeric AS balance_amount,
      COALESCE(cl.currency, si.currency, 'SAR')::text AS currency
    FROM customer_ledger cl
    INNER JOIN sales_invoices si ON cl.document_id = si.id
    WHERE cl.customer_id = $1::uuid
      AND ${CL_OPEN}
      AND si.business_unit_id = $2::uuid
      AND si.status = 'Posted'
      AND LOWER(TRIM(cl.document_type)) IN ('sales invoice', 'invoice')
      ${paidHoldCond}
  `
  const params: unknown[] = [customerId, buId]
  if (overdueOnly) {
    sql += ` AND si.due_date IS NOT NULL AND si.due_date < CURRENT_DATE AND si.due_date >= (CURRENT_DATE - INTERVAL '30 days') `
  }
  sql += ` ORDER BY si.date ASC NULLS LAST, cl.posting_date ASC`

  const res = await database.query(sql, params)
  return (res.rows || []).map((row: any) =>
    mapRow({
      id: String(row.id),
      invoiceNo: String(row.invoice_no || ''),
      invoiceDate: row.invoice_date ? new Date(row.invoice_date).toISOString().slice(0, 10) : '',
      invoiceAmount: parseFloat(row.invoice_amount) || 0,
      allocatedAmount: parseFloat(row.allocated_amount) || 0,
      balanceAmount: parseFloat(row.balance_amount) || 0,
      currency: String(row.currency || 'SAR'),
      documentKind: 'invoice',
      allocationSide: 'debit',
    })
  )
}

async function fetchSupplierDebits(body: InvoiceAllocationRequestBody): Promise<AllocationRow[]> {
  const supplierId = parseInt(String(body.partyId).trim(), 10)
  if (Number.isNaN(supplierId)) return []

  const buId = body.businessUnitId
  const overdueOnly = reqBool(body.overdueOnly)
  const unpaidOnly = reqBool(body.unpaidOnly)
  const partiallyAllocated = reqBool(body.partiallyAllocated)

  const paidHoldCond =
    unpaidOnly && partiallyAllocated
      ? ''
      : unpaidOnly
        ? ` AND COALESCE(sl.paid_amount, 0) = 0 AND COALESCE(sl.hold_amount, 0) = 0 `
        : partiallyAllocated
          ? ` AND (COALESCE(sl.paid_amount, 0) > 0 OR COALESCE(sl.hold_amount, 0) > 0) `
          : ''

  let sql = `
    SELECT
      sl.id::text AS id,
      COALESCE(pi.invoice_number, '') AS invoice_no,
      COALESCE(pi.invoice_date, sl.posting_date)::date AS invoice_date,
      sl.amount::numeric AS invoice_amount,
      COALESCE(sl.paid_amount, 0)::numeric AS allocated_amount,
      COALESCE(sl.balance_amount, GREATEST(0,
        COALESCE(sl.amount, 0) - COALESCE(sl.paid_amount, 0)
      ))::numeric AS balance_amount,
      COALESCE(sl.currency, pi.currency, 'SAR')::text AS currency
    FROM supplier_ledger sl
    INNER JOIN purchase_invoice pi ON TRIM(sl.document_id::text) = TRIM(pi.id::text)
    WHERE sl.supplier_id = $1
      AND ${SL_OPEN}
      AND pi.business_unit_id = $2::uuid
      AND pi.status = 'Posted'
      AND LOWER(TRIM(sl.document_type)) = ANY (ARRAY['invoice', 'purchase', 'purchase invoice'])
      ${paidHoldCond}
  `
  const params: unknown[] = [supplierId, buId]
  if (overdueOnly) {
    sql += ` AND pi.due_date IS NOT NULL AND pi.due_date < CURRENT_DATE AND pi.due_date >= (CURRENT_DATE - INTERVAL '30 days') `
  }
  sql += ` ORDER BY pi.invoice_date ASC NULLS LAST, sl.posting_date ASC`

  try {
    const res = await database.query(sql, params)
    return (res.rows || []).map((row: any) =>
      mapRow({
        id: String(row.id),
        invoiceNo: String(row.invoice_no || ''),
        invoiceDate: row.invoice_date ? new Date(row.invoice_date).toISOString().slice(0, 10) : '',
        invoiceAmount: parseFloat(row.invoice_amount) || 0,
        allocatedAmount: parseFloat(row.allocated_amount) || 0,
        balanceAmount: parseFloat(row.balance_amount) || 0,
        currency: String(row.currency || 'SAR'),
        documentKind: 'invoice',
        allocationSide: 'debit',
      })
    )
  } catch (e) {
    console.warn('[invoice-allocation] supplier debits:', (e as Error).message)
    return []
  }
}

/** customer_payment.is_advance_payment = true, remaining amount > 0 */
async function fetchCustomerAdvanceCredits(body: InvoiceAllocationRequestBody): Promise<AllocationRow[]> {
  const customerId = body.partyId
  const buId = body.businessUnitId
  const orgId = body.orgId
  if (!orgId) return []

  const sql = `
    SELECT
      ('cp-' || cp.id::text) AS id,
      cp.receipt_no::text AS invoice_no,
      cp.receipt_date::date AS invoice_date,
      COALESCE(cp.amount, 0)::numeric AS invoice_amount,
      -- Prefer cp.advance_amount when it is maintained; otherwise fall back to amount - allocated items.
      GREATEST(
        0::numeric,
        COALESCE(cp.amount, 0)::numeric
          - COALESCE(
              NULLIF(cp.advance_amount, 0),
              GREATEST(0::numeric, COALESCE(cp.amount, 0)::numeric - COALESCE(alloc.total_allocated, 0))
            )::numeric
      )::numeric AS allocated_amount,
      GREATEST(
        0::numeric,
        COALESCE(
          NULLIF(cp.advance_amount, 0),
          (COALESCE(cp.amount, 0)::numeric - COALESCE(alloc.total_allocated, 0))
        )::numeric
      ) AS balance_amount,
      cp.currency::text AS currency
    FROM customer_payment cp
    LEFT JOIN LATERAL (
      SELECT SUM(cpi.allocated_amount)::numeric AS total_allocated
      FROM customer_payment_items cpi
      WHERE cpi.customer_receipt_id = cp.id
    ) alloc ON TRUE
    WHERE cp.customer_id = $1::uuid
      AND cp.business_unit_id = $2::uuid
      AND cp.org_id = $3::uuid
      AND cp.is_advance_payment = TRUE
      AND LOWER(TRIM(cp.status)) IN ('posted', 'completed')
      AND GREATEST(
        0::numeric,
        COALESCE(
          NULLIF(cp.advance_amount, 0),
          (COALESCE(cp.amount, 0)::numeric - COALESCE(alloc.total_allocated, 0))
        )::numeric
      ) > 0
    ORDER BY cp.receipt_date ASC NULLS LAST
  `
  const res = await database.query(sql, [customerId, buId, orgId])
  return (res.rows || []).map((row: any) =>
    mapRow({
      id: String(row.id),
      invoiceNo: String(row.invoice_no || ''),
      invoiceDate: row.invoice_date ? new Date(row.invoice_date).toISOString().slice(0, 10) : '',
      invoiceAmount: parseFloat(row.invoice_amount) || 0,
      allocatedAmount: parseFloat(row.allocated_amount) || 0,
      balanceAmount: parseFloat(row.balance_amount) || 0,
      currency: String(row.currency || 'SAR'),
      documentKind: 'advance',
      allocationSide: 'credit',
    })
  )
}

/**
 * Posted sales returns for customer: status Posted, matched to open sales invoices in this BU
 * (sales_returns.sales_invoice_id → sales_invoices included in current open AR / customer_ledger debits).
 * Requires sales_returns.allocated_amount/balance_amount columns for "hide when fully allocated".
 */
async function fetchCustomerSalesReturnCredits(body: InvoiceAllocationRequestBody): Promise<AllocationRow[]> {
  const customerId = String(body.partyId || '').trim()
  const buId = body.businessUnitId
  if (!customerId || !buId) return []

  try {
    const sql = `
      WITH open_inv AS (
        SELECT DISTINCT si.id AS inv_id
        FROM customer_ledger cl
        INNER JOIN sales_invoices si ON cl.document_id = si.id
        WHERE cl.customer_id = $1::uuid
          AND (COALESCE(cl.balance_amount, GREATEST(0,
            COALESCE(cl.amount, 0) - COALESCE(cl.paid_amount, 0) - COALESCE(cl.hold_amount, 0)
          )) > 0)
          AND si.business_unit_id = $2::uuid
          AND si.status = 'Posted'
          AND LOWER(TRIM(cl.document_type)) IN ('sales invoice', 'invoice')
      )
      SELECT
        ('sr-' || sr.id::text) AS id,
        sr.return_no::text AS return_no,
        sr.date::date AS return_date,
        COALESCE(sr.total_amount, 0)::numeric AS total_amount,
        COALESCE(sr.allocated_amount, 0)::numeric AS allocated_amount,
        COALESCE(
          sr.balance_amount,
          GREATEST(0::numeric, COALESCE(sr.total_amount, 0)::numeric - COALESCE(sr.allocated_amount, 0)::numeric)
        )::numeric AS balance_amount,
        COALESCE(si.currency, 'SAR')::text AS currency
      FROM sales_returns sr
      INNER JOIN sales_invoices si ON sr.sales_invoice_id = si.id
      INNER JOIN open_inv o ON o.inv_id = sr.sales_invoice_id
      WHERE sr.customer_id = $1::uuid
        AND sr.sales_invoice_id IS NOT NULL
        AND LOWER(TRIM(sr.status)) = 'posted'
        AND COALESCE(
          sr.balance_amount,
          GREATEST(0::numeric, COALESCE(sr.total_amount, 0)::numeric - COALESCE(sr.allocated_amount, 0)::numeric)
        )::numeric > 0
      ORDER BY sr.date ASC NULLS LAST, sr.id ASC
    `
    const res = await database.query(sql, [customerId, buId])
    return (res.rows || []).map((row: any) =>
      mapRow({
        id: String(row.id),
        invoiceNo: String(row.return_no || ''),
        invoiceDate: row.return_date ? new Date(row.return_date).toISOString().slice(0, 10) : '',
        invoiceAmount: parseFloat(row.total_amount) || 0,
        allocatedAmount: Math.max(0, parseFloat(row.allocated_amount) || 0),
        balanceAmount: parseFloat(row.balance_amount) || 0,
        currency: String(row.currency || 'SAR'),
        documentKind: 'sales_return',
        allocationSide: 'credit',
      })
    )
  } catch (e) {
    console.warn('[invoice-allocation] customer sales returns:', (e as Error).message)
    return []
  }
}

/** supplier_payment.is_advance = true (and remaining_balance > 0 when column exists) */
async function fetchSupplierAdvanceCredits(body: InvoiceAllocationRequestBody): Promise<AllocationRow[]> {
  const supplierId = parseInt(String(body.partyId).trim(), 10)
  if (Number.isNaN(supplierId)) return []
  const buId = body.businessUnitId
  const orgId = body.orgId
  if (!orgId) return []

  try {
    const sql = `
      SELECT
        ('sp-' || sp.id::text) AS id,
        sp.payment_no::text AS invoice_no,
        sp.payment_date::date AS invoice_date,
        sp.amount::numeric AS invoice_amount,
        (sp.amount::numeric - COALESCE(sp.remaining_balance, sp.amount, 0)::numeric)::numeric AS allocated_amount,
        COALESCE(sp.remaining_balance, sp.amount, 0)::numeric AS balance_amount,
        sp.currency::text AS currency
      FROM supplier_payment sp
      WHERE sp.supplier_id = $1
        AND sp.business_unit_id = $2::uuid
        AND sp.org_id = $3::uuid
        AND COALESCE(sp.is_advance, FALSE) = TRUE
        AND sp.status IS NOT NULL AND sp.status <> 'Draft'
        AND COALESCE(sp.remaining_balance, sp.amount, 0)::numeric > 0
      ORDER BY sp.payment_date ASC NULLS LAST
    `
    const res = await database.query(sql, [supplierId, buId, orgId])
    return (res.rows || []).map((row: any) =>
      mapRow({
        id: String(row.id),
        invoiceNo: String(row.invoice_no || ''),
        invoiceDate: row.invoice_date ? new Date(row.invoice_date).toISOString().slice(0, 10) : '',
        invoiceAmount: parseFloat(row.invoice_amount) || 0,
        allocatedAmount: Math.max(0, parseFloat(row.allocated_amount) || 0),
        balanceAmount: parseFloat(row.balance_amount) || 0,
        currency: String(row.currency || 'SAR'),
        documentKind: 'advance',
        allocationSide: 'credit',
      })
    )
  } catch (e) {
    console.warn('[invoice-allocation] supplier advances (check is_advance / remaining_balance columns):', (e as Error).message)
    return []
  }
}

/**
 * Posted purchase returns for supplier: status Posted, matched to open purchase invoices in this BU
 * (purchase_return.invoice_id → purchase_invoice included in current open AP / supplier_ledger debits).
 */
async function fetchSupplierPurchaseReturnCredits(
  body: InvoiceAllocationRequestBody
): Promise<AllocationRow[]> {
  const supplierId = parseInt(String(body.partyId).trim(), 10)
  if (Number.isNaN(supplierId)) return []
  const buId = body.businessUnitId

  try {
    const sql = `
      WITH open_inv AS (
        SELECT DISTINCT pi.id AS inv_id
        FROM supplier_ledger sl
        INNER JOIN purchase_invoice pi ON TRIM(sl.document_id::text) = TRIM(pi.id::text)
        WHERE sl.supplier_id = $1
          AND (COALESCE(sl.balance_amount, GREATEST(0,
            COALESCE(sl.amount, 0) - COALESCE(sl.paid_amount, 0)
          )) > 0)
          AND pi.business_unit_id = $2::uuid
          AND pi.status = 'Posted'
          AND LOWER(TRIM(sl.document_type)) = ANY (ARRAY['invoice', 'purchase', 'purchase invoice'])
      )
      SELECT
        ('pr-' || pr.id::text) AS id,
        pr.return_number::text AS invoice_no,
        pr.date::date AS invoice_date,
        COALESCE(NULLIF(pr.grand_total, 0), NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0), 0)::numeric AS invoice_amount,
        COALESCE(pr.allocated_amount, 0)::numeric AS allocated_amount,
        COALESCE(
          pr.balance_amount,
          GREATEST(0::numeric,
            COALESCE(NULLIF(pr.grand_total, 0), NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0), 0)::numeric
            - COALESCE(pr.allocated_amount, 0)::numeric
          )
        )::numeric AS balance_amount,
        COALESCE(pi.currency, 'SAR')::text AS currency
      FROM purchase_return pr
      INNER JOIN purchase_invoice pi ON pr.invoice_id = pi.id
      INNER JOIN open_inv o ON o.inv_id = pr.invoice_id
      WHERE pr.supplier_id = $1
        AND pr.invoice_id IS NOT NULL
        AND LOWER(TRIM(pr.status)) = 'posted'
        AND COALESCE(
          pr.balance_amount,
          GREATEST(0::numeric,
            COALESCE(NULLIF(pr.grand_total, 0), NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0), 0)::numeric
            - COALESCE(pr.allocated_amount, 0)::numeric
          )
        )::numeric > 0
      ORDER BY pr.date ASC NULLS LAST, pr.id ASC
    `
    const res = await database.query(sql, [supplierId, buId])
    return (res.rows || []).map((row: any) =>
      mapRow({
        id: String(row.id),
        invoiceNo: String(row.invoice_no || ''),
        invoiceDate: row.invoice_date ? new Date(row.invoice_date).toISOString().slice(0, 10) : '',
        invoiceAmount: parseFloat(row.invoice_amount) || 0,
        allocatedAmount: Math.max(0, parseFloat(row.allocated_amount) || 0),
        balanceAmount: parseFloat(row.balance_amount) || 0,
        currency: String(row.currency || 'SAR'),
        documentKind: 'purchase_return',
        allocationSide: 'credit',
      })
    )
  } catch (e) {
    console.warn('[invoice-allocation] supplier purchase returns:', (e as Error).message)
    return []
  }
}

/**
 * Posted direct journal entries (voucher_type_id=2) split into allocation buckets by line direction.
 * - Customer: debit line → debits[], credit line → credits[]
 * - Supplier: credit line → debits[] (AP credit, left panel), debit line → credits[] (right panel)
 */
async function fetchPostedManualJournalRowsForBuckets(
  body: InvoiceAllocationRequestBody,
  accountType: AccountType
): Promise<{ debits: AllocationRow[]; credits: AllocationRow[] }> {
  const buId = body.businessUnitId
  const orgId = body.orgId
  if (!orgId) return { debits: [], credits: [] }

  const isCustomer = accountType === 'Customer'
  const partyUuid = String(body.partyId || '').trim()
  const partySupplierInt = parseInt(String(body.partyId || '').trim(), 10)
  if (isCustomer && !partyUuid) return { debits: [], credits: [] }
  if (!isCustomer && Number.isNaN(partySupplierInt)) return { debits: [], credits: [] }

  const partyPred = isCustomer ? 'jel.customer_id = $2::uuid' : 'jel.supplier_id = $2::integer'

  const sql = `
    SELECT
      jel.id::text AS line_id,
      COALESCE(je.voucher_no::text, je.reference_no::text, 'JE')::text AS voucher_no,
      je.transaction_date::date AS invoice_date,
      COALESCE(NULLIF(TRIM(jel.memo), ''), 'Journal line')::text AS memo,
      COALESCE(jel.debit, 0)::numeric AS dr,
      COALESCE(jel.credit, 0)::numeric AS cr,
      COALESCE(jel.paid_amount, 0)::numeric AS paid_amount,
      COALESCE(jel.balance_amount, NULL)::numeric AS balance_amount
    FROM journal_entry_lines jel
    INNER JOIN journal_entries je ON je.id = jel.journal_id
    WHERE (je.business_unit_id = $1::uuid OR je.business_unit_id IS NULL)
      AND (je.org_id = $3::uuid OR je.org_id IS NULL)
      AND je.status = 'Posted'
      AND je.voucher_type_id = 2
      AND ${partyPred}
    ORDER BY je.transaction_date ASC NULLS LAST, je.id ASC, jel.id ASC
  `

  try {
    const partyParam = isCustomer ? partyUuid : partySupplierInt
    const res = await database.query(sql, [buId, partyParam, orgId])

    const debits: AllocationRow[] = []
    const credits: AllocationRow[] = []

    for (const row of res.rows || []) {
      const dr = parseFloat(row.dr) || 0
      const cr = parseFloat(row.cr) || 0
      if (dr > 0 && cr > 0) continue
      const paid = Math.max(0, parseFloat(row.paid_amount) || 0)

      const mk = (amt: number, side: 'debit' | 'credit'): AllocationRow => {
        const explicitBal = row.balance_amount != null ? parseFloat(row.balance_amount) : NaN
        const bal = Number.isFinite(explicitBal) ? explicitBal : Math.max(0, amt - paid)
        return mapRow({
          id: `jel-${String(row.line_id)}`,
          invoiceNo: `${String(row.voucher_no || 'JE')} · ${String(row.memo || '').slice(0, 120)}`,
          invoiceDate: row.invoice_date ? new Date(row.invoice_date).toISOString().slice(0, 10) : '',
          invoiceAmount: amt,
          allocatedAmount: paid,
          balanceAmount: bal,
          currency: 'SAR',
          documentKind: 'journal_adjustment',
          allocationSide: side,
        })
      }

      if (isCustomer) {
        if (dr > 0) {
          const r = mk(dr, 'debit')
          if (Number(r.balanceAmount || 0) > 0) debits.push(r)
        }
        if (cr > 0) {
          const r = mk(cr, 'credit')
          if (Number(r.balanceAmount || 0) > 0) credits.push(r)
        }
      } else {
        // Supplier (AP): credit line belongs with open invoices (left panel → debits[]); debit line on right (credits[])
        if (cr > 0) {
          const r = mk(cr, 'credit')
          if (Number(r.balanceAmount || 0) > 0) debits.push(r)
        }
        if (dr > 0) {
          const r = mk(dr, 'debit')
          if (Number(r.balanceAmount || 0) > 0) credits.push(r)
        }
      }
    }

    return { debits, credits }
  } catch (e) {
    console.warn('[invoice-allocation] posted manual journals (voucher_type_id=2):', (e as Error).message)
    return { debits: [], credits: [] }
  }
}

async function loadCustomerAllocation(body: InvoiceAllocationRequestBody): Promise<{ debits: AllocationRow[]; credits: AllocationRow[] }> {
  const journalExclusive = journalAdjustmentExclusiveWorkspace(body)
  const salesReturnOnly = customerCreditNotesSalesReturnOnlyWorkspace(body)
  const advancesOnly = customerAdvancesOnlyWorkspace(body)
  let debits = journalExclusive || salesReturnOnly || advancesOnly ? [] : await fetchCustomerDebits(body)
  const credits: AllocationRow[] = []

  if (salesReturnOnly) {
    credits.push(...(await fetchCustomerSalesReturnCredits(body)))
    return { debits, credits }
  }

  if (advancesOnly) {
    credits.push(...(await fetchCustomerAdvanceCredits(body)))
    return { debits, credits }
  }

  if (includeAdvanceCredits(body)) {
    try {
      credits.push(...(await fetchCustomerAdvanceCredits(body)))
      credits.push(...(await fetchCustomerSalesReturnCredits(body)))
    } catch (e) {
      console.warn('[invoice-allocation] customer advances:', (e as Error).message)
    }
  }
  if (includeJournalCredits(body)) {
    const mj = await fetchPostedManualJournalRowsForBuckets(body, 'Customer')
    debits = [...debits, ...mj.debits]
    credits.push(...mj.credits)
  }

  return { debits, credits }
}

async function loadSupplierAllocation(body: InvoiceAllocationRequestBody): Promise<{ debits: AllocationRow[]; credits: AllocationRow[] }> {
  const journalExclusive = journalAdjustmentExclusiveWorkspace(body)
  const skipLedgerInvoices =
    journalExclusive || supplierIsolatedAdvancesOrCreditNotesHidesPurchaseInvoices(body)
  let debits = skipLedgerInvoices ? [] : await fetchSupplierDebits(body)
  const credits: AllocationRow[] = []

  if (includeAdvanceCredits(body)) {
    credits.push(...(await fetchSupplierAdvanceCredits(body)))
    credits.push(...(await fetchSupplierPurchaseReturnCredits(body)))
  }
  if (includeJournalCredits(body)) {
    const mj = await fetchPostedManualJournalRowsForBuckets(body, 'Supplier')
    debits = [...debits, ...mj.debits]
    credits.push(...mj.credits)
  }

  return { debits, credits }
}

export async function postInvoiceAllocationInvoices(req: Request, res: Response): Promise<void> {
  try {
    const body = (req.body || {}) as InvoiceAllocationRequestBody
    const accountType = body.accountType
    const partyId = (body.partyId || '').trim()
    const businessUnitId = (body.businessUnitId || '').trim()

    if (!partyId || !businessUnitId || !accountType) {
      res.status(400).json({
        success: false,
        data: { debits: [], credits: [] },
        message: 'businessUnitId, accountType and partyId are required',
      })
      return
    }

    const data =
      accountType === 'Supplier' ? await loadSupplierAllocation(body) : await loadCustomerAllocation(body)

    res.status(200).json({
      success: true,
      data,
      message: 'Debit and credit lines loaded',
    })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown error'
    console.error('[invoice-allocation]', msg)
    res.status(500).json({
      success: false,
      data: { debits: [], credits: [] },
      message: `Failed to load allocation lines: ${msg}`,
    })
  }
}

/**
 * Save invoice allocation (Supplier only for now).
 * Requirement:
 * - supplier_ledger.paid_amount += allocated
 * - supplier_ledger.balance_amount -= allocated
 * - supplier_payment.remaining_balance -= allocated
 * - supplier_payment.original_advance_id stored
 * - persist allocation into supplier_payment_items (same tables as Payments)
 */
export async function postInvoiceAllocationSave(req: Request, res: Response): Promise<void> {
  const client = await database.getClient()
  try {
    const body = (req.body || {}) as Partial<SaveInvoiceAllocationRequestBody>

    const orgId = String(body.orgId || '').trim()
    const businessUnitId = String(body.businessUnitId || '').trim()
    const accountType = body.accountType as AccountType
    const partyId = String(body.partyId || '').trim()
    const targetDebitId = String(body.targetDebitId || '').trim()
    const targetDebitIdsRaw = Array.isArray((body as any).targetDebitIds) ? ((body as any).targetDebitIds as any[]) : null
    const allocations = Array.isArray(body.allocations) ? body.allocations : []

    if (!orgId || !businessUnitId || !accountType || !partyId || !targetDebitId) {
      res.status(400).json({ success: false, message: 'orgId, businessUnitId, accountType, partyId, targetDebitId are required' })
      return
    }
    if (accountType !== 'Supplier' && accountType !== 'Customer') {
      res.status(422).json({ success: false, message: 'Invalid accountType' })
      return
    }

    const targetIds: string[] = []
    if (targetDebitIdsRaw && targetDebitIdsRaw.length) {
      for (const x of targetDebitIdsRaw) {
        const s = String(x || '').trim()
        if (!s) continue
        targetIds.push(s)
      }
    }
    if (!targetIds.length) targetIds.push(targetDebitId)

    const parsedTargets =
      accountType === 'Customer'
        ? targetIds.map((t) => ({ raw: t, parsed: parseCustomerTargetId(t) }))
        : targetIds.map((t) => ({ raw: t, parsed: parseTargetId(t) }))
    if (parsedTargets.some((t) => t.parsed.kind === 'unknown')) {
      res.status(400).json({ success: false, message: 'Invalid targetDebitIds/targetDebitId' })
      return
    }

    // Support credit types based on accountType
    // Keep credit order to apply FIFO across targets.
    type CreditLineRow =
      | { kind: 'advance'; id: string; amount: number }
      | { kind: 'purchase_return'; id: string; amount: number }
      | { kind: 'customer_advance'; id: string; amount: number }
      | { kind: 'sales_return'; id: string; amount: number }
      | { kind: 'journal_line'; id: string; amount: number }
    const creditLines: CreditLineRow[] = []
    const paymentAllocMap = new Map<string, number>() // supplier advances (sp-)
    const returnAllocMap = new Map<string, number>() // supplier returns (pr-)
    const customerPaymentAllocMap = new Map<string, number>() // customer advances (cp-)
    const salesReturnAllocMap = new Map<string, number>() // sales returns (sr-)
    const journalLineAllocMap = new Map<string, number>() // journal lines applied out (jel-*)
    const unsupported: string[] = []
    for (const a of allocations) {
      const amt = Number((a as any).applyAmount || 0)
      if (!Number.isFinite(amt) || amt <= 0) continue
      const cid = String((a as any).creditId || '')
      const parsed = parseCreditId(cid)
      if (accountType === 'Supplier') {
        if (parsed.kind === 'advance') {
          creditLines.push({ kind: 'advance', id: parsed.id, amount: amt })
          paymentAllocMap.set(parsed.id, (paymentAllocMap.get(parsed.id) || 0) + amt)
        } else if (parsed.kind === 'purchase_return') {
          creditLines.push({ kind: 'purchase_return', id: parsed.id, amount: amt })
          returnAllocMap.set(parsed.id, (returnAllocMap.get(parsed.id) || 0) + amt)
        } else if (parsed.kind === 'journal_line') {
          creditLines.push({ kind: 'journal_line', id: parsed.id, amount: amt })
          journalLineAllocMap.set(parsed.id, (journalLineAllocMap.get(parsed.id) || 0) + amt)
        } else unsupported.push(cid)
      } else {
        if (parsed.kind === 'customer_advance') {
          creditLines.push({ kind: 'customer_advance', id: parsed.id, amount: amt })
          customerPaymentAllocMap.set(parsed.id, (customerPaymentAllocMap.get(parsed.id) || 0) + amt)
        } else if (parsed.kind === 'sales_return') {
          creditLines.push({ kind: 'sales_return', id: parsed.id, amount: amt })
          salesReturnAllocMap.set(parsed.id, (salesReturnAllocMap.get(parsed.id) || 0) + amt)
        } else if (parsed.kind === 'journal_line') {
          creditLines.push({ kind: 'journal_line', id: parsed.id, amount: amt })
          journalLineAllocMap.set(parsed.id, (journalLineAllocMap.get(parsed.id) || 0) + amt)
        } else unsupported.push(cid)
      }
    }
    if (unsupported.length) {
      res.status(422).json({
        success: false,
        message:
          accountType === 'Supplier'
            ? 'Unsupported credit id (use sp-*, pr-*, or jel-*). Remove: ' + unsupported.slice(0, 6).join(', ')
            : 'Unsupported credit id (use cp-*, sr-*, or jel-*). Remove: ' + unsupported.slice(0, 6).join(', '),
      })
      return
    }

    const totalApply =
      (accountType === 'Supplier'
        ? [...paymentAllocMap.values()].reduce((s, n) => s + n, 0) + [...returnAllocMap.values()].reduce((s, n) => s + n, 0)
        : [...customerPaymentAllocMap.values()].reduce((s, n) => s + n, 0) + [...salesReturnAllocMap.values()].reduce((s, n) => s + n, 0)) +
      [...journalLineAllocMap.values()].reduce((s, n) => s + n, 0)
    if (totalApply <= 0) {
      res.status(400).json({ success: false, message: 'No allocation amounts greater than zero' })
      return
    }

    await client.query('BEGIN')

    const supplierIdInt = accountType === 'Supplier' ? parseInt(partyId, 10) : null
    const customerIdUuid = accountType === 'Customer' ? String(partyId) : null

    // Detect supplier_payment_items schema (Supplier advances)
    const colsRes = await client.query(
      `SELECT column_name::text AS name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'supplier_payment_items'`
    )
    const cols = new Set<string>((colsRes.rows || []).map((r: any) => String(r.name)))
    const spiHasId = cols.has('id')
    const spiHasSupplierLedgerId = cols.has('supplier_ledger_id')
    const spiHasSupplierLedgerInvoiceId = cols.has('supplier_ledger_invoice_id')
    const spiHasPaymentAmount = cols.has('payment_amount')
    const spiHasAllocatedAmount = cols.has('allocated_amount')

    // Detect customer_payment_items schema (Customer advances)
    const cpiColsRes = await client.query(
      `SELECT column_name::text AS name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'customer_payment_items'`
    )
    const cpiCols = new Set<string>((cpiColsRes.rows || []).map((r: any) => String(r.name)))
    const cpiHasId = cpiCols.has('id')
    const cpiHasCustomerLedgerId = cpiCols.has('customer_ledger_id')
    const cpiHasCustomerReceiptId = cpiCols.has('customer_receipt_id')
    const cpiHasAllocatedAmount = cpiCols.has('allocated_amount')
    const cpiHasInvoiceNo = cpiCols.has('invoice_no')
    const cpiHasInvoiceDate = cpiCols.has('invoice_date')
    const cpiHasDueAmount = cpiCols.has('due_amount')

    // Detect journal_entry_lines paid/balance columns (Option B)
    const jelColsRes = await client.query(
      `SELECT column_name::text AS name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'journal_entry_lines'`
    )
    const jelCols = new Set<string>((jelColsRes.rows || []).map((r: any) => String(r.name)))
    const jelHasPaid = jelCols.has('paid_amount')
    const jelHasBalance = jelCols.has('balance_amount')

    // Detect purchase_return allocation columns (Supplier returns)
    const prColsRes = await client.query(
      `SELECT column_name::text AS name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'purchase_return'`
    )
    const prCols = new Set<string>((prColsRes.rows || []).map((r: any) => String(r.name)))
    const prHasAllocated = prCols.has('allocated_amount')
    const prHasBalance = prCols.has('balance_amount')

    // Detect sales_returns allocation columns (Customer returns)
    const srColsRes = await client.query(
      `SELECT column_name::text AS name
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'sales_returns'`
    )
    const srCols = new Set<string>((srColsRes.rows || []).map((r: any) => String(r.name)))
    const srHasAllocated = srCols.has('allocated_amount')
    const srHasBalance = srCols.has('balance_amount')

    // Lock targets and validate combined open balance
    type TargetRow = { kind: 'supplier_ledger' | 'customer_ledger' | 'journal_entry_line'; id: string; open: number; dateKey: string }
    const targets: TargetRow[] = []

    for (const t of parsedTargets) {
      if (t.parsed.kind === 'supplier_ledger') {
        const ledgerId = t.parsed.id
        if (accountType === 'Supplier') {
          const supplierId = parseInt(partyId, 10)
          const tgt = await client.query(
            `SELECT sl.id::text AS id,
                    COALESCE(sl.balance_amount, GREATEST(0, COALESCE(sl.amount, 0) - COALESCE(sl.paid_amount, 0)))::numeric AS open_bal,
                    COALESCE(pi.invoice_date, sl.posting_date)::date AS doc_date
             FROM supplier_ledger sl
             INNER JOIN purchase_invoice pi ON TRIM(sl.document_id::text) = TRIM(pi.id::text)
             WHERE sl.id = $1
               AND sl.supplier_id = $2
               AND pi.business_unit_id = $3::uuid
               AND pi.status = 'Posted'
               AND LOWER(TRIM(sl.document_type)) = ANY (ARRAY['invoice', 'purchase', 'purchase invoice'])
             FOR UPDATE OF sl`,
            [ledgerId, supplierId, businessUnitId]
          )
          if (!tgt.rows?.length) throw new Error('Target invoice line not found')
          targets.push({
            kind: 'supplier_ledger',
            id: String(tgt.rows[0].id),
            open: Math.max(0, parseFloat(tgt.rows[0].open_bal) || 0),
            dateKey: tgt.rows[0].doc_date ? new Date(tgt.rows[0].doc_date).toISOString().slice(0, 10) : '9999-12-31',
          })
        }
      } else if (t.parsed.kind === 'customer_ledger') {
        const ledgerId = String(t.parsed.id)
        const customerId = partyId
        const tgt = await client.query(
          `SELECT cl.id::text AS id,
                  COALESCE(cl.balance_amount, GREATEST(0, COALESCE(cl.amount, 0) - COALESCE(cl.paid_amount, 0) - COALESCE(cl.hold_amount, 0)))::numeric AS open_bal,
                  COALESCE(si.date, cl.posting_date)::date AS doc_date,
                  COALESCE(si.invoice_no, '')::text AS invoice_no
           FROM customer_ledger cl
           INNER JOIN sales_invoices si ON cl.document_id = si.id
           WHERE cl.id::text = $1::text
             AND cl.customer_id = $2::uuid
             AND si.business_unit_id = $3::uuid
             AND si.status = 'Posted'
             AND LOWER(TRIM(cl.document_type)) IN ('sales invoice', 'invoice')
           FOR UPDATE OF cl`,
          [ledgerId, customerId, businessUnitId]
        )
        if (!tgt.rows?.length) throw new Error('Target invoice line not found')
        targets.push({
          kind: 'customer_ledger',
          id: String(tgt.rows[0].id),
          open: Math.max(0, parseFloat(tgt.rows[0].open_bal) || 0),
          dateKey: tgt.rows[0].doc_date ? new Date(tgt.rows[0].doc_date).toISOString().slice(0, 10) : '9999-12-31',
        })
      } else if (t.parsed.kind === 'journal_entry_line') {
        const lineId = t.parsed.id
        if (!jelHasPaid || !jelHasBalance) {
          throw new Error('journal_entry_lines must have paid_amount and balance_amount columns to save allocations to journal lines.')
        }
        const tgt = await client.query(
          `SELECT jel.id::text AS id,
                  COALESCE(jel.balance_amount, GREATEST(0::numeric, (COALESCE(jel.debit, 0)::numeric + COALESCE(jel.credit, 0)::numeric) - COALESCE(jel.paid_amount, 0)::numeric))::numeric AS open_bal,
                  je.transaction_date::date AS doc_date
           FROM journal_entry_lines jel
           INNER JOIN journal_entries je ON je.id = jel.journal_id
           WHERE jel.id = $1::uuid
             AND ${accountType === 'Supplier' ? 'jel.supplier_id = $2::integer' : 'jel.customer_id = $2::uuid'}
             AND (je.business_unit_id = $3::uuid OR je.business_unit_id IS NULL)
             AND (je.org_id = $4::uuid OR je.org_id IS NULL)
             AND je.status = 'Posted'
             AND je.voucher_type_id = 2
           FOR UPDATE OF jel`,
          [lineId, accountType === 'Supplier' ? parseInt(partyId, 10) : partyId, businessUnitId, orgId]
        )
        if (!tgt.rows?.length) throw new Error('Target journal line not found')
        targets.push({
          kind: 'journal_entry_line',
          id: String(tgt.rows[0].id),
          open: Math.max(0, parseFloat(tgt.rows[0].open_bal) || 0),
          dateKey: tgt.rows[0].doc_date ? new Date(tgt.rows[0].doc_date).toISOString().slice(0, 10) : '9999-12-31',
        })
      }
    }

    // FIFO across targets: oldest first
    targets.sort((a, b) => (a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : a.id.localeCompare(b.id)))

    const sumOpen = targets.reduce((s, t) => s + (Number.isFinite(t.open) ? t.open : 0), 0)
    if (totalApply > sumOpen + 0.01) throw new Error('Total allocate exceeds selected open balance')

    // Build an allocation plan: split each credit across targets FIFO
    type Slice = {
      credit: { kind: CreditLineRow['kind']; id: string }
      target: { kind: TargetRow['kind']; id: string }
      amount: number
    }
    const slices: Slice[] = []
    const remainingTargets = targets.map((t) => ({ ...t }))
    let tIdx = 0
    for (const c of creditLines) {
      let remC = c.amount
      while (remC > 0.000001) {
        while (tIdx < remainingTargets.length && remainingTargets[tIdx].open <= 0.000001) tIdx++
        if (tIdx >= remainingTargets.length) break
        const t = remainingTargets[tIdx]
        const use = Math.min(remC, t.open)
        if (use <= 0) break
        slices.push({ credit: { kind: c.kind, id: c.id }, target: { kind: t.kind, id: t.id }, amount: use })
        remC -= use
        t.open -= use
      }
    }

    // =========================
    // SUPPLIER: advances (sp-*)
    // =========================
    for (const [paymentId, applyAmt] of paymentAllocMap.entries()) {
      if (accountType !== 'Supplier') break
      const payRes = await client.query(
        `SELECT id,
                supplier_id,
                org_id::text AS org_id,
                business_unit_id::text AS business_unit_id,
                COALESCE(is_advance, FALSE) AS is_advance,
                COALESCE(status, '') AS status,
                currency,
                COALESCE(remaining_balance, amount, 0)::numeric AS rem_bal
         FROM supplier_payment
         WHERE id = $1::uuid
         FOR UPDATE`,
        [paymentId]
      )
      const pay = payRes.rows?.[0]
      if (!pay) throw new Error(`Advance payment not found: ${paymentId}`)
      if (String(pay.supplier_id) !== String(supplierIdInt)) throw new Error(`Payment ${paymentId} does not belong to supplier`)
      if (String(pay.org_id || '') !== orgId) throw new Error(`Payment ${paymentId} belongs to another organization`)
      if (String(pay.business_unit_id || '') !== businessUnitId) throw new Error(`Payment ${paymentId} belongs to another business unit`)
      if (!pay.is_advance) throw new Error(`Payment ${paymentId} is not advance`)
      if (String(pay.status).toLowerCase() === 'draft') throw new Error(`Payment ${paymentId} is Draft`)

      const rem = parseFloat(pay.rem_bal) || 0
      if (applyAmt > rem + 0.01) throw new Error(`Insufficient remaining balance on payment ${paymentId}`)

      const currency = String(pay.currency || 'AED')
      // Apply per-slice for this payment across targets
      const paymentSlices = slices.filter((s) => s.credit.kind === 'advance' && s.credit.id === paymentId)
      for (const s of paymentSlices) {
        const sliceAmt = s.amount
        if (sliceAmt <= 0) continue

        if (s.target.kind === 'supplier_ledger') {
          const ledgerId = parseInt(String(s.target.id), 10)
          // Upsert supplier_payment_items for ledger target
          if (spiHasSupplierLedgerId && spiHasPaymentAmount) {
            const keyWhere = `supplier_payment_id = $1::uuid AND supplier_ledger_id = $2::integer`
            const cur = await client.query(
              `SELECT ${spiHasId ? 'id' : 'supplier_payment_id'} AS pk FROM supplier_payment_items WHERE ${keyWhere} LIMIT 1`,
              [paymentId, ledgerId]
            )
            if (cur.rows?.length) {
              if (spiHasId) {
                await client.query(
                  `UPDATE supplier_payment_items
                   SET payment_amount = COALESCE(payment_amount, 0)::numeric + $1::numeric,
                       adjusted_amount = COALESCE(adjusted_amount, COALESCE(payment_amount, 0::numeric)) + $1::numeric
                   WHERE id = $2::uuid`,
                  [sliceAmt, cur.rows[0].pk]
                )
              } else {
                await client.query(
                  `UPDATE supplier_payment_items
                   SET payment_amount = COALESCE(payment_amount, 0)::numeric + $3::numeric,
                       adjusted_amount = COALESCE(adjusted_amount, COALESCE(payment_amount, 0::numeric)) + $3::numeric
                   WHERE ${keyWhere}`,
                  [paymentId, ledgerId, sliceAmt]
                )
              }
            } else {
              if (spiHasId) {
                await client.query(
                  `INSERT INTO supplier_payment_items (
                    id, supplier_payment_id, supplier_ledger_id, payment_amount, adjusted_amount, currency, exchange_rate
                  ) VALUES ($1::uuid, $2::uuid, $3::integer, $4::numeric, $4::numeric, $5::text, 1::numeric)`,
                  [randomUUID(), paymentId, ledgerId, sliceAmt, currency]
                )
              } else {
                await client.query(
                  `INSERT INTO supplier_payment_items (
                    supplier_payment_id, supplier_ledger_id, payment_amount, adjusted_amount, currency, exchange_rate
                  ) VALUES ($1::uuid, $2::integer, $3::numeric, $3::numeric, $4::text, 1::numeric)`,
                  [paymentId, ledgerId, sliceAmt, currency]
                )
              }
            }
          } else if (spiHasSupplierLedgerInvoiceId && spiHasAllocatedAmount) {
            const keyWhere = `supplier_payment_id = $1::uuid AND supplier_ledger_invoice_id = $2::integer`
            const cur = await client.query(
              `SELECT ${spiHasId ? 'id' : 'supplier_payment_id'} AS pk FROM supplier_payment_items WHERE ${keyWhere} LIMIT 1`,
              [paymentId, ledgerId]
            )
            if (cur.rows?.length) {
              if (spiHasId) {
                await client.query(
                  `UPDATE supplier_payment_items
                   SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $1::numeric
                   WHERE id = $2::uuid`,
                  [sliceAmt, cur.rows[0].pk]
                )
              } else {
                await client.query(
                  `UPDATE supplier_payment_items
                   SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $3::numeric
                   WHERE ${keyWhere}`,
                  [paymentId, ledgerId, sliceAmt]
                )
              }
            } else {
              if (spiHasId) {
                await client.query(
                  `INSERT INTO supplier_payment_items (
                    id, supplier_payment_id, supplier_ledger_invoice_id, allocated_amount
                  ) VALUES ($1::uuid, $2::uuid, $3::integer, $4::numeric)`,
                  [randomUUID(), paymentId, ledgerId, sliceAmt]
                )
              } else {
                await client.query(
                  `INSERT INTO supplier_payment_items (
                    supplier_payment_id, supplier_ledger_invoice_id, allocated_amount
                  ) VALUES ($1::uuid, $2::integer, $3::numeric)`,
                  [paymentId, ledgerId, sliceAmt]
                )
              }
            }
          } else {
            throw new Error('Unsupported supplier_payment_items schema (missing expected columns)')
          }

          // Update supplier_ledger target
          await client.query(
            `UPDATE supplier_ledger
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric
             WHERE id = $2`,
            [sliceAmt, ledgerId]
          )
        } else {
          // Journal target: update journal_entry_lines only (no supplier_payment_items)
          await client.query(
            `UPDATE journal_entry_lines
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric,
                 balance_amount = GREATEST(
                   0::numeric,
                   COALESCE(
                     balance_amount,
                     GREATEST(
                       0::numeric,
                       (COALESCE(debit, 0)::numeric + COALESCE(credit, 0)::numeric) - COALESCE(paid_amount, 0)::numeric
                     )
                   ) - $1::numeric
                 )
             WHERE id = $2::uuid`,
            [sliceAmt, s.target.id]
          )
        }
      }

      // Update payment remaining balance and store original_advance_id
      await client.query(
        `UPDATE supplier_payment
         SET remaining_balance = GREATEST(0::numeric, COALESCE(remaining_balance, amount, 0)::numeric - $1::numeric),
             original_advance_id = COALESCE(original_advance_id, id)
         WHERE id = $2::uuid`,
        [applyAmt, paymentId]
      )
    }

    // ===============================
    // SUPPLIER: purchase returns (pr-*)
    // ===============================
    for (const [returnId, applyAmt] of returnAllocMap.entries()) {
      if (accountType !== 'Supplier') break
      if (!prHasAllocated) throw new Error('purchase_return must have allocated_amount column to save return allocations without a separate table.')

      // Lock return row and validate available balance
      const prRes = await client.query(
        `SELECT pr.id,
                pr.supplier_id,
                LOWER(TRIM(pr.status))::text AS status,
                COALESCE(NULLIF(pr.grand_total, 0), NULLIF(pr.sub_total, 0) + COALESCE(pr.tax_total, 0), 0)::numeric AS total_amt,
                COALESCE(pr.allocated_amount, 0)::numeric AS allocated_amt
         FROM purchase_return pr
         WHERE pr.id = $1::integer
         FOR UPDATE`,
        [parseInt(returnId, 10)]
      )
      const pr = prRes.rows?.[0]
      if (!pr) throw new Error(`Purchase return not found: ${returnId}`)
      if (String(pr.supplier_id) !== String(supplierIdInt)) throw new Error(`Purchase return ${returnId} does not belong to supplier`)
      if (String(pr.status) !== 'posted') throw new Error(`Purchase return ${returnId} is not Posted`)
      const totalAmt = parseFloat(pr.total_amt) || 0
      const allocatedAmt = parseFloat(pr.allocated_amt) || 0
      const openAmt = Math.max(totalAmt - allocatedAmt, 0)
      if (applyAmt > openAmt + 0.01) throw new Error(`Return ${returnId} allocation exceeds open amount`)

      if (prHasBalance) {
        await client.query(
          `UPDATE purchase_return
           SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $1::numeric,
               balance_amount = GREATEST(0::numeric, COALESCE(balance_amount, $2::numeric) - $1::numeric)
           WHERE id = $3::integer`,
          [applyAmt, openAmt, parseInt(returnId, 10)]
        )
      } else {
        await client.query(
          `UPDATE purchase_return
           SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $1::numeric
           WHERE id = $2::integer`,
          [applyAmt, parseInt(returnId, 10)]
        )
      }
      // Apply return slices to targets (supplier_ledger or journal_entry_lines)
      const returnSlices = slices.filter((s) => s.credit.kind === 'purchase_return' && s.credit.id === returnId)
      for (const s of returnSlices) {
        const sliceAmt = s.amount
        if (sliceAmt <= 0) continue
        if (s.target.kind === 'supplier_ledger') {
          const ledgerId = parseInt(String(s.target.id), 10)
          await client.query(
            `UPDATE supplier_ledger
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric
             WHERE id = $2`,
            [sliceAmt, ledgerId]
          )
        } else {
          if (!jelHasPaid || !jelHasBalance) {
            throw new Error('journal_entry_lines must have paid_amount and balance_amount columns to save allocations to journal lines.')
          }
          await client.query(
            `UPDATE journal_entry_lines
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric,
                 balance_amount = GREATEST(
                   0::numeric,
                   COALESCE(
                     balance_amount,
                     GREATEST(
                       0::numeric,
                       (COALESCE(debit, 0)::numeric + COALESCE(credit, 0)::numeric) - COALESCE(paid_amount, 0)::numeric
                     )
                   ) - $1::numeric
                 )
             WHERE id = $2::uuid`,
            [sliceAmt, s.target.id]
          )
        }
      }
    }

    // ==================================
    // CUSTOMER: advance receipts (cp-*)
    // ==================================
    for (const [receiptId, applyAmt] of customerPaymentAllocMap.entries()) {
      if (accountType !== 'Customer') break

      // Lock receipt row (aggregates cannot be used with FOR UPDATE)
      const cpRes = await client.query(
        `SELECT cp.id,
                cp.customer_id::text AS customer_id,
                cp.org_id::text AS org_id,
                cp.business_unit_id::text AS business_unit_id,
                COALESCE(cp.is_advance_payment, FALSE) AS is_adv,
                COALESCE(cp.status, '') AS status,
                COALESCE(cp.amount, 0)::numeric AS amount,
                COALESCE(cp.advance_amount, NULL)::numeric AS advance_amount,
                COALESCE(cp.currency, 'SAR')::text AS currency
         FROM customer_payment cp
         WHERE cp.id = $1::uuid
         FOR UPDATE`,
        [receiptId]
      )
      const cp = cpRes.rows?.[0] as any
      if (!cp) throw new Error(`Advance receipt not found: ${receiptId}`)
      if (String(cp.customer_id) !== String(customerIdUuid)) throw new Error(`Receipt ${receiptId} does not belong to customer`)
      if (String(cp.org_id || '') !== orgId) throw new Error(`Receipt ${receiptId} belongs to another organization`)
      if (String(cp.business_unit_id || '') !== businessUnitId) throw new Error(`Receipt ${receiptId} belongs to another business unit`)
      if (!cp.is_adv) throw new Error(`Receipt ${receiptId} is not advance`)
      if (!['posted', 'completed'].includes(String(cp.status).toLowerCase())) throw new Error(`Receipt ${receiptId} is not Posted/Completed`)

      // Compute allocated total separately (no FOR UPDATE needed; payment row is locked)
      const allocRes = await client.query(
        `SELECT COALESCE(SUM(cpi.allocated_amount), 0)::numeric AS total_allocated
         FROM customer_payment_items cpi
         WHERE cpi.customer_receipt_id = $1::uuid`,
        [receiptId]
      )
      const totalAllocated = Math.max(0, parseFloat(allocRes.rows?.[0]?.total_allocated) || 0)
      const amount = Math.max(0, parseFloat(cp.amount) || 0)
      const adv = cp.advance_amount != null ? Math.max(0, parseFloat(cp.advance_amount) || 0) : NaN
      const rem = Number.isFinite(adv) && adv > 0 ? adv : Math.max(amount - totalAllocated, 0)
      if (applyAmt > rem + 0.01) throw new Error(`Insufficient remaining balance on receipt ${receiptId}`)

      const currency = String(cp.currency || 'SAR')

      const receiptSlices = slices.filter((s) => s.credit.kind === 'customer_advance' && s.credit.id === receiptId)
      for (const s of receiptSlices) {
        const sliceAmt = s.amount
        if (sliceAmt <= 0) continue

        if (s.target.kind === 'customer_ledger') {
          const ledgerIdText = String(s.target.id)
          const ledgerIdInt = parseInt(ledgerIdText, 10)

          // Look up invoice info for customer_payment_items if needed
          const invRes = await client.query(
            `SELECT COALESCE(si.invoice_no, '')::text AS invoice_no,
                    COALESCE(si.date, cl.posting_date)::date AS invoice_date,
                    COALESCE(cl.balance_amount, GREATEST(0, COALESCE(cl.amount, 0) - COALESCE(cl.paid_amount, 0) - COALESCE(cl.hold_amount, 0)))::numeric AS due_amount
             FROM customer_ledger cl
             INNER JOIN sales_invoices si ON cl.document_id = si.id
             WHERE cl.id::text = $1::text
               AND cl.customer_id = $2::uuid
             LIMIT 1`,
            [ledgerIdText, customerIdUuid]
          )
          const invoiceNo = String(invRes.rows?.[0]?.invoice_no || '')
          const invoiceDate = invRes.rows?.[0]?.invoice_date ? new Date(invRes.rows[0].invoice_date).toISOString().slice(0, 10) : null
          const dueAmount = parseFloat(invRes.rows?.[0]?.due_amount) || 0

          // Upsert customer_payment_items (support schema variants)
          if (cpiHasCustomerReceiptId && cpiHasCustomerLedgerId && cpiHasAllocatedAmount && Number.isFinite(ledgerIdInt)) {
            const keyWhere = `customer_receipt_id = $1::uuid AND customer_ledger_id = $2::integer`
            const cur = await client.query(
              `SELECT ${cpiHasId ? 'id' : 'customer_receipt_id'} AS pk FROM customer_payment_items WHERE ${keyWhere} LIMIT 1`,
              [receiptId, ledgerIdInt]
            )
            if (cur.rows?.length) {
              if (cpiHasId) {
                await client.query(
                  `UPDATE customer_payment_items
                   SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $1::numeric
                   WHERE id = $2::uuid`,
                  [sliceAmt, cur.rows[0].pk]
                )
              } else {
                await client.query(
                  `UPDATE customer_payment_items
                   SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $3::numeric
                   WHERE ${keyWhere}`,
                  [receiptId, ledgerIdInt, sliceAmt]
                )
              }
            } else {
              if (cpiHasId) {
                await client.query(
                  `INSERT INTO customer_payment_items (id, customer_receipt_id, customer_ledger_id, allocated_amount)
                   VALUES ($1::uuid, $2::uuid, $3::integer, $4::numeric)`,
                  [randomUUID(), receiptId, ledgerIdInt, sliceAmt]
                )
              } else {
                await client.query(
                  `INSERT INTO customer_payment_items (customer_receipt_id, customer_ledger_id, allocated_amount)
                   VALUES ($1::uuid, $2::integer, $3::numeric)`,
                  [receiptId, ledgerIdInt, sliceAmt]
                )
              }
            }
          } else if (cpiHasCustomerReceiptId && cpiHasInvoiceNo && cpiHasAllocatedAmount) {
            const keyWhere = `customer_receipt_id = $1::uuid AND invoice_no = $2::text`
            const cur = await client.query(
              `SELECT ${cpiHasId ? 'id' : 'customer_receipt_id'} AS pk FROM customer_payment_items WHERE ${keyWhere} LIMIT 1`,
              [receiptId, invoiceNo]
            )
            if (cur.rows?.length) {
              if (cpiHasId) {
                await client.query(
                  `UPDATE customer_payment_items
                   SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $1::numeric
                   WHERE id = $2::uuid`,
                  [sliceAmt, cur.rows[0].pk]
                )
              } else {
                await client.query(
                  `UPDATE customer_payment_items
                   SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $3::numeric
                   WHERE ${keyWhere}`,
                  [receiptId, invoiceNo, sliceAmt]
                )
              }
            } else {
              // Insert with known columns from AR payments module
              if (cpiHasId && cpiHasInvoiceDate && cpiHasDueAmount) {
                await client.query(
                  `INSERT INTO customer_payment_items (
                    id, customer_receipt_id, invoice_no, invoice_date, due_amount, allocated_amount
                  ) VALUES ($1::uuid, $2::uuid, $3::text, $4::date, $5::numeric, $6::numeric)`,
                  [randomUUID(), receiptId, invoiceNo, invoiceDate, dueAmount, sliceAmt]
                )
              } else {
                // Minimal insert
                await client.query(
                  `INSERT INTO customer_payment_items (customer_receipt_id, invoice_no, allocated_amount)
                   VALUES ($1::uuid, $2::text, $3::numeric)`,
                  [receiptId, invoiceNo, sliceAmt]
                )
              }
            }
          } else {
            throw new Error('Unsupported customer_payment_items schema for saving allocations')
          }

          // Update customer_ledger paid_amount and balance_amount
          await client.query(
            `UPDATE customer_ledger
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric,
                 balance_amount = GREATEST(
                   0::numeric,
                   COALESCE(
                     balance_amount,
                     GREATEST(0::numeric, COALESCE(amount, 0)::numeric - COALESCE(paid_amount, 0)::numeric - COALESCE(hold_amount, 0)::numeric)
                   ) - $1::numeric
                 )
             WHERE id::text = $2::text`,
            [sliceAmt, ledgerIdText]
          )
        } else {
          // Journal target
          await client.query(
            `UPDATE journal_entry_lines
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric,
                 balance_amount = GREATEST(
                   0::numeric,
                   COALESCE(
                     balance_amount,
                     GREATEST(
                       0::numeric,
                       (COALESCE(debit, 0)::numeric + COALESCE(credit, 0)::numeric) - COALESCE(paid_amount, 0)::numeric
                     )
                   ) - $1::numeric
                 )
             WHERE id = $2::uuid`,
            [sliceAmt, s.target.id]
          )
        }
      }

      // Reduce customer advance remaining balance in advance_amount column (when exists)
      await client.query(
        `UPDATE customer_payment
         SET advance_amount = GREATEST(
           0::numeric,
           COALESCE(NULLIF(advance_amount, 0), amount, 0)::numeric - $1::numeric
         )
         WHERE id = $2::uuid`,
        [applyAmt, receiptId]
      )
    }

    // =========================
    // CUSTOMER: sales returns (sr-*)
    // =========================
    for (const [returnId, applyAmt] of salesReturnAllocMap.entries()) {
      if (accountType !== 'Customer') break
      if (!srHasAllocated) throw new Error('sales_returns must have allocated_amount column to save return allocations without a separate table.')

      const srRes = await client.query(
        `SELECT sr.id::text AS id,
                sr.customer_id::text AS customer_id,
                LOWER(TRIM(sr.status))::text AS status,
                COALESCE(sr.total_amount, 0)::numeric AS total_amt,
                COALESCE(sr.allocated_amount, 0)::numeric AS allocated_amt
         FROM sales_returns sr
         WHERE sr.id = $1::uuid
         FOR UPDATE`,
        [returnId]
      )
      const sr = srRes.rows?.[0]
      if (!sr) throw new Error(`Sales return not found: ${returnId}`)
      if (String(sr.customer_id) !== String(customerIdUuid)) throw new Error(`Sales return ${returnId} does not belong to customer`)
      if (String(sr.status) !== 'posted') throw new Error(`Sales return ${returnId} is not Posted`)

      const totalAmt = parseFloat(sr.total_amt) || 0
      const allocatedAmt = parseFloat(sr.allocated_amt) || 0
      const openAmt = Math.max(totalAmt - allocatedAmt, 0)
      if (applyAmt > openAmt + 0.01) throw new Error(`Return ${returnId} allocation exceeds open amount`)

      if (srHasBalance) {
        await client.query(
          `UPDATE sales_returns
           SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $1::numeric,
               balance_amount = GREATEST(0::numeric, COALESCE(balance_amount, $2::numeric) - $1::numeric)
           WHERE id = $3::uuid`,
          [applyAmt, openAmt, returnId]
        )
      } else {
        await client.query(
          `UPDATE sales_returns
           SET allocated_amount = COALESCE(allocated_amount, 0)::numeric + $1::numeric
           WHERE id = $2::uuid`,
          [applyAmt, returnId]
        )
      }

      const returnSlices = slices.filter((s) => s.credit.kind === 'sales_return' && s.credit.id === returnId)
      for (const s of returnSlices) {
        const sliceAmt = s.amount
        if (sliceAmt <= 0) continue
        if (s.target.kind === 'customer_ledger') {
          const ledgerIdText = String(s.target.id)
          await client.query(
            `UPDATE customer_ledger
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric,
                 balance_amount = GREATEST(
                   0::numeric,
                   COALESCE(
                     balance_amount,
                     GREATEST(0::numeric, COALESCE(amount, 0)::numeric - COALESCE(paid_amount, 0)::numeric - COALESCE(hold_amount, 0)::numeric)
                   ) - $1::numeric
                 )
             WHERE id::text = $2::text`,
            [sliceAmt, ledgerIdText]
          )
        } else {
          await client.query(
            `UPDATE journal_entry_lines
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric,
                 balance_amount = GREATEST(
                   0::numeric,
                   COALESCE(
                     balance_amount,
                     GREATEST(
                       0::numeric,
                       (COALESCE(debit, 0)::numeric + COALESCE(credit, 0)::numeric) - COALESCE(paid_amount, 0)::numeric
                     )
                   ) - $1::numeric
                 )
             WHERE id = $2::uuid`,
            [sliceAmt, s.target.id]
          )
        }
      }
    }

    // =====================================
    // Journal lines as apply sources (jel-*)
    // =====================================
    const journalSlices = slices.filter((s) => s.credit.kind === 'journal_line')
    if (journalSlices.length) {
      if (!jelHasPaid || !jelHasBalance) {
        throw new Error(
          'journal_entry_lines must have paid_amount and balance_amount columns to save allocations from journal lines.'
        )
      }
      const jlNeed = new Map<string, number>()
      for (const s of journalSlices) {
        jlNeed.set(s.credit.id, (jlNeed.get(s.credit.id) || 0) + s.amount)
      }
      const partyPredJl =
        accountType === 'Supplier' ? 'jel.supplier_id = $2::integer' : 'jel.customer_id = $2::uuid'
      const partyParamJl = accountType === 'Supplier' ? parseInt(partyId, 10) : partyId

      const bumpJournalLinePaid = async (lineId: string, sliceAmt: number) => {
        await client.query(
          `UPDATE journal_entry_lines
           SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric,
               balance_amount = GREATEST(
                 0::numeric,
                 COALESCE(
                   balance_amount,
                   GREATEST(
                     0::numeric,
                     (COALESCE(debit, 0)::numeric + COALESCE(credit, 0)::numeric) - COALESCE(paid_amount, 0)::numeric
                   )
                 ) - $1::numeric
               )
           WHERE id = $2::uuid`,
          [sliceAmt, lineId]
        )
      }

      for (const [lineId, need] of jlNeed.entries()) {
        const srcLock = await client.query(
          `SELECT jel.id::text AS id,
                  COALESCE(jel.balance_amount, GREATEST(0::numeric, (COALESCE(jel.debit, 0)::numeric + COALESCE(jel.credit, 0)::numeric) - COALESCE(jel.paid_amount, 0)::numeric))::numeric AS open_bal
           FROM journal_entry_lines jel
           INNER JOIN journal_entries je ON je.id = jel.journal_id
           WHERE jel.id = $1::uuid
             AND ${partyPredJl}
             AND (je.business_unit_id = $3::uuid OR je.business_unit_id IS NULL)
             AND (je.org_id = $4::uuid OR je.org_id IS NULL)
             AND je.status = 'Posted'
             AND je.voucher_type_id = 2
           FOR UPDATE OF jel`,
          [lineId, partyParamJl, businessUnitId, orgId]
        )
        if (!srcLock.rows?.length) throw new Error(`Journal line not found or not eligible: ${lineId}`)
        const open = parseFloat(srcLock.rows[0].open_bal) || 0
        if (need > open + 0.01) throw new Error(`Journal line ${lineId} insufficient open balance for allocation`)
      }

      for (const s of journalSlices) {
        const sliceAmt = s.amount
        if (sliceAmt <= 0) continue
        if (s.target.kind === 'journal_entry_line' && String(s.credit.id) === String(s.target.id)) {
          throw new Error('Cannot allocate a journal line to itself')
        }
        await bumpJournalLinePaid(s.credit.id, sliceAmt)
        if (s.target.kind === 'journal_entry_line') {
          await bumpJournalLinePaid(s.target.id, sliceAmt)
        } else if (accountType === 'Supplier') {
          const ledgerId = parseInt(String(s.target.id), 10)
          if (Number.isNaN(ledgerId)) throw new Error('Invalid supplier ledger target')
          await client.query(
            `UPDATE supplier_ledger
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric
             WHERE id = $2`,
            [sliceAmt, ledgerId]
          )
        } else {
          await client.query(
            `UPDATE customer_ledger
             SET paid_amount = COALESCE(paid_amount, 0)::numeric + $1::numeric
             WHERE id = $2::uuid`,
            [sliceAmt, s.target.id]
          )
        }
      }
    }

    await client.query('COMMIT')
    res.status(200).json({ success: true, message: 'Allocation saved successfully' })
  } catch (e: any) {
    try {
      await client.query('ROLLBACK')
    } catch {
      // ignore
    }
    res.status(422).json({ success: false, message: e?.message || 'Failed to save allocation' })
  } finally {
    client.release()
  }
}

export default { postInvoiceAllocationInvoices, postInvoiceAllocationSave }
