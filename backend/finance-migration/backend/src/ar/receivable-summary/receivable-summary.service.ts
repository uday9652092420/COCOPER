/**
 * File: backend/src/ar/receivable-summary/receivable-summary.service.ts
 * Purpose: Accounts Receivable Summary — customer credit & outstanding snapshot.
 * Outstanding matches Customer Ledger: SUM(journal_entry_lines.debit - credit) per customer.
 */

import { DatabaseService } from '../../database/database.service.js'

export interface ReceivableSummaryRow {
  customer_id: string
  customer_code: string
  customer_name: string
  credit_limit: number
  outstanding_amount: number
  available_credit: number
  last_invoice_date: string | null
  last_payment_date: string | null
  days_since_payment: number | null
  status: string
  block_sales: boolean
}

export interface ReceivableSummaryQuery {
  orgId: string
  businessUnitId: string
  branchId?: string
  customerId?: string
  dateFrom?: string
  dateTo?: string
}

export interface CustomerCreditSnapshotQuery {
  businessUnitId: string
  customerId: string
  dateFrom?: string
  dateTo?: string
}

function num(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function deriveStatus(
  outstandingAmount: number,
  creditLimit: number,
  availableCredit: number,
  daysSincePayment: number | null,
): string {
  const outstanding = num(outstandingAmount)
  const limit = num(creditLimit)
  const available = num(availableCredit)

  if (Math.abs(outstanding) < 1e-9) {
    return 'Fully Paid'
  }

  if (outstanding > limit) {
    if (daysSincePayment != null && daysSincePayment > 45) {
      return 'Block Sales'
    }
    return 'Credit Limit Exceeded'
  }

  if (available <= limit * 0.1) {
    return 'Near Credit Limit'
  }

  if (outstanding >= limit * 0.9) {
    return 'High Outstanding'
  }

  if (daysSincePayment != null && daysSincePayment <= 7) {
    return 'Healthy Account'
  }

  return 'Within Limit'
}

export class ReceivableSummaryService {
  private creditLimitColumnExists: boolean | null = null
  private journalCustomerIdColumnExists: boolean | null = null

  constructor(private readonly db: DatabaseService) {}

  private async columnExists(tableName: string, columnName: string): Promise<boolean> {
    try {
      const check = await this.db.query<{ exists: number }>(
        `SELECT 1 AS exists
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = $1
           AND column_name = $2
         LIMIT 1`,
        [tableName, columnName],
      )
      return (check.rows?.length ?? 0) > 0
    } catch {
      return false
    }
  }

  /** Cache whether customers.credit_limit exists (migration may not be applied yet). */
  private async hasCreditLimitColumn(): Promise<boolean> {
    if (this.creditLimitColumnExists !== null) {
      return this.creditLimitColumnExists
    }
    this.creditLimitColumnExists = await this.columnExists('customers', 'credit_limit')
    return this.creditLimitColumnExists
  }

  /** Cache whether journal_entry_lines.customer_id exists. */
  private async hasJournalCustomerIdColumn(): Promise<boolean> {
    if (this.journalCustomerIdColumnExists !== null) {
      return this.journalCustomerIdColumnExists
    }
    this.journalCustomerIdColumnExists = await this.columnExists(
      'journal_entry_lines',
      'customer_id',
    )
    return this.journalCustomerIdColumnExists
  }

  /**
   * Customer Ledger outstanding: SUM(debit - credit) on AR lines for the customer.
   * When dateFrom/dateTo are set, includes opening balance (before dateFrom) + period entries.
   */
  private journalOutstandingExpr(
    customerJoin: string,
    buParam: string,
    dateFromParam?: string,
    dateToParam?: string,
  ): string {
    let dateFilter = ''
    if (dateFromParam && dateToParam) {
      dateFilter = `AND (
        je.transaction_date::date < ${dateFromParam}::date
        OR (je.transaction_date::date >= ${dateFromParam}::date AND je.transaction_date::date <= ${dateToParam}::date)
      )`
    } else if (dateToParam) {
      dateFilter = `AND je.transaction_date::date <= ${dateToParam}::date`
    }

    return `(
      SELECT COALESCE(SUM(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0)), 0)::numeric
      FROM journal_entry_lines jel
      INNER JOIN journal_entries je ON je.id = jel.journal_id
      WHERE je.business_unit_id = ${buParam}::uuid
        AND jel.customer_id IS NOT NULL
        ${dateFilter}
        ${customerJoin}
    )`
  }

  async listSummary(query: ReceivableSummaryQuery): Promise<ReceivableSummaryRow[]> {
    const params: unknown[] = [query.orgId, query.businessUnitId]
    let paramIndex = 3

    const branchParamIndex = paramIndex
    params.push(query.branchId?.trim() ? query.branchId.trim() : null)
    paramIndex++

    let customerClause = ''
    if (query.customerId?.trim()) {
      params.push(query.customerId.trim())
      customerClause = ` AND c.id = $${paramIndex}::uuid`
      paramIndex++
    }

    const creditLimitExpr = (await this.hasCreditLimitColumn())
      ? 'COALESCE(c.credit_limit, 0)::numeric'
      : '0::numeric'

    const useJournalOutstanding = await this.hasJournalCustomerIdColumn()
    const dateFrom = query.dateFrom?.trim() || null
    const dateTo = query.dateTo?.trim() || null
    let dateFromParamIndex: number | null = null
    let dateToParamIndex: number | null = null
    if (dateFrom) {
      params.push(dateFrom)
      dateFromParamIndex = paramIndex
      paramIndex++
    }
    if (dateTo) {
      params.push(dateTo)
      dateToParamIndex = paramIndex
      paramIndex++
    }

    const dateFromRef = dateFromParamIndex ? `$${dateFromParamIndex}` : undefined
    const dateToRef = dateToParamIndex ? `$${dateToParamIndex}` : undefined

    let dateFilterClause = ''
    if (dateFromRef && dateToRef) {
      dateFilterClause = `AND (
          je.transaction_date::date < ${dateFromRef}::date
          OR (je.transaction_date::date >= ${dateFromRef}::date AND je.transaction_date::date <= ${dateToRef}::date)
        )`
    } else if (dateToRef) {
      dateFilterClause = `AND je.transaction_date::date <= ${dateToRef}::date`
    }

    const outstandingCte = useJournalOutstanding
      ? `outstanding_by_customer AS (
        SELECT
          jel.customer_id::uuid AS customer_id,
          COALESCE(SUM(COALESCE(jel.debit, 0) - COALESCE(jel.credit, 0)), 0)::numeric AS outstanding_amount
        FROM journal_entry_lines jel
        INNER JOIN journal_entries je ON je.id = jel.journal_id
        INNER JOIN business_units bu ON bu.id = je.business_unit_id
        WHERE bu.org_id = $1::uuid
          AND je.business_unit_id = $2::uuid
          AND jel.customer_id IS NOT NULL
          ${dateFilterClause}
        GROUP BY jel.customer_id
      )`
      : `outstanding_by_customer AS (
        -- Fallback when journal_entry_lines.customer_id is not migrated yet.
        SELECT
          cl.customer_id::uuid AS customer_id,
          COALESCE(SUM(COALESCE(cl.balance_amount, 0)), 0)::numeric AS outstanding_amount
        FROM customer_ledger cl
        INNER JOIN customers cust ON cust.id = cl.customer_id
        INNER JOIN business_units bu ON bu.id = cust.business_unit_id
        WHERE bu.org_id = $1::uuid
          AND cust.business_unit_id = $2::uuid
          AND LOWER(TRIM(cl.document_type)) IN ('sales invoice', 'invoice')
        GROUP BY cl.customer_id
      )`

    const sql = `
      WITH ${outstandingCte},
      last_invoices AS (
        SELECT si.customer_id, MAX(si.date::date) AS last_invoice_date
        FROM sales_invoices si
        WHERE si.business_unit_id = $2::uuid
          AND COALESCE(si.is_direct_sales, false) = false
          AND ($${branchParamIndex}::uuid IS NULL OR si.branch_id = $${branchParamIndex}::uuid)
        GROUP BY si.customer_id
      ),
      last_payments AS (
        SELECT cp.customer_id, MAX(cp.receipt_date::date) AS last_payment_date
        FROM customer_payment cp
        WHERE cp.business_unit_id = $2::uuid
          AND ($${branchParamIndex}::uuid IS NULL OR cp.branch_id = $${branchParamIndex}::uuid)
          AND LOWER(TRIM(COALESCE(cp.status, ''))) IN ('posted', 'completed')
        GROUP BY cp.customer_id
      )
      SELECT
        c.id::text AS customer_id,
        COALESCE(c.code, '') AS customer_code,
        COALESCE(c.name, '') AS customer_name,
        ${creditLimitExpr} AS credit_limit,
        COALESCE(ob.outstanding_amount, 0)::numeric AS outstanding_amount,
        to_char(li.last_invoice_date, 'YYYY-MM-DD') AS last_invoice_date,
        to_char(lp.last_payment_date, 'YYYY-MM-DD') AS last_payment_date,
        CASE
          WHEN lp.last_payment_date IS NULL THEN NULL
          ELSE (CURRENT_DATE - lp.last_payment_date::date)
        END AS days_since_payment,
        COALESCE(c.block_sales, false) AS block_sales
      FROM customers c
      INNER JOIN business_units bu ON bu.id = c.business_unit_id
      LEFT JOIN outstanding_by_customer ob ON ob.customer_id::uuid = c.id
      LEFT JOIN last_invoices li ON li.customer_id = c.id
      LEFT JOIN last_payments lp ON lp.customer_id = c.id
      WHERE bu.org_id = $1::uuid
        AND c.business_unit_id = $2::uuid
        AND COALESCE(c.is_direct_sales, false) = false
        AND COALESCE(c.is_active, true) = true
        ${customerClause}
      ORDER BY c.name ASC, c.code ASC
    `

    const result = await this.db.query<{
      customer_id: string
      customer_code: string
      customer_name: string
      credit_limit: unknown
      outstanding_amount: unknown
      last_invoice_date: string | null
      last_payment_date: string | null
      days_since_payment: unknown
      block_sales: boolean
    }>(sql, params)

    return (result.rows || []).map((row) => {
      const creditLimit = num(row.credit_limit)
      const outstandingAmount = num(row.outstanding_amount)
      const availableCredit = creditLimit - outstandingAmount
      const daysSincePayment =
        row.days_since_payment == null || row.days_since_payment === ''
          ? null
          : num(row.days_since_payment)

      return {
        customer_id: String(row.customer_id),
        customer_code: row.customer_code || '',
        customer_name: row.customer_name || '',
        credit_limit: creditLimit,
        outstanding_amount: outstandingAmount,
        available_credit: availableCredit,
        last_invoice_date: row.last_invoice_date || null,
        last_payment_date: row.last_payment_date || null,
        days_since_payment: daysSincePayment,
        block_sales: Boolean(row.block_sales),
        status: deriveStatus(
          outstandingAmount,
          creditLimit,
          availableCredit,
          daysSincePayment,
        ),
      }
    })
  }

  /**
   * Single-customer credit snapshot for sales order validation.
   * Does not require orgId — derived from business unit.
   */
  async getCustomerCreditSnapshot(
    query: CustomerCreditSnapshotQuery,
  ): Promise<{
    customer_id: string
    customer_name: string
    credit_limit: number
    outstanding_amount: number
  } | null> {
    const { businessUnitId, customerId } = query
    const dateFrom = query.dateFrom?.trim() || null
    const dateTo = query.dateTo?.trim() || null

    const useJournalOutstanding = await this.hasJournalCustomerIdColumn()
    const creditLimitExpr = (await this.hasCreditLimitColumn())
      ? 'COALESCE(c.credit_limit, 0)::numeric'
      : '0::numeric'

    const params: unknown[] = [businessUnitId, customerId]
    let dateFromRef: string | undefined
    let dateToRef: string | undefined
    if (dateFrom) {
      params.push(dateFrom)
      dateFromRef = `$${params.length}`
    }
    if (dateTo) {
      params.push(dateTo)
      dateToRef = `$${params.length}`
    }

    const outstandingSubquery = useJournalOutstanding
      ? this.journalOutstandingExpr(
          'AND jel.customer_id = $2::uuid',
          '$1',
          dateFromRef,
          dateToRef,
        )
      : `(
          SELECT COALESCE(SUM(COALESCE(cl.balance_amount, 0)), 0)::numeric
          FROM customer_ledger cl
          WHERE cl.customer_id = $2::uuid
            AND LOWER(TRIM(cl.document_type)) IN ('sales invoice', 'invoice')
        )`

    const sql = `
      SELECT
        c.id::text AS customer_id,
        COALESCE(c.name, '') AS customer_name,
        ${creditLimitExpr} AS credit_limit,
        COALESCE(${outstandingSubquery}, 0)::numeric AS outstanding_amount
      FROM customers c
      INNER JOIN business_units bu ON bu.id = c.business_unit_id
      WHERE c.business_unit_id = $1::uuid
        AND c.id = $2::uuid
        AND COALESCE(c.is_direct_sales, false) = false
      LIMIT 1
    `

    const result = await this.db.query<{
      customer_id: string
      customer_name: string
      credit_limit: unknown
      outstanding_amount: unknown
    }>(sql, params)

    const row = result.rows?.[0]
    if (!row) return null

    return {
      customer_id: String(row.customer_id),
      customer_name: row.customer_name || '',
      credit_limit: num(row.credit_limit),
      outstanding_amount: num(row.outstanding_amount),
    }
  }
}
