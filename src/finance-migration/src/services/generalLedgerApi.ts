import { apiFetch } from './api'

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

export interface GeneralLedgerResponse {
  success: boolean
  data: GeneralLedgerEntry[]
  total: number
  page?: number
  limit?: number
  period_net_change?: number
}

interface FinanceReportRow {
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
  sourceId: string | null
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
  },
): Promise<GeneralLedgerResponse> {
  if (!organizationId) throw new Error('An authenticated COCOPER organization is required.')

  const params = new URLSearchParams()
  if (filters?.businessUnitId) params.set('businessUnitId', filters.businessUnitId)
  const branchId = filters?.branchId ??
    (typeof localStorage === 'undefined' ? null : localStorage.getItem('cocoper_branch_id'))
  if (filters?.accountId) params.set('accountId', filters.accountId)
  if (filters?.dateFrom) params.set('from', filters.dateFrom)
  if (filters?.dateTo) params.set('to', filters.dateTo)
  if (branchId) params.set('branchId', branchId)
  const query = params.toString()
  const response = await apiFetch<{ success: boolean; data: FinanceReportRow[] }>(
    `/finance/reports/general-ledger${query ? `?${query}` : ''}`,
  )
  if (!response?.success || !Array.isArray(response.data)) {
    throw new Error('COCOPER returned an invalid General Ledger report response.')
  }

  const rows = response.data.map((row): GeneralLedgerEntry => ({
    id: `${row.voucherNumber}:${row.accountId}:${row.date}`,
    voucher_no: row.voucherNumber,
    transaction_no: row.sourceId ?? row.voucherNumber,
    date: row.date,
    account_id: row.accountId,
    account_code: row.accountCode,
    account_name: row.accountName,
    description: row.narration || row.description,
    debit: Number(row.debit),
    credit: Number(row.credit),
    balance: Number(row.balance),
    reference: row.sourceId ?? '',
  }))

  return {
    success: true,
    data: rows,
    total: rows.length,
    period_net_change: rows.reduce((total, row) => total + row.debit - row.credit, 0),
  }
}
