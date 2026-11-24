import { apiFetch } from './api'
import { getProfitLoss } from './profitLossApi'
import {
  getBalanceSheetAccountAmount,
  isRetainedEarningsAccount,
} from '../utils/balanceSheetRetainedEarnings'

export interface BalanceSheetItem {
  accountId: string
  accountCode: string
  name: string
  subType: string
  parentId: string | null
  amount: number
}

export interface BalanceSheetCategory {
  category: string
  items: BalanceSheetItem[]
}

export interface BalanceSheetData {
  assets: BalanceSheetCategory[]
  liabilities: BalanceSheetCategory[]
  equity: BalanceSheetCategory[]
}

export interface BalanceSheetResponse {
  success: boolean
  data: BalanceSheetData
  totals: {
    totalAssets: number
    totalLiabilities: number
    totalEquity: number
  }
}

interface FinanceReportRow {
  accountId: string
  accountCode: string
  accountName: string
  accountType: string
  subType?: string
  parentId?: string | null
  currentBalance: number | string
}

export async function getBalanceSheet(
  organizationId: string,
  filters?: {
    businessUnitId?: string
    dateFrom?: string
    dateTo?: string
    branchId?: string
  },
): Promise<BalanceSheetResponse> {
  if (!organizationId) throw new Error('An authenticated COCOPER organization is required.')

  const params = new URLSearchParams()
  if (filters?.businessUnitId) params.set('businessUnitId', filters.businessUnitId)
  const branchId = filters?.branchId ??
    (typeof localStorage === 'undefined' ? null : localStorage.getItem('cocoper_branch_id'))
  if (filters?.dateTo) params.set('to', filters.dateTo)
  if (branchId) params.set('branchId', branchId)
  const query = params.toString()
  const response = await apiFetch<{ success: boolean; data: FinanceReportRow[] }>(
    `/finance/reports/balance-sheet${query ? `?${query}` : ''}`,
  )
  if (!response?.success || !Array.isArray(response.data)) {
    throw new Error('COCOPER returned an invalid Balance Sheet report response.')
  }

  let retainedEarningsNetProfit: number | null = null
  if (response.data.some((row) =>
    row.accountType === 'Equity' && isRetainedEarningsAccount(row.accountName, row.subType),
  )) {
    const profitLoss = await getProfitLoss(organizationId, {
      businessUnitId: filters?.businessUnitId,
      branchId: branchId ?? undefined,
      dateFrom: filters?.dateFrom,
      dateTo: filters?.dateTo,
    })
    retainedEarningsNetProfit = profitLoss.data.netProfit
  }
  const currentBalance = (row: FinanceReportRow) =>
    getBalanceSheetAccountAmount(
      row.accountName,
      row.subType,
      row.currentBalance,
      retainedEarningsNetProfit,
    )

  const grouped = {
    Assets: response.data.filter((row) => row.accountType === 'Assets'),
    Liabilities: response.data.filter((row) => row.accountType === 'Liabilities'),
    Equity: response.data.filter((row) => row.accountType === 'Equity'),
  }
  const toCategory = (category: keyof typeof grouped): BalanceSheetCategory[] => {
    const items = grouped[category].map((row) => ({
      accountId: row.accountId,
      accountCode: row.accountCode,
      name: row.accountName,
      subType: row.subType ?? 'Account',
      parentId: row.parentId ?? null,
      amount: currentBalance(row),
    }))
    return items.length ? [{ category, items }] : []
  }
  const total = (category: keyof typeof grouped) =>
    grouped[category]
      .filter((row) => !row.subType || row.subType === 'Account')
      .reduce((sum, row) => sum + currentBalance(row), 0)

  return {
    success: true,
    data: {
      assets: toCategory('Assets'),
      liabilities: toCategory('Liabilities'),
      equity: toCategory('Equity'),
    },
    totals: {
      totalAssets: total('Assets'),
      totalLiabilities: total('Liabilities'),
      totalEquity: total('Equity'),
    },
  }
}
