/**
 * File: src/services/journalEntriesApi.ts
 * Purpose: Page-scoped API wrapper for Journal Entries (CRUD + post helper).
 *
 * Conventions:
 * - Uses centralized apiFetch() wrapper for API calls.
 * - Includes auth token from localStorage key 'erp_token' when available.
 * - Follows consistent JSON handling with apiFetch.
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

/**
 * JournalEntryLinePayload - single line/row in a journal entry
 */
export interface JournalEntryLinePayload {
  /** account id referenced by the line */
  accountId: string
  /** optional account display name for UI convenience */
  accountName?: string | null
  /** line description / memo */
  description?: string | null
  /** debit amount (nullable) */
  debit?: number | null
  /** credit amount (nullable) */
  credit?: number | null
  /** optional currency code */
  currency?: string | null
  customer_id?: string | null
  supplier_id?: number | null
  [key: string]: any
}

/**
 * JournalEntryPayload - shape persisted to server for a journal entry record.
 */
export interface JournalEntryPayload {
  /** Optional id (server-generated for create) */
  id?: string
  /** Reference or document number */
  reference?: string | null
  /** Business unit / ledger context */
  businessUnitId?: string | null
  /** Posting date in ISO format */
  postingDate?: string | null
  /** Status (Draft / Posted / Cancelled) */
  status?: 'Draft' | 'Posted' | 'Cancelled'
  /** Fiscal year scope */
  fiscalYearId?: string | null
  /** Lines / entries */
  lines?: JournalEntryLinePayload[]
  /** Optional notes */
  notes?: string | null
  /** Creation timestamp (optional for responses) */
  createdAt?: string
  /** Posted timestamp (when status changes to Posted) */
  posted_at?: string | null
  /** User ID who posted the entry */
  posted_by?: string | null
  [key: string]: any
}

export type GetJournalEntriesOptions = {
  orgId?: string
  businessUnitId?: string
  limit?: number
  offset?: number
  signal?: AbortSignal
}

export type JournalEntriesListOptions = {
  businessUnitId?: string
  branchId?: string
  orgId?: string
  limit?: number
  offset?: number
  fiscalYearId?: string
  dateFrom?: string
  dateTo?: string
  excludeClosedRanges?: { dateFrom: string; dateTo: string }[]
  excludeDraftPettyCash?: boolean  // ✅ Exclude Draft/Submitted Petty Cash entries
}

/**
 * getJournalEntries
 * Purpose: Fetch list of journal entries from the server. Returns null on failure.
 * @param businessUnitId - optional business unit filter
 * @param businessUnitIdOrOptions - optional BU filter (string) or full options; query uses snake_case names the API expects.
 */
export const getJournalEntries = async (
  businessUnitIdOrOptions?: string | JournalEntriesListOptions
): Promise<JournalEntryPayload[] | null> => {
  try {
    const options =
      typeof businessUnitIdOrOptions === 'string'
        ? { businessUnitId: businessUnitIdOrOptions }
        : (businessUnitIdOrOptions ?? {})

    const params = new URLSearchParams()
    if (options.businessUnitId) {
      params.set('businessUnitId', options.businessUnitId)
      params.set('business_unit_id', String(options.businessUnitId))
    }
    if (options.branchId) {
      params.set('branch_id', String(options.branchId))
      params.set('branchId', String(options.branchId))
    }
    if (options.orgId) {
      params.set('org_id', String(options.orgId))
    }
    if (options.fiscalYearId) {
      params.set('fiscal_year_id', String(options.fiscalYearId))
    }
    if (typeof options.limit === 'number') {
      params.set('limit', String(options.limit))
    }
    if (typeof options.offset === 'number') {
      params.set('offset', String(options.offset))
    }
    if (options.dateFrom) {
      params.set('date_from', options.dateFrom)
    }
    if (options.dateTo) {
      params.set('date_to', options.dateTo)
    }
    if (options.excludeClosedRanges?.length) {
      params.set('exclude_closed_ranges', JSON.stringify(options.excludeClosedRanges))
    }
    if (options.excludeDraftPettyCash) {
      params.set('exclude_draft_petty_cash', 'true')
    }

    const query = params.toString()
    const url = `${FINANCE_ENDPOINTS.JOURNALS.LIST}${query ? `?${query}` : ''}`
    console.log('[journalEntriesApi] Fetching journal entries from:', url)
    const data = await apiFetch(url)
    
    // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
    const result = Array.isArray(data) ? data : (data?.data || [])
    const entries = Array.isArray(result) ? result : []
    
    // Log the raw API response to debug timezone issues
    if (entries.length > 0) {
      console.log('[getJournalEntries] API Response - First entry transaction_date:', {
        raw: entries[0].transaction_date ?? entries[0].date,
        type: typeof (entries[0].transaction_date ?? entries[0].date),
        includes_T: String(entries[0].transaction_date ?? entries[0].date ?? '').includes('T'),
        full_entry_sample: {
          voucher_no: entries[0].voucher_no ?? entries[0].voucherNumber,
          transaction_date: entries[0].transaction_date ?? entries[0].date,
          status: entries[0].status
        }
      })
    }
    
    return entries.map((entry) => ({
      ...entry,
      voucher_no: entry.voucher_no ?? entry.voucherNumber,
      transaction_date: entry.transaction_date ?? entry.date,
      reference_no: entry.reference_no ?? entry.reference,
      branch_id: entry.branch_id ?? entry.branchId,
    }))
  } catch (err) {
    console.warn('[journalEntriesApi] getJournalEntries error', err)
    return null
  }
}
/**
 * getJournalEntryById
 * Purpose: Fetch a single journal entry by id. Returns null on failure.
 * @param id - journal entry id
 */
export async function getJournalEntryById(id: string): Promise<JournalEntryPayload | null> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNALS.GET(id)
    console.log('[getJournalEntryById] Endpoint:', endpoint)
    console.log('[getJournalEntryById] ID:', id)
    
    const response = await apiFetch(endpoint)
    const data =
      response && typeof response === 'object' && 'data' in response
        ? (response as { data?: unknown }).data
        : response
    if (!data || typeof data !== 'object' || !('id' in data)) {
      throw new Error('The Finance API returned an invalid journal entry response.')
    }

    const journal = data as Record<string, any>
    const lines = Array.isArray(journal.lines)
      ? journal.lines.map((line: Record<string, any>) => ({
          ...line,
          account_id: line.accountId ?? line.account_id,
          account_name: line.accountName ?? line.account_name ?? '',
          account_code: line.accountCode ?? line.account_code ?? '',
          cost_center_id: line.costCenterId ?? line.cost_center_id ?? null,
          memo: line.narration ?? line.memo ?? '',
          debit: Number(line.debit) || 0,
          credit: Number(line.credit) || 0,
        }))
      : []

    console.log('[getJournalEntryById] Success, data:', data)
    return {
      ...journal,
      voucher_no: journal.voucherNumber ?? journal.voucher_no,
      transaction_date: journal.date ?? journal.transaction_date,
      reference_no: journal.reference ?? journal.reference_no,
      branch_id: journal.branchId ?? journal.branch_id,
      org_id: journal.organizationId ?? journal.org_id,
      source_type: journal.sourceType ?? journal.source_type,
      lines,
    }
  } catch (err) {
    console.error('[getJournalEntryById] error', err)
    throw err
  }
}

/**
 * getJournalEntriesByReference
 * Purpose: Fetch journal entries by reference number (e.g., invoice number). Returns empty array on failure.
 * @param reference - reference number (invoice number, purchase order number, etc.)
 */
export async function getJournalEntriesByReference(reference: string): Promise<JournalEntryPayload[]> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.BY_REFERENCE(reference)
    const data = await apiFetch(endpoint)
    return Array.isArray(data) ? data : []
  } catch (err) {
    console.warn('getJournalEntriesByReference error', err)
    return []
  }
}

/**
 * getLatestJournalEntry
 * Purpose: Fetch the latest journal entry with its lines. Returns null on failure.
 */
export async function getLatestJournalEntry(): Promise<JournalEntryPayload | null> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.LATEST
    const data = await apiFetch(endpoint)
    return data
  } catch (err) {
    console.warn('getLatestJournalEntry error', err)
    return null
  }
}

/**
 * saveJournalEntry
 * Purpose: Create a new journal entry on the server. Returns saved payload or throws.
 * @param payload - JournalEntryPayload
 */
export async function saveJournalEntry(payload: JournalEntryPayload): Promise<JournalEntryPayload> {
  const normalizedPayload = {
    ...payload,
    fiscal_year_id: (payload as any).fiscal_year_id ?? (payload as any).fiscalYearId ?? null,
  }
  const branchId = (normalizedPayload as any).branch_id ?? (normalizedPayload as any).branchId ?? null
  const lines = (normalizedPayload.lines || []).map((line: any) => ({
    accountId: line.account_id ?? line.accountId,
    branchId: line.branch_id ?? line.branchId ?? branchId,
    costCenter: line.cost_center_id ?? line.costCenterId ?? null,
    narration: line.memo ?? line.narration ?? line.description ?? '',
    debit: Number(line.debit) || 0,
    credit: Number(line.credit) || 0,
  }))

  console.log('[journalEntriesApi.saveJournalEntry] 🌐 Current hostname:', window?.location?.hostname)
  console.log('[journalEntriesApi.saveJournalEntry] 📤 Sending POST request to:', FINANCE_ENDPOINTS.JOURNALS.CREATE)
  console.log('[journalEntriesApi.saveJournalEntry] Payload:', {
    voucher_no: (normalizedPayload as any).voucher_no,
    org_id: (normalizedPayload as any).org_id,
    business_unit_id: (normalizedPayload as any).business_unit_id,
    reference_no: (normalizedPayload as any).reference_no,
    fiscal_year_id: (normalizedPayload as any).fiscal_year_id,
    linesCount: (normalizedPayload as any).lines?.length ?? 0
  })
  
  try {
    console.log('[journalEntriesApi.saveJournalEntry] 🚀 INITIATING FETCH...')
    const result = await apiFetch(FINANCE_ENDPOINTS.JOURNALS.CREATE, {
      method: 'POST',
      body: JSON.stringify({
        organizationId: (normalizedPayload as any).org_id ?? (normalizedPayload as any).organizationId,
        date: (normalizedPayload as any).transaction_date ?? (normalizedPayload as any).date,
        branchId,
        reference: (normalizedPayload as any).reference_no ?? (normalizedPayload as any).reference ?? null,
        description: (normalizedPayload as any).description ?? '',
        journalType: 'journal-entry',
        ...(normalizedPayload.voucher_no ? { voucherNumber: normalizedPayload.voucher_no } : {}),
        lines,
      }),
    })
    console.log('[journalEntriesApi.saveJournalEntry] 🚀 FETCH COMPLETED')
    console.log('[journalEntriesApi.saveJournalEntry] ✅ Success - Full Response:', result)
    const saved = result && typeof result === 'object' && 'data' in result
      ? (result as { data?: unknown }).data
      : result
    if (!saved || typeof saved !== 'object' || !('id' in saved)) {
      throw new Error('The Finance API returned an invalid journal entry response.')
    }

    const journal = saved as {
      id: string
      voucherNumber?: string
      reference?: string | null
      date?: string
      branchId?: string | null
      status?: JournalEntryPayload['status']
    }
    return {
      ...normalizedPayload,
      id: journal.id,
      voucher_no: journal.voucherNumber ?? (normalizedPayload as any).voucher_no,
      voucherNo: journal.voucherNumber ?? (normalizedPayload as any).voucherNo,
      transaction_date: journal.date ?? (normalizedPayload as any).transaction_date,
      reference_no: journal.reference ?? (normalizedPayload as any).reference_no,
      branch_id: journal.branchId ?? branchId,
      status: journal.status ?? (normalizedPayload as any).status,
    }
  } catch (err) {
    console.error('[journalEntriesApi.saveJournalEntry] ❌ Error:', err)
    throw err
  }
}

/**
 * updateJournalEntry
 * Purpose: Update an existing journal entry on the server. Returns updated payload or throws.
 * @param id - journal entry id
 * @param payload - JournalEntryPayload
 */
export async function updateJournalEntry(id: string, payload: JournalEntryPayload): Promise<JournalEntryPayload> {
  const endpoint = FINANCE_ENDPOINTS.JOURNALS.UPDATE(id)
  const normalizedPayload = {
    ...payload,
    fiscal_year_id: (payload as any).fiscal_year_id ?? (payload as any).fiscalYearId ?? null,
  }
  const branchId =
    (normalizedPayload as any).branch_id ??
    (normalizedPayload as any).branchId ??
    null
  const lines = (normalizedPayload.lines || []).map((line: any) => ({
    accountId: line.account_id ?? line.accountId,
    branchId: line.branch_id ?? line.branchId ?? branchId,
    costCenter: line.cost_center_id ?? line.costCenterId ?? line.costCenter ?? null,
    narration: line.memo ?? line.narration ?? line.description ?? '',
    debit: Number(line.debit) || 0,
    credit: Number(line.credit) || 0,
  }))
  const result = await apiFetch(endpoint, {
    method: 'PUT',
    body: JSON.stringify({
      organizationId: (normalizedPayload as any).org_id ?? (normalizedPayload as any).organizationId,
      date: (normalizedPayload as any).transaction_date ?? (normalizedPayload as any).date,
      branchId,
      reference: (normalizedPayload as any).reference_no ?? (normalizedPayload as any).reference ?? null,
      description: (normalizedPayload as any).description ?? '',
      journalType:
        (normalizedPayload as any).source_type ??
        (normalizedPayload as any).sourceType ??
        (normalizedPayload as any).journalType ??
        'journal-entry',
      lines,
    }),
  })
  // Unwrap response if it's wrapped in { data: {...} }
  const unwrapped = result?.data || result
  if (!unwrapped || typeof unwrapped !== 'object' || !('id' in unwrapped)) {
    throw new Error('The Finance API returned an invalid updated journal entry response.')
  }
  const journal = unwrapped as Record<string, any>
  return {
    ...normalizedPayload,
    ...journal,
    id: journal.id,
    voucher_no: journal.voucherNumber ?? (normalizedPayload as any).voucher_no,
    transaction_date: journal.date ?? (normalizedPayload as any).transaction_date,
    reference_no: journal.reference ?? (normalizedPayload as any).reference_no,
    branch_id: journal.branchId ?? branchId,
    source_type: journal.sourceType ?? (normalizedPayload as any).source_type,
  }
}

/**
 * deleteJournalEntry
 * Purpose: Delete a journal entry on the server.
 * @param id - journal entry id
 */
export async function deleteJournalEntry(id: string): Promise<void> {
  const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.DELETE(id)
  await apiFetch(endpoint, {
    method: 'DELETE',
  })
}

/**
 * postJournalEntry
 * Purpose: Post/confirm a journal entry (change status from Draft -> Posted). Returns updated payload or throws.
 * @param id - journal entry id
 */
export async function postJournalEntry(id: string): Promise<JournalEntryPayload> {
  const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.POST(id)
  const result = await apiFetch(endpoint, {
    method: 'POST',
  })
  return result || ({} as JournalEntryPayload)
}

/**
 * getNextJournalReference
 * Purpose: Convenience helper to get the next available journal reference number from server.
 * Returns null on failure.
 * @param businessUnitId - optional business unit id to scope reference generation
 */
export async function getNextJournalReference(businessUnitId?: string): Promise<string | null> {
  try {
    const q = businessUnitId ? `?businessUnitId=${encodeURIComponent(businessUnitId)}` : ''
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.NEXT_REFERENCE}${q}`
    const data = await apiFetch(endpoint)
    return data
  } catch (err) {
    console.warn('getNextJournalReference error', err)
    return null
  }
}

/**
 * previewVouchers
 * Purpose: Preview vouchers by transaction ID.
 * @param transactionId - UUID of the transaction
 */
export async function previewVouchers(
  transactionId: string
): Promise<any | null> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW}?transactionId=${encodeURIComponent(transactionId)}`
    console.log('[previewVouchers] Endpoint:', endpoint)
    
    const data = await apiFetch(endpoint)
    console.log('[previewVouchers] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchers] error', err)
    return null
  }
}

/**
 * previewVouchersSalesReturns
 * Purpose: Preview vouchers for sales returns by transaction ID.
 * @param transactionId - UUID of the sales return transaction
 */
export async function previewVouchersSalesReturns(
  transactionId: string
): Promise<any | null> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW_SALES_RETURNS}?transactionId=${encodeURIComponent(transactionId)}`
    console.log('[previewVouchersSalesReturns] Endpoint:', endpoint)
    
    const data = await apiFetch(endpoint)
    console.log('[previewVouchersSalesReturns] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchersSalesReturns] error', err)
    return null
  }
}

/**
 * createOrUpdateJournalEntry
 * Purpose: Create or update journal entry based on voucher_no deduplication.
 * If voucher_no already exists, updates the entry; otherwise creates new.
 * @param payload - JournalEntryPayload with voucher_no
 */
export async function createOrUpdateJournalEntry(payload: JournalEntryPayload): Promise<JournalEntryPayload> {
  // if (!payload.reference && !(payload as any).voucher_no) {
  //   throw new Error('voucher_no or reference is required for create or update')
  // }

  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.CREATE_OR_UPDATE

    // Ensure fiscal year id is always sent in snake_case (API expects fiscal_year_id)
    const normalizedPayload = {
      ...payload,
      fiscal_year_id: (payload as any).fiscal_year_id ?? (payload as any).fiscalYearId ?? null,
    }

    console.log('[createOrUpdateJournalEntry] Endpoint:', endpoint)
    console.log('[createOrUpdateJournalEntry] Payload:', normalizedPayload)

    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify(normalizedPayload),
    })

    console.log('[createOrUpdateJournalEntry] ✅ Success:', result)
    return result
  } catch (err) {
    console.error('[createOrUpdateJournalEntry] Error:', err)
    throw err
  }
}

/**
 * postSalesInvoice
 * Purpose: Post journal entry for a sales invoice (no client-side stock logic).
 * @param journal_entry_id - UUID of the journal entry to post
 * @param sales_invoice_id - UUID of the sales invoice
 */
export async function postSalesInvoice(
  journal_entry_id: string,
  sales_invoice_id: string
): Promise<JournalEntryPayload> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.SALES_POSTING
    console.log('[postSalesInvoice] Endpoint:', endpoint)
    console.log('[postSalesInvoice] Journal Entry ID:', journal_entry_id)
    console.log('[postSalesInvoice] Sales Invoice ID:', sales_invoice_id)

    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        journal_entry_id,
        sales_invoice_id
      })
    })

    console.log('[postSalesInvoice] ✅ Success:', result)
    return result
  } catch (err) {
    console.error('[postSalesInvoice] Error:', err)
    throw err
  }
}

/**
 * postSalesReturn
 * Purpose: Post journal entry for a sales return (no client-side stock logic).
 * @param journal_entry_id - UUID of the journal entry to post
 * @param sales_return_id - UUID of the sales return
 */
export async function postSalesReturn(
  journal_entry_id: string,
  sales_return_id: string
): Promise<JournalEntryPayload> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.SALES_RETURNS_POSTING
    console.log('[postSalesReturn] Endpoint:', endpoint)
    console.log('[postSalesReturn] Journal Entry ID:', journal_entry_id)
    console.log('[postSalesReturn] Sales Return ID:', sales_return_id)

    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        journal_entry_id,
        sales_return_id
      })
    })

    console.log('[postSalesReturn] ✅ Success:', result)
    return result
  } catch (err) {
    console.error('[postSalesReturn] Error:', err)
    throw err
  }
}

/**
 * createOpeningBalance
 * Purpose: Create opening balance journal entry using stored procedure.
 * @param payload - Opening balance payload with business unit, transaction date, and lines
 */
export async function createOpeningBalance(payload: {
  orgId: string
  businessUnitId: string
  businessUnitName: string
  transactionDate: string
  lines: Array<{ 
    accountId: string
    debit: number
    credit: number
    narration?: string
    costCenterId?: string | null
    cost_center_allocations?: Array<{ hierarchy_node_id: string; amount: number }>
    costCenterAllocations?: Array<{ hierarchyNodeId: string; amount: number }>
  }>
  createdBy?: string
  branchId?: string | null
  remarks?: string
   voucherNo?: string
  voucher_no?: string
  voucher_number?: string
}): Promise<any> {
  try {
    const lines = payload.lines.flatMap((line) => {
      const debit = Number(line.debit) || 0
      const credit = Number(line.credit) || 0
      const journalLine = {
        accountId: line.accountId,
        branchId: payload.branchId ?? null,
        costCenter: line.costCenterId ?? null,
        narration: line.narration ?? '',
      }

      if (debit > 0 && credit > 0) {
        return [
          { ...journalLine, debit, credit: 0 },
          { ...journalLine, debit: 0, credit },
        ]
      }

      return [{ ...journalLine, debit, credit }]
    })
    console.log('[journalEntriesApi] createOpeningBalance - Sending payload:', {
      orgId: payload.orgId,
      businessUnitId: payload.businessUnitId,
      branchId: payload.branchId,
      linesCount: lines.length,
      firstLine: lines[0],
    })
    return await apiFetch(FINANCE_ENDPOINTS.JOURNALS.CREATE, {
      method: 'POST',
      body: JSON.stringify({
        organizationId: payload.orgId,
        date: payload.transactionDate,
        branchId: payload.branchId,
        reference: payload.voucherNo ?? payload.voucher_no ?? payload.voucher_number ?? null,
        description: payload.remarks ?? '',
        journalType: 'opening-balance',
        lines,
      }),
    })
  } catch (err) {
    console.error('createOpeningBalance error', err)
    throw err
  }
}

/**
 * listOpeningBalances - Get all saved opening balances
 */
export async function listOpeningBalances(
  businessUnitId?: string,
  limit: number = 50,
  offset: number = 0,
  fiscalRange?: { dateFrom: string; dateTo: string } | null,
  excludeClosedRanges?: { dateFrom: string; dateTo: string }[] | null,
  fiscalYearId?: string | null,
): Promise<any[]> {
  try {
    const params = new URLSearchParams()
    if (businessUnitId) params.append('businessUnitId', businessUnitId)
    params.append('limit', limit.toString())
    params.append('offset', offset.toString())
    if (fiscalRange?.dateFrom) {
      params.append('dateFrom', fiscalRange.dateFrom)
      params.append('date_from', fiscalRange.dateFrom)
    }
    if (fiscalRange?.dateTo) {
      params.append('dateTo', fiscalRange.dateTo)
      params.append('date_to', fiscalRange.dateTo)
    }
    if (fiscalYearId) {
      params.append('fiscalYearId', fiscalYearId)
      params.append('fiscal_year_id', fiscalYearId)
    }
    if (excludeClosedRanges?.length) {
      params.append('exclude_closed_ranges', JSON.stringify(excludeClosedRanges))
    }
    
    params.set('sourceType', 'opening-balance')
    const endpoint = `${FINANCE_ENDPOINTS.JOURNALS.LIST}?${params.toString()}`
    const result = await apiFetch(endpoint)
    const records = Array.isArray(result) ? result : result?.data
    if (!Array.isArray(records)) {
      throw new Error('The Finance API returned an invalid opening balance list.')
    }

    return records.map((record: any) => {
      const totalDebit = Number(record.debit) || 0
      const totalCredit = Number(record.credit) || 0
      const recordBusinessUnitId =
        record.business_unit_id || record.businessUnitId || businessUnitId || ''
      return {
        ...record,
        business_unit_id: String(recordBusinessUnitId),
        branch_id: record.branch_id ?? record.branchId ?? null,
        voucher_number: record.voucher_number ?? record.voucherNumber ?? '',
        voucher_date: record.voucher_date ?? record.date ?? '',
        total_debit: totalDebit,
        total_credit: totalCredit,
        is_posted: record.is_posted ?? record.status === 'Posted',
        is_balanced: record.is_balanced ?? totalDebit === totalCredit,
        remarks: record.remarks ?? record.description ?? '',
        transaction_type: record.transaction_type ?? 'Opening Balance',
      }
    })
  } catch (err) {
    console.error('listOpeningBalances error', err)
    throw err
  }
}

/**
 * getOpeningBalanceById - Get a specific opening balance with its lines
 */
export async function getOpeningBalanceById(id: string, businessUnitId?: string): Promise<any> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNALS.GET(id)
    console.log('[journalEntriesApi] getOpeningBalanceById - Fetching from:', endpoint)
    const result = await apiFetch(endpoint)
    const journal =
      result && typeof result === 'object' && 'data' in result
        ? (result as { data?: unknown }).data
        : result
    if (!journal || typeof journal !== 'object' || !('id' in journal)) {
      throw new Error('The Finance API returned an invalid opening balance journal.')
    }

    const entry = journal as {
      id: string
      organizationId?: string
      branchId?: string | null
      voucherNumber?: string
      reference?: string | null
      date?: string
      description?: string | null
      status?: string
      sourceType?: string
      lines?: Array<{
        id?: string
        accountId?: string
        accountCode?: string
        accountName?: string
        costCenterId?: string | null
        narration?: string | null
        debit?: string | number
        credit?: string | number
      }>
    }
    const voucherNumber = entry.voucherNumber ?? ''
    if (entry.sourceType !== 'opening-balance' && !voucherNumber.toUpperCase().startsWith('OB-')) {
      throw new Error('The selected journal is not an Opening Balance entry.')
    }

    return {
      ...entry,
      business_unit_id: businessUnitId ?? '',
      businessUnitId: businessUnitId ?? '',
      branch_id: entry.branchId ?? null,
      voucher_number: voucherNumber,
      voucher_date: entry.date?.slice(0, 10) ?? '',
      remarks: entry.description ?? '',
      is_posted: entry.status === 'Posted',
      lines: (entry.lines ?? []).map((line) => ({
        ...line,
        account_id: line.accountId ?? '',
        account_code: line.accountCode ?? '',
        account_name: line.accountName ?? '',
        cost_center_id: line.costCenterId ?? '',
        debit: Number(line.debit) || 0,
        credit: Number(line.credit) || 0,
      })),
    }
  } catch (err) {
    console.error('getOpeningBalanceById error', err)
    throw err
  }
}

/**
 * updateOpeningBalance - Update an existing opening balance with new lines
 */
export async function updateOpeningBalance(id: string, payload: {
  lines: Array<{
    accountId: string
    debit: number
    credit: number
    narration?: string
    costCenterId?: string | null
    cost_center_allocations?: Array<{ hierarchy_node_id: string; amount: number }>
    costCenterAllocations?: Array<{ hierarchyNodeId: string; amount: number }>
  }>
  remarks?: string
  updatedBy?: string
  organizationId?: string
  transactionDate: string
  branchId?: string | null
  reference?: string | null
}): Promise<any> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNALS.UPDATE(id)
    console.log('[journalEntriesApi] updateOpeningBalance - Sending to:', endpoint, 'with', payload.lines.length, 'lines')
    const lines = payload.lines.flatMap((line) => {
      const debit = Number(line.debit) || 0
      const credit = Number(line.credit) || 0
      const journalLine = {
        accountId: line.accountId,
        branchId: payload.branchId ?? null,
        costCenter: line.costCenterId ?? null,
        narration: line.narration ?? '',
      }
      if (debit > 0 && credit > 0) {
        return [
          { ...journalLine, debit, credit: 0 },
          { ...journalLine, debit: 0, credit },
        ]
      }
      return [{ ...journalLine, debit, credit }]
    })
    const result = await apiFetch(endpoint, {
      method: 'PUT',
      body: JSON.stringify({
        organizationId: payload.organizationId,
        date: payload.transactionDate,
        branchId: payload.branchId,
        reference: payload.reference ?? null,
        description: payload.remarks ?? '',
        journalType: 'opening-balance',
        lines,
      }),
    })
    const journal =
      result && typeof result === 'object' && 'data' in result
        ? (result as { data?: unknown }).data
        : result
    return { success: true, data: journal }
  } catch (err) {
    console.error('updateOpeningBalance error', err)
    throw err
  }
}

/**
 * postOpeningBalance
 * Purpose: Post opening balance entry to journal_entries table with GL entries
 * @param id - Opening balance ID
 * @param payload - Journal entry details to post
 */
export async function postOpeningBalance(id: string, payload: {
  org_id: string
  branch_id?: string | null
  fiscal_year_id?: string | null
  voucher_no: string
  transaction_date: string
  entry_type: string
  reference_no: string
  description: string
  status: string
  created_by?: string | null
  posted_at: string
}): Promise<any> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNALS.POST(id)
    console.log('[journalEntriesApi] postOpeningBalance - Sending to:', endpoint, 'with payload:', payload)
    const result = await apiFetch(endpoint, {
      method: 'POST',
    })
    return result
  } catch (err) {
    console.error('postOpeningBalance error', err)
    throw err
  }
}

/**
 * previewVouchersPurchaseInvoice
 * Purpose: Preview vouchers for purchase invoices by transaction ID.
 * @param transactionId - Numeric ID of the purchase invoice transaction
 */
export async function previewVouchersPurchaseInvoice(
  transactionId: number
): Promise<any | null> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW_PURCHASE_INVOICE}?transactionId=${transactionId}`
    console.log('[previewVouchersPurchaseInvoice] Endpoint:', endpoint)
    
    const data = await apiFetch(endpoint)
    console.log('[previewVouchersPurchaseInvoice] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchersPurchaseInvoice] error', err)
    return null
  }
}

/**
 * postPurchaseInvoice
 * Purpose: Post journal entry for purchase invoice (no stock update needed).
 * @param journal_entry_id - UUID of the journal entry to post
 * @param purchase_invoice_id - Numeric ID of the purchase invoice
 */
export async function postPurchaseInvoice(
  journal_entry_id: string,
  purchase_invoice_id: number
): Promise<JournalEntryPayload> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PURCHASE_POSTING
    console.log('[postPurchaseInvoice] Endpoint:', endpoint)
    console.log('[postPurchaseInvoice] Journal Entry ID:', journal_entry_id)
    console.log('[postPurchaseInvoice] Purchase Invoice ID:', purchase_invoice_id)

    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        journal_entry_id,
        purchase_invoice_id
      })
    })

    console.log('[postPurchaseInvoice] ✅ Success:', result)
    return result
  } catch (err) {
    console.error('[postPurchaseInvoice] Error:', err)
    throw err
  }
}

/**
 * previewVouchersPurchaseReturn
 */
export async function previewVouchersPurchaseReturn(
  transactionId: number
): Promise<any> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW_PURCHASE_RETURN}?transaction_id=${transactionId}`
    console.log('[previewVouchersPurchaseReturn] Endpoint:', endpoint)

    const data = await apiFetch(endpoint)

    console.log('[previewVouchersPurchaseReturn] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchersPurchaseReturn] error', err)
    throw err
  }
}



/**
 * postPurchaseReturn
 */
export async function postPurchaseReturn(
  journal_entry_id: string,
  purchase_return_id: number
): Promise<JournalEntryPayload> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PURCHASE_RETURN_POSTING
    console.log('[postPurchaseReturn] Endpoint:', endpoint)
    console.log('[postPurchaseReturn] Journal Entry ID:', journal_entry_id)
    console.log('[postPurchaseReturn] Purchase Return ID:', purchase_return_id)

    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        journal_entry_id,
        purchase_return_id
      })
    })

    console.log('[postPurchaseReturn] ✅ Success:', result)
    return result
  } catch (err) {
    console.error('[postPurchaseReturn] Error:', err)
    throw err
  }
}

/**
 * previewVouchersStockTransfer
 * Purpose: Get voucher preview for stock transfer (generate GL entries)
 * @param transactionId - UUID of the stock transfer
 */
export async function previewVouchersStockTransfer(
  transactionId: string
): Promise<any> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW_STOCK_TRANSFER}?transactionId=${encodeURIComponent(transactionId)}`
    console.log('[previewVouchersStockTransfer] Endpoint:', endpoint)
 
    const data = await apiFetch(endpoint)
 
    console.log('[previewVouchersStockTransfer] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchersStockTransfer] error', err)
    throw err
  }
}

/**
 * previewVouchersStockTransferReceivable
 * Purpose: Get voucher preview for stock transfer IN mode (receivable) - uses different stored procedure
 * @param transactionId - UUID of the stock transfer
 */
export async function previewVouchersStockTransferReceivable(
  transactionId: string
): Promise<any> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW_STOCK_TRANSFER_RECEIVABLE}?transactionId=${encodeURIComponent(transactionId)}`
    console.log('[previewVouchersStockTransferReceivable] Endpoint:', endpoint)
 
    const data = await apiFetch(endpoint)
 
    console.log('[previewVouchersStockTransferReceivable] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchersStockTransferReceivable] error', err)
    throw err
  }
}

/**
 * postStockTransferVoucher
 * Purpose: Post journal entry for stock transfer and mark transfer as Posted
 * @param journal_entry_id - UUID of the journal entry to post
 * @param stock_transfer_id - UUID of the stock transfer
 */
export async function postStockTransferVoucher(
  journal_entry_id: string,
  stock_transfer_id: string
): Promise<JournalEntryPayload> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.STOCK_TRANSFER_POSTING
    console.log('[postStockTransferVoucher] Endpoint:', endpoint)
    console.log('[postStockTransferVoucher] Journal Entry ID:', journal_entry_id)
    console.log('[postStockTransferVoucher] Stock Transfer ID:', stock_transfer_id)
 
    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        journal_entry_id,
        stock_transfer_id
      })
    })
 
    console.log('[postStockTransferVoucher] ✅ Success:', result)
    return result
  } catch (err) {
    console.error('[postStockTransferVoucher] Error:', err)
    throw err
  }
}

/**
 * previewVouchersPosSales
 * Purpose: Preview accounting vouchers for a POS checkout sale.
 */
export async function previewVouchersPosSales(checkoutId: string): Promise<any | null> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW_POS_SALES}?transactionId=${encodeURIComponent(checkoutId)}`
    console.log('[previewVouchersPosSales] Endpoint:', endpoint)

    const data = await apiFetch(endpoint)
    console.log('[previewVouchersPosSales] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchersPosSales] error', err)
    return null
  }
}

/**
 * postPosSales
 * Purpose: Post journal entry for a POS checkout sale.
 */
export async function postPosSales(
  journal_entry_id: string,
  pos_checkout_id: string
): Promise<JournalEntryPayload> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.POS_POSTING
    console.log('[postPosSales] Endpoint:', endpoint)
    console.log('[postPosSales] Journal Entry ID:', journal_entry_id)
    console.log('[postPosSales] POS Checkout ID:', pos_checkout_id)

    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        journal_entry_id,
        pos_checkout_id,
      }),
    })

    console.log('[postPosSales] Success:', result)
    return result
  } catch (err) {
    console.error('[postPosSales] Error:', err)
    throw err
  }
}

/**
 * previewVouchersPosSalesReturns
 * Purpose: Preview accounting vouchers for a POS sales return.
 */
export async function previewVouchersPosSalesReturns(returnId: string): Promise<any | null> {
  try {
    const endpoint = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.PREVIEW_POS_SALES_RETURNS}?transactionId=${encodeURIComponent(returnId)}`
    console.log('[previewVouchersPosSalesReturns] Endpoint:', endpoint)

    const data = await apiFetch(endpoint)
    console.log('[previewVouchersPosSalesReturns] Success, data:', data)
    return data
  } catch (err) {
    console.error('[previewVouchersPosSalesReturns] error', err)
    return null
  }
}

/**
 * postPosSalesReturn
 * Purpose: Post journal entry for a POS sales return.
 */
export async function postPosSalesReturn(
  journal_entry_id: string,
  pos_sales_return_id: string
): Promise<JournalEntryPayload> {
  try {
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.POS_SALES_RETURN_POSTING
    console.log('[postPosSalesReturn] Endpoint:', endpoint)
    console.log('[postPosSalesReturn] Journal Entry ID:', journal_entry_id)
    console.log('[postPosSalesReturn] POS Sales Return ID:', pos_sales_return_id)

    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        journal_entry_id,
        pos_sales_return_id,
      }),
    })

    console.log('[postPosSalesReturn] Success:', result)
    return result
  } catch (err) {
    console.error('[postPosSalesReturn] Error:', err)
    throw err
  }
}

/** Resolved party row from POST resolve-account-parties */
export type JournalAccountPartyInfo = { name: string; partyType: 'customer' | 'supplier' }

/**
 * Resolve customer/supplier names for GL account ids (customers.gl_account_id, supplier.gl_account / account_id).
 */
export async function resolveJournalAccountParties(
  accountIds: string[],
  orgId: string | undefined,
  businessUnitId: string | undefined
): Promise<Record<string, JournalAccountPartyInfo>> {
  if (!accountIds.length) return {}
  try {
    const raw = await apiFetch(FINANCE_ENDPOINTS.JOURNAL_ENTRIES.RESOLVE_ACCOUNT_PARTIES, {
      method: 'POST',
      body: JSON.stringify({
        accountIds,
        org_id: orgId,
        business_unit_id: businessUnitId,
      }),
    })
    const unwrapped = (raw as any)?.data ?? raw
    return (unwrapped || {}) as Record<string, JournalAccountPartyInfo>
  } catch (err) {
    console.error('[resolveJournalAccountParties]', err)
    return {}
  }
  
}
