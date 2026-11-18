/**
 * File: backend/src/finance/general-ledger.repository.ts
 * Purpose: Database access layer for General Ledger - executes all queries
 */

import { DatabaseService } from '../database/database.service.js'

export interface GeneralLedgerEntry {
  id: string
  voucher_no: string
  transaction_no: string
  date: string
  account_id: string
  account_code: string
  account_name: string
  description: string
  debit: number
  credit: number
  balance: number
  reference: string
}

export interface GLQueryParams {
  businessUnitId?: string
  accountId?: string
  dateFrom?: string
  dateTo?: string
  limit: number
  offset: number
}

export class GeneralLedgerRepository {
  constructor(private dbService: DatabaseService) {}

  /**
   * Get GL entries with running balance
   */
  async getGeneralLedgerEntries(
    orgId: string,
    params: GLQueryParams
  ): Promise<{ entries: GeneralLedgerEntry[]; total: number; periodNetChange: number }> {
    const { businessUnitId, accountId, dateFrom, dateTo, limit, offset } = params

    console.log('[GeneralLedgerRepository] Fetching GL entries for org:', orgId)

    try {
      // Build WHERE clause
      let whereConditions = ["je.org_id = $1", "je.status = 'Posted'"]
      let paramIndex = 2
      const queryParams: any[] = [orgId]

      if (businessUnitId) {
        whereConditions.push(`je.business_unit_id = $${paramIndex}`)
        queryParams.push(businessUnitId)
        paramIndex++
        whereConditions.push(`coa.business_unit_id = $${paramIndex}`)
        queryParams.push(businessUnitId)
        paramIndex++
      }

      if (accountId) {
        whereConditions.push(`jel.account_id = $${paramIndex}`)
        queryParams.push(accountId)
        paramIndex++
      }

      if (dateFrom) {
        whereConditions.push(`je.transaction_date >= $${paramIndex}`)
        queryParams.push(dateFrom)
        paramIndex++
      }

      if (dateTo) {
        whereConditions.push(`je.transaction_date <= $${paramIndex}`)
        queryParams.push(dateTo)
        paramIndex++
      }

      const whereClause = whereConditions.join(' AND ')

      // Step 1: Get total count
      const countQuery = `
        SELECT COUNT(jel.id) as total
        FROM journal_entry_lines jel
        JOIN journal_entries je ON jel.journal_id = je.id
        JOIN chart_of_accounts coa ON jel.account_id = coa.id
        WHERE ${whereClause}
          AND coa.is_group = FALSE
      `

      const countResult = await this.dbService.query(countQuery, queryParams)
      const total = parseInt(countResult.rows[0].total, 10) || 0

      const sumQuery = `
        SELECT
          COALESCE(
            SUM(COALESCE(jel.debit, 0)::numeric - COALESCE(jel.credit, 0)::numeric),
            0
          )::numeric(18, 4) AS period_net_change
        FROM journal_entry_lines jel
        JOIN journal_entries je ON jel.journal_id = je.id
        JOIN chart_of_accounts coa ON jel.account_id = coa.id
        WHERE ${whereClause}
          AND coa.is_group = FALSE
      `
      const sumResult = await this.dbService.query(sumQuery, queryParams)
      const periodNetChange = parseFloat(sumResult.rows?.[0]?.period_net_change ?? '0') || 0

      // Step 2: Running balance = window over ALL matching lines, then LIMIT/OFFSET.
      // MATERIALIZED (PostgreSQL 12+) prevents the planner from merging LIMIT into this
      // step; otherwise each page gets a fresh running total (balances restart every page).
      const dataQuery = `
        WITH ordered_lines AS MATERIALIZED (
          SELECT
            jel.id,
            je.voucher_no,
            CASE
              WHEN je.voucher_type_id = 2
                OR LOWER(BTRIM(COALESCE(je.entry_type, ''))) IN ('journal entry', 'manual')
              THEN je.voucher_no
              ELSE COALESCE(NULLIF(BTRIM(je.reference_no), ''), je.voucher_no)
            END AS transaction_no,
            TO_CHAR(je.transaction_date, 'DD-MM-YY') AS date,
            jel.account_id,
            coa.code AS account_code,
            coa.name_en AS account_name,
            je.description,
            COALESCE(jel.debit, 0) AS debit,
            COALESCE(jel.credit, 0) AS credit,
            COALESCE(je.reference_no, '') AS reference,
            je.transaction_date AS _sort_dt,
            je.posted_at AS _sort_posted_at,
            je.id AS _sort_je_id,
            jel.id AS _sort_jel_id,
            SUM(COALESCE(jel.debit, 0)::numeric - COALESCE(jel.credit, 0)::numeric) OVER (
              ORDER BY je.transaction_date ASC, je.posted_at ASC NULLS LAST, je.id ASC, jel.id ASC
              ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
            ) AS running_balance
          FROM journal_entry_lines jel
          JOIN journal_entries je ON jel.journal_id = je.id
          JOIN chart_of_accounts coa ON jel.account_id = coa.id
          WHERE ${whereClause}
            AND coa.is_group = FALSE
        )
        SELECT
          id,
          voucher_no,
          transaction_no,
          date,
          account_id,
          account_code,
          account_name,
          description,
          debit,
          credit,
          reference,
          running_balance
        FROM ordered_lines
        ORDER BY _sort_dt ASC, _sort_posted_at ASC NULLS LAST, _sort_je_id ASC, _sort_jel_id ASC
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `

      const dataParams = [...queryParams, limit, offset]
      const dataResult = await this.dbService.query(dataQuery, dataParams)

      console.log('[GeneralLedgerRepository] ✅ Fetched', dataResult.rows.length, 'GL entries, total:', total)

      const entries: GeneralLedgerEntry[] = []

      for (const row of dataResult.rows) {
        const debit = parseFloat(row.debit) || 0
        const credit = parseFloat(row.credit) || 0
        const bal = parseFloat(row.running_balance) || 0

        entries.push({
          id: row.id,
          voucher_no: row.voucher_no,
          transaction_no: row.transaction_no,
          date: row.date,
          account_id: row.account_id,
          account_code: row.account_code,
          account_name: row.account_name,
          description: row.description || '',
          debit,
          credit,
          balance: parseFloat(bal.toFixed(2)),
          reference: row.reference
        })
      }

      return { entries, total, periodNetChange }
    } catch (err: any) {
      console.error('[GeneralLedgerRepository] ❌ Error fetching GL:', err.message)
      throw new Error(`Failed to fetch general ledger: ${err.message}`)
    }
  }
}
