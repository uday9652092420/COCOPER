/**
 * File: backend/src/finance/trial-balance.repository.ts
 * Purpose: Database access layer for Trial Balance report - queries and aggregates journal entry data
 */

import { DatabaseService } from '../database/database.service.js'

export interface TrialBalanceEntry {
  account_id: string
  account_code: string
  account_name: string
  account_type: string
  opening_debit: number
  opening_credit: number
  opening_balance: number
  debit: number
  credit: number
  balance: number
}

export interface TBQueryParams {
  businessUnitId?: string
  dateFrom?: string
  dateTo?: string
  level?: 'account' | 'subgroup' | 'group'  // account = leaf nodes, subgroup = has parent, group = no parent
}

export class TrialBalanceRepository {
  constructor(private dbService: DatabaseService) {}

  /**
   * Get Trial Balance - Grouped account balances from posted journal entries
   * Supports filtering by level: 'account' (leaf), 'subgroup' (has parent), 'group' (no parent)
   * sub-group: where level_no = 3 --if we add levels
   */
  async getTrialBalance(
    orgId: string,
    params: TBQueryParams
  ): Promise<{ entries: TrialBalanceEntry[]; total_debit: number; total_credit: number }> {
    const { businessUnitId, dateFrom, dateTo, level = 'account' } = params

    console.log('[TrialBalanceRepository] Fetching Trial Balance for org:', orgId, 'Level:', level)

    try {
      let query: string
      // Build parameters array in strict order: orgId, businessUnitId, dateFrom, dateTo
      const queryParams: any[] = [orgId, businessUnitId, dateFrom, dateTo]

      if (level === 'account') {
        // Account level: Show leaf accounts (is_group = FALSE) with separate opening and period balances
        query = `
          SELECT
            jel.account_id,
            coa.code as account_code,
            coa.name_en as account_name,
            coa.account_type,
            SUM(CASE WHEN je.transaction_date < $3 OR $3 IS NULL THEN COALESCE(jel.debit, 0) ELSE 0 END) as opening_debit,
            SUM(CASE WHEN je.transaction_date < $3 OR $3 IS NULL THEN COALESCE(jel.credit, 0) ELSE 0 END) as opening_credit,
            SUM(CASE WHEN (je.transaction_date >= $3 OR $3 IS NULL) AND (je.transaction_date <= $4 OR $4 IS NULL) THEN COALESCE(jel.debit, 0) ELSE 0 END) as debit,
            SUM(CASE WHEN (je.transaction_date >= $3 OR $3 IS NULL) AND (je.transaction_date <= $4 OR $4 IS NULL) THEN COALESCE(jel.credit, 0) ELSE 0 END) as credit
          FROM journal_entry_lines jel
          JOIN journal_entries je ON jel.journal_id = je.id
          JOIN chart_of_accounts coa ON jel.account_id = coa.id
          WHERE je.org_id = $1
            AND je.status = 'Posted'
            AND (je.business_unit_id = $2 OR $2 IS NULL)
            AND (coa.business_unit_id = $2 OR $2 IS NULL)
            AND coa.is_group = FALSE
          GROUP BY jel.account_id, coa.code, coa.name_en, coa.account_type
          ORDER BY coa.code ASC
        `
      } else if (level === 'subgroup') {
        // Subgroup level: Show leaf accounts grouped by their SUB-GROUP parent
        // Logic:
        //   - If leaf account's parent is a sub-group (is_group=TRUE and has its own parent)
        //     → aggregate under that sub-group
        //   - If leaf account's parent is a top-level group (parent_id=NULL) or no parent
        //     → show the leaf account as itself
        
        query = `
          WITH leaf_accounts AS (
            SELECT
              coa.id AS leaf_id,
              coa.code AS leaf_code,
              coa.name_en AS leaf_name,
              coa.account_type,
              coa.parent_id,
              SUM(CASE WHEN je.transaction_date < $3 OR $3 IS NULL THEN COALESCE(jel.debit, 0) ELSE 0 END) AS opening_debit,
              SUM(CASE WHEN je.transaction_date < $3 OR $3 IS NULL THEN COALESCE(jel.credit, 0) ELSE 0 END) AS opening_credit,
              SUM(CASE WHEN (je.transaction_date >= $3 OR $3 IS NULL) AND (je.transaction_date <= $4 OR $4 IS NULL) THEN COALESCE(jel.debit, 0) ELSE 0 END) AS debit,
              SUM(CASE WHEN (je.transaction_date >= $3 OR $3 IS NULL) AND (je.transaction_date <= $4 OR $4 IS NULL) THEN COALESCE(jel.credit, 0) ELSE 0 END) AS credit
            FROM journal_entry_lines jel
            JOIN journal_entries je ON jel.journal_id = je.id
            JOIN chart_of_accounts coa ON jel.account_id = coa.id
            WHERE coa.org_id = $1
              AND je.org_id = $1
              AND je.status = 'Posted'
              AND (je.business_unit_id = $2 OR $2 IS NULL)
              AND (coa.business_unit_id = $2 OR $2 IS NULL)
              AND coa.is_group = FALSE
            GROUP BY coa.id, coa.code, coa.name_en, coa.account_type, coa.parent_id
          ),
          with_parent_info AS (
            SELECT
              la.*,
              parent.id AS parent_id_exists,
              parent.is_group,
              parent.parent_id AS parent_parent_id,
              parent.code AS parent_code,
              parent.name_en AS parent_name,
              parent.account_type AS parent_type
            FROM leaf_accounts la
            LEFT JOIN chart_of_accounts parent ON la.parent_id = parent.id AND parent.org_id = $1 AND (parent.business_unit_id = $2 OR $2 IS NULL)
          )
          SELECT
            CASE
              WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL
              THEN parent_id_exists
              ELSE leaf_id
            END AS account_id,
            CASE
              WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL
              THEN parent_code
              ELSE leaf_code
            END AS account_code,
            CASE
              WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL
              THEN parent_name
              ELSE leaf_name
            END AS account_name,
            CASE
              WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL
              THEN parent_type
              ELSE account_type
            END AS account_type,
            SUM(opening_debit) AS opening_debit,
            SUM(opening_credit) AS opening_credit,
            SUM(debit) AS debit,
            SUM(credit) AS credit
          FROM with_parent_info
          GROUP BY
            CASE WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL THEN parent_id_exists ELSE leaf_id END,
            CASE WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL THEN parent_code ELSE leaf_code END,
            CASE WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL THEN parent_name ELSE leaf_name END,
            CASE WHEN parent_id_exists IS NOT NULL AND is_group = TRUE AND parent_parent_id IS NOT NULL THEN parent_type ELSE account_type END
          ORDER BY account_code ASC
        `
      
      } else {
        // Group level: Show top groups aggregating all their descendant leaf accounts (including orphans)
        query = `
          WITH leaf_to_topgroup AS (
            -- Trace each leaf account to its top group (or self if orphan)
            SELECT
              jel.account_id,
              coa.code as leaf_code,
              coa.id as leaf_id,
              SUM(CASE WHEN je.transaction_date < $3 OR $3 IS NULL THEN COALESCE(jel.debit, 0) ELSE 0 END) as opening_debit,
              SUM(CASE WHEN je.transaction_date < $3 OR $3 IS NULL THEN COALESCE(jel.credit, 0) ELSE 0 END) as opening_credit,
              SUM(CASE WHEN (je.transaction_date >= $3 OR $3 IS NULL) AND (je.transaction_date <= $4 OR $4 IS NULL) THEN COALESCE(jel.debit, 0) ELSE 0 END) as debit,
              SUM(CASE WHEN (je.transaction_date >= $3 OR $3 IS NULL) AND (je.transaction_date <= $4 OR $4 IS NULL) THEN COALESCE(jel.credit, 0) ELSE 0 END) as credit,
              -- If leaf has parent, trace to top; otherwise use leaf's ID as group
              COALESCE(
                (
                  WITH RECURSIVE path_to_top AS (
                    SELECT id, code, name_en, parent_id 
                    FROM chart_of_accounts 
                    WHERE id = coa.parent_id AND org_id = $1
                    UNION ALL
                    SELECT c.id, c.code, c.name_en, c.parent_id
                    FROM chart_of_accounts c
                    JOIN path_to_top pt ON c.id = pt.parent_id
                    WHERE c.org_id = $1
                  )
                  SELECT id FROM path_to_top WHERE parent_id IS NULL LIMIT 1
                ),
                coa.id
              ) as group_id
            FROM journal_entry_lines jel
            JOIN journal_entries je ON jel.journal_id = je.id
            JOIN chart_of_accounts coa ON jel.account_id = coa.id
            WHERE coa.org_id = $1
              AND je.org_id = $1
              AND je.status = 'Posted'
              AND (je.business_unit_id = $2 OR $2 IS NULL)
              AND (coa.business_unit_id = $2 OR $2 IS NULL)
              AND coa.is_group = FALSE
            GROUP BY jel.account_id, coa.id, coa.code, coa.parent_id
          )
          SELECT
            lttg.group_id as account_id,
            coa.code as account_code,
            coa.name_en as account_name,
            coa.account_type,
            SUM(lttg.opening_debit) as opening_debit,
            SUM(lttg.opening_credit) as opening_credit,
            SUM(lttg.debit) as debit,
            SUM(lttg.credit) as credit
          FROM leaf_to_topgroup lttg
          JOIN chart_of_accounts coa ON coa.id = lttg.group_id AND (coa.business_unit_id = $2 OR $2 IS NULL)
          GROUP BY lttg.group_id, coa.code, coa.name_en, coa.account_type
          ORDER BY coa.code ASC
        `
      }

      console.log('[TrialBalanceRepository] Executing query for level:', level)
      console.log('[TrialBalanceRepository] Query params:', queryParams)

      const result = await this.dbService.query(query, queryParams)

      console.log('[TrialBalanceRepository] ✅ Fetched', result.rows.length, `${level} entries`)

      // Calculate balances and totals
      const entries: TrialBalanceEntry[] = []
      let totalDebit = 0
      let totalCredit = 0

      for (const row of result.rows) {
        const opening_debit = parseFloat(row.opening_debit) || 0
        const opening_credit = parseFloat(row.opening_credit) || 0
        const debit = parseFloat(row.debit) || 0
        const credit = parseFloat(row.credit) || 0
        const opening_balance = opening_debit - opening_credit
        const balance = debit - credit

        entries.push({
          account_id: row.account_id,
          account_code: row.account_code,
          account_name: row.account_name,
          account_type: row.account_type,
          opening_debit: parseFloat(opening_debit.toFixed(2)),
          opening_credit: parseFloat(opening_credit.toFixed(2)),
          opening_balance: parseFloat(opening_balance.toFixed(2)),
          debit: parseFloat(debit.toFixed(2)),
          credit: parseFloat(credit.toFixed(2)),
          balance: parseFloat(balance.toFixed(2))
        })

        totalDebit += debit
        totalCredit += credit
      }

      return {
        entries,
        total_debit: parseFloat(totalDebit.toFixed(2)),
        total_credit: parseFloat(totalCredit.toFixed(2))
      }
    } catch (err: any) {
      console.error('[TrialBalanceRepository] ❌ Error fetching trial balance:', err.message)
      throw new Error(`Failed to fetch trial balance: ${err.message}`)
    }
  }
}
