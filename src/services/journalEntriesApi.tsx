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
    const url = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.LIST}${query ? `?${query}` : ''}`
    console.log('[journalEntriesApi] Fetching journal entries from:', url)
    const data = await apiFetch(url)
    
    // apiFetch returns parsed data directly, handle both wrapped and unwrapped responses
    const result = Array.isArray(data) ? data : (data?.data || [])
    
    // Log the raw API response to debug timezone issues
    if (Array.isArray(result) && result.length > 0) {
      console.log('[getJournalEntries] API Response - First entry transaction_date:', {
        raw: result[0].transaction_date,
        type: typeof result[0].transaction_date,
        includes_T: (result[0].transaction_date || '').includes('T'),
        full_entry_sample: {
          voucher_no: result[0].voucher_no,
          transaction_date: result[0].transaction_date,
          status: result[0].status
        }
      })
    }
    
    return result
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
    const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.GET(id)
    console.log('[getJournalEntryById] Endpoint:', endpoint)
    console.log('[getJournalEntryById] ID:', id)
    
    const data = await apiFetch(endpoint)
    console.log('[getJournalEntryById] Success, data:', data)
    
    // Unwrap response if it's wrapped in { data: {...} }
    const result = data?.data || data
    return result
  } catch (err) {
    console.error('[getJournalEntryById] error', err)
    return null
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
  const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.CREATE
  const normalizedPayload = {
    ...payload,
    fiscal_year_id: (payload as any).fiscal_year_id ?? (payload as any).fiscalYearId ?? null,
  }

  console.log('[journalEntriesApi.saveJournalEntry] 🌐 Current hostname:', window?.location?.hostname)
  console.log('[journalEntriesApi.saveJournalEntry] 📤 Sending POST request to:', endpoint)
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
    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify(normalizedPayload),
    })
    console.log('[journalEntriesApi.saveJournalEntry] 🚀 FETCH COMPLETED')
    console.log('[journalEntriesApi.saveJournalEntry] ✅ Success - Voucher:', (result as any).voucher_no)
    console.log('[journalEntriesApi.saveJournalEntry] ✅ Success - Full Response:', result)
    // Unwrap response if it's wrapped in { data: {...} }
    const unwrapped = result?.data || result
    return unwrapped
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
  const endpoint = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.UPDATE(id)
  const normalizedPayload = {
    ...payload,
    fiscal_year_id: (payload as any).fiscal_year_id ?? (payload as any).fiscalYearId ?? null,
  }
  const result = await apiFetch(endpoint, {
    method: 'PUT',
    body: JSON.stringify(normalizedPayload),
  })
  // Unwrap response if it's wrapped in { data: {...} }
  const unwrapped = result?.data || result
  return unwrapped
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
    // Voucher number is now auto-generated on the backend via reserveVoucherNumber()
    const endpoint = `${FINANCE_ENDPOINTS.OPENING_BALANCE.CREATE}`
    console.log('[journalEntriesApi] createOpeningBalance - Sending payload:', {
      orgId: payload.orgId,
      businessUnitId: payload.businessUnitId,
      branchId: payload.branchId,
      linesCount: payload.lines.length,
      firstLine: payload.lines[0]
    })
    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    return result || payload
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
    
    const endpoint = `${FINANCE_ENDPOINTS.OPENING_BALANCE.LIST}?${params.toString()}`
    const result = await apiFetch(endpoint)
    
    return result?.data || []
  } catch (err) {
    console.error('listOpeningBalances error', err)
    throw err
  }
}

/**
 * getOpeningBalanceById - Get a specific opening balance with its lines
 */
export async function getOpeningBalanceById(id: string): Promise<any> {
  try {
    const endpoint = FINANCE_ENDPOINTS.OPENING_BALANCE.GET(id)
    console.log('[journalEntriesApi] getOpeningBalanceById - Fetching from:', endpoint)
    const result = await apiFetch(endpoint)
    
    return result?.data || result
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
}): Promise<any> {
  try {
    const endpoint = FINANCE_ENDPOINTS.OPENING_BALANCE.UPDATE(id)
    console.log('[journalEntriesApi] updateOpeningBalance - Sending to:', endpoint, 'with', payload.lines.length, 'lines')
    const result = await apiFetch(endpoint, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
    
    return result || payload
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
    const endpoint = FINANCE_ENDPOINTS.OPENING_BALANCE.POST(id)
    console.log('[journalEntriesApi] postOpeningBalance - Sending to:', endpoint, 'with payload:', payload)
    const result = await apiFetch(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    
    return result || { success: true, ...payload }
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
