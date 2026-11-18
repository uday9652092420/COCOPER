/**
 * File: src/services/financeApi.ts
 * Purpose: API wrapper for Finance operations (Supplier Ledger, Bank Accounts, etc.)
 * 
 * This service handles all calls to the NestJS Finance module, properly resolving
 * the API base URL without hardcoding localhost values.
 */

import { apiFetch } from './api'
import { FINANCE_ENDPOINTS } from '@/constants/apiEndpoints'

export interface SupplierLedgerInvoice {
  id: string
  supplier_id: number
  supplier_name: string
  document_id: number
  invoice_no: string
  invoice_date: string
  invoice_amount: number
  balance_amount: number
  currency: string
  invoice_status: string
  posting_date: string
}

export interface BankAccount {
  id: string
  name: string
  accountNumber?: string
  bankName?: string
  currencyId?: string
  currencyCode?: string
  ledgerAccountId?: string | null
  ledgerAccountCode?: string | null
  ledgerAccountName?: string | null
  isActive?: boolean
  account_number?: string
  bank_name?: string
  type?: string
  currency?: string
  balance?: number
  status?: string
}


/**
 * getSupplierLedger
 * Purpose: Fetch unpaid invoices from supplier ledger table with optional filters
 * @param orgId - Organization ID (required)
 * @param supplierId - Optional supplier ID to filter results
 * @param businessUnitId - Optional business unit ID to filter results
 * @param branchId - Optional branch ID to filter results
 * @param paymentDate - Optional payment date for due date validation (format: YYYY-MM-DD)
 */
export const getSupplierLedger = (
  orgId: string,
  supplierId?: string,
  businessUnitId?: string,
  branchId?: string,
  paymentDate?: string
) => {
  console.log('[financeApi] Fetching supplier ledger for orgId:', orgId, {
    supplierId,
    businessUnitId,
    branchId,
    paymentDate
  })
  let url = `${FINANCE_ENDPOINTS.SUPPLIER_LEDGER.LIST}?org_id=${encodeURIComponent(orgId)}`
  if (supplierId) url += `&supplier_id=${encodeURIComponent(supplierId)}`
  if (businessUnitId) url += `&business_unit_id=${encodeURIComponent(businessUnitId)}`
  if (branchId) url += `&branch_id=${encodeURIComponent(branchId)}`
  if (paymentDate) url += `&payment_date=${encodeURIComponent(paymentDate)}`
  
  console.log('[financeApi] Complete URL:', url)
  
  return apiFetch(url).then((result) => {
    // Handle both array and {data: []} response formats
    return Array.isArray(result) ? result : (result?.data || [])
  })
}

/**
 * getSupplierLedgerByIds
 * Purpose: Fetch specific supplier ledger entries by their IDs (for fully paid invoices)
 * @param orgId - Organization ID (required)
 * @param ledgerIds - Comma-separated ledger IDs or array of IDs
 * @param businessUnitId - Optional business unit ID
 * @param branchId - Optional branch ID
 */
export const getSupplierLedgerByIds = (
  orgId: string,
  ledgerIds: string | number[],
  businessUnitId?: string,
  branchId?: string
) => {
  const idsStr = Array.isArray(ledgerIds) ? ledgerIds.join(',') : ledgerIds
  console.log('[financeApi] Fetching supplier ledger entries by IDs:', idsStr)
  let url = `${FINANCE_ENDPOINTS.SUPPLIER_LEDGER.LIST}/by-ids?org_id=${encodeURIComponent(orgId)}&ids=${encodeURIComponent(idsStr)}`
  
  if (businessUnitId) url += `&business_unit_id=${encodeURIComponent(businessUnitId)}`
  if (branchId) url += `&branch_id=${encodeURIComponent(branchId)}`
  
  console.log('[financeApi] Complete URL for by-ids:', url)
  
  return apiFetch(url).then((result) => {
    // Handle both array and {data: []} response formats
    return Array.isArray(result) ? result : (result?.data || [])
  })
}

/**
 * getBankAccounts
 * Purpose: Fetch bank accounts for a specific organization
 * @param orgId - Organization ID
 */
export const getBankAccounts = (orgId: string) => {
  console.log('[financeApi] Fetching bank accounts for orgId:', orgId)
  const url = `${FINANCE_ENDPOINTS.BANK_ACCOUNTS.LIST}?org_id=${encodeURIComponent(orgId)}`
  return apiFetch(url).then((result) => {
    // Handle both array and {data: []} response formats
    return Array.isArray(result) ? result : (result?.data || [])
  })
}

/**
 * getSupplierJournalEntries
 * Purpose: Fetch journal entries for a supplier based on supplier_id
 * Queries journal_entries and journal_entry_lines tables
 * @param orgId - Organization ID (required)
 * @param supplierId - Supplier ID to filter journal entries
 * @param businessUnitId - Optional business unit filter
 * @param dateFrom - Optional date range start (YYYY-MM-DD)
 * @param dateTo - Optional date range end (YYYY-MM-DD)
 */
export interface SupplierJournalEntry {
  id: string
  voucher_no?: string
  journal_entry_id?: string
  date: string
  posting_date?: string
  posted_at?: string | null
  description: string
  debit: number
  credit: number
  balance: number
  account_code?: string
  account_name?: string
  reference?: string
  supplier_id?: string
  supplier_name?: string
  business_unit_id?: string
}

export const getSupplierJournalEntries = async (
  orgId: string,
  supplierId?: string,
  businessUnitId?: string,
  dateFrom?: string,
  dateTo?: string,
  accountId?: string
): Promise<SupplierJournalEntry[]> => {
  try {
    const params = new URLSearchParams()
    params.append('org_id', orgId)
    
    if (supplierId) params.append('supplier_id', supplierId)
    if (businessUnitId) params.append('business_unit_id', businessUnitId)
    if (dateFrom) params.append('date_from', dateFrom)
    if (dateTo) params.append('date_to', dateTo)
    if (accountId) params.append('account_id', accountId)

    const listUrl = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.LIST}?${params.toString()}`
    
    console.log('[financeApi] 📤 Fetching supplier journal entries:', { 
      orgId, 
      supplierId, 
      businessUnitId, 
      dateFrom, 
      dateTo,
      accountId
    })
    
    // Step 1: Fetch entries BEFORE dateFrom (for opening balance calculation)
    let entriesBeforeFromDate: any[] = []
    if (dateFrom) {
      try {
        const preDateParams = new URLSearchParams()
        preDateParams.append('org_id', orgId)
        if (supplierId) preDateParams.append('supplier_id', supplierId)
        if (businessUnitId) preDateParams.append('business_unit_id', businessUnitId)
        // Only include dateTo to get entries BEFORE dateFrom (no dateFrom parameter)
        if (dateTo) {
          // Set dateTo to one day before dateFrom
          const fromDateObj = new Date(dateFrom)
          const dayBefore = new Date(fromDateObj.getTime() - 24 * 60 * 60 * 1000)
          const dayBeforeStr = dayBefore.toISOString().split('T')[0]
          preDateParams.append('date_to', dayBeforeStr)
        }
        if (accountId) preDateParams.append('account_id', accountId)
        
        const preDateUrl = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.LIST}?${preDateParams.toString()}`
        console.log('[financeApi] 📅 Fetching entries before from_date for opening balance:', dateFrom)
        
        const preDateResult = await apiFetch(preDateUrl)
        entriesBeforeFromDate = Array.isArray(preDateResult) ? preDateResult : (preDateResult?.data || [])
        console.log('[financeApi] 📊 Found', entriesBeforeFromDate.length, 'entries before from_date')
      } catch (err) {
        console.warn('[financeApi] ⚠️ Error fetching pre-date entries for opening balance:', err)
        entriesBeforeFromDate = []
      }
    }
    
    const result = await apiFetch(listUrl)
    
    // Handle both array and {data: []} response formats
    const journalEntries = Array.isArray(result) ? result : (result?.data || [])
    
    console.log('[financeApi] 📚 Journal entries count:', journalEntries.length)
    
    // For each entry header, fetch the full entry including lines
    const allLines: SupplierJournalEntry[] = []
    
    for (const entry of journalEntries) {
      try {
        // Fetch the full entry with lines included using the single-entry endpoint
        const fullEntryUrl = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.GET(entry.id)
        console.log('[financeApi] 📋 Fetching full entry with lines:', entry.voucher_no)
        
        const fullEntryResult = await apiFetch(fullEntryUrl)
        const fullEntry = Array.isArray(fullEntryResult) ? fullEntryResult[0] : fullEntryResult
        
        if (!fullEntry) {
          console.warn('[financeApi] ⚠️ No data returned for entry:', entry.voucher_no)
          continue
        }

        console.log('[financeApi] 📊 Entry', fullEntry.voucher_no, 'has', fullEntry.lines?.length || 0, 'lines')
        
        if (fullEntry.lines && Array.isArray(fullEntry.lines) && fullEntry.lines.length > 0) {
          // Filter lines to only those matching the selected supplier (exact match only)
          const linesToDisplay = supplierId 
            ? fullEntry.lines.filter((line: any) => {
                // Only include lines with exact supplier_id match
                return String(line.supplier_id) === String(supplierId)
              })
            : fullEntry.lines

          console.log('[financeApi] 🔍 Filtered', fullEntry.lines.length, 'lines down to', linesToDisplay.length, 'for supplier', supplierId)

          // Add each line as a separate row
          for (const line of linesToDisplay) {
            allLines.push({
              id: line.id || fullEntry.id,
              voucher_no: fullEntry.voucher_no,
              journal_entry_id: fullEntry.id,
              date: entry.transaction_date,
              posting_date: fullEntry.transaction_date,
              posted_at: fullEntry.posted_at ?? entry.posted_at,
              description: line.account_name || line.memo || fullEntry.description || '',
              debit: Number(line.debit) || 0,
              credit: Number(line.credit) || 0,
              balance: (Number(line.debit) || 0) - (Number(line.credit) || 0),
              account_code: line.account_code,
              account_name: line.account_name,
              reference: fullEntry.reference_no,
              supplier_id: supplierId,
              business_unit_id: fullEntry.business_unit_id
            })
          }
        } else {
          // No lines found, add entry header with zero amounts
          allLines.push({
            id: fullEntry.id,
            journal_entry_id: fullEntry.id,
            voucher_no: fullEntry.voucher_no,
            date: entry.transaction_date,
            posted_at: fullEntry.posted_at ?? entry.posted_at,
            description: fullEntry.description || '',
            debit: 0,
            credit: 0,
            balance: 0,
            reference: fullEntry.reference_no,
            supplier_id: supplierId,
            business_unit_id: fullEntry.business_unit_id
          })
        }
      } catch (entryErr) {
        console.warn('[financeApi] ⚠️ Failed to fetch full entry', entry.voucher_no, entryErr)
        // Add entry header as fallback
        allLines.push({
          id: entry.id,
          journal_entry_id: entry.id,
          voucher_no: entry.voucher_no,
          date: entry.transaction_date,
          posted_at: entry.posted_at,
          description: entry.description || '',
          debit: 0,
          credit: 0,
          balance: 0,
          reference: entry.reference_no,
          supplier_id: supplierId,
          business_unit_id: entry.business_unit_id
        })
      }
    }
    
    // Helper function to parse date in DD-MM-YY format
    // All dates in supplier ledger use DD-MM-YY format
    const parseDate = (dateStr: string, voucherNo?: string): Date => {
      if (!dateStr) return new Date()
      
      // Handle YYYY-MM-DD format (ISO)
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return new Date(dateStr)
      }
      
      // Handle DD-MM-YY format (all transaction types)
      const parts = dateStr.split('-')
      if (parts.length === 3) {
        const day = parseInt(parts[0], 10)
        const month = parseInt(parts[1], 10)
        const year = parseInt(parts[2], 10)
        
        const fullYear = year < 50 ? 2000 + year : 1900 + year
        return new Date(fullYear, month - 1, day)
      }
      
      return new Date(dateStr)
    }

    const parsePostedAt = (postedAt?: string | null): number => {
      if (!postedAt) return Number.POSITIVE_INFINITY
      const timestamp = Date.parse(postedAt)
      return Number.isNaN(timestamp) ? Number.POSITIVE_INFINITY : timestamp
    }
    
    // Step 2: Calculate opening balance from entries before dateFrom
    let openingBalance = 0
    let openingBalanceRow: SupplierJournalEntry | null = null
    
    if (dateFrom && entriesBeforeFromDate.length > 0) {
      console.log('[financeApi] 🔢 Processing', entriesBeforeFromDate.length, 'entries before from_date to calculate opening balance')
      
      // Process pre-date entries to extract balance lines
      const preDateLines: SupplierJournalEntry[] = []
      
      for (const entry of entriesBeforeFromDate) {
        try {
          const fullEntryUrl = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.GET(entry.id)
          const fullEntryResult = await apiFetch(fullEntryUrl)
          const fullEntry = Array.isArray(fullEntryResult) ? fullEntryResult[0] : fullEntryResult
          
          if (!fullEntry) continue
          
          if (fullEntry.lines && Array.isArray(fullEntry.lines) && fullEntry.lines.length > 0) {
            const linesToProcess = supplierId
              ? fullEntry.lines.filter((line: any) => String(line.supplier_id) === String(supplierId))
              : fullEntry.lines
            
            for (const line of linesToProcess) {
              preDateLines.push({
                id: line.id || fullEntry.id,
                voucher_no: fullEntry.voucher_no,
                journal_entry_id: fullEntry.id,
                date: fullEntry.transaction_date,
                posting_date: fullEntry.transaction_date,
                description: line.account_name || line.memo || fullEntry.description || '',
                debit: Number(line.debit) || 0,
                credit: Number(line.credit) || 0,
                balance: (Number(line.debit) || 0) - (Number(line.credit) || 0),
                account_code: line.account_code,
                account_name: line.account_name,
                reference: fullEntry.reference_no,
                supplier_id: supplierId,
                business_unit_id: fullEntry.business_unit_id
              })
            }
          }
        } catch (err) {
          console.warn('[financeApi] ⚠️ Error processing pre-date entry:', err)
        }
      }
      
      // Sort pre-date entries and calculate opening balance
      if (preDateLines.length > 0) {
        preDateLines.sort((a, b) => {
          // Handle null dates
          if (!a.date && !b.date) return 0
          if (!a.date) return 1
          if (!b.date) return -1
          
          const dateA = parseDate(a.date, a.voucher_no).getTime()
          const dateB = parseDate(b.date, b.voucher_no).getTime()
          return dateA - dateB
        })
        
        // Calculate cumulative balance from all pre-date entries
        let preBalanceSum = 0
        for (const line of preDateLines) {
          preBalanceSum += (Number(line.debit) || 0) - (Number(line.credit) || 0)
        }
        openingBalance = preBalanceSum
        
        console.log('[financeApi] 💰 Opening balance calculated:', openingBalance, 'from', preDateLines.length, 'pre-date lines')
      }
      
      // Create opening balance row
      if (openingBalance !== 0 || preDateLines.length > 0) {
        openingBalanceRow = {
          id: 'opening_balance',
          voucher_no: '--- OPENING BALANCE ---',
          date: null as any,
          posting_date: null as any,
          description: `Opening Balance as on ${dateFrom}`,
          debit: openingBalance > 0 ? openingBalance : 0,
          credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
          balance: openingBalance,
          reference: 'OPENING',
          supplier_id: supplierId,
          business_unit_id: businessUnitId
        }
        console.log('[financeApi] ✨ Opening balance row created:', openingBalanceRow)
      }
    }
    
    // Sort by date in ascending order (oldest first) before calculating running balance
    // Handle null dates properly - they should sort to the end
    allLines.sort((a, b) => {
      // If both dates are empty, maintain order
      if (!a.date && !b.date) return 0
      // If only one is empty, put it at the end
      if (!a.date) return 1
      if (!b.date) return -1
      
      // Both have dates - parse and compare
      const dateA = parseDate(a.date, a.voucher_no).getTime()
      const dateB = parseDate(b.date, b.voucher_no).getTime()
      const dateOrder = dateA - dateB
      if (dateOrder !== 0) return dateOrder

      const postedAtA = parsePostedAt(a.posted_at)
      const postedAtB = parsePostedAt(b.posted_at)
      if (postedAtA !== postedAtB) return postedAtA - postedAtB

      const entryOrder = (a.journal_entry_id || a.id).localeCompare(b.journal_entry_id || b.id)
      return entryOrder || a.id.localeCompare(b.id)
    })
    
    // Step 3: Insert opening balance row at the beginning and calculate running balance
    let finalLines: SupplierJournalEntry[] = []
    
    // Add opening balance row if it exists
    if (openingBalanceRow) {
      finalLines.push(openingBalanceRow)
    }
    
    // Add date-range entries
    finalLines.push(...allLines)
    
    // Step 4: Calculate running balance, starting from opening balance
    let runningBalance = openingBalance
    
    for (let i = 0; i < finalLines.length; i++) {
      const line = finalLines[i]
      
      // For opening balance row, just use the opening balance as-is
      if (line.voucher_no === '--- OPENING BALANCE ---') {
        line.balance = openingBalance
        continue
      }
      
      // For other rows, add debit/credit to running balance
      runningBalance += (Number(line.debit) || 0) - (Number(line.credit) || 0)
      line.balance = runningBalance
    }
    
    console.log('[financeApi] ✅ Total lines/entries loaded:', finalLines.length)
    console.log('[financeApi] 💰 Opening balance:', openingBalance)
    console.log('[financeApi] 📊 Final running balance:', runningBalance)
    return finalLines
  } catch (err) {
    console.error('[financeApi] ❌ Error fetching supplier journal entries:', err)
    return []
  }
}

/**
 * getCustomerJournalEntries
 * Purpose: Fetch journal entries for a customer based on customer_id
 * Queries journal_entries and journal_entry_lines tables
 * @param orgId - Organization ID (required)
 * @param customerId - Customer ID to filter journal entries
 * @param businessUnitId - Optional business unit filter
 * @param dateFrom - Optional date range start (YYYY-MM-DD)
 * @param dateTo - Optional date range end (YYYY-MM-DD)
 * @param accountId - Optional account filter
 */
export interface CustomerJournalEntry {
  id: string
  voucher_no?: string
  journal_entry_id?: string
  date: string
  posting_date?: string
  posted_at?: string | null
  description: string
  debit: number
  credit: number
  balance: number
  account_code?: string
  account_name?: string
  reference?: string
  customer_id?: string
  customer_name?: string
  business_unit_id?: string
}

export const getCustomerJournalEntries = async (
  orgId: string,
  customerId?: string,
  businessUnitId?: string,
  dateFrom?: string,
  dateTo?: string,
  accountId?: string
): Promise<CustomerJournalEntry[]> => {
  try {
    const params = new URLSearchParams()
    params.append('org_id', orgId)
    params.append('limit', '5000')
    
    if (customerId) params.append('customer_id', customerId)
    if (businessUnitId) params.append('business_unit_id', businessUnitId)
    if (dateFrom) params.append('date_from', dateFrom)
    if (dateTo) params.append('date_to', dateTo)
    if (accountId) params.append('account_id', accountId)

    const listUrl = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.LIST}?${params.toString()}`
    
    console.log('[financeApi] 📤 Fetching customer journal entries:', { 
      orgId, 
      customerId, 
      businessUnitId, 
      dateFrom, 
      dateTo,
      accountId
    })
    
    // Step 1: Fetch entries BEFORE dateFrom (for opening balance calculation)
    let entriesBeforeFromDate: any[] = []
    if (dateFrom) {
      try {
        const preDateParams = new URLSearchParams()
        preDateParams.append('org_id', orgId)
        preDateParams.append('limit', '5000')
        if (customerId) preDateParams.append('customer_id', customerId)
        if (businessUnitId) preDateParams.append('business_unit_id', businessUnitId)
        if (dateTo) {
          const fromDateObj = new Date(dateFrom)
          const dayBefore = new Date(fromDateObj.getTime() - 24 * 60 * 60 * 1000)
          const dayBeforeStr = dayBefore.toISOString().split('T')[0]
          preDateParams.append('date_to', dayBeforeStr)
        }
        if (accountId) preDateParams.append('account_id', accountId)
        
        const preDateUrl = `${FINANCE_ENDPOINTS.JOURNAL_ENTRIES.LIST}?${preDateParams.toString()}`
        console.log('[financeApi] 📅 Fetching entries before from_date for opening balance:', dateFrom)
        
        const preDateResult = await apiFetch(preDateUrl)
        entriesBeforeFromDate = Array.isArray(preDateResult) ? preDateResult : (preDateResult?.data || [])
        console.log('[financeApi] 📊 Found', entriesBeforeFromDate.length, 'entries before from_date')
      } catch (err) {
        console.warn('[financeApi] ⚠️ Error fetching pre-date entries for opening balance:', err)
        entriesBeforeFromDate = []
      }
    }
    
    const result = await apiFetch(listUrl)
    
    // Handle both array and {data: []} response formats
    const journalEntries = Array.isArray(result) ? result : (result?.data || [])
    
    console.log('[financeApi] 📚 Journal entries count:', journalEntries.length)
    
    // For each entry header, fetch the full entry including lines
    const allLines: CustomerJournalEntry[] = []
    
    for (const entry of journalEntries) {
      try {
        // Fetch the full entry with lines included using the single-entry endpoint
        const fullEntryUrl = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.GET(entry.id)
        console.log('[financeApi] 📋 Fetching full entry with lines:', entry.voucher_no)
        
        const fullEntryResult = await apiFetch(fullEntryUrl)
        const fullEntry = Array.isArray(fullEntryResult) ? fullEntryResult[0] : fullEntryResult
        
        if (!fullEntry) {
          console.warn('[financeApi] ⚠️ No data returned for entry:', entry.voucher_no)
          continue
        }

        console.log('[financeApi] 📊 Entry', fullEntry.voucher_no, 'has', fullEntry.lines?.length || 0, 'lines')
        
        if (fullEntry.lines && Array.isArray(fullEntry.lines) && fullEntry.lines.length > 0) {
          // Filter lines to only those matching the selected customer (exact match only)
          const linesToDisplay = customerId 
            ? fullEntry.lines.filter((line: any) => {
                // Only include lines with exact customer_id match
                return String(line.customer_id) === String(customerId)
              })
            : fullEntry.lines

          console.log('[financeApi] 🔍 Filtered', fullEntry.lines.length, 'lines down to', linesToDisplay.length, 'for customer', customerId)

          // Add each line as a separate row
          for (const line of linesToDisplay) {
            allLines.push({
              id: line.id || fullEntry.id,
              voucher_no: fullEntry.voucher_no,
              journal_entry_id: fullEntry.id,
              date: entry.transaction_date,
              posting_date: fullEntry.transaction_date,
              posted_at: fullEntry.posted_at ?? entry.posted_at,
              description: line.account_name || line.memo || fullEntry.description || '',
              debit: Number(line.debit) || 0,
              credit: Number(line.credit) || 0,
              balance: (Number(line.debit) || 0) - (Number(line.credit) || 0),
              account_code: line.account_code,
              account_name: line.account_name,
              reference: fullEntry.reference_no,
              customer_id: customerId,
              business_unit_id: fullEntry.business_unit_id
            })
          }
        } else {
          // No lines found, add entry header with zero amounts
          allLines.push({
            id: fullEntry.id,
            journal_entry_id: fullEntry.id,
            voucher_no: fullEntry.voucher_no,
            date: entry.transaction_date,
            posted_at: fullEntry.posted_at ?? entry.posted_at,
            description: fullEntry.description || '',
            debit: 0,
            credit: 0,
            balance: 0,
            reference: fullEntry.reference_no,
            customer_id: customerId,
            business_unit_id: fullEntry.business_unit_id
          })
        }
      } catch (entryErr) {
        console.warn('[financeApi] ⚠️ Failed to fetch full entry', entry.voucher_no, entryErr)
        // Add entry header as fallback
        allLines.push({
          id: entry.id,
          journal_entry_id: entry.id,
          voucher_no: entry.voucher_no,
          date: entry.transaction_date,
          posted_at: entry.posted_at,
          description: entry.description || '',
          debit: 0,
          credit: 0,
          balance: 0,
          reference: entry.reference_no,
          customer_id: customerId,
          business_unit_id: entry.business_unit_id
        })
      }
    }
    
    // Helper function to parse date in DD-MM-YY format
    const parseDate = (dateStr: string, voucherNo?: string): Date => {
      if (!dateStr) return new Date()
      
      // Handle YYYY-MM-DD format (ISO)
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return new Date(dateStr)
      }
      
      return new Date()
    }

    const parsePostedAt = (postedAt?: string | null): number => {
      if (!postedAt) return Number.POSITIVE_INFINITY
      const timestamp = Date.parse(postedAt)
      return Number.isNaN(timestamp) ? Number.POSITIVE_INFINITY : timestamp
    }
    
    // Step 2: Calculate opening balance from pre-date entries
    let openingBalance = 0
    let openingBalanceRow: CustomerJournalEntry | null = null
    
    if (entriesBeforeFromDate.length > 0) {
      for (const entry of entriesBeforeFromDate) {
        try {
          const fullEntryUrl = FINANCE_ENDPOINTS.JOURNAL_ENTRIES.GET(entry.id)
          const fullEntryResult = await apiFetch(fullEntryUrl)
          const fullEntry = Array.isArray(fullEntryResult) ? fullEntryResult[0] : fullEntryResult

          if (fullEntry?.lines && Array.isArray(fullEntry.lines)) {
            const linesToAdd = customerId
              ? fullEntry.lines.filter((line: any) => String(line.customer_id) === String(customerId))
              : fullEntry.lines

            for (const line of linesToAdd) {
              openingBalance += (Number(line.debit) || 0) - (Number(line.credit) || 0)
            }
          }
        } catch (err) {
          console.warn(
            '[financeApi] ⚠️ Failed to load pre-date entry for opening balance:',
            entry.voucher_no,
            err,
          )
        }
      }
      
      if (openingBalance !== 0) {
        openingBalanceRow = {
          id: 'opening-balance',
          voucher_no: '--- OPENING BALANCE ---',
          date: '',
          description: 'Opening Balance',
          debit: openingBalance > 0 ? openingBalance : 0,
          credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
          balance: openingBalance,
          business_unit_id: businessUnitId
        }
        console.log('[financeApi] ✨ Opening balance row created:', openingBalanceRow)
      }
    }
    
    // Sort by date in ascending order (oldest first) before calculating running balance
    allLines.sort((a, b) => {
      if (!a.date && !b.date) return 0
      if (!a.date) return 1
      if (!b.date) return -1
      
      const dateA = parseDate(a.date, a.voucher_no).getTime()
      const dateB = parseDate(b.date, b.voucher_no).getTime()
      const dateOrder = dateA - dateB
      if (dateOrder !== 0) return dateOrder

      const postedAtA = parsePostedAt(a.posted_at)
      const postedAtB = parsePostedAt(b.posted_at)
      if (postedAtA !== postedAtB) return postedAtA - postedAtB

      const entryOrder = (a.journal_entry_id || a.id).localeCompare(b.journal_entry_id || b.id)
      return entryOrder || a.id.localeCompare(b.id)
    })
    
    // Step 3: Insert opening balance row at the beginning and calculate running balance
    let finalLines: CustomerJournalEntry[] = []
    
    if (openingBalanceRow) {
      finalLines.push(openingBalanceRow)
    }
    
    finalLines.push(...allLines)
    
    // Step 4: Calculate running balance, starting from opening balance
    let runningBalance = openingBalance
    
    for (let i = 0; i < finalLines.length; i++) {
      const line = finalLines[i]
      
      if (line.voucher_no === '--- OPENING BALANCE ---') {
        line.balance = openingBalance
        continue
      }
      
      runningBalance += (Number(line.debit) || 0) - (Number(line.credit) || 0)
      line.balance = runningBalance
    }
    
    console.log('[financeApi] ✅ Total lines/entries loaded:', finalLines.length)
    console.log('[financeApi] 💰 Opening balance:', openingBalance)
    console.log('[financeApi] 📊 Final running balance:', runningBalance)
    return finalLines
  } catch (err) {
    console.error('[financeApi] ❌ Error fetching customer journal entries:', err)
    return []
  }
}

/**
 * Customer Ledger outstanding: total debit minus total credit on customer journal lines.
 * Uses the same data path as CustomerOutstandingReportPage.
 */
export async function getCustomerLedgerOutstanding(
  orgId: string,
  customerId: string,
  businessUnitId: string,
  dateFrom?: string,
  dateTo?: string,
): Promise<number> {
  const entries = await getCustomerJournalEntries(
    orgId,
    customerId,
    businessUnitId,
    dateFrom,
    dateTo,
  )
  const totalDebit = entries.reduce((sum, entry) => sum + (Number(entry.debit) || 0), 0)
  const totalCredit = entries.reduce((sum, entry) => sum + (Number(entry.credit) || 0), 0)
  return totalDebit - totalCredit
}
