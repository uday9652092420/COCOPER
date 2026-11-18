/**
 * File: backend/src/finance/petty-cash.repository.ts
 * Purpose: Database access layer for Petty Cash entries
 */

import { Pool } from 'pg'
import { v4 as uuidv4 } from 'uuid'
import { generateDocumentNumberByMenuId } from '../common/document-number.service.js'

type CostCenterAllocationInput = {
  hierarchy_node_id?: string
  hierarchyNodeId?: string
  amount?: number
}

type CostCenterAllocationRow = {
  hierarchy_node_id: string
  amount: number
  node_name?: string
}

export interface PettyCashLine {
  id: string
  journalId: string
  accountId: string
  accountCode?: string
  accountName?: string
  costCenterId?: string | null
  supplierId?: string | null
  memo?: string | null
  debit: number
  credit: number
  isCleared?: boolean
  clearedDate?: string | null
  cost_center_allocations?: CostCenterAllocationRow[]
}

export interface PettyCashEntry {
  id: string
  orgId: string
  businessUnitId: string
  branchId?: string | null
  fiscalYearId?: string | null
  voucherNo?: string | null
  voucherTypeId?: number  // 4 for Petty Cash
  transactionDate: string
  referenceNo?: string | null
  description?: string | null
  status: string
  entryType?: string
  createdBy?: string | null
  postedAt?: string | null
  lines?: PettyCashLine[]
}

export class PettyCashRepository {
  constructor(private db: Pool) {}

  /**
   * Uses existing journal_entry_line_cost_allocations (same as Journal Entry).
   */
  private normalizeAllocations(
    allocations?: CostCenterAllocationInput[],
  ): Array<{ hierarchy_node_id: string; amount: number }> {
    if (!Array.isArray(allocations)) return []
    return allocations
      .map((row) => ({
        hierarchy_node_id: String(row.hierarchy_node_id || row.hierarchyNodeId || '').trim(),
        amount: Number(row.amount) || 0,
      }))
      .filter((row) => row.hierarchy_node_id && row.amount !== 0)
  }

  private async saveLineCostAllocations(
    lineId: string,
    allocations?: CostCenterAllocationInput[],
  ): Promise<void> {
    try {
      await this.db.query(
        `DELETE FROM public.journal_entry_line_cost_allocations WHERE journal_entry_line_id = $1::uuid`,
        [lineId],
      )
      const rows = this.normalizeAllocations(allocations)
      for (const row of rows) {
        await this.db.query(
          `INSERT INTO public.journal_entry_line_cost_allocations
            (journal_entry_line_id, hierarchy_node_id, amount)
           VALUES ($1::uuid, $2::uuid, $3)
           ON CONFLICT (journal_entry_line_id, hierarchy_node_id)
           DO UPDATE SET amount = EXCLUDED.amount`,
          [lineId, row.hierarchy_node_id, row.amount],
        )
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      if (message.includes('journal_entry_line_cost_allocations')) {
        console.warn(
          '[PettyCashRepository] Cost allocations table missing — run backend/sql/journal_entry_cost_allocations_schema.sql',
        )
        return
      }
      throw err
    }
  }

  private async loadCostAllocationsForLines(
    lineIds: string[],
  ): Promise<Record<string, CostCenterAllocationRow[]>> {
    if (!lineIds.length) return {}
    try {
      const result = await this.db.query(
        `SELECT a.journal_entry_line_id, a.hierarchy_node_id, a.amount, h.name AS node_name
         FROM public.journal_entry_line_cost_allocations a
         LEFT JOIN public.cost_center_hierarchy h ON h.id = a.hierarchy_node_id
         WHERE a.journal_entry_line_id = ANY($1::uuid[])
         ORDER BY h.sort_order ASC NULLS LAST, h.created_at ASC`,
        [lineIds],
      )
      const map: Record<string, CostCenterAllocationRow[]> = {}
      for (const row of result.rows) {
        const lineId = String(row.journal_entry_line_id)
        if (!map[lineId]) map[lineId] = []
        map[lineId]!.push({
          hierarchy_node_id: String(row.hierarchy_node_id),
          amount: Number(row.amount) || 0,
          node_name: row.node_name ? String(row.node_name) : undefined,
        })
      }
      return map
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      if (message.includes('journal_entry_line_cost_allocations')) {
        console.warn('[PettyCashRepository] Cost allocations not loaded:', message)
        return {}
      }
      throw err
    }
  }

// COALESCE(NULLIF(BTRIM(je.voucher_no), ''), NULLIF(BTRIM(je.reference_no), '')) as "voucherNo",
// COALESCE(NULLIF(BTRIM(je.voucher_no), ''), NULLIF(BTRIM(je.reference_no), '')) as "referenceNo",
// COALESCE(NULLIF(BTRIM(je.voucher_no), ''), NULLIF(BTRIM(je.reference_no), '')) as "reference",


//        COALESCE(SUM(GREATEST(jel.debit, jel.credit)), 0) as "totalAmount"

  /**
   * Get all petty cash entries with optional filters
   */
  async getPettyCashEntries(
    businessUnitId?: string,
    status?: string,
    limit: number = 50,
    dateFrom?: string,
    dateTo?: string,
    excludeClosedRanges?: { dateFrom: string; dateTo: string }[],
    fiscalYearId?: string,
  ): Promise<PettyCashEntry[]> {
    const params: any[] = []
    let paramCount = 1
    let whereConditions = ["je.entry_type = 'Petty Cash'"]

    if (businessUnitId) {
      whereConditions.push(`je.business_unit_id = $${paramCount++}`)
      params.push(businessUnitId)
    }

    if (status) {
      whereConditions.push(`je.status = $${paramCount++}`)
      params.push(status)
    }

    if (dateFrom) {
      whereConditions.push(`je.transaction_date::date >= $${paramCount++}::date`)
      params.push(dateFrom)
    }
    if (dateTo) {
      whereConditions.push(`je.transaction_date::date <= $${paramCount++}::date`)
      params.push(dateTo)
    }

    if (fiscalYearId) {
      whereConditions.push(`je.fiscal_year_id = $${paramCount++}`)
      params.push(fiscalYearId)
    }

    for (const closed of excludeClosedRanges || []) {
      if (!closed.dateFrom || !closed.dateTo) continue
      whereConditions.push(
        `NOT (je.transaction_date::date >= $${paramCount++}::date AND je.transaction_date::date <= $${paramCount++}::date)`,
      )
      params.push(closed.dateFrom, closed.dateTo)
    }

    params.push(limit)
    const whereClause = whereConditions.join(' AND ')

    const query = `
      SELECT
        je.id,
        je.org_id as "orgId",
        je.business_unit_id as "businessUnitId",
        je.branch_id as "branchId",
        je.fiscal_year_id as "fiscalYearId",

        je.voucher_no as "voucherNo",

        TO_CHAR(je.transaction_date, 'YYYY-MM-DD') as "transactionDate",
        TO_CHAR(je.transaction_date, 'YYYY-MM-DD') as "postingDate",
        
        je.reference_no as "referenceNo",
        je.reference_no as "reference",

        je.description,
        je.description as "notes",
        je.status,
        je.entry_type as "entryType",
        je.created_by as "createdBy",
        je.posted_at as "postedAt",
        COALESCE(SUM(jel.debit), 0) as "totalAmount"
      FROM journal_entries je
      LEFT JOIN journal_entry_lines jel ON je.id = jel.journal_id
      WHERE ${whereClause}
      GROUP BY je.id
      ORDER BY je.transaction_date DESC
      LIMIT $${paramCount}
    `

    const result = await this.db.query(query, params)
    
    // Ensure totalAmount is a number, not a string
    return result.rows.map((row: any) => ({
      ...row,
      totalAmount: row.totalAmount ? parseFloat(String(row.totalAmount)) : 0
    }))
  }

// COALESCE(NULLIF(BTRIM(je.voucher_no), ''), NULLIF(BTRIM(je.reference_no), '')) as "voucherNo",
// COALESCE(NULLIF(BTRIM(je.voucher_no), ''), NULLIF(BTRIM(je.reference_no), '')) as "referenceNo",

  /**
   * Get petty cash entry by ID with all lines
   */
  async getPettyCashEntryById(id: string): Promise<PettyCashEntry | null> {
    const entryRes = await this.db.query(
      `SELECT
        je.id,
        je.org_id as "orgId",
        je.business_unit_id as "businessUnitId",
        je.branch_id as "branchId",
        je.fiscal_year_id as "fiscalYearId",
        
        je.voucher_no as "voucherNo",

        TO_CHAR(je.transaction_date, 'YYYY-MM-DD') as "transactionDate",
        
        je.reference_no as "referenceNo",

        je.description,
        je.status,
        je.entry_type as "entryType",
        je.created_by as "createdBy",
        je.posted_at as "postedAt"
      FROM journal_entries je
      WHERE je.id = $1 AND je.entry_type = 'Petty Cash'`,
      [id]
    )

    if (!entryRes.rows.length) {
      return null
    }

    const entry = entryRes.rows[0]

    // Get lines
    const linesRes = await this.db.query(
      `SELECT
        jel.id,
        jel.journal_id as "journalId",
        jel.account_id as "accountId",
        coa.code as "accountCode",
        coa.name_en as "accountName",
        jel.cost_center_id as "costCenterId",
        jel.supplier_id as "supplierId",
        jel.memo,
        jel.debit,
        jel.credit,
        jel.is_cleared as "isCleared",
        jel.cleared_date as "clearedDate"
      FROM journal_entry_lines jel
      LEFT JOIN chart_of_accounts coa ON jel.account_id = coa.id
      WHERE jel.journal_id = $1
      ORDER BY jel.id`,
      [id]
    )

    const lineIds = (linesRes.rows || []).map((row: { id: string }) => String(row.id))
    const allocationMap = await this.loadCostAllocationsForLines(lineIds)

    return {
      ...entry,
      lines: (linesRes.rows || []).map((row: { id: string }) => ({
        ...row,
        cost_center_allocations: allocationMap[String(row.id)] || [],
      })),
    }
  }

  /**
   * Create new petty cash entry with lines using direct SQL queries
   */
  async createPettyCashEntry(data: {
    orgId: string
    businessUnitId: string
    branchId?: string | null
    fiscalYearId?: string | null
    voucherNo?: string | null
    transactionDate?: string
    referenceNo?: string | null
    description?: string | null
    entryType?: string
    createdByUserId?: string | number | null
    lines: Array<{
      accountId: string
      costCenterId?: string | null
      supplierId?: string | null
      debit: number
      credit: number
      memo?: string | null
      cost_center_allocations?: CostCenterAllocationInput[]
      costCenterAllocations?: CostCenterAllocationInput[]
    }>
  }): Promise<PettyCashEntry> {
    const transactionDate = data.transactionDate || new Date().toISOString().split('T')[0]
    const entryId = uuidv4()

    // Validate required fields
    if (!data.orgId) throw new Error('orgId is required')
    if (!data.businessUnitId) throw new Error('businessUnitId is required')
    if (!data.lines || data.lines.length === 0) throw new Error('At least one line item is required')

    // Prepare and validate lines
    const validatedLines = data.lines.map((line, idx) => {
      if (!line.accountId) {
        throw new Error(`Line ${idx + 1}: accountId is required`)
      }
      
      return {
        accountId: line.accountId,
        costCenterId: line.costCenterId || null,
        supplierId: line.supplierId ? parseInt(String(line.supplierId), 10) : null,
        debit: parseFloat(String(line.debit || 0)),
        credit: parseFloat(String(line.credit || 0)),
        memo: line.memo || null,
        cost_center_allocations: line.cost_center_allocations || line.costCenterAllocations,
      }
    })

    try {
      const providedVoucherNo = String(data.voucherNo ?? '').trim()
      const providedReferenceNo = String(data.referenceNo ?? '').trim()

      const voucherNo = providedVoucherNo || await generateDocumentNumberByMenuId(
        this.db,
        data.orgId,
        data.businessUnitId,
        data.branchId,
        data.fiscalYearId || null,
        1104,
      )

      const referenceNo = providedReferenceNo || voucherNo

      if (!voucherNo) {
        throw new Error('Failed to resolve Petty Cash voucher number')
      }

      console.log('[PettyCashRepository.createPettyCashEntry] voucherNo (to insert):', voucherNo)
      console.log('[PettyCashRepository.createPettyCashEntry] referenceNo (to insert):', referenceNo)

      // Insert journal entry header (WITHOUT created_at/updated_at - let DB defaults handle it)
      await this.db.query(
        `INSERT INTO journal_entries (
          id, org_id, business_unit_id, branch_id, fiscal_year_id, transaction_date,
          reference_no, voucher_no, voucher_type_id, description, entry_type, status, created_by
        ) VALUES (
          $1, $2, $3, $4, $5, $6,
          $7, $8, 4, $9, 'Petty Cash', 'Submitted', $10
        )`,
        [
          entryId,
          data.orgId,
          data.businessUnitId,
          data.branchId || null,
          data.fiscalYearId || null,
          transactionDate,
          referenceNo,
          voucherNo,
          data.description || null,
          data.createdByUserId || null
        ]
      )

      // Force exact UI document sequencing value after insert.
      // This fixes DB setups where INSERT-time logic rewrites voucher/reference format.
      await this.db.query(
        `UPDATE journal_entries
         SET voucher_no = $1,
             reference_no = $2
         WHERE id = $3 AND entry_type = 'Petty Cash'`,
        [voucherNo, referenceNo, entryId]
      )

      // Guardrail: DB must persist the exact UI document sequencing value even after forced update.
      const savedHeaderRes = await this.db.query(
        `SELECT voucher_no as "voucherNo", reference_no as "referenceNo"
         FROM journal_entries
         WHERE id = $1`,
        [entryId]
      )
      const savedHeader = savedHeaderRes.rows[0] || {}
      const savedVoucher = String(savedHeader.voucherNo ?? '').trim()
      const savedReference = String(savedHeader.referenceNo ?? '').trim()
      if (savedVoucher !== voucherNo || savedReference !== referenceNo) {
        throw new Error(
          `Document sequence mismatch. UI sent voucher/reference '${voucherNo}', but DB saved voucher='${savedVoucher || '(empty)'}', reference='${savedReference || '(empty)'}'. Check DB trigger/procedure for journal_entries.`
        )
      }

      // 3. Insert journal entry lines and hierarchy allocations
      for (const line of validatedLines) {
        const lineId = uuidv4()
        await this.db.query(
          `INSERT INTO journal_entry_lines (
            id, journal_id, account_id, cost_center_id, supplier_id,
            debit, credit, memo
          ) VALUES (
            $1, $2, $3, $4, $5,
            $6, $7, $8
          )`,
          [
            lineId,
            entryId,
            line.accountId,
            line.costCenterId,
            line.supplierId,
            line.debit,
            line.credit,
            line.memo
          ]
        )
        await this.saveLineCostAllocations(lineId, line.cost_center_allocations)
      }

      // 4. Validate balance
      const balanceRes = await this.db.query(
        `SELECT
          COALESCE(SUM(debit), 0) as total_debit,
          COALESCE(SUM(credit), 0) as total_credit,
          COUNT(*) as line_count
        FROM journal_entry_lines
        WHERE journal_id = $1`,
        [entryId]
      )

      const balance = balanceRes.rows[0]
      const isBalanced = Math.abs(balance.total_debit - balance.total_credit) <= 0.01

      if (!isBalanced) {
        throw new Error(
          `Petty cash entry is not balanced. Total Debit: ${balance.total_debit}, Total Credit: ${balance.total_credit}`
        )
      }

      // 5. Return complete entry with lines
      return await this.getPettyCashEntryById(entryId) as PettyCashEntry
    } catch (err: any) {
      const errorMsg = err.message || err.toString()
      console.error('[createPettyCashEntry] Error:', errorMsg)
      throw new Error(`Failed to create petty cash entry: ${errorMsg}`)
    }
  }

  /**
   * Update petty cash entry using direct SQL queries
   */
  async updatePettyCashEntry(
    id: string,
    data: {
      transactionDate?: string
      referenceNo?: string | null
      description?: string | null
      branchId?: string | null
      fiscalYearId?: string | null
      status?: string
      lines?: Array<{
        id?: string
        accountId: string
        costCenterId?: string | null
        supplierId?: string | null
        debit: number
        credit: number
        memo?: string | null
        cost_center_allocations?: CostCenterAllocationInput[]
        costCenterAllocations?: CostCenterAllocationInput[]
      }>
    }
  ): Promise<PettyCashEntry> {
    try {
      // 1. Validate entry exists and is editable
      const existingEntry = await this.getPettyCashEntryById(id)
      if (!existingEntry) {
        throw new Error('Petty cash entry not found')
      }

      // Allow updates only on Draft or Submitted status (before approval)
      if (existingEntry.status !== 'Draft' && existingEntry.status !== 'Submitted') {
        throw new Error(`Cannot update petty cash entry with status '${existingEntry.status}'. Only Draft or Submitted entries can be updated.`)
      }

      // 2. Update journal entry header
      await this.db.query(
        `UPDATE journal_entries
        SET 
          transaction_date = $2,
          description = $3,
          branch_id = $4,
          fiscal_year_id = $5,
          status = $6
        WHERE id = $1 AND entry_type = 'Petty Cash' AND (status = 'Draft' OR status = 'Submitted')`,
        [
          id,
          data.transactionDate || existingEntry.transactionDate,
          data.description || null,
          data.branchId || null,
          data.fiscalYearId ?? existingEntry.fiscalYearId ?? null,
          data.status || 'Draft'
        ]
      )

      // 3. Update or insert lines (smart upsert instead of delete + insert)
      if (data.lines && Array.isArray(data.lines) && data.lines.length > 0) {
        // Validate and prepare lines
        const validatedLines = data.lines.map((line, idx) => {
          if (!line.accountId) {
            throw new Error(`Line ${idx + 1}: accountId is required`)
          }
          
          return {
            id: line.id || undefined,
            accountId: line.accountId,
            costCenterId: line.costCenterId || null,
            supplierId: line.supplierId ? parseInt(String(line.supplierId), 10) : null,
            debit: parseFloat(String(line.debit || 0)),
            credit: parseFloat(String(line.credit || 0)),
            memo: line.memo || null,
            cost_center_allocations: line.cost_center_allocations || line.costCenterAllocations,
          }
        })

        // Separate into existing lines (to update) and new lines (to insert)
        const existingLineIds = validatedLines.filter(l => l.id).map(l => l.id)
        const existingLines = validatedLines.filter(l => l.id)
        const newLines = validatedLines.filter(l => !l.id)

        // Delete lines that are not in the new list anymore
        if (existingLineIds.length > 0) {
          const placeholders = existingLineIds.map((_, i) => `$${i + 2}`).join(',')
          await this.db.query(
            `DELETE FROM journal_entry_lines 
            WHERE journal_id = $1 AND id NOT IN (${placeholders})`,
            [id, ...existingLineIds]
          )
        } else {
          // If no existing lines in the update, delete all old lines
          await this.db.query(
            `DELETE FROM journal_entry_lines WHERE journal_id = $1`,
            [id]
          )
        }

        // Update existing lines
        for (const line of existingLines) {
          await this.db.query(
            `UPDATE journal_entry_lines
            SET 
              account_id = $2,
              cost_center_id = $3,
              supplier_id = $4,
              debit = $5,
              credit = $6,
              memo = $7
            WHERE id = $1 AND journal_id = $8`,
            [
              line.id,
              line.accountId,
              line.costCenterId,
              line.supplierId,
              line.debit,
              line.credit,
              line.memo,
              id
            ]
          )
          await this.saveLineCostAllocations(String(line.id), line.cost_center_allocations)
        }

        // Insert new lines
        for (const line of newLines) {
          const lineId = uuidv4()
          await this.db.query(
            `INSERT INTO journal_entry_lines (
              id, journal_id, account_id, cost_center_id, supplier_id,
              debit, credit, memo
            ) VALUES (
              $1, $2, $3, $4, $5,
              $6, $7, $8
            )`,
            [
              lineId,
              id,
              line.accountId,
              line.costCenterId,
              line.supplierId,
              line.debit,
              line.credit,
              line.memo
            ]
          )
          await this.saveLineCostAllocations(lineId, line.cost_center_allocations)
        }

        // 4. Validate balance after updating lines
        const balanceRes = await this.db.query(
          `SELECT
            COALESCE(SUM(debit), 0) as total_debit,
            COALESCE(SUM(credit), 0) as total_credit,
            COUNT(*) as line_count
          FROM journal_entry_lines
          WHERE journal_id = $1`,
          [id]
        )

        const balance = balanceRes.rows[0]
        const isBalanced = Math.abs(balance.total_debit - balance.total_credit) <= 0.01

        if (!isBalanced) {
          throw new Error(
            `Petty cash entry is not balanced. Total Debit: ${balance.total_debit}, Total Credit: ${balance.total_credit}`
          )
        }
      }

      // 6. Return updated entry with lines
      return await this.getPettyCashEntryById(id) as PettyCashEntry
    } catch (err: any) {
      const errorMsg = err.message || err.toString()
      console.error('[updatePettyCashEntry] Error:', errorMsg)
      throw new Error(`Failed to update petty cash entry: ${errorMsg}`)
    }
  }

  /**
   * Delete petty cash entry and its lines
   */
  async deletePettyCashEntry(id: string): Promise<void> {
    // Lines will be deleted automatically due to CASCADE foreign key
    const result = await this.db.query(
      `DELETE FROM journal_entries
      WHERE id = $1 AND entry_type = 'Petty Cash' AND (status = 'Draft' OR status = 'Submitted')`,
      [id]
    )

    if (result.rowCount === 0) {
      throw new Error('Petty cash entry not found or cannot be deleted (only Draft or Submitted entries can be deleted)')
    }
  }

  /**
   * Post/finalize petty cash entry
   */
  async postPettyCashEntry(id: string, postedByUserId?: string): Promise<PettyCashEntry> {
    // Get entry first to validate
    const entry = await this.getPettyCashEntryById(id)
    if (!entry) {
      throw new Error('Petty cash entry not found')
    }

    if (entry.status === 'Posted') {
      throw new Error('Entry is already posted')
    }

    // Validate balanced
    const totalDebit = entry.lines?.reduce((sum, l) => sum + (l.debit || 0), 0) || 0
    const totalCredit = entry.lines?.reduce((sum, l) => sum + (l.credit || 0), 0) || 0

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new Error('Entry is not balanced. Debit and credit must be equal.')
    }

    // Update status to Posted and set posted_at, posted_by
    const result = await this.db.query(
      `UPDATE journal_entries
      SET status = 'Posted', posted_at = NOW(), posted_by = $2
      WHERE id = $1 AND entry_type = 'Petty Cash'
      RETURNING *`,
      [id, postedByUserId || null]
    )

    if (!result.rows.length) {
      throw new Error('Failed to post entry')
    }

    console.log('[PettyCashRepository] ✓ Petty cash entry posted:', id)

    // Close runtime workflow so approver inbox / notifications do not count posted vouchers
    // Handles Petty Cash (1104) - also stored in journal_entries table
    try {
      await this.db.query(
        `UPDATE public.work_flow
         SET status = 'Approved',
             action = COALESCE(action, 'Posted'),
             updated_at = CURRENT_TIMESTAMP
         WHERE document_reference_id = $1::text
           AND document_id = 1104
           AND status IN ('In Progress', 'Pending', 'Completed')`,
        [String(id)],
      )
    } catch (wfErr: unknown) {
      console.warn(
        '[PettyCashRepository] workflow close after post (non-blocking):',
        wfErr instanceof Error ? wfErr.message : wfErr,
      )
    }

    // Return updated entry with lines
    return await this.getPettyCashEntryById(id) as PettyCashEntry
  }

}
