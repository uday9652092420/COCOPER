import { apiFetch } from './api'
import { buildReportAccountHierarchy } from '../finance-migration/src/utils/reportAccountHierarchy'

export interface TrialBalanceEntry {
  account_id: string
  account_code: string
  account_name: string
  account_type: string
  sub_type: string
  parent_id: string | null
  hierarchy_depth: number
  opening_debit: number
  opening_credit: number
  opening_balance: number
  debit: number
  credit: number
  balance: number
}

export interface TrialBalanceResponse {
  success: boolean
  data: TrialBalanceEntry[]
  total_debit: number
  total_credit: number
  is_balanced: boolean
}

interface FinanceReportRow {
  accountId: string
  accountCode: string
  accountName: string
  accountType: string
  subType?: string
  parentId?: string | null
  openingBalance: number | string
  debit: number | string
  credit: number | string
  balance: number | string
}

export async function getTrialBalance(
  organizationId: string,
  filters?: {
    businessUnitId?: string
    dateFrom?: string
    dateTo?: string
    level?: 'account' | 'subgroup' | 'group'
    branchId?: string
  },
): Promise<TrialBalanceResponse> {
  if (!organizationId) throw new Error('An authenticated COCOPER organization is required.')

  const params = new URLSearchParams()
  if (filters?.businessUnitId) params.set('businessUnitId', filters.businessUnitId)
  const branchId = filters?.branchId ??
    (typeof localStorage === 'undefined' ? null : localStorage.getItem('cocoper_branch_id'))
  if (filters?.dateFrom) params.set('from', filters.dateFrom)
  if (filters?.dateTo) params.set('to', filters.dateTo)
  if (branchId) params.set('branchId', branchId)
  const query = params.toString()
  const response = await apiFetch<{ success: boolean; data: FinanceReportRow[] }>(
    `/finance/reports/trial-balance${query ? `?${query}` : ''}`,
  )
  if (!response?.success || !Array.isArray(response.data)) {
    throw new Error('COCOPER returned an invalid Trial Balance report response.')
  }

  const hierarchy = buildReportAccountHierarchy(
    response.data,
    (row) => ({
      openingBalance: Number(row.openingBalance),
      debit: Number(row.debit),
      credit: Number(row.credit),
    }),
    { openingBalance: 0, debit: 0, credit: 0 },
    (left, right) => ({
      openingBalance: left.openingBalance + right.openingBalance,
      debit: left.debit + right.debit,
      credit: left.credit + right.credit,
    }),
  )
  const visibleRows = hierarchy.filter(({ account, kind }) => {
    if (filters?.level === 'group') {
      return kind === 'group' || kind === 'account'
    }
    if (filters?.level === 'subgroup') {
      return kind === 'group' || kind === 'subgroup' || kind === 'account'
    }
    return kind === 'account'
  })

  const entries = visibleRows.map(({ account, depth, kind, value }): TrialBalanceEntry => {
    const openingBalance = value.openingBalance
    return {
      account_id: account.accountId,
      account_code: account.accountCode,
      account_name: account.accountName,
      account_type: account.accountType,
      sub_type: kind === 'group' ? 'Group' : kind === 'subgroup' ? 'Sub Group' : 'Account',
      parent_id: account.parentId ?? null,
      hierarchy_depth: filters?.level === 'group' && kind === 'account'
        ? Math.max(depth - 1, 0)
        : depth,
      opening_debit: Math.max(openingBalance, 0),
      opening_credit: Math.max(-openingBalance, 0),
      opening_balance: openingBalance,
      debit: value.debit,
      credit: value.credit,
      balance: value.debit - value.credit,
    }
  })
  const accountEntries = entries.filter((row) => row.sub_type === 'Account')
  const totalDebit = accountEntries.reduce((sum, row) => sum + row.debit, 0)
  const totalCredit = accountEntries.reduce((sum, row) => sum + row.credit, 0)

  return {
    success: true,
    data: entries,
    total_debit: totalDebit,
    total_credit: totalCredit,
    is_balanced: totalDebit === totalCredit,
  }
}
