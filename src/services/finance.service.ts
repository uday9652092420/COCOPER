import { API } from '../config/api'
import { getBranchHeader, getOrgHeader } from '../utils/apiHeaders'

export type FinanceAccount = {
  id: string
  code: string
  name: string
  accountType: string
  subType: string
  parentId: string | null
  description: string
  isActive: boolean
}

export type FinanceBankAccount = {
  id: string
  name: string
  type: 'Bank' | 'Cash'
  bankName: string
  ledgerAccountId: string | null
  isActive: boolean
}

export type FinanceJournalLine = {
  accountId: string
  branchId?: string | null
  costCenter?: string | null
  narration?: string
  debit: string
  credit: string
}

export type FinanceJournal = {
  id: string
  voucherNumber: string
  date: string
  reference: string
  description: string
  status: string
  entryType?: string
  amount?: string
  sourceType?: string | null
  debit?: string
  credit?: string
}

export type FinanceJournalDetailLine = {
  id: string
  accountId: string
  accountCode: string
  accountName: string
  partyName?: string | null
  branchId: string | null
  costCenterId: string | null
  narration: string
  debit: string
  credit: string
  taxCategoryId?: string | null
  taxableAmount?: string
  taxAmount?: string
}

export type FinanceJournalDetail = FinanceJournal & {
  organizationId: string
  branchId: string | null
  branchName: string | null
  businessUnitName: string | null
  createdAt: string
  lines: FinanceJournalDetailLine[]
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}/finance${path}`, {
    ...init,
    headers: { ...getOrgHeader(), ...getBranchHeader(), ...(init?.headers ?? {}) },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.message ?? 'Finance request failed.')
  return data.data as T
}

export const getFinanceAccounts = () => request<FinanceAccount[]>('/accounts')
export const getFinanceTaxCategories = () => request<Record<string, unknown>[]>('/tax-categories')
export const createFinanceAccount = (payload: Record<string, unknown>) =>
  request<FinanceAccount>('/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const getFinanceJournals = () => request<FinanceJournal[]>('/journals')
export const getFinanceJournal = (id: string) =>
  request<FinanceJournalDetail>(`/journals/${encodeURIComponent(id)}`)
export const createFinanceJournal = (payload: Record<string, unknown>) =>
  request<FinanceJournal>('/journals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const updateFinanceJournal = (id: string, payload: Record<string, unknown>) =>
  request<FinanceJournal>(`/journals/${encodeURIComponent(id)}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
export const postFinanceJournal = (id: string, confirmBudgetExceeded = false) =>
  request<FinanceJournal>(`/journals/${encodeURIComponent(id)}/post`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ confirmBudgetExceeded }),
  })
export const reverseFinanceJournal = (id: string, date?: string) =>
  request<FinanceJournal>(`/journals/${encodeURIComponent(id)}/reverse`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date }),
  })
export const getFinanceReport = (report: string, filters: Record<string, string>) => {
  const query = new URLSearchParams(filters)
  return request<Record<string, unknown>[]>(`/reports/${encodeURIComponent(report)}?${query}`)
}
export const getFinanceAging = (type: 'ap' | 'ar', filters: Record<string, string>) => {
  const query = new URLSearchParams(filters)
  return request<Record<string, unknown>[]>(`/aging/${type}?${query}`)
}
export const getFinanceBudgets = () => request<Record<string, unknown>[]>('/budgets')
export const createFinanceBudget = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/budgets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const copyFinanceBudget = (id: string, fiscalYear: string) =>
  request<Record<string, unknown>>(`/budgets/${encodeURIComponent(id)}/copy`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fiscalYear }),
  })
export const approveFinanceBudget = (id: string) =>
  request<Record<string, unknown>>(`/budgets/${encodeURIComponent(id)}/approve`, { method: 'POST' })
export const rejectFinanceBudget = (id: string) =>
  request<Record<string, unknown>>(`/budgets/${encodeURIComponent(id)}/reject`, { method: 'POST' })
export const submitFinanceBudget = (id: string) =>
  request<Record<string, unknown>>(`/budgets/${encodeURIComponent(id)}/submit`, { method: 'POST' })
export const getBudgetActuals = (id: string) =>
  request<Record<string, unknown>[]>(`/budgets/${encodeURIComponent(id)}/actual`)
export const getFinanceMasters = () => request<Record<string, unknown>>('/masters')
export const getFinanceCurrencies = () => request<Record<string, unknown>[]>('/currencies')
export const getFinanceBankAccounts = () => request<FinanceBankAccount[]>('/bank-accounts')
export const saveFinanceCurrency = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/currencies', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const saveFinanceTaxCategory = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/tax-categories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const saveFinanceBankAccount = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/bank-accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const saveFinanceSettings = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const getFinanceAccountMappings = () => request<Record<string, unknown>[]>('/account-mappings')
export const saveFinanceAccountMappings = (mappings: Record<string, unknown>[]) =>
  request<Record<string, unknown>[]>('/account-mappings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mappings }) })
export const getFinancePeriods = () => request<Record<string, unknown>[]>('/periods')
export const createFinancePeriod = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/periods', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const getFinanceFiscalYears = () => request<Record<string, unknown>[]>('/fiscal-years')
export const createFinanceFiscalYear = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/fiscal-years', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
export const updateFinanceFiscalYear = (currentName: string, payload: Record<string, unknown>) =>
  request<Record<string, unknown>>(`/fiscal-years/${encodeURIComponent(currentName)}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
export const closeFinancePeriod = (id: string) =>
  request<Record<string, unknown>>(`/periods/${encodeURIComponent(id)}/close`, { method: 'POST' })
export const getFinanceAllocationData = (accountType: 'AP' | 'AR') =>
  request<{ invoices: Record<string, unknown>[]; payments: Record<string, unknown>[] }>(`/allocations?accountType=${accountType}`)
export const createFinanceAllocation = (payload: Record<string, unknown>) =>
  request<Record<string, unknown>>('/allocations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
