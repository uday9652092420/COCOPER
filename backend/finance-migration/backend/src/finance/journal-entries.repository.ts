/**
 * File: backend/src/finance/journal-entries.repository.ts
 * Purpose: Database access layer for Journal Entries - executes all queries
 */

import { DatabaseService } from '../database/database.service'
import { BadRequestException } from '@nestjs/common'
import { v4 as uuidv4 } from 'uuid'
import { generateDocumentNumberByMenuId } from '../common/document-number.service.js'

export const JOURNAL_LINE_ACCOUNT_REQUIRED_MESSAGE =
  'Select an account for every journal line with a debit or credit amount.'

export interface JournalEntry {
  id: string
  voucher_no: string
  transaction_date: string
  description: string
  branch_id?: string
  branch_name?: string
  org_id: string
  business_unit_id?: string
  reference_no?: string
  /** Optional source document id (e.g. sales invoice id); other screens may omit */
  transaction_id?: string | null
  entry_type: string
  status: string
  posted_at?: string
  created_by?: string
  created_at?: string
  amount?: number | string
  voucher_type_id?: number  // ✅ Add voucher_type_id field
  fiscal_year_id?: string
  lines?: JournalEntryLine[]
}

export interface JournalEntryLine {
  id: string
  journal_id: string
  account_id?: string
  account_name?: string
  cost_center_id?: string
  cost_center_name?: string
  debit: number
  credit: number
  memo?: string
  supplier_id?: number
  customer_id?: string
  cost_center_allocations?: Array<{
    hierarchy_node_id: string
    amount: number
    node_name?: string
  }>
}

export class JournalEntriesRepository {
  constructor(private dbService: DatabaseService) {}

  private validateAccountAssignments(
    lines?: Array<{
      account_id?: string | null
      debit?: number | string | null
      credit?: number | string | null
    }>,
  ): void {
    const hasMissingAccount = lines?.some((line) => {
      const debit = Number(line?.debit) || 0
      const credit = Number(line?.credit) || 0
      return (debit !== 0 || credit !== 0) && !String(line?.account_id ?? '').trim()
    })

    if (hasMissingAccount) {
      throw new BadRequestException(JOURNAL_LINE_ACCOUNT_REQUIRED_MESSAGE)
    }
  }

  /**
   * Schema: backend/sql/journal_entry_cost_allocations_schema.sql
   */
  private async saveLineCostAllocations(
    client: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
    lineId: string,
    allocations?: Array<{ hierarchy_node_id?: string; amount?: number }>,
  ): Promise<void> {
    await client.query(
      `DELETE FROM public.journal_entry_line_cost_allocations WHERE journal_entry_line_id = $1::uuid`,
      [lineId],
    )
    if (!allocations?.length) return
    for (const row of allocations) {
      if (!row?.hierarchy_node_id) continue
      const amount = Number(row.amount) || 0
      if (amount === 0) continue
      await client.query(
        `INSERT INTO public.journal_entry_line_cost_allocations
          (journal_entry_line_id, hierarchy_node_id, amount)
         VALUES ($1::uuid, $2::uuid, $3)
         ON CONFLICT (journal_entry_line_id, hierarchy_node_id)
         DO UPDATE SET amount = EXCLUDED.amount`,
        [lineId, row.hierarchy_node_id, amount],
      )
    }
  }

  private async loadCostAllocationsForLines(
    lineIds: string[],
  ): Promise<Record<string, JournalEntryLine['cost_center_allocations']>> {
    if (!lineIds.length) return {}
    const result = await this.dbService.query(
      `SELECT a.journal_entry_line_id, a.hierarchy_node_id, a.amount, h.name AS node_name
       FROM public.journal_entry_line_cost_allocations a
       LEFT JOIN public.cost_center_hierarchy h ON h.id = a.hierarchy_node_id
       WHERE a.journal_entry_line_id = ANY($1::uuid[])
       ORDER BY h.sort_order ASC NULLS LAST, h.created_at ASC`,
      [lineIds],
    )
    const map: Record<string, JournalEntryLine['cost_center_allocations']> = {}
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
  }

  /**
   * Get all journal entries with limit and filters
   */
  async getAllJournalEntries(limit: number = 10, offset: number = 0, filters?: {
    orgId?: string
    supplierId?: string
    customerId?: string
    businessUnitId?: string
    branchId?: string
    fiscalYearId?: string
    dateFrom?: string
    dateTo?: string
    accountId?: string
    excludeClosedRanges?: { dateFrom: string; dateTo: string }[]
    excludeDraftPettyCash?: boolean
  }): Promise<JournalEntry[]> {
    // Build WHERE clause dynamically
    let whereConditions: string[] = []
    const params: any[] = []
    let paramIndex = 1

    // Filter by org_id
    if (filters?.orgId) {
      whereConditions.push(`je.org_id = $${paramIndex}`)
      params.push(filters.orgId)
      paramIndex++
    }

    // Filter by supplier through journal_entry_lines
    if (filters?.supplierId) {
      whereConditions.push(
        `EXISTS (SELECT 1 FROM journal_entry_lines jel WHERE jel.journal_id = je.id AND jel.supplier_id = $${paramIndex})`
      )
      params.push(Number(filters.supplierId) || filters.supplierId)
      paramIndex++
    }

    // Filter by customer through journal_entry_lines
    if (filters?.customerId) {
      whereConditions.push(
        `EXISTS (SELECT 1 FROM journal_entry_lines jel WHERE jel.journal_id = je.id AND jel.customer_id = $${paramIndex})`
      )
      params.push(filters.customerId)
      paramIndex++
    }

    // Filter by business_unit_id
    if (filters?.businessUnitId) {
      whereConditions.push(`je.business_unit_id = $${paramIndex}`)
      params.push(filters.businessUnitId)
      paramIndex++
    }

    // Filter by branch_id (header-level branch on journal_entries)
    if (filters?.branchId) {
      whereConditions.push(`je.branch_id = $${paramIndex}`)
      params.push(filters.branchId)
      paramIndex++
    }

    // Filter by fiscal_year_id
    if (filters?.fiscalYearId) {
      whereConditions.push(`je.fiscal_year_id = $${paramIndex}`)
      params.push(filters.fiscalYearId)
      paramIndex++
    }

    // Filter by date range
    if (filters?.dateFrom) {
      whereConditions.push(`je.transaction_date >= $${paramIndex}::date`)
      params.push(filters.dateFrom)
      paramIndex++
    }
    if (filters?.dateTo) {
      whereConditions.push(`je.transaction_date <= $${paramIndex}::date`)
      params.push(filters.dateTo)
      paramIndex++
    }

    for (const closed of filters?.excludeClosedRanges || []) {
      if (!closed.dateFrom || !closed.dateTo) continue
      whereConditions.push(
        `NOT (je.transaction_date::date >= $${paramIndex}::date AND je.transaction_date::date <= $${paramIndex + 1}::date)`,
      )
      params.push(closed.dateFrom, closed.dateTo)
      paramIndex += 2
    }

    // Filter by account through journal_entry_lines
    if (filters?.accountId) {
      whereConditions.push(
        `EXISTS (SELECT 1 FROM journal_entry_lines jel WHERE jel.journal_id = je.id AND jel.account_id = $${paramIndex})`
      )
      params.push(filters.accountId)
      paramIndex++
    }

    // Exclude draft petty cash entries if requested
    if (filters?.excludeDraftPettyCash) {
      whereConditions.push(
        `(je.entry_type != 'Petty Cash' OR (je.entry_type = 'Petty Cash' AND je.status = 'Posted'))`
      )
    }

    // Add limit and offset parameters
    params.push(limit)
    const limitParamIndex = paramIndex
    paramIndex++
    
    params.push(offset)
    const offsetParamIndex = paramIndex

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''

    const sql = `SELECT
       je.id,
       je.voucher_no,
       TO_CHAR(je.transaction_date, 'YYYY-MM-DD') as transaction_date,
       je.description,
       je.branch_id,
       b.name AS branch_name,
       je.org_id,
       je.business_unit_id,
       je.reference_no,
       je.entry_type,
       je.status,
       je.posted_at,
       je.created_by,
       je.created_at,
       COALESCE(SUM(jel.debit), 0) as amount
     FROM journal_entries je
     LEFT JOIN branches b ON b.id = je.branch_id
     LEFT JOIN journal_entry_lines jel ON jel.journal_id = je.id
     ${whereClause}
     GROUP BY je.id, je.voucher_no, je.transaction_date, je.description, je.branch_id, b.name, je.org_id, je.business_unit_id, je.reference_no, je.entry_type, je.status, je.posted_at, je.created_by, je.created_at
     ORDER BY je.created_at DESC NULLS LAST, je.transaction_date DESC
     LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}`

    console.log('[JournalEntriesRepository.getAllJournalEntries] 📝 SQL:', sql)
    console.log('[JournalEntriesRepository.getAllJournalEntries] 📊 Params:', params)

    const result = await this.dbService.query(sql, params)
    console.log('[JournalEntriesRepository.getAllJournalEntries] ✅ Found', result.rows?.length || 0, 'entries')

    return result.rows || []
  }

  /**
   * Get journal entry by id with lines
   */
  async getJournalEntryById(id: string): Promise<JournalEntry | null> {
    const entryRes = await this.dbService.query(
      `SELECT 
         id,
         voucher_no,
         TO_CHAR(transaction_date, 'DD-MM-YY') as transaction_date,
         description,
         branch_id,
         org_id,
         business_unit_id,
         reference_no,
         entry_type,
         status,
         posted_at,
         created_by,
         voucher_type_id,
         posted_by
       FROM journal_entries 
       WHERE id = $1`,
      [id]
    )

    if (!entryRes.rows || !entryRes.rows.length) {
      return null
    }

    const entry = entryRes.rows[0]

    const linesRes = await this.dbService.query(
      `SELECT jel.*, coa.code as account_code, coa.name_en as account_name
       FROM journal_entry_lines jel
       LEFT JOIN chart_of_accounts coa ON jel.account_id = coa.id
       WHERE jel.journal_id = $1 ORDER BY jel.id`,
      [id]
    )

    const lineRows = linesRes.rows || []
    const lineIds = lineRows.map((row: { id: string }) => String(row.id))
    let allocationMap: Record<string, JournalEntryLine['cost_center_allocations']> = {}
    try {
      allocationMap = await this.loadCostAllocationsForLines(lineIds)
    } catch (err: unknown) {
      console.warn('[JournalEntriesRepository] Cost allocations not loaded:', (err as Error)?.message)
    }

    return {
      ...entry,
      lines: lineRows.map((row: Record<string, unknown>) => ({
        ...row,
        cost_center_allocations: allocationMap[String(row.id)] || [],
      })),
    }
  }

  /**
   * Create or update journal entry based on voucher_no
   */
  async createOrUpdateJournalEntry(data: {
    voucher_no: string
    transaction_date?: string
    description?: string
    business_unit_id?: string
    branch_id?: string
    org_id?: string
    reference_no?: string
    transaction_id?: string | null
    entry_type?: string
    status?: string
    created_by?: string
    voucher_type_id?: number  // ✅ Add voucher_type_id
    fiscal_year_id?: string
    lines?: Array<{ account_id?: string; memo?: string; cost_center_id?: string; cost_center_name?: string; debit?: number; credit?: number }>
  }): Promise<JournalEntry> {
    // Check if entry with this voucher_no already exists
    // Bu and branch id pass into where condition
    if(data.voucher_no.length>0)
    {
      const existingRes = await this.dbService.query(
      `SELECT id FROM journal_entries WHERE voucher_no = $1 and business_unit_id = $2 and branch_id = $3 and fiscal_year_id = $4 LIMIT 1 `,
      [data.voucher_no, data.business_unit_id, data.branch_id, data.fiscal_year_id]
    )

    if (existingRes.rows.length > 0) {
      // Entry exists - UPDATE it
      const existingId = existingRes.rows[0].id
      console.log('[JournalEntriesRepository] Updating existing journal entry:', existingId)
      return await this.updateJournalEntry(existingId, data)
    }
    }
     else {
      // Entry doesn't exist - CREATE it
      console.log('[JournalEntriesRepository] Creating new journal entry with voucher_no:', data.voucher_no)
      return await this.createJournalEntry(data)
    }
  }

  /**
   * Update journal entry by ID
   */
  async updateJournalEntry(id: string, data: {
    voucher_no?: string
    transaction_date?: string
    description?: string
    branch_id?: string
    org_id?: string
    reference_no?: string
    transaction_id?: string | null
    entry_type?: string
    status?: string
    created_by?: string
    business_unit_id?: string
    fiscal_year_id?: string
    voucher_type_id?: number  // ✅ Add voucher_type_id
    posted_at?: string | null  // ✅ Add posted_at
    posted_by?: string | null  // ✅ Add posted_by
    lines?: Array<{ account_id?: string; memo?: string; cost_center_id?: string; cost_center_name?: string; debit?: number; credit?: number }>
  }): Promise<JournalEntry> {
    if (Array.isArray(data.lines)) {
      this.validateAccountAssignments(data.lines)
    }

    // 🔄 USE DATABASE TRANSACTION to ensure atomicity
    const client = await this.dbService.getClient()
    
    try {
      await client.query('BEGIN')
      console.log('[JournalEntriesRepository.updateJournalEntry] 🔄 Transaction started')

      if (!Array.isArray(data.lines)) {
        const lockedEntry = await client.query(
          'SELECT id FROM journal_entries WHERE id = $1 FOR UPDATE',
          [id],
        )
        if (!lockedEntry.rows.length) {
          throw new Error('Journal entry not found')
        }

        const existingLines = await client.query(
          `SELECT account_id, debit, credit
           FROM journal_entry_lines
           WHERE journal_id = $1
           FOR UPDATE`,
          [id],
        )
        this.validateAccountAssignments(existingLines.rows)
      }

      console.log('[JournalEntriesRepository.updateJournalEntry] 📝 UPDATE parameters:')
      console.log('  - id:', id)
      console.log('  - transaction_date:', data.transaction_date)
      console.log('  - status:', data.status)
      console.log('  - posted_at:', data.posted_at)
      console.log('  - posted_by:', data.posted_by)
      
      // 1️⃣ UPDATE HEADER within transaction
      const entryRes = await client.query(
        `UPDATE journal_entries SET 
          voucher_no = COALESCE($2, voucher_no),
          transaction_date = COALESCE($3::date, transaction_date),
          description = COALESCE($4, description),
          branch_id = COALESCE($5::uuid, branch_id),
          org_id = COALESCE($6::uuid, org_id),
          reference_no = COALESCE($7, reference_no),
          entry_type = COALESCE($8, entry_type),
          status = COALESCE($9, status),
          created_by = COALESCE($10::uuid, created_by),
          business_unit_id = COALESCE($11::uuid, business_unit_id),
          fiscal_year_id = COALESCE($12::uuid, fiscal_year_id),
          voucher_type_id = COALESCE($13::integer, voucher_type_id),
          posted_at = CASE WHEN $14::timestamp IS NOT NULL THEN $14::timestamp ELSE posted_at END,
          posted_by = CASE WHEN $15::uuid IS NOT NULL THEN $15::uuid ELSE posted_by END,
          transaction_id = COALESCE($16, transaction_id)
         WHERE id = $1
         RETURNING *`,
        [
          id,
          data.voucher_no || null,
          data.transaction_date || null,
          data.description || null,
          data.branch_id || null,
          data.org_id || null,
          data.reference_no || null,
          data.entry_type || null,
          data.status || null,
          data.created_by || null,
          data.business_unit_id || null,
          data.fiscal_year_id || null,
          (data as any).voucher_type_id || null,
          data.posted_at || null,
          data.posted_by || null,
          data.transaction_id || null,
        ]
      )

      if (!entryRes.rows || !entryRes.rows.length) {
        throw new Error('Journal entry not found')
      }

      const entry = entryRes.rows[0]

      // 2️⃣ DELETE OLD LINES and INSERT NEW ONES within same transaction
      if (data.lines && Array.isArray(data.lines)) {
        // Delete old lines
        await client.query(
          `DELETE FROM journal_entry_lines WHERE journal_id = $1`,
          [id]
        )
        console.log('[JournalEntriesRepository.updateJournalEntry] ✂️ Old lines deleted')

        // Insert new lines
        if (data.lines.length > 0) {
          console.log('[JournalEntriesRepository.updateJournalEntry] 📝 Inserting', data.lines.length, 'new lines...')

          const orgForParty =
            data.org_id && this.isValidUUID(data.org_id) ? data.org_id : entry.org_id
          const buForParty =
            data.business_unit_id && this.isValidUUID(data.business_unit_id)
              ? data.business_unit_id
              : entry.business_unit_id

          // Get customer and their actual AR account ID for filtering customer_id storage
          // CHECK IF ANY LINE HAS customer_id (it's at line level, not header level!)
          const hasCustomerId = data.lines.some((line: any) => line.customer_id)
          let customerArAccountId: string | null = null
          
          if (data.reference_no && hasCustomerId) {
            try {
              console.log('[JournalEntriesRepository.updateJournalEntry] 🔍 Found lines with customer_id, fetching customer AR account for:', data.entry_type, data.reference_no)
              
              // Determine which table to query based on entry_type
              let customerQuery = ''
              if (data.entry_type === 'Sales Return') {
                customerQuery = `SELECT c.gl_account_id FROM sales_returns sr 
                               JOIN customers c ON sr.customer_id = c.id 
                               WHERE sr.return_no = $1 LIMIT 1`
              } else {
                // Default to sales_invoices for Sales Invoice
                customerQuery = `SELECT c.gl_account_id FROM sales_invoices si 
                               JOIN customers c ON si.customer_id = c.id 
                               WHERE si.invoice_no = $1 LIMIT 1`
              }
              
              const customerRes = await client.query(customerQuery, [data.reference_no])
              console.log('[JournalEntriesRepository.updateJournalEntry] 📊 Customer query result rows:', customerRes.rows?.length || 0)
              if (customerRes.rows && customerRes.rows.length > 0) {
                const customerGlAccountId = customerRes.rows[0].gl_account_id
                console.log('[JournalEntriesRepository.updateJournalEntry] 🔍 Customer GL Account ID from DB:', customerGlAccountId)
                // Get the actual mapped account using get_transaction_account function
                const accountRes = await client.query(
                  `SELECT get_transaction_account(NULL, $1::uuid, $2::uuid, $3::uuid) as account_id`,
                  [entry.branch_id, customerGlAccountId, entry.business_unit_id]
                )
                if (accountRes.rows && accountRes.rows.length > 0) {
                  customerArAccountId = accountRes.rows[0].account_id
                  console.log('[JournalEntriesRepository.updateJournalEntry] ✅ Mapped Customer AR account ID:', customerArAccountId)
                }
              } else {
                console.log('[JournalEntriesRepository.updateJournalEntry] ⚠️ No customer found for invoice_no:', data.reference_no)
              }
            } catch (err: any) {
              console.error('[JournalEntriesRepository.updateJournalEntry] ❌ Error fetching customer AR account:', err.message)
            }
          } else {
            console.log('[JournalEntriesRepository.updateJournalEntry] ℹ️ No customer_id in any line or reference_no missing, skipping AR account lookup')
          }
          
          for (const line of data.lines) {
            const lineId = uuidv4()

            // Only store customer_id if this line's account matches the customer's AR account
            let finalCustomerId: string | null = null
            if ((line as any).customer_id && customerArAccountId) {
              if (line.account_id === customerArAccountId) {
                finalCustomerId = (line as any).customer_id
                console.log('[JournalEntriesRepository.updateJournalEntry] ✅ Account MATCHED - storing customer_id:', finalCustomerId, 'for account_id:', line.account_id)
              } else {
                console.log('[JournalEntriesRepository.updateJournalEntry] ℹ️ Account NOT matched - line.account_id:', line.account_id, 'vs customerArAccountId:', customerArAccountId, '(customer_id will be null)')
              }
            } else if ((line as any).customer_id && !customerArAccountId) {
              console.log('[JournalEntriesRepository.updateJournalEntry] ⚠️ Line has customer_id but customerArAccountId is null - will store null')
            }

            const strict = await this.resolveStrictPartyIdsFromAccount(
              client,
              line.account_id,
              orgForParty,
              buForParty
            )
            if (!finalCustomerId && strict.customerId) {
              finalCustomerId = strict.customerId
            }
            if (!finalCustomerId && (line as any).customer_id) {
              finalCustomerId = String((line as any).customer_id)
            }

            let finalSupplierId: number | null = null
            if (!finalCustomerId) {
              if (strict.supplierId != null) {
                finalSupplierId = strict.supplierId
              } else if (
                (line as any).supplier_id != null &&
                !Number.isNaN(Number((line as any).supplier_id))
              ) {
                finalSupplierId = Number((line as any).supplier_id)
              }
            }

            await client.query(
              `INSERT INTO journal_entry_lines (
                id, journal_id, account_id, cost_center_id,
                debit, credit, memo, supplier_id, customer_id
              )
              VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8::integer, $9::uuid)`,
              [
                lineId,
                entry.id,
                line.account_id || null,
                line.cost_center_id || null,
                line.debit || 0,
                line.credit || 0,
                line.memo || '',
                finalSupplierId,
                finalCustomerId,
              ]
            )
            await this.saveLineCostAllocations(
              client,
              lineId,
              (line as { cost_center_allocations?: Array<{ hierarchy_node_id: string; amount?: number }> })
                .cost_center_allocations,
            )
          }
          
          console.log('[JournalEntriesRepository.updateJournalEntry] ✅ All new lines inserted successfully')
        }
      }

      // 3️⃣ COMMIT transaction
      await client.query('COMMIT')
      console.log('[JournalEntriesRepository.updateJournalEntry] ✅ Transaction committed')

      // Fetch the complete entry with lines
      const linesRes = await this.dbService.query(
        `SELECT * FROM journal_entry_lines WHERE journal_id = $1`,
        [entry.id]
      )

      return {
        ...entry,
        lines: linesRes.rows || []
      }
    } catch (err: any) {
      // ROLLBACK on error
      console.error('[JournalEntriesRepository.updateJournalEntry] ❌ Error occurred, rolling back transaction:', err.message)
      try {
        await client.query('ROLLBACK')
        console.log('[JournalEntriesRepository.updateJournalEntry] ✅ Transaction rolled back')
      } catch (rollbackErr: any) {
        console.error('[JournalEntriesRepository.updateJournalEntry] ❌ Rollback failed:', rollbackErr.message)
      }
      throw err
    } finally {
      // RELEASE client back to pool
      client.release()
      console.log('[JournalEntriesRepository.updateJournalEntry] 🔓 Client released to pool')
    }
  }

  //Added helper function

private async generateJournalEntryDocumentNumber(
  client: any,
  orgId: string,
  businessUnitId: string | null,
  branchId: string | null,
  fiscalYearId: string | null
): Promise<string> {
  // ✅ Use common document number service (menu ID 1103 = Journal Entry)
  // Same pattern as sales-orders.service.ts
  return await generateDocumentNumberByMenuId(
    client,
    orgId,
    businessUnitId,
    branchId,
    fiscalYearId,
    1103
  )
}

  /**
   * Create new journal entry with lines
   */
  async createJournalEntry(data: {
    voucher_no?: string
    transaction_date?: string
    description?: string
    branch_id?: string
    org_id?: string
    reference_no?: string
    transaction_id?: string | null
    entry_type?: string
    status?: string
    created_by?: string
    business_unit_id?: string
    voucher_type_id?: number  // ✅ Add voucher_type_id
    fiscal_year_id?: string
    lines?: Array<{ account_id?: string; memo?: string; cost_center_id?: string; cost_center_name?: string; debit?: number; credit?: number }>
  }): Promise<JournalEntry> {
    this.validateAccountAssignments(data.lines)

    // 🔄 USE DATABASE TRANSACTION to ensure atomicity
    const client = await this.dbService.getClient()
    
    try {
      await client.query('BEGIN')
      console.log('[JournalEntriesRepository.createJournalEntry] 🔄 Transaction started')

      const entryId = uuidv4()

      const sanitizedBranchId = this.isValidUUID(data.branch_id) ? data.branch_id : null
      const sanitizedCreatedBy = this.isValidUUID(data.created_by) ? data.created_by : null

      // For org_id, use provided value if valid UUID, otherwise get default from database
      let finalOrgId: string | null = data.org_id || null
      if (!this.isValidUUID(data.org_id)) {
        try {
          const orgRes = await client.query(`SELECT id FROM organizations LIMIT 1`)
          finalOrgId = orgRes.rows && orgRes.rows[0] ? orgRes.rows[0].id : null
          if (!finalOrgId) {
            console.warn('[JournalEntriesRepository] Warning: No default org_id found in database')
          }
        } catch (orgErr: any) {
          console.warn('[JournalEntriesRepository] Warning: Could not fetch default org_id:', orgErr.message)
          finalOrgId = null
        }
      }

      const sanitizedBusinessUnitId = this.isValidUUID(data.business_unit_id) ? data.business_unit_id : null
      const sanitizedFiscalYearId = this.isValidUUID(data.fiscal_year_id) ? data.fiscal_year_id : null
      const voucherTypeId =
        typeof data.voucher_type_id === 'number' && !Number.isNaN(data.voucher_type_id)
          ? data.voucher_type_id
          : 2

           let voucherNo = data.voucher_no

          if (!voucherNo) {
  voucherNo = await this.generateJournalEntryDocumentNumber(
    client,
    finalOrgId!,
    sanitizedBusinessUnitId,
    sanitizedBranchId,
    sanitizedFiscalYearId
  )
}

      console.log('[JournalEntriesRepository.createJournalEntry] ✍️ INSERT parameters:')
      console.log('  - entryId:', entryId)
      console.log('  - voucher_no:', voucherNo)
      console.log('  - transaction_date:', data.transaction_date || new Date().toISOString().split('T')[0])
      console.log('  - org_id:', finalOrgId)
      console.log('  - business_unit_id:', sanitizedBusinessUnitId)
      console.log('  - fiscal_year_id:', sanitizedFiscalYearId)
      console.log('  - reference_no:', data.reference_no)
      console.log('  - transaction_id:', data.transaction_id || null)
      console.log('  - voucher_type_id:', voucherTypeId)
      console.log('  - entry_type:', data.entry_type || 'Manual')
      console.log('  - branch_id:', sanitizedBranchId)
      console.log('  - voucher_no:', voucherNo)

      // 1️⃣ INSERT HEADER within transaction
      const entryRes = await client.query(
        `INSERT INTO journal_entries (
          id, voucher_no, transaction_date, description, branch_id, org_id,
          reference_no, entry_type, status, created_by, business_unit_id, voucher_type_id, fiscal_year_id,
          transaction_id
        )
        VALUES ($1::uuid, $2, $3::date, $4, $5::uuid, $6::uuid, $7, $8, $9, $10::uuid, $11::uuid, $12::integer, $13::uuid, $14)
        RETURNING *`,
        [
          entryId,
          // data.voucher_no || `JE-${Date.now()}`,
          voucherNo,
          data.transaction_date || new Date().toISOString().split('T')[0],
          data.description,
          sanitizedBranchId,
          finalOrgId,
          data.reference_no,
          data.entry_type || 'Manual',
          data.status || 'Draft',
          sanitizedCreatedBy,
          sanitizedBusinessUnitId,
          voucherTypeId,
          sanitizedFiscalYearId,
          data.transaction_id || null,
        ]
      )

      console.log('[JournalEntriesRepository.createJournalEntry] 📝 INSERT result:', entryRes.rows ? entryRes.rows.length : 0, 'rows')
      
      if (!entryRes.rows || !entryRes.rows.length) {
        throw new Error('Failed to create journal entry')
      }

      const entry = entryRes.rows[0]
      console.log('[JournalEntriesRepository.createJournalEntry] ✅ Entry created:', entry.id, 'with voucher:', entry.voucher_no)

      // 2️⃣ INSERT LINES within same transaction
      if (data.lines && Array.isArray(data.lines) && data.lines.length > 0) {
        console.log('[JournalEntriesRepository.createJournalEntry] 📝 Inserting', data.lines.length, 'lines...')
        
        // Get customer and their actual AR account ID for filtering customer_id storage
        // CHECK IF ANY LINE HAS customer_id (it's at line level, not header level!)
        const hasCustomerId = data.lines.some((line: any) => line.customer_id)
        let customerArAccountId: string | null = null
        
        if (data.reference_no && hasCustomerId) {
          try {
            console.log('[JournalEntriesRepository.createJournalEntry] 🔍 Found lines with customer_id, fetching customer AR account for:', data.entry_type, data.reference_no)
            
            // Determine which table to query based on entry_type
            let customerQuery = ''
            if (data.entry_type === 'Sales Return') {
              customerQuery = `SELECT c.gl_account_id FROM sales_returns sr 
                             JOIN customers c ON sr.customer_id = c.id 
                             WHERE sr.return_no = $1 LIMIT 1`
            } else {
              // Default to sales_invoices for Sales Invoice
              customerQuery = `SELECT c.gl_account_id FROM sales_invoices si 
                             JOIN customers c ON si.customer_id = c.id 
                             WHERE si.invoice_no = $1 LIMIT 1`
            }
            
            const customerRes = await client.query(customerQuery, [data.reference_no])
            console.log('[JournalEntriesRepository.createJournalEntry] 📊 Customer query result rows:', customerRes.rows?.length || 0)
            if (customerRes.rows && customerRes.rows.length > 0) {
              const customerGlAccountId = customerRes.rows[0].gl_account_id
              console.log('[JournalEntriesRepository.createJournalEntry] 🔍 Customer GL Account ID from DB:', customerGlAccountId)
              // Get the actual mapped account using get_transaction_account function
              const accountRes = await client.query(
                `SELECT get_transaction_account(NULL, $1::uuid, $2::uuid, $3::uuid) as account_id`,
                [sanitizedBranchId, customerGlAccountId, sanitizedBusinessUnitId]
              )
              if (accountRes.rows && accountRes.rows.length > 0) {
                customerArAccountId = accountRes.rows[0].account_id
                console.log('[JournalEntriesRepository.createJournalEntry] ✅ Mapped Customer AR account ID:', customerArAccountId)
              }
            } else {
              console.log('[JournalEntriesRepository.createJournalEntry] ⚠️ No customer found for invoice_no:', data.reference_no)
            }
          } catch (err: any) {
            console.error('[JournalEntriesRepository.createJournalEntry] ❌ Error fetching customer AR account:', err.message)
          }
        } else {
          console.log('[JournalEntriesRepository.createJournalEntry] ℹ️ No customer_id in any line or reference_no missing, skipping AR account lookup')
        }
        
        for (const line of data.lines) {
          const lineId = uuidv4()

          // Only store customer_id if this line's account matches the customer's AR account
          let finalCustomerId: string | null = null
          if ((line as any).customer_id && customerArAccountId) {
            if (line.account_id === customerArAccountId) {
              finalCustomerId = (line as any).customer_id
              console.log('[JournalEntriesRepository.createJournalEntry] ✅ Account MATCHED - storing customer_id:', finalCustomerId, 'for account_id:', line.account_id)
            } else {
              console.log('[JournalEntriesRepository.createJournalEntry] ℹ️ Account NOT matched - line.account_id:', line.account_id, 'vs customerArAccountId:', customerArAccountId, '(customer_id will be null)')
            }
          } else if ((line as any).customer_id && !customerArAccountId) {
            console.log('[JournalEntriesRepository.createJournalEntry] ⚠️ Line has customer_id but customerArAccountId is null - will store null')
          }

          const strict = await this.resolveStrictPartyIdsFromAccount(
            client,
            line.account_id,
            finalOrgId,
            sanitizedBusinessUnitId
          )
          if (!finalCustomerId && strict.customerId) {
            finalCustomerId = strict.customerId
          }
          if (!finalCustomerId && (line as any).customer_id) {
            finalCustomerId = String((line as any).customer_id)
          }

          let finalSupplierId: number | null = null
          if (!finalCustomerId) {
            if (strict.supplierId != null) {
              finalSupplierId = strict.supplierId
            } else if (
              (line as any).supplier_id != null &&
              !Number.isNaN(Number((line as any).supplier_id))
            ) {
              finalSupplierId = Number((line as any).supplier_id)
            }
          }

          await client.query(
            `INSERT INTO journal_entry_lines (
              id, journal_id, account_id, cost_center_id,
              debit, credit, memo, supplier_id, customer_id
            )
            VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6, $7, $8::integer, $9::uuid)`,
            [
              lineId,
              entry.id,
              line.account_id || null,
              line.cost_center_id || null,
              line.debit || 0,
              line.credit || 0,
              line.memo || '',
              finalSupplierId,
              finalCustomerId,
            ]
          )
          await this.saveLineCostAllocations(
            client,
            lineId,
            (line as { cost_center_allocations?: Array<{ hierarchy_node_id: string; amount?: number }> })
              .cost_center_allocations,
          )
        }
        
        console.log('[JournalEntriesRepository.createJournalEntry] ✅ All lines inserted successfully')
      }

      // 3️⃣ COMMIT transaction
      await client.query('COMMIT')
      console.log('[JournalEntriesRepository.createJournalEntry] ✅ Transaction committed')

      // Fetch the complete entry with lines
      const linesRes = await this.dbService.query(
        `SELECT * FROM journal_entry_lines WHERE journal_id = $1`,
        [entry.id]
      )

      return {
        ...entry,
        lines: linesRes.rows || []
      }
    } catch (err: any) {
      // ROLLBACK on error
      console.error('[JournalEntriesRepository.createJournalEntry] ❌ Error occurred, rolling back transaction:', err.message)
      try {
        await client.query('ROLLBACK')
        console.log('[JournalEntriesRepository.createJournalEntry] ✅ Transaction rolled back')
      } catch (rollbackErr: any) {
        console.error('[JournalEntriesRepository.createJournalEntry] ❌ Rollback failed:', rollbackErr.message)
      }
      throw err
    } finally {
      // RELEASE client back to pool
      client.release()
      console.log('[JournalEntriesRepository.createJournalEntry] 🔓 Client released to pool')
    }
  }

  /**
   * Post journal entry (mark as posted)
   */
  async postJournalEntry(id: string): Promise<JournalEntry> {
    const client = await this.dbService.getClient()
    let result

    try {
      await client.query('BEGIN')

      const entry = await client.query(
        'SELECT id FROM journal_entries WHERE id = $1 FOR UPDATE',
        [id],
      )
      if (!entry.rows.length) {
        throw new Error('Journal entry not found')
      }

      const lines = await client.query(
        `SELECT account_id, debit, credit
         FROM journal_entry_lines
         WHERE journal_id = $1
         FOR UPDATE`,
        [id],
      )
      this.validateAccountAssignments(lines.rows)

      result = await client.query(
        `UPDATE journal_entries SET status = 'Posted', posted_at = NOW() WHERE id = $1 RETURNING *`,
        [id],
      )

      if (!result.rows || !result.rows.length) {
        throw new Error('Journal entry not found')
      }

      await client.query('COMMIT')
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }

    console.log('[JournalEntriesRepository] ✓ Journal entry posted:', id)

    // Close runtime workflow so approver inbox / notifications do not count posted vouchers
    // Handles both Journal Entry (1103) and Petty Cash (1104)
    try {
      await this.dbService.query(
        `UPDATE public.work_flow
         SET status = 'Approved',
             action = COALESCE(action, 'Posted'),
             updated_at = CURRENT_TIMESTAMP
         WHERE document_reference_id = $1::text
           AND document_id IN (1103, 1104)
           AND status IN ('In Progress', 'Pending', 'Completed')`,
        [String(id)],
      )
    } catch (wfErr: unknown) {
      console.warn(
        '[JournalEntriesRepository] workflow close after post (non-blocking):',
        wfErr instanceof Error ? wfErr.message : wfErr,
      )
    }

    return result.rows[0]
  }

  /**
   * Delete journal entry and its lines
   */
  async deleteJournalEntry(id: string): Promise<void> {
    // 🔄 USE DATABASE TRANSACTION to ensure atomicity
    const client = await this.dbService.getClient()
    
    try {
      await client.query('BEGIN')
      console.log('[JournalEntriesRepository.deleteJournalEntry] 🔄 Transaction started')

      // 1️⃣ DELETE LINES first (due to foreign key constraint)
      await client.query(`DELETE FROM journal_entry_lines WHERE journal_id = $1`, [id])
      console.log('[JournalEntriesRepository.deleteJournalEntry] ✂️ Lines deleted')
      
      // 2️⃣ DELETE THE ENTRY
      const res = await client.query(`DELETE FROM journal_entries WHERE id = $1 RETURNING id`, [id])
      if (!res.rows || !res.rows.length) {
        throw new Error('Journal entry not found')
      }
      console.log('[JournalEntriesRepository.deleteJournalEntry] ✂️ Entry deleted')

      // 3️⃣ COMMIT transaction
      await client.query('COMMIT')
      console.log('[JournalEntriesRepository.deleteJournalEntry] ✅ Transaction committed')
    } catch (err: any) {
      // ROLLBACK on error
      console.error('[JournalEntriesRepository.deleteJournalEntry] ❌ Error occurred, rolling back transaction:', err.message)
      try {
        await client.query('ROLLBACK')
        console.log('[JournalEntriesRepository.deleteJournalEntry] ✅ Transaction rolled back')
      } catch (rollbackErr: any) {
        console.error('[JournalEntriesRepository.deleteJournalEntry] ❌ Rollback failed:', rollbackErr.message)
      }
      throw err
    } finally {
      // RELEASE client back to pool
      client.release()
      console.log('[JournalEntriesRepository.deleteJournalEntry] 🔓 Client released to pool')
    }
  }

  /**
   * Post journal entry and update item stocks for sales
   * PURPOSE: ATOMIC TRANSACTION - All operations succeed together or ALL rollback
   * Operations:
   * 1. Mark journal entry as Posted
   * 2. Mark sales invoice as Posted
   * 3. Insert customer_ledger entry (for AR balance tracking)
   */
  async postSalesInvoice(journalEntryId: string, salesInvoiceId: string): Promise<JournalEntry> {
    try {
      // Verify journal entry exists
      const entry = await this.getJournalEntryById(journalEntryId)
      if (!entry) {
        throw new Error('Journal entry not found')
      }

      console.log('[JournalEntriesRepository] 🔄 Transaction started for postSalesInvoice')

      // OPERATION 1: Post the journal entry (mark as Posted)
      const postedEntryRes = await this.dbService.query(
        `UPDATE journal_entries SET status = 'Posted', posted_at = NOW(), voucher_type_id = 30 WHERE id = $1 RETURNING *`,
        [journalEntryId]
      )
      if (!postedEntryRes.rows || !postedEntryRes.rows.length) {
        throw new Error('Failed to post journal entry')
      }
      console.log('[JournalEntriesRepository] ✅ Journal entry marked as Posted:', journalEntryId)

      // OPERATION 2: Update sales invoice status to Posted
      const invoiceUpdateRes = await this.dbService.query(
        `UPDATE sales_invoices SET status = 'Posted' WHERE id = $1 RETURNING *`,
        [salesInvoiceId]
      )
      if (!invoiceUpdateRes.rows || !invoiceUpdateRes.rows.length) {
        throw new Error('Failed to update sales invoice status')
      }
      console.log('[JournalEntriesRepository] ✅ Sales invoice marked as Posted:', salesInvoiceId)

      // OPERATION 3: Insert customer_ledger entry for the posted invoice
      // This is CRITICAL for AR balance calculation
      // balance_amount is initialized with total_amount (same as supplier_ledger pattern)
      const customerLedgerRes = await this.dbService.query(
        `INSERT INTO customer_ledger(
          customer_id, document_type, document_id, amount, currency, posting_date, created_at, paid_amount, hold_amount, balance_amount)
        SELECT si.customer_id, 'sales invoice', si.id, si.total_amount, si.currency, NOW()::date, si.created_at, 0.00, 0.00, si.total_amount
        FROM sales_invoices si 
        WHERE si.id = $1 AND si.status = 'Posted'
        RETURNING *`,
        [salesInvoiceId]
      )
      if (!customerLedgerRes.rows || !customerLedgerRes.rows.length) {
        throw new Error('Failed to insert customer ledger entry')
      }
      console.log('[JournalEntriesRepository] ✅ Customer ledger entry created for invoice:', salesInvoiceId)

      console.log('[JournalEntriesRepository] ✅ Operations completed - All operations succeeded')

      return postedEntryRes.rows[0]
    } catch (err: any) {
      console.error('[JournalEntriesRepository] ❌ Error in postSalesInvoice:', err.message)
      throw err
    }
  }

  /**
   * Preview vouchers by transaction ID
   */
  async previewVouchers(transactionId: string): Promise<any> {
    try {
      const result = await this.dbService.query(
        `SELECT * FROM preview_vouchers_sales($1::uuid)`,
        [transactionId]
      )
      
      if (!result.rows || result.rows.length === 0) {
        return { header: null, lines: [] }
      }

      // The SQL function returns JSON as a string in preview_vouchers_sales column
      const jsonString = result.rows[0].preview_vouchers_sales
      const jsonData = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString
      
      const vouchersData = jsonData.vouchers || []
      const voucherItemsData = jsonData.voucher_items || []

      // Get first voucher as header
      const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
      const lineRows = voucherItemsData || []

      return {
        header: headerRow ? {
          id: headerRow.id,
          voucher_no: headerRow.voucher_no,
          transaction_date: headerRow.transaction_date,
          description: headerRow.description,
          entry_type: headerRow.entry_type,
          status: headerRow.status,
          invoice_no: headerRow.invoice_no,
          branch_id: headerRow.branch_id,
          organization_id: headerRow.organization_id,
          branch_name: headerRow.branch_name,
          business_unit_id: headerRow.business_unit_id,
          fiscal_year_id: headerRow.fiscal_year_id

        } : null,
        lines: lineRows.map((row: any) => ({
          id: row.id,
          account_id: row.account_id,
          memo: row.account_name,
          account_name: row.account_name,
          debit: row.debit,
          credit: row.credit,
          cost_center_id: row.cost_center_id,
          cost_center_name: row.cost_center_name,
          customer_id: row.customer_id || null
        }))
      }
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error calling previewVouchers:', err.message)
      throw err
    }
  }

  /**
   * Preview vouchers by transaction ID for Sales Returns
   */
  async previewVouchersSalesReturns(transactionId: string): Promise<any> {
    try {
      const result = await this.dbService.query(
        `SELECT * FROM preview_vouchers_sales_returns($1::uuid)`,
        [transactionId]
      )
      
      if (!result.rows || result.rows.length === 0) {
        return { header: null, lines: [] }
      }

      // The SQL function returns JSON as a string in preview_vouchers_sales_returns column
      const jsonString = result.rows[0].preview_vouchers_sales_returns
      const jsonData = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString
      
      const vouchersData = jsonData.vouchers || []
      const voucherItemsData = jsonData.voucher_items || []

      // Get first voucher as header
      const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
      const lineRows = voucherItemsData || []

      return {
        header: headerRow ? {
          id: headerRow.id,
          voucher_no: headerRow.voucher_no,
          transaction_date: headerRow.transaction_date,
          description: headerRow.description,
          entry_type: headerRow.entry_type,
          status: headerRow.status,
          return_no: headerRow.return_no,
          branch_id: headerRow.branch_id,
          organization_id: headerRow.organization_id,
          branch_name: headerRow.branch_name,
          business_unit_id: headerRow.business_unit_id,
          fiscal_year_id: headerRow.fiscal_year_id

        } : null,
        lines: lineRows.map((row: any) => ({
          id: row.id,
          account_id: row.account_id,
          memo: row.account_name,
          account_name: row.account_name,
          debit: row.debit,
          credit: row.credit,
          cost_center_id: row.cost_center_id,
          cost_center_name: row.cost_center_name,
          customer_id: row.customer_id || null
        }))
      }
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error calling previewVouchersSalesReturns:', err.message)
      throw err
    }
  }

  /**
   * Subsidiary-party resolution only (avoids shared Payable/AR control accounts):
   * - Customer: set only if exactly one customer row has gl_account_id = this line's account_id.
   * - Supplier: match only supplier.account_id (= subsidiary GL), never supplier.gl_account
   *   (often many suppliers point at the same pooled Payable account).
   */
  private async resolveStrictPartyIdsFromAccount(
    client: any,
    accountId: string | null | undefined,
    orgId: string | null | undefined,
    businessUnitId: string | null | undefined
  ): Promise<{ customerId: string | null; supplierId: number | null }> {
    const aid = accountId ? String(accountId).trim() : ''
    const bu =
      businessUnitId && this.isValidUUID(String(businessUnitId)) ? String(businessUnitId) : null
    const org = orgId && this.isValidUUID(String(orgId)) ? String(orgId) : null

    if (!aid) {
      return { customerId: null, supplierId: null }
    }

    try {
      const cust = await client.query(
        `SELECT c.id::text AS id
         FROM customers c
         WHERE c.gl_account_id IS NOT NULL
           AND TRIM(c.gl_account_id) = TRIM($1::text)
           AND ($2::uuid IS NULL OR c.business_unit_id IS NULL OR c.business_unit_id = $2::uuid)`,
        [aid, bu]
      )
      if (cust.rows?.length === 1) {
        return { customerId: String(cust.rows[0].id), supplierId: null }
      }

      if (org && bu) {
        const sup = await client.query(
          `SELECT s.id
           FROM supplier s
           WHERE s.org_id = $2::uuid
             AND s.business_unit_id = $3::uuid
             AND s.account_id IS NOT NULL
             AND TRIM(s.account_id::text) = TRIM($1::text)`,
          [aid, org, bu]
        )
        if (sup.rows?.length === 1) {
          return { customerId: null, supplierId: Number(sup.rows[0].id) }
        }
      }
    } catch (e: any) {
      console.warn('[JournalEntriesRepository.resolveStrictPartyIdsFromAccount]', e.message)
    }

    return { customerId: null, supplierId: null }
  }

  /**
   * Validate if string is valid UUID
   */
  private isValidUUID(value: any): boolean {
    if (!value) return false
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    return uuidRegex.test(value)
  }

   /**
   * Post Sales Returns
   * ATOMIC: sp_update_costs_from_sales_return_posting, journal Posted, return Posted — all or rollback.
   * Deploy function on PostgreSQL: backend/database/procedures/sp_update_costs_from_sales_return_posting.sql
   */
  async postSalesReturn(journalEntryId: string, salesReturnId: string): Promise<JournalEntry> {
    const entry = await this.getJournalEntryById(journalEntryId)
    if (!entry) {
      throw new Error('Journal entry not found')
    }

    const client = await this.dbService.getClient()
    try {
      await client.query('BEGIN')
      console.log('[JournalEntriesRepository] 🔄 Transaction started for postSalesReturn')

      const srLock = await client.query(
        `SELECT id FROM sales_returns WHERE id = $1::uuid FOR UPDATE`,
        [salesReturnId]
      )
      if (!srLock.rows?.length) {
        throw new Error('Sales return not found')
      }

      const costRes = await client.query(
        `SELECT * FROM sp_update_costs_from_sales_return_posting($1::uuid)`,
        [salesReturnId]
      )
      const costRow = costRes.rows?.[0] as { success?: boolean; message?: string } | undefined
      if (costRow && costRow.success === false) {
        throw new Error(costRow.message || 'sp_update_costs_from_sales_return_posting failed')
      }
      console.log('[JournalEntriesRepository] ✅ Cost update:', costRow?.message || 'ok')

      const postedEntryRes = await client.query(
        `UPDATE journal_entries SET status = 'Posted', posted_at = NOW(), voucher_type_id = 27 WHERE id = $1 RETURNING *`,
        [journalEntryId]
      )
      if (!postedEntryRes.rows || !postedEntryRes.rows.length) {
        throw new Error('Failed to post journal entry')
      }
      console.log('[JournalEntriesRepository] ✅ Journal entry marked as Posted:', journalEntryId)

      const returnUpdateRes = await client.query(
        `UPDATE sales_returns SET status = 'Posted' WHERE id = $1 RETURNING *`,
        [salesReturnId]
      )
      if (!returnUpdateRes.rows || !returnUpdateRes.rows.length) {
        throw new Error('Failed to update sales return status')
      }
      console.log('[JournalEntriesRepository] ✅ Sales return marked as Posted:', salesReturnId)

      await client.query('COMMIT')
      console.log('[JournalEntriesRepository] ✅ postSalesReturn committed')

      return postedEntryRes.rows[0]
    } catch (err: any) {
      console.error('[JournalEntriesRepository] ❌ Error in postSalesReturn:', err.message)
      try {
        await client.query('ROLLBACK')
      } catch (rbErr: any) {
        console.error('[JournalEntriesRepository] Rollback failed:', rbErr.message)
      }
      throw err
    } finally {
      client.release()
    }
  }

   /**
   * previewVouchersPurchaseInvoice
   * Purpose: Preview vouchers for purchase invoice by transaction ID.
   * Calls stored procedure to generate GL entries for purchase invoice
   * @param transactionId - Numeric ID of the purchase invoice transaction
   */
  async previewVouchersPurchaseInvoice(transactionId: number): Promise<any> {
    try {
      const result = await this.dbService.query(
        `SELECT * FROM fn_preview_vouchers_purchases($1::integer)`,
        [transactionId]
      )
      
      if (!result.rows || result.rows.length === 0) {
        return { header: null, lines: [] }
      }

      // The SQL function returns JSON as a string in fn_preview_vouchers_purchases column
      const jsonString = result.rows[0].fn_preview_vouchers_purchases
      const jsonData = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString
      
      const vouchersData = jsonData.vouchers || []
      const voucherItemsData = jsonData.voucher_items || []

      // Get first voucher as header
      const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
      const lineRows = voucherItemsData || []

      return {
        header: headerRow ? {
          id: headerRow.id,
          voucher_no: headerRow.voucher_no,
          transaction_date: headerRow.transaction_date,
          description: headerRow.description,
          entry_type: headerRow.entry_type,
          status: headerRow.status,
          invoice_number: headerRow.invoice_number,
          branch_id: headerRow.branch_id,
          organization_id: headerRow.organization_id,
          branch_name: headerRow.branch_name,
          business_unit_id: headerRow.business_unit_id
        } : null,
        lines: lineRows.map((row: any) => ({
          id: row.id,
          account_id: row.account_id,
          memo: row.account_name,
          account_name: row.account_name,
          debit: row.debit,
          credit: row.credit,
          cost_center_id: row.cost_center_id,
          cost_center_name: row.cost_center_name,
          supplier_id: row.supplier_id
        }))
      }
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error calling previewVouchersPurchaseInvoice:', err.message)
      throw err
    }
  }

  /**
   * postPurchaseInvoice
   * Purpose: Post journal entry for purchase invoice (no stock update needed).
   * Updates journal entry status to Posted and purchase invoice status to Posted.
   * @param journalEntryId - UUID of the journal entry to post
   * @param purchaseInvoiceId - Numeric ID of the purchase invoice
   */
  async postPurchaseInvoice(journalEntryId: string, purchaseInvoiceId: number): Promise<JournalEntry> {
    const client = await this.dbService.getClient()

    try {
      await client.query('BEGIN')

      const invoiceRes = await client.query(
        `SELECT
           id,
           invoice_number,
           supplier_id,
           organization_id,
           business_unit_id,
           branch_id,
           status
         FROM purchase_invoice
         WHERE id = $1
         FOR UPDATE`,
        [purchaseInvoiceId],
      )
      if (!invoiceRes.rows?.length) {
        throw new Error('Purchase invoice not found')
      }

      const invoice = invoiceRes.rows[0]
      const journalRes = await client.query(
        `SELECT *
         FROM journal_entries
         WHERE id = $1::uuid
         FOR UPDATE`,
        [journalEntryId],
      )
      if (!journalRes.rows?.length) {
        throw new Error('Journal entry not found')
      }

      const journalEntry = journalRes.rows[0]
      const sameScopeValue = (left: unknown, right: unknown): boolean => {
        if (left == null || right == null) return left == null && right == null
        return String(left).toLowerCase() === String(right).toLowerCase()
      }

      if (
        journalEntry.reference_no !== invoice.invoice_number ||
        !sameScopeValue(journalEntry.org_id, invoice.organization_id) ||
        !sameScopeValue(journalEntry.business_unit_id, invoice.business_unit_id) ||
        !sameScopeValue(journalEntry.branch_id, invoice.branch_id)
      ) {
        throw new Error('Journal entry does not match the purchase invoice scope')
      }

      const existingLedgerRes = await client.query(
        `SELECT id
         FROM supplier_ledger
         WHERE lower(trim(document_type)) = 'purchase'
           AND document_id = $1
         ORDER BY id
         FOR UPDATE`,
        [purchaseInvoiceId],
      )

      if (existingLedgerRes.rows.length > 1) {
        throw new Error('Multiple Purchase supplier ledger entries already exist for this invoice; manual reconciliation is required')
      }

      if (existingLedgerRes.rows.length === 1) {
        if (invoice.status !== 'Posted' || journalEntry.status !== 'Posted') {
          throw new Error('Purchase invoice posting is partially complete; manual reconciliation is required')
        }

        await client.query('COMMIT')
        return journalEntry
      }

      // OPERATION 1: Post the journal entry (mark as Posted)
      let postedEntry = journalEntry
      if (journalEntry.status !== 'Posted') {
        const postedEntryRes = await client.query(
          `UPDATE journal_entries
           SET status = 'Posted', posted_at = NOW(), voucher_type_id = 31
           WHERE id = $1::uuid
           RETURNING *`,
          [journalEntryId],
        )
        if (!postedEntryRes.rows?.length) {
          throw new Error('Failed to post journal entry')
        }
        postedEntry = postedEntryRes.rows[0]
      }
      console.log('[JournalEntriesRepository] ✅ Journal entry marked as Posted:', journalEntryId)

      // OPERATION 2: Update purchase invoice status to Posted
      if (invoice.status !== 'Posted') {
        const invoiceUpdateRes = await client.query(
          `UPDATE purchase_invoice
           SET status = 'Posted'
           WHERE id = $1
           RETURNING *`,
          [purchaseInvoiceId],
        )
        if (!invoiceUpdateRes.rows?.length) {
          throw new Error('Failed to update purchase invoice status')
        }
      }
      console.log('[JournalEntriesRepository] ✅ Purchase invoice marked as Posted:', purchaseInvoiceId)

      // OPERATION 3: Insert supplier ledger entry for the posted invoice
      const supplierLedgerRes = await client.query(
        `INSERT INTO supplier_ledger (
          supplier_id, document_type, document_id, amount, currency,
          posting_date, created_at, paid_amount, hold_amount
        )
        SELECT
          pi.supplier_id, 'Purchase', pi.id, pi.grand_total, pi.currency,
          COALESCE(je.posted_at, NOW()), pi.created_at, 0.00, 0.00
        FROM purchase_invoice pi
        JOIN journal_entries je
          ON je.id = $1::uuid
         AND je.reference_no = pi.invoice_number
         AND je.org_id = pi.organization_id
         AND je.business_unit_id IS NOT DISTINCT FROM pi.business_unit_id
         AND je.branch_id IS NOT DISTINCT FROM pi.branch_id
        WHERE pi.id = $2
          AND pi.status = 'Posted'
          AND NOT EXISTS (
            SELECT 1
            FROM supplier_ledger sl
            WHERE lower(trim(sl.document_type)) = 'purchase'
              AND sl.document_id = pi.id
          )
        RETURNING *`,
        [journalEntryId, purchaseInvoiceId],
      )
      if (!supplierLedgerRes.rows?.length) {
        throw new Error('Failed to insert supplier ledger entry')
      }
      console.log('[JournalEntriesRepository] ✅ Supplier ledger entry created for invoice:', purchaseInvoiceId)

      // OPERATION 4: Call stored procedure to update product costs from invoice
      await client.query(
        `CALL sp_update_cost_from_invoice($1::integer)`,
        [purchaseInvoiceId]
      )
      console.log('[JournalEntriesRepository] ✅ Product costs updated via sp_update_cost_from_invoice:', purchaseInvoiceId)

      await client.query('COMMIT')
      console.log('[JournalEntriesRepository] ✅ Operations completed - All operations succeeded')

      return postedEntry
    } catch (err: any) {
      console.error('[JournalEntriesRepository] ❌ Error in postPurchaseInvoice:', err.message)
      try {
        await client.query('ROLLBACK')
      } catch (rollbackErr: any) {
        console.error('[JournalEntriesRepository] ❌ Rollback failed in postPurchaseInvoice:', rollbackErr.message)
      }
      throw err
    } finally {
      client.release()
    }
  }

  /**
   * previewVouchersPurchaseReturn
   * Purpose: Preview vouchers for purchase return by transaction ID.
   * Calls stored procedure to generate GL entries for purchase return
   * @param transactionId - Numeric ID of the purchase return transaction
   */
  async previewVouchersPurchaseReturn(transactionId: number): Promise<any> {
    try {
      const result = await this.dbService.query(
        `SELECT * FROM fn_preview_vouchers_purchase_returns($1::integer)`,
        [transactionId]
      )
      
      if (!result.rows || result.rows.length === 0) {
        return { header: null, lines: [] }
      }

      // The SQL function returns JSON as a string in fn_preview_vouchers_purchase_returns column
      const jsonString = result.rows[0].fn_preview_vouchers_purchase_returns
      const jsonData = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString
      
      const vouchersData = jsonData.vouchers || []
      const voucherItemsData = jsonData.voucher_items || []

      // Get first voucher as header
      const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
      const lineRows = voucherItemsData || []

      // // Log preview data for debugging: raw JSON, voucher items and parsed lines
      // try {
      //   console.log('[JournalEntriesRepository] previewVouchersPurchaseReturn - raw jsonData:', JSON.stringify(jsonData))
      // } catch (e) {
      //   console.log('[JournalEntriesRepository] previewVouchersPurchaseReturn - raw jsonData (non-serializable)')
      // }
      // console.log('[JournalEntriesRepository] previewVouchersPurchaseReturn - voucherItemsData:', voucherItemsData)
      // console.log('[JournalEntriesRepository] previewVouchersPurchaseReturn - parsed lineRows count:', Array.isArray(lineRows) ? lineRows.length : 0)

      return {
        header: headerRow ? {
          id: headerRow.id,
          voucher_no: headerRow.voucher_no,
          transaction_date: headerRow.transaction_date,
          description: headerRow.description,
          entry_type: headerRow.entry_type,
          status: headerRow.status,
          return_number: headerRow.return_number,
          branch_id: headerRow.branch_id,
          organization_id: headerRow.organization_id,
          branch_name: headerRow.branch_name,
          business_unit_id: headerRow.business_unit_id
        } : null,
        lines: lineRows.map((row: any) => ({
          id: row.id,
          account_id: row.account_id,
          memo: row.account_name,
          account_name: row.account_name,
          debit: row.debit,
          credit: row.credit,
          cost_center_id: row.cost_center_id,
          cost_center_name: row.cost_center_name,
          supplier_id: row.supplier_id
        }))
      }
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error calling previewVouchersPurchaseReturn:', err.message)
      throw err
    }
  }


 /**
   * Preview vouchers Stock Transfer by transaction ID
   */
 async previewVouchersStockTransfer(transactionId: string): Promise<any> {
  try {
    const result = await this.dbService.query(
      `SELECT * FROM preview_vouchers_stock_transfer($1::uuid)`,
      [transactionId]
    )
    
    if (!result.rows || result.rows.length === 0) {
      return { header: null, lines: [] }
    }

    // The SQL function returns JSON as a string in preview_vouchers_stock_transfer column
    const jsonString = result.rows[0].preview_vouchers_stock_transfer
    const jsonData = typeof jsonString === 'string' ? JSON.parse(jsonString) : jsonString
    
    const vouchersData = jsonData.vouchers || []
    const voucherItemsData = jsonData.voucher_items || []

    // Get first voucher as header
    const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
    const lineRows = voucherItemsData || []

    return {
      header: headerRow ? {
        id: headerRow.id,
        voucher_no: headerRow.voucher_no,
        transaction_date: headerRow.transaction_date,
        description: headerRow.description,
        entry_type: headerRow.entry_type,
        status: headerRow.status,
        invoice_no: headerRow.invoice_no,
        branch_id: headerRow.branch_id,
        organization_id: headerRow.organization_id,
        branch_name: headerRow.branch_name,
        business_unit_id: headerRow.business_unit_id

      } : null,
      lines: lineRows.map((row: any) => ({
        id: row.id,
        account_id: row.account_id,
        memo: row.account_name,
        account_name: row.account_name,
        debit: row.debit,
        credit: row.credit,
        
      }))
    }
  } catch (err: any) {
    console.error('[JournalEntriesRepository] Error calling previewVouchers:', err.message)
    throw err
  }
}

async previewVouchersStockTransferReceivable(transactionId: string): Promise<any> {
  try {
    const result = await this.dbService.query(
      `SELECT preview_vouchers_stock_transfer_receivable($1::uuid) as result`,
      [transactionId]
    )
    
    if (!result.rows || result.rows.length === 0) {
      return { header: null, lines: [] }
    }

    // The SQL function returns JSONB directly with vouchers and voucher_items
    const jsonData = result.rows[0].result
    
    if (!jsonData) {
      console.warn('[JournalEntriesRepository] No data returned from preview_vouchers_stock_transfer_receivable')
      return { header: null, lines: [] }
    }

    const vouchersData = jsonData.vouchers || []
    const voucherItemsData = jsonData.voucher_items || []

    // Get first voucher as header
    const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
    const lineRows = voucherItemsData || []

    console.log('[JournalEntriesRepository] ✅ Parsed receivable preview - vouchers:', vouchersData.length, 'lines:', lineRows.length)

    return {
      header: headerRow ? {
        id: headerRow.id,
        voucher_no: headerRow.voucher_no,
        transaction_date: headerRow.transaction_date,
        description: headerRow.description,
        entry_type: headerRow.entry_type,
        status: headerRow.status,
        invoice_no: headerRow.invoice_no,
        branch_id: headerRow.branch_id,
        organization_id: headerRow.organization_id,
        branch_name: headerRow.branch_name,
        business_unit_id: headerRow.business_unit_id

      } : null,
      lines: lineRows.map((row: any) => ({
        id: row.id,
        account_id: row.account_id,
        memo: row.account_name,
        account_name: row.account_name,
        debit: row.debit,
        credit: row.credit,
        cost_center_id: row.cost_center_id || null,
        cost_center_name: row.cost_center_name || null
      }))
    }
  } catch (err: any) {
    console.error('[JournalEntriesRepository] Error calling previewVouchersStockTransferReceivable:', err.message, err)
    throw err
  }
}

  /**
   * postPurchaseReturn
   * Purpose: Post journal entry for purchase return (no stock update needed).
   * Updates journal entry status to Posted and purchase return status to Posted.
   * @param journalEntryId - UUID of the journal entry to post
   * @param purchaseReturnId - Numeric ID of the purchase return
   */
  async postPurchaseReturn(journalEntryId: string, purchaseReturnId: number): Promise<JournalEntry> {
    try {
      // Verify journal entry exists
      const entry = await this.getJournalEntryById(journalEntryId)
      if (!entry) {
        throw new Error('Journal entry not found')
      }

      console.log('[JournalEntriesRepository] 🔄 Transaction started for postPurchaseReturn')

      // OPERATION 1: Post the journal entry (mark as Posted)
      const postedEntryRes = await this.dbService.query(
        `UPDATE journal_entries SET status = 'Posted', posted_at = NOW(), voucher_type_id = 28 WHERE id = $1 RETURNING *`,
        [journalEntryId]
      )
      if (!postedEntryRes.rows || !postedEntryRes.rows.length) {
        throw new Error('Failed to post journal entry')
      }
      console.log('[JournalEntriesRepository] ✅ Journal entry marked as Posted:', journalEntryId)

      // OPERATION 2: Update purchase return status to Posted
      const returnUpdateRes = await this.dbService.query(
        `UPDATE purchase_return SET status = 'Posted' WHERE id = $1 RETURNING *`,
        [purchaseReturnId]
      )
      if (!returnUpdateRes.rows || !returnUpdateRes.rows.length) {
        throw new Error('Failed to update purchase return status')
      }
      console.log('[JournalEntriesRepository] ✅ Purchase return marked as Posted:', purchaseReturnId)

      console.log('[JournalEntriesRepository] ✅ Operations completed - All operations succeeded')

      return postedEntryRes.rows[0]
    } catch (err: any) {
      console.error('[JournalEntriesRepository] ❌ Error in postPurchaseReturn:', err.message)
      throw err
    }
  }

  /**
   * Display names for journal modal — same rules as resolveStrictPartyIdsFromAccount
   * (unique customer gl_account_id; supplier only via account_id, never pooled gl_account).
   */
  async resolveAccountPartyNames(
    accountIds: string[],
    orgId?: string | null,
    businessUnitId?: string | null
  ): Promise<Record<string, { name: string; partyType: 'customer' | 'supplier' }>> {
    const out: Record<string, { name: string; partyType: 'customer' | 'supplier' }> = {}
    const ids = [...new Set(accountIds.map((id) => String(id ?? '').trim()).filter(Boolean))]
    const bu =
      businessUnitId && this.isValidUUID(String(businessUnitId)) ? String(businessUnitId) : null
    const org = orgId && this.isValidUUID(String(orgId)) ? String(orgId) : null

    for (const aid of ids) {
      try {
        const cust = await this.dbService.query(
          `SELECT c.name::text AS party_name
           FROM customers c
           WHERE c.gl_account_id IS NOT NULL
             AND TRIM(c.gl_account_id) = TRIM($1::text)
             AND ($2::uuid IS NULL OR c.business_unit_id IS NULL OR c.business_unit_id = $2::uuid)`,
          [aid, bu]
        )
        if (cust.rows?.length === 1) {
          out[aid] = {
            name: String(cust.rows[0].party_name || ''),
            partyType: 'customer',
          }
          continue
        }

        if (org && bu) {
          const sup = await this.dbService.query(
            `SELECT s.name::text AS party_name
             FROM supplier s
             WHERE s.org_id = $2::uuid
               AND s.business_unit_id = $3::uuid
               AND s.account_id IS NOT NULL
               AND TRIM(s.account_id::text) = TRIM($1::text)`,
            [aid, org, bu]
          )
          if (sup.rows?.length === 1) {
            out[aid] = {
              name: String(sup.rows[0].party_name || ''),
              partyType: 'supplier',
            }
          }
        }
      } catch (e: any) {
        console.warn('[JournalEntriesRepository.resolveAccountPartyNames]', aid, e.message)
      }
    }

    return out
  }

  /**
   * Preview POS checkout vouchers by checkout ID
   */
  async previewVouchersPosSales(checkoutId: string): Promise<any> {
    try {
      const result = await this.dbService.query(
        `SELECT preview_vouchers_pos_sales($1::uuid) AS preview_vouchers_pos_sales`,
        [checkoutId],
      )

      if (!result.rows || result.rows.length === 0) {
        return { header: null, lines: [] }
      }

      const jsonData = result.rows[0].preview_vouchers_pos_sales
      const parsed = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData
      const vouchersData = parsed?.vouchers || []
      const voucherItemsData = parsed?.voucher_items || []
      const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
      const lineRows = voucherItemsData || []

      return {
        header: headerRow
          ? {
              id: headerRow.id,
              voucher_no: headerRow.voucher_no,
              transaction_date: headerRow.transaction_date,
              description: headerRow.description,
              entry_type: headerRow.entry_type,
              status: headerRow.status,
              branch_id: headerRow.branch_id,
              organization_id: headerRow.organization_id,
              branch_name: headerRow.branch_name,
              business_unit_id: headerRow.business_unit_id,
            }
          : null,
        lines: lineRows.map((row: any) => ({
          id: row.id,
          account_id: row.account_id,
          memo: row.account_name,
          account_name: row.account_name,
          debit: row.debit,
          credit: row.credit,
          cost_center_id: row.cost_center_id,
          cost_center_name: row.cost_center_name,
          customer_id: row.customer_id || null,
        })),
      }
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error calling previewVouchersPosSales:', err.message)
      throw err
    }
  }

  /**
   * Post journal entry for a POS checkout sale
   */
  async postPosSales(journalEntryId: string, posCheckoutId: string): Promise<JournalEntry> {
    try {
      const entry = await this.getJournalEntryById(journalEntryId)
      if (!entry) {
        throw new Error('Journal entry not found')
      }

      console.log('[JournalEntriesRepository] Posting POS sale - Journal Entry:', journalEntryId, 'Checkout:', posCheckoutId)

      const postedEntryRes = await this.dbService.query(
        `UPDATE journal_entries
         SET status = 'Posted', posted_at = NOW(), voucher_type_id = 51
         WHERE id = $1
         RETURNING *`,
        [journalEntryId],
      )
      if (!postedEntryRes.rows?.length) {
        throw new Error('Failed to post journal entry')
      }

      const checkoutUpdateRes = await this.dbService.query(
        `UPDATE pos_checkout_header
         SET finalized_at = COALESCE(finalized_at, CURRENT_TIMESTAMP),
             status = CASE WHEN status = 'hold' THEN 'completed' ELSE status END,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1
         RETURNING id`,
        [posCheckoutId],
      )
      if (!checkoutUpdateRes.rows?.length) {
        throw new Error('Failed to update POS checkout header')
      }

      console.log('[JournalEntriesRepository] POS sale posting completed successfully')
      return postedEntryRes.rows[0]
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error in postPosSales:', err.message)
      throw err
    }
  }

  /**
   * Preview POS sales return vouchers by return ID
   */
  async previewVouchersPosSalesReturns(returnId: string): Promise<any> {
    try {
      const result = await this.dbService.query(
        `SELECT public.preview_vouchers_pos_sales_returns($1::uuid) AS preview_vouchers_pos_sales_returns`,
        [returnId],
      )

      if (!result.rows || result.rows.length === 0) {
        return { header: null, lines: [] }
      }

      const jsonData = result.rows[0].preview_vouchers_pos_sales_returns
      const parsed = typeof jsonData === 'string' ? JSON.parse(jsonData) : jsonData
      const vouchersData = parsed?.vouchers || []
      const voucherItemsData = parsed?.voucher_items || []
      const headerRow = vouchersData.length > 0 ? vouchersData[0] : null
      const lineRows = voucherItemsData || []

      return {
        header: headerRow
          ? {
              id: headerRow.id,
              voucher_no: headerRow.voucher_no,
              transaction_date: headerRow.transaction_date,
              description: headerRow.description,
              entry_type: headerRow.entry_type,
              status: headerRow.status,
              branch_id: headerRow.branch_id,
              organization_id: headerRow.organization_id,
              branch_name: headerRow.branch_name,
              business_unit_id: headerRow.business_unit_id,
            }
          : null,
        lines: lineRows.map((row: any) => ({
          id: row.id,
          account_id: row.account_id,
          memo: row.account_name,
          account_name: row.account_name,
          debit: row.debit,
          credit: row.credit,
          cost_center_id: row.cost_center_id,
          cost_center_name: row.cost_center_name,
          customer_id: row.customer_id || null,
        })),
      }
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error calling previewVouchersPosSalesReturns:', err.message)
      throw err
    }
  }

  /**
   * Post journal entry for a POS sales return
   */
  async postPosSalesReturn(journalEntryId: string, posSalesReturnId: string): Promise<JournalEntry> {
    const entry = await this.getJournalEntryById(journalEntryId)
    if (!entry) {
      throw new Error('Journal entry not found')
    }

    const client = await this.dbService.getClient()
    try {
      await client.query('BEGIN')
      console.log('[JournalEntriesRepository] Transaction started for postPosSalesReturn')

      const srLock = await client.query(
        `SELECT id FROM pos_sales_return_header WHERE id = $1::uuid FOR UPDATE`,
        [posSalesReturnId],
      )
      if (!srLock.rows?.length) {
        throw new Error('POS sales return not found')
      }

      const postedEntryRes = await client.query(
        `UPDATE journal_entries
         SET status = 'Posted', posted_at = NOW(), voucher_type_id = 51
         WHERE id = $1
         RETURNING *`,
        [journalEntryId],
      )
      if (!postedEntryRes.rows?.length) {
        throw new Error('Failed to post journal entry')
      }
      console.log('[JournalEntriesRepository] Journal entry marked as Posted:', journalEntryId)

      const returnUpdateRes = await client.query(
        `UPDATE pos_sales_return_header SET status = 'Posted' WHERE id = $1 RETURNING *`,
        [posSalesReturnId],
      )
      if (!returnUpdateRes.rows?.length) {
        throw new Error('Failed to update POS sales return status')
      }
      console.log('[JournalEntriesRepository] POS sales return marked as Posted:', posSalesReturnId)

      await client.query('COMMIT')
      console.log('[JournalEntriesRepository] postPosSalesReturn committed')

      return postedEntryRes.rows[0]
    } catch (err: any) {
      console.error('[JournalEntriesRepository] Error in postPosSalesReturn:', err.message)
      try {
        await client.query('ROLLBACK')
      } catch (rbErr: any) {
        console.error('[JournalEntriesRepository] Rollback failed:', rbErr.message)
      }
      throw err
    } finally {
      client.release()
    }
  }

  // ✅ NEW: Post Stock Transfer - Post journal entry and mark stock transfer as Posted
  async postStockTransfer(journalEntryId: string, stockTransferId: string): Promise<JournalEntry> {
    try {
      // Verify journal entry exists
      const entry = await this.getJournalEntryById(journalEntryId)
      if (!entry) {
        throw new Error('Journal entry not found')
      }

      console.log('[JournalEntriesRepository] 🔄 Posting stock transfer - Journal Entry:', journalEntryId, 'Stock Transfer:', stockTransferId)

      // OPERATION 1: Post the journal entry (mark as Posted)
      const postedEntryRes = await this.dbService.query(
        `UPDATE journal_entries SET status = 'Posted', posted_at = NOW() WHERE id = $1 RETURNING *`,
        [journalEntryId]
      )
      if (!postedEntryRes.rows || !postedEntryRes.rows.length) {
        throw new Error('Failed to post journal entry')
      }
      console.log('[JournalEntriesRepository] ✅ Journal entry marked as Posted:', journalEntryId)

      // OPERATION 2: Update stock transfer status to Posted
      const transferUpdateRes = await this.dbService.query(
        `UPDATE stock_transfers SET status = 'Posted' WHERE id = $1 RETURNING *`,
        [stockTransferId]
      )
      if (!transferUpdateRes.rows || !transferUpdateRes.rows.length) {
        throw new Error('Failed to update stock transfer status')
      }
      console.log('[JournalEntriesRepository] ✅ Stock transfer marked as Posted:', stockTransferId)

      console.log('[JournalEntriesRepository] ✅ Stock transfer posting completed successfully')

      return postedEntryRes.rows[0]
    } catch (err: any) {
      console.error('[JournalEntriesRepository] ❌ Error in postStockTransfer:', err.message)
      throw err
    }
  }

  async previewVouchersInventoryAdjustment(adjustmentId: string, orgId: string): Promise<any> {
    const scopedAdjustment = await this.dbService.query(
      `SELECT 1 FROM public.inventory_adjustments WHERE id = $1::uuid AND org_id = $2::uuid`,
      [adjustmentId, orgId],
    )
    if (!scopedAdjustment.rows.length) throw new Error('Inventory Adjustment not found in this organization')
    const result = await this.dbService.query(
      `SELECT public.preview_vouchers_inventory_adjustment($1::uuid) AS result`,
      [adjustmentId],
    )
    const preview = result.rows?.[0]?.result
    if (!preview) return { header: null, lines: [] }

    const vouchers = preview.vouchers || []
    return {
      header: vouchers[0] || null,
      lines: preview.voucher_items || [],
    }
  }

  async postInventoryAdjustment(adjustmentId: string, userId: string | undefined, orgId: string): Promise<any> {
    const client = await this.dbService.getClient()

    try {
      await client.query('BEGIN')

      const adjustmentResult = await client.query(
        `SELECT
           ia.id, ia.adjustment_no, ia.date::date AS transaction_date, ia.status,
           ia.org_id, ia.business_unit_id, w.branch_id AS branch_id, ia.warehouse_id,
           bu.org_id AS business_unit_org_id,
           w.org_id AS warehouse_org_id,
           w.business_unit_id AS warehouse_business_unit_id,
           w.branch_id AS warehouse_branch_id
         FROM public.inventory_adjustments ia
         LEFT JOIN public.business_units bu ON bu.id = ia.business_unit_id
         LEFT JOIN public.warehouses w ON w.id = ia.warehouse_id
         WHERE ia.id = $1::uuid AND ia.org_id = $2::uuid
         FOR UPDATE OF ia`,
        [adjustmentId, orgId],
      )
      const adjustment = adjustmentResult.rows[0]
      if (!adjustment) throw new Error('Inventory Adjustment not found')
      if (adjustment.status !== 'Completed') {
        throw new Error(`Inventory Adjustment must be Completed before posting; current status is '${adjustment.status}'`)
      }
      if (
        !adjustment.business_unit_id ||
        adjustment.business_unit_org_id !== adjustment.org_id ||
        !adjustment.warehouse_id ||
        adjustment.warehouse_org_id !== adjustment.org_id ||
        (adjustment.warehouse_business_unit_id &&
          adjustment.warehouse_business_unit_id !== adjustment.business_unit_id) 
      ) {
        throw new Error('Inventory Adjustment organization, business unit, branch, or warehouse scope is invalid')
      }

      const previewResult = await client.query(
        `SELECT public.preview_vouchers_inventory_adjustment($1::uuid) AS result`,
        [adjustmentId],
      )
      const preview = previewResult.rows[0]?.result
      const header = preview?.vouchers?.[0]
      const previewLines = preview?.voucher_items || []
      if (!header || previewLines.length === 0) {
        throw new Error('Inventory Adjustment voucher preview returned no journal lines')
      }

      const lines = previewLines.map((line: any) => ({
        account_id: String(line.account_id || '').trim(),
        debit: Number(line.debit || 0),
        credit: Number(line.credit || 0),
        memo: line.account_name || header.description || 'Inventory Adjustment',
      }))
      if (lines.some((line: any) => !line.account_id)) {
        throw new Error('Inventory Adjustment voucher is missing a required account mapping')
      }
      this.validateAccountAssignments(lines)

      if (lines.some((line: any) =>
        !Number.isFinite(line.debit) || !Number.isFinite(line.credit) ||
        line.debit < 0 || line.credit < 0
      )) {
        throw new Error('Inventory Adjustment voucher contains an invalid debit or credit amount')
      }
      const totalDebit = lines.reduce((sum: number, line: any) => sum + line.debit, 0)
      const totalCredit = lines.reduce((sum: number, line: any) => sum + line.credit, 0)
      if (Math.abs(totalDebit - totalCredit) > 0.01) {
        throw new Error(`Inventory Adjustment voucher is not balanced (debit ${totalDebit}, credit ${totalCredit})`)
      }

      const accountIds = lines.map((line: any) => line.account_id)
      const validAccounts = await client.query(
        `SELECT id
         FROM public.chart_of_accounts
         WHERE id = ANY($1::uuid[])
           AND org_id = $2::uuid
           AND (business_unit_id IS NULL OR business_unit_id = $3::uuid)
           AND COALESCE(is_group, FALSE) = FALSE
           AND COALESCE(is_active, TRUE) = TRUE`,
        [accountIds, adjustment.org_id, adjustment.business_unit_id],
      )
      if (validAccounts.rows.length !== new Set(accountIds).size) {
        throw new Error('Inventory Adjustment voucher contains a missing, inactive, or out-of-scope account')
      }

      const fiscalYearResult = await client.query(
        `SELECT id, business_unit_id
         FROM public.fiscal_years
         WHERE org_id = $1::uuid
           AND $2::date BETWEEN start_date AND end_date
           AND (business_unit_id = $3::uuid OR business_unit_id IS NULL)
         ORDER BY CASE WHEN business_unit_id = $3::uuid THEN 0 ELSE 1 END`,
        [adjustment.org_id, adjustment.transaction_date, adjustment.business_unit_id],
      )
      const unitFiscalYears = fiscalYearResult.rows.filter(
        (fiscalYear: any) => fiscalYear.business_unit_id === adjustment.business_unit_id,
      )
      const organizationFiscalYears = fiscalYearResult.rows.filter(
        (fiscalYear: any) => fiscalYear.business_unit_id == null,
      )
      const matchingFiscalYears = unitFiscalYears.length > 0 ? unitFiscalYears : organizationFiscalYears
      if (matchingFiscalYears.length === 0) {
        throw new Error(
          `No fiscal year found for Inventory Adjustment date ${adjustment.transaction_date} in organization ${adjustment.org_id}`,
        )
      }
      if (matchingFiscalYears.length > 1) {
        const scope = unitFiscalYears.length > 0 ? 'business unit' : 'organization'
        throw new Error(
          `Multiple ${scope}-scoped fiscal years match Inventory Adjustment date ${adjustment.transaction_date}`,
        )
      }
      const fiscalYearId = String(matchingFiscalYears[0].id)
      const inventoryAdjustmentVoucherTypeId = 18

      let entry: any
      const existingId = header.id || null
      if (existingId) {
        const existingResult = await client.query(
          `SELECT * FROM public.journal_entries WHERE id = $1::uuid FOR UPDATE`,
          [existingId],
        )
        entry = existingResult.rows[0]
        if (!entry || entry.org_id !== adjustment.org_id ||
            entry.business_unit_id !== adjustment.business_unit_id ||
            entry.branch_id !== header.branch_id ||
            entry.reference_no !== adjustment.adjustment_no ||
            entry.entry_type !== 'Inventory Adjustment') {
          throw new Error('Existing Journal Entry does not belong to this Inventory Adjustment')
        }
        if (entry.status === 'Posted') {
          await client.query(
            `UPDATE public.inventory_adjustments
             SET journal_entry_id = $2::uuid, status = 'Posted',  updated_at = NOW()
             WHERE id = $1::uuid`,
            [adjustmentId, entry.id],
          )
          await client.query('COMMIT')
          return entry
        }
        if (entry.status !== 'Draft') {
          throw new Error(`Existing Journal Entry has unsupported status '${entry.status}'`)
        }
        await client.query(
          `UPDATE public.journal_entries
           SET transaction_date = $2::date, description = $3, branch_id = $4::uuid,
               business_unit_id = $5::uuid, reference_no = $6, entry_type = 'Inventory Adjustment',
               fiscal_year_id = $7::uuid, voucher_type_id = $8::integer, transaction_id = $9::uuid
           WHERE id = $1::uuid`,
          [entry.id, header.transaction_date, header.description, header.branch_id || null,
            header.business_unit_id, adjustment.adjustment_no, fiscalYearId,
            inventoryAdjustmentVoucherTypeId, adjustment.id],
        )
        await client.query(`DELETE FROM public.journal_entry_lines WHERE journal_id = $1::uuid`, [entry.id])
      } else {
        const voucherNo = await this.generateJournalEntryDocumentNumber(
          client,
          adjustment.org_id,
          adjustment.business_unit_id,
          header.branch_id || null,
          fiscalYearId,
        )
        const createdBy = this.isValidUUID(userId) ? userId : null
        const entryResult = await client.query(
          `INSERT INTO public.journal_entries (
             id, voucher_no, transaction_date, description, branch_id, org_id,
             reference_no, entry_type, status, created_by, business_unit_id,
             fiscal_year_id, voucher_type_id, transaction_id
           )
           VALUES (gen_random_uuid(), $1, $2::date, $3, $4::uuid, $5::uuid,
                   $6, 'Inventory Adjustment', 'Draft', $7::uuid, $8::uuid,
                   $9::uuid, $10::integer, $11::uuid)
           RETURNING *`,
          [voucherNo, header.transaction_date, header.description, header.branch_id || null,
            adjustment.org_id, adjustment.adjustment_no, createdBy, adjustment.business_unit_id,
            fiscalYearId, inventoryAdjustmentVoucherTypeId, adjustment.id],
        )
        entry = entryResult.rows[0]
      }

      for (const line of lines) {
        await client.query(
          `INSERT INTO public.journal_entry_lines (journal_id, account_id, debit, credit, memo)
           VALUES ($1::uuid, $2::uuid, $3::numeric, $4::numeric, $5)`,
          [entry.id, line.account_id, line.debit, line.credit, line.memo],
        )
      }

      const postedResult = await client.query(
        `UPDATE public.journal_entries
         SET status = 'Posted', posted_at = NOW()
         WHERE id = $1::uuid
         RETURNING *`,
        [entry.id],
      )
      if (!postedResult.rows.length) throw new Error('Failed to post Inventory Adjustment Journal Entry')

      await client.query(
        `UPDATE public.inventory_adjustments
         SET journal_entry_id = $2::uuid, status = 'Posted', updated_at = NOW()
         WHERE id = $1::uuid AND status = 'Completed'`,
        [adjustmentId, entry.id],
      )

      const linkedResult = await client.query(
        `SELECT journal_entry_id FROM public.inventory_adjustments WHERE id = $1::uuid`,
        [adjustmentId],
      )
      if (linkedResult.rows[0]?.journal_entry_id !== entry.id) {
        throw new Error('Failed to link the Journal Entry to the Inventory Adjustment')
      }

      const linesResult = await client.query(
        `SELECT * FROM public.journal_entry_lines WHERE journal_id = $1::uuid ORDER BY id`,
        [entry.id],
      )
      await client.query('COMMIT')
      return { ...postedResult.rows[0], lines: linesResult.rows }
    } catch (err) {
      try {
        await client.query('ROLLBACK')
      } catch (rollbackErr: any) {
        console.error('[JournalEntriesRepository.postInventoryAdjustment] Rollback failed:', rollbackErr.message)
      }
      throw err
    } finally {
      client.release()
    }
  }
}

