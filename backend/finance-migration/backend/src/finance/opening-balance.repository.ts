/**
 * File: backend/src/finance/opening-balance.repository.ts
 * Purpose: Database access layer for Opening Balance operations
 */

import { DatabaseService } from '../database/database.service.js'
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

export class OpeningBalanceRepository {
  private db: DatabaseService

  constructor() {
    this.db = new DatabaseService()
  }

  /**
   * reserveVoucherNumber
   * Purpose: Reserve and persist a voucher number transactionally with proper fiscal year scoping
   * Calls generateDocumentNumberByMenuId which updates document_numberings table with fiscal_year_id
   * @param orgId - Organization ID
   * @param businessUnitId - Business Unit ID
   * @param branchId - Branch ID (optional)
   * @param fiscalYearId - Fiscal Year ID (optional but important for scoping)
   * @returns Reserved voucher number (e.g., "OB-00001")
   */
  async reserveVoucherNumber(orgId: string | null, businessUnitId: string | null, branchId: string | null, fiscalYearId: string | null): Promise<string> {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')
      // Menu ID 1102 = Opening Balance
      const reserved = await generateDocumentNumberByMenuId(client, orgId, businessUnitId, branchId, fiscalYearId, 1102)
      await client.query('COMMIT')
      console.log('[OpeningBalanceRepository.reserveVoucherNumber] ✓ Reserved:', reserved, 'for fiscal year:', fiscalYearId)
      return reserved
    } catch (err: any) {
      try { await client.query('ROLLBACK') } catch (e) { /* ignore */ }
      console.error('[OpeningBalanceRepository.reserveVoucherNumber] Error:', err?.message)
      throw err
    } finally {
      try { client.release() } catch (e) { /* ignore */ }
    }
  }

  async reserveJournalVoucherNumber(orgId: string | null, businessUnitId: string | null, branchId: string | null, fiscalYearId: string | null): Promise<string> {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')
      const reserved = await generateDocumentNumberByMenuId(client, orgId, businessUnitId, branchId, fiscalYearId, 1103)
      await client.query('COMMIT')
      console.log('[OpeningBalanceRepository.reserveJournalVoucherNumber] ✓ Reserved:', reserved, 'for fiscal year:', fiscalYearId)
      return reserved
    } catch (err: any) {
      try { await client.query('ROLLBACK') } catch (e) { /* ignore */ }
      console.error('[OpeningBalanceRepository.reserveJournalVoucherNumber] Error:', err?.message)
      throw err
    } finally {
      try { client.release() } catch (e) { /* ignore */ }
    }
  }

  /**
   * Schema: backend/sql/opening_balance_cost_allocations_schema.sql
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
        `DELETE FROM public.opening_balance_line_cost_allocations WHERE opening_balance_line_id = $1::uuid`,
        [lineId],
      )
      const rows = this.normalizeAllocations(allocations)
      for (const row of rows) {
        await this.db.query(
          `INSERT INTO public.opening_balance_line_cost_allocations
            (opening_balance_line_id, hierarchy_node_id, amount)
           VALUES ($1::uuid, $2::uuid, $3)
           ON CONFLICT (opening_balance_line_id, hierarchy_node_id)
           DO UPDATE SET amount = EXCLUDED.amount`,
          [lineId, row.hierarchy_node_id, row.amount],
        )
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      if (message.includes('opening_balance_line_cost_allocations')) {
        console.warn(
          '[OpeningBalanceRepository] Cost allocations table missing — run backend/sql/opening_balance_cost_allocations_schema.sql',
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
        `SELECT a.opening_balance_line_id, a.hierarchy_node_id, a.amount, h.name AS node_name
         FROM public.opening_balance_line_cost_allocations a
         LEFT JOIN public.cost_center_hierarchy h ON h.id = a.hierarchy_node_id
         WHERE a.opening_balance_line_id = ANY($1::uuid[])
         ORDER BY h.sort_order ASC NULLS LAST, h.created_at ASC`,
        [lineIds],
      )
      const map: Record<string, CostCenterAllocationRow[]> = {}
      for (const row of result.rows) {
        const lineId = String(row.opening_balance_line_id)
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
      if (message.includes('opening_balance_line_cost_allocations')) {
        console.warn('[OpeningBalanceRepository] Cost allocations not loaded:', message)
        return {}
      }
      throw err
    }
  }

  private async saveAllLineAllocations(
    openingBalanceId: string,
    payloadLines: Array<{ cost_center_allocations?: CostCenterAllocationInput[]; costCenterAllocations?: CostCenterAllocationInput[] }>,
  ): Promise<void> {
    const linesResult = await this.db.query(
      `SELECT id, line_number
       FROM public.opening_balance_lines
       WHERE opening_balance_id = $1::uuid
       ORDER BY line_number`,
      [openingBalanceId],
    )
    const dbLines = linesResult.rows || []
    for (let i = 0; i < payloadLines.length && i < dbLines.length; i++) {
      const payloadLine = payloadLines[i]
      const dbLine = dbLines[i]
      const allocations =
        payloadLine.cost_center_allocations || payloadLine.costCenterAllocations
      await this.saveLineCostAllocations(String(dbLine.id), allocations)
    }
  }

  /**
   * Create opening balance entry with lines
   */
  async createOpeningBalance(payload: any) {
    try {
      console.log('[OpeningBalanceRepository] Creating opening balance for BU:', payload.businessUnitId)
      
      // Reserve the voucher number with proper fiscal year scoping
      // This ensures the numbering is saved in document_numberings table with fiscal_year_id
      const voucherNo = await this.reserveVoucherNumber(
        payload.orgId,
        payload.businessUnitId,
        payload.branchId || null,
        payload.fiscalYearId || payload.fiscal_year_id || null
      )
      console.log('[OpeningBalanceRepository] ✓ Voucher reserved:', voucherNo)

      // Call stored procedure to create opening balance
      // Signature: sp_create_opening_balance(
      //   p_org_id, p_business_unit_id, p_branch_id, p_voucher_date, p_remarks, p_created_by, p_lines_json, p_voucher_no
      // )
      // Pass fiscal_year_id (optional) as last parameter so DB procedure can accept it if updated
      const result = await this.db.query(
        `SELECT * FROM sp_create_opening_balance(
          $1::UUID,
          $2::UUID,
          $3::UUID,
          $4::DATE,
          $5::TEXT,
          $6::UUID,
          $7::JSONB,
          $8::VARCHAR,
          $9::UUID
        )`,
        [
          payload.orgId,
          payload.businessUnitId,
          payload.branchId || null, // p_branch_id (optional)
          payload.transactionDate, // p_voucher_date
          payload.remarks || 'Opening Balance Entry', // p_remarks
          payload.createdBy || null, // p_created_by (optional)
          JSON.stringify(payload.lines), // p_lines_json
          voucherNo, // p_voucher_no (reserved with fiscal year scoping)
          payload.fiscalYearId || payload.fiscal_year_id || null // p_fiscal_year_id (optional)
        ]
      )

      const entry = result.rows[0]
      if (!entry) {
        throw new Error('Failed to create opening balance entry - no response from procedure')
      }
      
      // Check if the procedure returned an error
      if (!entry.success || entry.opening_balance_id === null) {
        const errorMsg = entry.message || 'Unknown error creating opening balance'
        console.error('[OpeningBalanceRepository] Procedure error:', errorMsg)
        throw new Error(errorMsg)
      }
      
      console.log('[OpeningBalanceRepository] ✓ Opening balance created:', entry?.opening_balance_id)

      if (entry.opening_balance_id && Array.isArray(payload.lines)) {
        await this.saveAllLineAllocations(String(entry.opening_balance_id), payload.lines)
      }

      return {
        id: entry.opening_balance_id,
        voucherNumber: entry.voucher_number || voucherNo,
        voucher_number: entry.voucher_number || voucherNo,
        totalDebit: entry.total_debit,
        totalCredit: entry.total_credit,
        lineCount: entry.line_count,
        message: entry.message,
        success: entry.success,
        status: entry.success ? 'created' : 'error'
      }
    } catch (err: any) {
      console.error('[OpeningBalanceRepository] Error creating opening balance:', err?.message || err)
      throw err
    }
  }

  /**
   * List opening balances
   */
  async listOpeningBalances(
    businessUnitId?: string,
    limit: number = 50,
    offset: number = 0,
    accountCode?: string,
    accountName?: string,
    dateFrom?: string,
    dateTo?: string,
    excludeClosedRanges?: { dateFrom: string; dateTo: string }[],
    fiscalYearId?: string | null,
  ) {
    try {
      console.log('[OpeningBalanceRepository] Fetching opening balances with params:', {
        businessUnitId,
        fiscalYearId,
        dateFrom,
        dateTo,
        accountCode,
        accountName,
      })
      
      let query = `SELECT 
        id, org_id, business_unit_id, branch_id, fiscal_year_id,
        voucher_number, transaction_number, voucher_date, posting_date, reference,
        total_debit, total_credit, is_posted, is_balanced,
        remarks, transaction_type, created_by, created_at, updated_by, updated_at, posted_by, posted_at
      FROM public.opening_balances 
      WHERE 1=1`
      const params: any[] = []

      if (businessUnitId) {
        query += ' AND business_unit_id = $' + (params.length + 1).toString()
        params.push(businessUnitId)
      }

      if (fiscalYearId) {
        // NOTE: Intentionally not applying fiscal_year_id filter here so legacy
        // records with NULL fiscal_year_id are included in the listing.
        // The controller still receives fiscalYearId for other flows, but listing
        // should show all opening balances for the BU.
        console.log('[OpeningBalanceRepository] ℹ️ fiscalYearId provided but list will NOT filter by fiscal_year_id:', fiscalYearId)
      } else {
        console.log('[OpeningBalanceRepository] ℹ️ No fiscalYearId provided; listing without fiscal_year filter')
      }

      // Search by account code
      if (accountCode && accountCode.trim()) {
        query += ` AND EXISTS (
          SELECT 1 FROM opening_balance_lines 
          WHERE opening_balance_id = opening_balances.id 
          AND account_code ILIKE $${params.length + 1}
        )`
        params.push('%' + accountCode + '%')
      }

      // Search by account name
      if (accountName && accountName.trim()) {
        query += ` AND EXISTS (
          SELECT 1 FROM opening_balance_lines 
          WHERE opening_balance_id = opening_balances.id 
          AND account_name ILIKE $${params.length + 1}
        )`
        params.push('%' + accountName + '%')
      }

      if (dateFrom) {
        query += ' AND COALESCE(voucher_date, posting_date)::date >= $' + (params.length + 1) + '::date'
        params.push(dateFrom)
      }
      if (dateTo) {
        query += ' AND COALESCE(voucher_date, posting_date)::date <= $' + (params.length + 1) + '::date'
        params.push(dateTo)
      }

      if (excludeClosedRanges && (excludeClosedRanges || []).length) {
        // Intentionally NOT applying excludeClosedRanges here because it can
        // hide valid opening balance entries (e.g., vouchers dated 2026-06-24).
        // The UI was passing closed ranges to temporarily hide dates; for the
        // Opening Balances listing we want to show all entries. Keep the log
        // for visibility so callers know we received the filter but ignored it.
        console.log('[OpeningBalanceRepository] ℹ️ Received excludeClosedRanges but not applying to list:', excludeClosedRanges)
      }

      query += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2)
      params.push(limit, offset)

      console.log('[OpeningBalanceRepository] Executing query:', query)
      console.log('[OpeningBalanceRepository] With params:', params)

      const result = await this.db.query(query, params)
      console.log('[OpeningBalanceRepository] ✓ Fetched', result.rows.length, 'opening balance entries')
      if (result.rows.length === 0) {
        console.log('[OpeningBalanceRepository] ⚠️ WARNING: Query returned 0 rows!')
        console.log('[OpeningBalanceRepository]   businessUnitId:', businessUnitId)
        console.log('[OpeningBalanceRepository]   fiscalYearId:', fiscalYearId)
      }
      return result.rows
    } catch (err: any) {
      console.error('[OpeningBalanceRepository] Error fetching opening balances:', err?.message || err)
      throw err
    }
  }

  /**
   * Update opening balance entry with new lines
   */
  async updateOpeningBalance(id: string, payload: any) {
    try {
      console.log('[OpeningBalanceRepository] Updating opening balance:', id)

      // Call stored procedure to update opening balance
      // Signature: sp_update_opening_balance(
      //   p_opening_balance_id, p_lines_json, p_remarks, p_updated_by
      // )
      const result = await this.db.query(
        `SELECT * FROM sp_update_opening_balance(
          $1::UUID,
          $2::JSONB,
          $3::TEXT,
          $4::UUID
        )`,
        [
          id,
          JSON.stringify(payload.lines), // p_lines_json
          payload.remarks || null, // p_remarks
          payload.updatedBy || null // p_updated_by
        ]
      )

      const entry = result.rows[0]
      if (!entry) {
        throw new Error('Failed to update opening balance - no response from procedure')
      }

      if (!entry.success) {
        console.error('[OpeningBalanceRepository] Update failed:', entry.message)
        throw new Error(entry.message || 'Failed to update opening balance')
      }

      console.log('[OpeningBalanceRepository] ✓ Opening balance updated:', id)

      if (Array.isArray(payload.lines)) {
        await this.saveAllLineAllocations(id, payload.lines)
      }

      return entry
    } catch (err: any) {
      console.error('[OpeningBalanceRepository] Error updating opening balance:', err?.message || err)
      throw err
    }
  }

  /**
   * Get opening balance by ID with lines
   */
  async getOpeningBalanceById(id: string) {
    try {
      console.log('[OpeningBalanceRepository] Fetching opening balance:', id)
      
      // Get the opening balance header with all fields
      const headerResult = await this.db.query(
          `SELECT 
            id, org_id, business_unit_id, branch_id, fiscal_year_id,
            voucher_number, transaction_number, voucher_date, posting_date, reference,
          total_debit, total_credit, is_posted, is_balanced,
          remarks, transaction_type, created_by, created_at, updated_by, updated_at, posted_by, posted_at
        FROM public.opening_balances WHERE id = $1::UUID`,
        [id]
      )

      if (!headerResult.rows[0]) {
        console.warn('[OpeningBalanceRepository] Opening balance not found:', id)
        return null
      }

      const header = headerResult.rows[0]

      // Get the opening balance lines
      const linesResult = await this.db.query(
        'SELECT * FROM public.opening_balance_lines WHERE opening_balance_id = $1::UUID ORDER BY line_number',
        [id]
      )

      const lineIds = (linesResult.rows || []).map((row: { id: string }) => String(row.id))
      const allocationMap = await this.loadCostAllocationsForLines(lineIds)

      console.log('[OpeningBalanceRepository] ✓ Found opening balance with', linesResult.rows.length, 'lines')
      
      return {
        ...header,
        lines: (linesResult.rows || []).map((row: { id: string }) => ({
          ...row,
          cost_center_allocations: allocationMap[String(row.id)] || [],
        })),
      }
    } catch (err: any) {
      console.error('[OpeningBalanceRepository] Error fetching opening balance:', err?.message || err)
      throw err
    }
  }



  /**
   * Post opening balance entry to journal_entries table
   */
  async postOpeningBalance(id: string, payload: any) {
    const client = await this.db.getClient()
    try {
      await client.query('BEGIN')

      const obResult = await client.query(
        `
    SELECT 
      id, org_id, business_unit_id, branch_id, fiscal_year_id,
      voucher_number, transaction_number, voucher_date, posting_date, reference
    FROM opening_balances
    WHERE id = $1::uuid
    `,
        [id],
      )

const ob = obResult.rows[0]

if (!ob) {
  throw new Error('Opening balance not found')
}

      // Use centralized numbering helper (menu_id 1103 = Journal Entry)
      // This properly scopes numbering by fiscal year.
      const orgId = ob.org_id
      const fiscalYearId = payload.fiscal_year_id || payload.fiscalYearId || ob.fiscal_year_id || null
      let journalVoucherNo = await generateDocumentNumberByMenuId(
        client,
        orgId,
        ob.business_unit_id || null,
        ob.branch_id || null,
        fiscalYearId,
        1103 // Journal Entry menu ID
      )

      async function isJournalVoucherTaken(voucherNo: string): Promise<boolean> {
        const result = await client.query(
          `SELECT 1 FROM public.journal_entries
           WHERE org_id = $1::uuid
             AND business_unit_id IS NOT DISTINCT FROM $2::uuid
             AND voucher_no = $3::varchar
           LIMIT 1`,
          [orgId, ob.business_unit_id || null, voucherNo]
        )
        return result.rowCount > 0
      }

      while (await isJournalVoucherTaken(journalVoucherNo)) {
        console.warn('[OpeningBalanceRepository] Generated voucher_no already exists, reserving another:', journalVoucherNo)
        journalVoucherNo = await generateDocumentNumberByMenuId(
          client,
          orgId,
          ob.business_unit_id || null,
          ob.branch_id || null,
          fiscalYearId,
          1103
        )
      }

      console.log('[OpeningBalanceRepository] Posting opening balance:', id, 'journalVoucherNo:', journalVoucherNo)

      // Call the stored procedure sp_post_opening_balance
      // Attempt once, and if a duplicate voucher_no conflict occurs,
      // retry by reserving a fresh voucher number and trying again.
      let attempt = 0
      let row: any = null
      const maxAttempts = 10
      while (attempt < maxAttempts) {
        await client.query('SAVEPOINT post_opening_balance_savepoint')
        try {
          const result = await client.query(
            `SELECT * FROM sp_post_opening_balance(
              $1::UUID,
              $2::UUID,
              $3::VARCHAR,
              $4::DATE,
              $5::UUID,
              $6::VARCHAR,
              $7::VARCHAR,
              $8::TEXT,
              $9::UUID,
              $10::UUID
            )`,
            [
              id,
              orgId,
              journalVoucherNo,
              payload.transaction_date,
              payload.branch_id || null,
              payload.entry_type || 'Opening Balance',
              payload.reference_no || null,
              payload.description || null,
              payload.created_by || null,
              fiscalYearId
            ]
          )
          row = result.rows[0]
          if (!row) throw new Error('No response from sp_post_opening_balance')
          if (!row.success) throw new Error(row.message || 'sp_post_opening_balance failed')
          await client.query('RELEASE SAVEPOINT post_opening_balance_savepoint')
          break
        } catch (err: any) {
          const msg = String(err?.message || err || '')
          const constraint = String(err?.constraint || '')
          const isVoucherConflict =
            err?.code === '23505' ||
            (msg.toLowerCase().includes('duplicate key value violates unique constraint') && [
              'journal_entries_org_bu_branch_voucher_no_key',
              'journal_entries_org_business_voucher_key',
              'journal_entries_org_id_voucher_no_key',
              'journal_entries_org_id_business_unit_id_voucher_no_key'
            ].some((c) => msg.toLowerCase().includes(c.toLowerCase()) || constraint.toLowerCase() === c.toLowerCase()))
          attempt += 1
          await client.query('ROLLBACK TO SAVEPOINT post_opening_balance_savepoint')
          if (isVoucherConflict && attempt < maxAttempts) {
            console.warn('[OpeningBalanceRepository] Voucher conflict detected, retrying with new voucher no (attempt', attempt + 1, ')', {
              currentVoucherNo: journalVoucherNo,
              constraint,
              errorMessage: msg
            })
            journalVoucherNo = await this.reserveJournalVoucherNumber(
              orgId,
              ob.business_unit_id || null,
              ob.branch_id || null,
              fiscalYearId
            )
            continue
          }
          console.error('[OpeningBalanceRepository] Posting failed after retry check', {
            attempt,
            isVoucherConflict,
            constraint,
            message: msg
          })
          throw err
        }
      }
      await client.query('COMMIT')

      console.log('[OpeningBalanceRepository] ✓ Opening balance posted:', id)

      // Close runtime workflow so approver inbox / notifications do not count posted vouchers.
      try {
        await this.db.query(
          `UPDATE public.work_flow
           SET status = 'Approved',
               action = COALESCE(action, 'Posted'),
               updated_at = CURRENT_TIMESTAMP
           WHERE document_reference_id = $1::text
             AND document_id = 1102
             AND status IN ('In Progress', 'Pending', 'Completed')`,
          [String(id)],
        )
      } catch (wfErr: unknown) {
        console.warn(
          '[OpeningBalanceRepository] workflow close after post (non-blocking):',
          wfErr instanceof Error ? wfErr.message : wfErr,
        )
      }

      return {
        success: true,
        message: row.message,
        openingBalanceId: id,
        journalId: row.journal_id,
        lineCount: row.line_count
      }
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[OpeningBalanceRepository] Error posting opening balance:', err?.message || err)
      throw err
    }
    finally {
  client.release()
}
  }

  /**
   * Delete an opening balance by ID
   * Only allows deletion if not posted
   */
  async deleteOpeningBalance(id: string) {
    try {
      console.log('[OpeningBalanceRepository] Deleting opening balance:', id)

      // Call the stored procedure sp_delete_opening_balance
      const result = await this.db.query(
        `SELECT * FROM sp_delete_opening_balance($1::UUID)`,
        [id]
      )

      const row = result.rows[0]

      if (!row.success) {
        throw new Error(row.message)
      }

      console.log('[OpeningBalanceRepository] ✓ Opening balance deleted:', id)

      return {
        success: true,
        message: row.message,
        openingBalanceId: id,
        deletedLines: row.deleted_lines
      }
    } catch (err: any) {
      console.error('[OpeningBalanceRepository] Error deleting opening balance:', err?.message || err)
      throw err
    }
  }
}
