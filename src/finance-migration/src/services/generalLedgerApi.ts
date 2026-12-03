import { apiFetch } from './api'

export interface GeneralLedgerEntry {
  id: string
  source_type: string | null
  source_id: string | null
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

export interface GeneralLedgerResponse {
  success: boolean
  data: GeneralLedgerEntry[]
  total: number
  page?: number
  limit?: number
  period_total_debit?: number
  period_total_credit?: number
  period_net_change?: number
}

interface FinanceReportRow {
  lineId: string
  sourceType: string | null
  sourceId: string | null
  date: string
  voucherNumber: string
  accountCode: string
  accountName: string
  description: string
  narration: string
  debit: number | string
  credit: number | string
  balance: number | string
  accountId: string
  reference: string | null
  sourceId: string | null
}

interface FinanceReportData {
  data: FinanceReportRow[]
  total: number
  period_total_debit: number | string
  period_total_credit: number | string
  period_net_change: number | string
}

export async function getGeneralLedger(
  organizationId: string,
  filters?: {
    accountId?: string
    businessUnitId?: string
    branchId?: string
    dateFrom?: string
    dateTo?: string
    limit?: number
    offset?: number
    postingStatus?: 'all' | 'posted' | 'not-posted'
    partyId?: string
  },
): Promise<GeneralLedgerResponse> {
  if (!organizationId) throw new Error('An authenticated COCOPER organization is required.')

  const params = new URLSearchParams()
  if (filters?.businessUnitId) params.set('businessUnitId', filters.businessUnitId)
  if (filters?.accountId) params.set('accountId', filters.accountId)
  if (filters?.dateFrom) params.set('from', filters.dateFrom)
  if (filters?.dateTo) params.set('to', filters.dateTo)
  if (filters?.branchId) params.set('branchId', filters.branchId)
  if (filters?.limit !== undefined) params.set('limit', String(filters.limit))
  if (filters?.offset !== undefined) params.set('offset', String(filters.offset))
  if (filters?.postingStatus) params.set('postingStatus', filters.postingStatus)
  if (filters?.partyId) params.set('partyId', filters.partyId)
  const query = params.toString()
  const response = await apiFetch<{ success: boolean; data: FinanceReportData }>(
    `/finance/reports/general-ledger${query ? `?${query}` : ''}`,
  )
  if (!response?.success || !response.data || !Array.isArray(response.data.data)) {
    throw new Error('COCOPER returned an invalid General Ledger report response.')
  }

  const rows = response.data.data.map((row): GeneralLedgerEntry => ({
    id: row.lineId,
    source_type: row.sourceType ?? null,
    source_id: row.sourceId ?? null,
    voucher_no: row.voucherNumber,
    transaction_no: row.reference?.trim() || row.voucherNumber,
    date: row.date,
    account_id: row.accountId,
    account_code: row.accountCode,
    account_name: row.accountName,
    description: row.narration || row.description,
    debit: Number(row.debit),
    credit: Number(row.credit),
    balance: Number(row.balance),
    reference: row.reference ?? '',
  }))

  return {
    success: true,
    data: rows,
    total: Number(response.data.total),
    period_total_debit: Number(response.data.period_total_debit),
    period_total_credit: Number(response.data.period_total_credit),
    period_net_change: Number(response.data.period_net_change),
  }
}

export async function getAllGeneralLedger(
  organizationId: string,
  filters?: {
    accountId?: string
    businessUnitId?: string
    branchId?: string
    dateFrom?: string
    dateTo?: string
    postingStatus?: 'all' | 'posted' | 'not-posted'
    partyId?: string
  },
): Promise<GeneralLedgerResponse> {
  const pageSize = 500
  const entries: GeneralLedgerEntry[] = []
  let firstPage: GeneralLedgerResponse | undefined

  while (!firstPage || entries.length < firstPage.total) {
    const page = await getGeneralLedger(organizationId, {
      ...filters,
      limit: pageSize,
      offset: entries.length,
    })
    if (!firstPage) {
      firstPage = page
    } else if (page.total !== firstPage.total) {
      throw new Error('The General Ledger changed while the report was being prepared. Please try again.')
    }

    if (page.data.length === 0 && entries.length < page.total) {
      throw new Error('COCOPER returned an incomplete General Ledger report.')
    }
    entries.push(...page.data)
  }

  if (!firstPage) {
    throw new Error('COCOPER returned an invalid General Ledger report response.')
  }
  return { ...firstPage, data: entries }
}
