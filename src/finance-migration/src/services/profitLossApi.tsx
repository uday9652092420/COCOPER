import { apiFetch } from './api'
import { buildReportAccountHierarchy } from '../utils/reportAccountHierarchy'

export interface ProfitLossLineItem {
  account_id: string
  account_code: string
  account_name: string
  account_type: string
  sub_type: string
  parent_id: string | null
  amount: number
  percentage?: number
}

export interface ProfitLossSection {
  title: string
  items: ProfitLossLineItem[]
  subtotal: number
}

export interface ProfitLossResponse {
  success: boolean
  data: {
    revenue: ProfitLossSection
    expenses: ProfitLossSection
    netProfit: number
    profitMargin?: number
  }
  unpostedTransactions: {
    sales: number
    purchases: number
  }
  period: {
    dateFrom: string
    dateTo: string
  }
  businessUnit?: {
    id: string
    name: string
  }
}

interface FinanceReportRow {
  accountId: string
  accountCode: string
  accountName: string
  accountType: string
  subType?: string
  parentId?: string | null
  currentPeriod: number | string
}

export async function getProfitLoss(
  organizationId: string,
  filters?: {
    businessUnitId?: string
    branchId?: string
    dateFrom?: string
    dateTo?: string
  },
): Promise<ProfitLossResponse> {
  if (!organizationId) throw new Error('An authenticated COCOPER organization is required.')

  const params = new URLSearchParams()
  if (filters?.businessUnitId) params.set('businessUnitId', filters.businessUnitId)
  const branchId = filters?.branchId ??
    (typeof localStorage === 'undefined' ? null : localStorage.getItem('cocoper_branch_id'))
  if (filters?.dateFrom) params.set('from', filters.dateFrom)
  if (filters?.dateTo) params.set('to', filters.dateTo)
  if (branchId) params.set('branchId', branchId)
  const query = params.toString()
  const response = await apiFetch<{
    success: boolean
    data: {
      rows: FinanceReportRow[]
      unpostedTransactions: { sales: number; purchases: number }
    }
  }>(
    `/finance/reports/profit-loss${query ? `?${query}` : ''}`,
  )
  const report = response?.data
  if (
    !response?.success
    || !Array.isArray(report?.rows)
    || !report.unpostedTransactions
    || !Number.isInteger(report.unpostedTransactions.sales)
    || !Number.isInteger(report.unpostedTransactions.purchases)
  ) {
    throw new Error('COCOPER returned an invalid Profit & Loss report response.')
  }

  const incomeRows = report.rows.filter((row) => row.accountType === 'Income')
  const expenseRows = report.rows.filter((row) => row.accountType === 'Expenses')
  const isLeafAccount = (row: FinanceReportRow) =>
    !row.subType || row.subType === 'Account'
  const revenueTotal = incomeRows
    .filter(isLeafAccount)
    .reduce((total, row) => total + Number(row.currentPeriod), 0)
  const expenseTotal = expenseRows
    .filter(isLeafAccount)
    .reduce((total, row) => total + Number(row.currentPeriod), 0)
  const income = incomeRows.map((row): ProfitLossLineItem => ({
    account_id: row.accountId,
    account_code: row.accountCode,
    account_name: row.accountName,
    account_type: row.accountType,
    sub_type: row.subType ?? 'Account',
    parent_id: row.parentId ?? null,
    amount: isLeafAccount(row) ? -Number(row.currentPeriod) : 0,
  }))
  const expenses = expenseRows.map((row): ProfitLossLineItem => ({
    account_id: row.accountId,
    account_code: row.accountCode,
    account_name: row.accountName,
    account_type: row.accountType,
    sub_type: row.subType ?? 'Account',
    parent_id: row.parentId ?? null,
    amount: isLeafAccount(row) ? Number(row.currentPeriod) : 0,
  }))
  const netProfit = revenueTotal - expenseTotal

  return {
    success: true,
    data: {
      revenue: { title: 'Revenue', items: income, subtotal: -revenueTotal },
      expenses: { title: 'Expenses', items: expenses, subtotal: expenseTotal },
      netProfit,
      profitMargin: revenueTotal === 0 ? 0 : (netProfit / revenueTotal) * 100,
    },
    unpostedTransactions: report.unpostedTransactions,
    period: { dateFrom: filters?.dateFrom ?? '', dateTo: filters?.dateTo ?? '' },
    businessUnit: { id: organizationId, name: organizationId },
  }
}
