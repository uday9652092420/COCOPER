/**
 * File: src/services/pettyCashApi.ts
 * Purpose: API wrapper for Petty Cash Journal Entries (CRUD operations)
 *
 * Stores header data in journal_entries table and line details in journal_entry_lines table
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * PettyCashLinePayload - represents a line item in petty cash entry
 */
export interface PettyCashLinePayload {
  id?: string
  journalId?: string
  accountId: string
  costCenterId?: string | null
  supplierId?: string | null
  debit: number
  credit: number
  memo?: string | null
  isCleared?: boolean
  clearedDate?: string | null
  cost_center_allocations?: Array<{ hierarchy_node_id: string; amount: number }>
  costCenterAllocations?: Array<{ hierarchyNodeId: string; amount: number }>
}

/**
 * PettyCashEntryPayload - shape for petty cash journal entry
 */
export interface PettyCashEntryPayload {
  id?: string
  orgId?: string
  branchId?: string | null
  businessUnitId: string
  fiscalYearId?: string  // ✅ Fiscal year scoping
  voucherNo?: string | null
  voucherTypeId?: number  // 4 for Petty Cash
  transactionDate?: string
  referenceNo?: string | null
  description?: string | null
  status?: 'Draft' | 'Submitted' | 'Rejected' | 'Approved' | 'Posted'
  entryType?: string
  createdBy?: string | null
  createdByUserId?: string | number | null  // User ID of the logged-in user who created the entry
  lines: PettyCashLinePayload[]
  [key: string]: any
}


/**
 * getPettyCashEntries
 * Purpose: Fetch list of petty cash entries from the server
 * @param businessUnitId - optional business unit filter
 * @param status - optional status filter (Draft, Posted, Cancelled)
 * @param fiscalYearId - optional fiscal year filter for scoped queries
 */
export const getPettyCashEntries = (businessUnitId?: string, status?: string, fiscalYearId?: string) => {
  console.log('[pettyCashApi] Fetching petty cash entries')
  const params = new URLSearchParams()
  if (businessUnitId) params.set('businessUnitId', businessUnitId)
  if (status) params.set('status', status)
  if (fiscalYearId) params.set('fiscalYearId', fiscalYearId)
  const query = params.toString()
  return apiFetch(`${FINANCE_ENDPOINTS.PETTY_CASH.LIST}${query ? `?${query}` : ''}`)
}

/**
 * getPettyCashEntryById
 * Purpose: Fetch a single petty cash entry with all its lines
 * @param id - petty cash entry id
 */
export async function getPettyCashEntryById(
  id: string,
  businessUnitId?: string,
): Promise<PettyCashEntryPayload> {
  console.log('[pettyCashApi] Fetching petty cash journal:', id)
  const result = await apiFetch(FINANCE_ENDPOINTS.JOURNALS.GET(id))
  const journal = unwrapFinanceJournal(result)
  const voucherNo = journal.voucherNumber ?? ''
  if (journal.sourceType !== 'petty-cash' && !voucherNo.toUpperCase().startsWith('PC-')) {
    throw new Error('The selected journal is not a Petty Cash entry.')
  }

  const status = journal.status === 'Reversed' ? 'Posted' : journal.status
  return {
    id: journal.id,
    orgId: journal.organizationId,
    businessUnitId: businessUnitId ?? '',
    branchId: journal.branchId ?? null,
    voucherNo,
    referenceNo: journal.reference ?? '',
    transactionDate: journal.date?.slice(0, 10),
    description: journal.description ?? '',
    status: status as PettyCashEntryPayload['status'],
    lines: journal.lines ?? [],
  }
}

/**
 * savePettyCashEntry
 * Purpose: Create a petty cash journal through the finance journals API.
 */
export async function savePettyCashEntry(payload: PettyCashEntryPayload): Promise<PettyCashEntryPayload> {
  console.log('[pettyCashApi] Creating petty cash entry')
  const resolvedReference = String(payload.referenceNo || payload.reference_no || '').trim()
  const result = await apiFetch(FINANCE_ENDPOINTS.JOURNALS.CREATE, {
    method: 'POST',
    body: JSON.stringify({
      organizationId: payload.orgId,
      date: payload.transactionDate,
      branchId: payload.branchId,
      reference: resolvedReference || null,
      description: payload.description ?? null,
      journalType: 'petty-cash',
      lines: toFinanceJournalLines(payload),
    }),
  })

  return toPettyCashEntry(unwrapFinanceJournal(result), payload)
}

/**
 * updatePettyCashEntry
 * Purpose: Update an existing petty cash entry (must be in Draft status)
 * @param id - entry id
 * @param payload - updated PettyCashEntryPayload
 */
export const updatePettyCashEntry = async (
  id: string,
  payload: PettyCashEntryPayload,
): Promise<PettyCashEntryPayload> => {
  console.log('[pettyCashApi] Updating petty cash entry:', id)
  const resolvedReference = String(payload.referenceNo || payload.reference_no || '').trim()
  const result = await apiFetch(FINANCE_ENDPOINTS.JOURNALS.UPDATE(id), {
    method: 'PUT',
    body: JSON.stringify({
      organizationId: payload.orgId,
      date: payload.transactionDate,
      branchId: payload.branchId,
      reference: resolvedReference || null,
      description: payload.description ?? null,
      journalType: 'petty-cash',
      lines: toFinanceJournalLines(payload),
    }),
  })
  return toPettyCashEntry(unwrapFinanceJournal(result), payload)
}

type FinanceJournalResponse = {
  id: string
  organizationId?: string
  branchId?: string | null
  voucherNumber?: string
  reference?: string | null
  date?: string
  description?: string | null
  status?: string
  sourceType?: string
  lines?: PettyCashLinePayload[]
}

function unwrapFinanceJournal(result: unknown): FinanceJournalResponse {
  const saved =
    result && typeof result === 'object' && 'data' in result
      ? (result as { data?: unknown }).data
      : result
  if (!saved || typeof saved !== 'object' || !('id' in saved) || typeof saved.id !== 'string') {
    throw new Error('The Finance API returned an invalid petty cash journal response.')
  }
  return saved as FinanceJournalResponse
}

function toFinanceJournalLines(payload: PettyCashEntryPayload) {
  return (payload.lines || []).flatMap((line) => {
    const debit = Number(line.debit) || 0
    const credit = Number(line.credit) || 0
    const journalLine = {
      accountId: line.accountId,
      branchId: payload.branchId ?? null,
      costCenter: line.costCenterId ?? null,
      narration: line.memo ?? '',
    }

    if (debit > 0 && credit > 0) {
      return [
        { ...journalLine, debit, credit: 0 },
        { ...journalLine, debit: 0, credit },
      ]
    }

    return [{ ...journalLine, debit, credit }]
  })
}

function toPettyCashEntry(
  journal: FinanceJournalResponse,
  payload: PettyCashEntryPayload,
): PettyCashEntryPayload {
  const voucherNo = journal.voucherNumber ?? payload.voucherNo ?? null
  const status = journal.status === 'Reversed' ? 'Posted' : journal.status ?? payload.status
  return {
    ...payload,
    ...journal,
    id: journal.id,
    businessUnitId: payload.businessUnitId,
    voucherNo,
    referenceNo: journal.reference || payload.referenceNo || voucherNo,
    transactionDate: journal.date?.slice(0, 10) ?? payload.transactionDate,
    branchId: journal.branchId ?? payload.branchId,
    status: status as PettyCashEntryPayload['status'],
    lines: journal.lines ?? payload.lines,
  }
}

/**
 * postPettyCashEntry
 * Purpose: Post a petty cash entry (change status from Submitted to Posted)
 * @param id - entry id
 * @param postedByUserId - user ID of the person posting
 */
export const postPettyCashEntry = (id: string, postedByUserId: string | null) => {
  console.log('[pettyCashApi] Posting petty cash entry:', id)
  return apiFetch(FINANCE_ENDPOINTS.PETTY_CASH.POST(id), {
    method: 'POST',
    body: JSON.stringify({ postedByUserId }),
  })
}

/**
 * deletePettyCashEntry
 * Purpose: Delete a petty cash entry (must be in Draft status)
 * @param id - entry id
 */
export async function deletePettyCashEntry(id: string): Promise<void> {
  try {
    console.log('[deletePettyCashEntry] Deleting entry:', id)
    await apiFetch(FINANCE_ENDPOINTS.PETTY_CASH.DELETE(id), { method: 'DELETE' })
    console.log('[deletePettyCashEntry] ✅ Entry deleted successfully')
  } catch (err) {
    console.error('[deletePettyCashEntry] Exception:', err)
    throw err
  }
}

