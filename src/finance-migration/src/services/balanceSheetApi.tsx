import { apiFetch } from './api'

export interface BalanceSheetItem {
  name: string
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
  accountName: string
  accountType: string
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

  const grouped = {
    Assets: response.data.filter((row) => row.accountType === 'Assets'),
    Liabilities: response.data.filter((row) => row.accountType === 'Liabilities'),
    Equity: response.data.filter((row) => row.accountType === 'Equity'),
  }
  const toCategory = (category: keyof typeof grouped): BalanceSheetCategory[] => {
    const items = grouped[category].map((row) => ({
      name: row.accountName,
      amount: Number(row.currentBalance),
    }))
    return items.length ? [{ category, items }] : []
  }
  const total = (category: keyof typeof grouped) =>
    grouped[category].reduce((sum, row) => sum + Number(row.currentBalance), 0)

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
